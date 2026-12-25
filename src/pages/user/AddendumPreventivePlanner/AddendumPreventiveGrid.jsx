import { buildDisabledLookup, isRowMasterDisabled, DISABLED_MASTER_CHILD_TITLE } from "../../../utils/disabledMasterItems";
import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Table2, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import GridSearch from "../../../components/common/GridSearch/GridSearch";
import { Input, Select, DatePicker, Checkbox } from "antd";
import { toast } from "../../../components/common/Toast/toast";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import UserModal from "../../../components/common/UserModal/UserModal";
import GridDeleteSaveNote from "../../../components/common/DataTable/GridDeleteSaveNote";
import CustomScrollContainer from "../../../components/common/CustomScrollbar/CustomScrollContainer";
import "../../../components/ui/disabledFields.css";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { useLatestRef } from "../../../hooks/useLatestRef";
import { withEquipmentCodeLabels } from "../../../utils/equipmentOptionLabels";
import { isApiFieldLocked } from "../../../utils/apiFieldLock";

dayjs.extend(customParseFormat);
const { TextArea } = Input;

const MONTHS = [
  { key: "jan", label: "January" },
  { key: "feb", label: "February" },
  { key: "mar", label: "March" },
  { key: "apr", label: "April" },
  { key: "may", label: "May" },
  { key: "jun", label: "June" },
  { key: "jul", label: "July" },
  { key: "aug", label: "August" },
  { key: "sep", label: "September" },
  { key: "oct", label: "October" },
  { key: "nov", label: "November" },
  { key: "dec", label: "December" },
];

/* ─────────────────────────────────────────────────────────
   Addendum Preventive grid — same layout as PreventiveGrid
   (Planned / Executed / Frequency per month), but rows are
   only added manually via "Add Row"; nothing is auto-filled
   from the equipment API. Picking an equipment in a row
   pre-fills its code and location.

   Child button gate:
   Enabled when the parent says the user can create children
   (`canCreateChild`) unless the backend explicitly marks the
   row with `allow_child_creation: false`.
   ───────────────────────────────────────────────────────── */


const FREQUENCY_OPTIONS = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "half-yearly", label: "Half Yearly" },
  { value: "yearly", label: "Yearly" },
  { value: "two-yearly", label: "Two Yearly" },
  { value: "five-yearly", label: "Five Yearly" },
];

export const FREQUENCY_PRIORITY = { Y: 4, Q: 3, H: 2, M: 1 };

export const FREQUENCY_LABEL_BY_CODE = {
  Y: "yearly",
  Q: "quarterly",
  H: "half-yearly",
  M: "monthly",
};

const FREQUENCY_VALUE_TO_CODE = {
  monthly: "M",
  quarterly: "Q",
  "half-yearly": "H",
  yearly: "Y",
  "two-yearly": "Y",
  "five-yearly": "Y",
};

const WORD_PATTERNS = [
  [/HALF[\s-]?YEARLY|HALF[\s-]?YEAR/g, "H"],
  [/YEARLY|ANNUAL(LY)?/g, "Y"],
  [/QUARTERLY|QUARTER/g, "Q"],
  [/MONTHLY|MONTH/g, "M"],
];

const extractFrequencyTokens = (raw) => {
  if (raw === undefined || raw === null) return [];
  let str = String(raw).trim().toUpperCase();
  if (!str) return [];

  const tokens = new Set();
  WORD_PATTERNS.forEach(([re, code]) => {
    if (re.test(str)) tokens.add(code);
    str = str.replace(re, " ");
  });
  const letters = str.replace(/[^A-Z]/g, "");
  for (const ch of letters) {
    if (FREQUENCY_PRIORITY[ch] !== undefined) tokens.add(ch);
  }
  return [...tokens];
};

export const getRowBiggestFrequency = (row) => {
  const codes = [];

  MONTHS.forEach((m) => {
    const freq = row?.[`${m.key}_frequency`];
    if (freq && FREQUENCY_VALUE_TO_CODE[freq]) {
      codes.push(FREQUENCY_VALUE_TO_CODE[freq]);
    }
  });

  if (row?.frequency && FREQUENCY_VALUE_TO_CODE[row.frequency]) {
    codes.push(FREQUENCY_VALUE_TO_CODE[row.frequency]);
  }

  if (row?.weeklyPreventive && typeof row.weeklyPreventive === "object") {
    Object.values(row.weeklyPreventive).forEach((weeks) => {
      if (!Array.isArray(weeks)) return;
      weeks.forEach((week) => {
        if (!week) return;
        extractFrequencyTokens(week.planned).forEach((c) => codes.push(c));
        extractFrequencyTokens(week.actual).forEach((c) => codes.push(c));
      });
    });
  }

  if (codes.length === 0) return { code: "", label: "" };
  const code = codes.reduce((best, cur) =>
    FREQUENCY_PRIORITY[cur] > FREQUENCY_PRIORITY[best] ? cur : best
  );
  return { code, label: FREQUENCY_LABEL_BY_CODE[code] || "" };
};

export const createEmptyWeeklyData = () => {
  const data = {};
  MONTHS.forEach(({ key }) => {
    data[`${key}_planned`] = "";
    data[`${key}_executed`] = "";
  });
  return data;
};

const DEFAULT_PAGE_SIZE = 20;

/* ── Cell components ── */
const TextCell = React.memo(function TextCell({
  rowIndex, fieldKey, value, placeholder, disabled, updateRow,
}) {
  const handleChange = useCallback(
    (e) => updateRow(rowIndex, fieldKey, e.target.value),
    [rowIndex, fieldKey, updateRow]
  );
  return (
    <Input
      value={value}
      placeholder={placeholder}
      onChange={handleChange}
      disabled={disabled}
      className="!h-8 !w-full !rounded-none !border-transparent !bg-transparent !px-2 !text-[11px] !font-medium !text-[#263B35] !shadow-none !placeholder:text-[#9AA6A1] hover:!border-[#A8B9B2] focus:!border-[#4E7585] focus:!bg-white disabled:!cursor-not-allowed disabled:!bg-[#F9FAF9] disabled:!text-[#263B35]"
    />
  );
});

const DateCell = React.memo(function DateCell({
  rowIndex, fieldKey, value, disabled, updateRow, monthIndex,
}) {
  const dateValue = useMemo(() => (value ? dayjs(value) : null), [value]);
  const handleChange = useCallback(
    (date) => updateRow(rowIndex, fieldKey, date ? date.format("YYYY-MM-DD") : ""),
    [rowIndex, fieldKey, updateRow]
  );
  return (
    <DatePicker
      value={dateValue}
      onChange={handleChange}
      format="DD/MM/YYYY"
      defaultPickerValue={dayjs().month(monthIndex).startOf("month").add(
  monthIndex < dayjs().month() ? 1 : 0,
  "year"
)}
      disabledDate={(current) =>
  current &&
  (current.month() !== monthIndex ||
    current.isBefore(dayjs(), "month"))
}
      variant="borderless"
      className="!h-8 !w-full !px-1 !text-[10px] !font-medium !text-[#263B35] hover:bg-[#F3F6F4] cursor-pointer disabled:!cursor-not-allowed disabled:!bg-[#F9FAF9] disabled:!text-[#263B35]"
      disabled={disabled}
      placeholder="DD/MM/YYYY"
    />
  );
});

const FrequencySelectCell = React.memo(function FrequencySelectCell({
  rowIndex, fieldKey, value, options, placeholder, disabled, updateRow,
}) {
  const handleChange = useCallback(
    (val) => updateRow(rowIndex, fieldKey, val),
    [rowIndex, fieldKey, updateRow]
  );
  return (
    <Select
      value={value || undefined}
      placeholder={placeholder}
      onChange={handleChange}
      options={options}
      disabled={disabled}
      className="!w-full [&_.ant-select-selector]:!h-8   [&_.ant-select-selector]:!bg-transparent [&_.ant-select-selector]:!px-2 [&_.ant-select-selector]:!shadow-none [&_.ant-select-selection-item]:!flex [&_.ant-select-selection-item]:!items-center [&_.ant-select-selection-item]:!text-[11px] [&_.ant-select-selection-item]:!font-medium [&_.ant-select-selection-item]:!text-[#263B35] [&_.ant-select-selection-placeholder]:!flex [&_.ant-select-selection-placeholder]:!items-center [&_.ant-select-selection-placeholder]:!text-[11px] [&_.ant-select-selection-placeholder]:!text-[#9AA6A1]"
    />
  );
});

const EquipmentSelectCell = React.memo(function EquipmentSelectCell({
  rowIndex, equipmentDbId, equipmentOptions, equipmentLoading, placeholder, disabled, updateRow,
}) {
  const selectValue =
    equipmentDbId !== undefined && equipmentDbId !== null && equipmentDbId !== ""
      ? String(equipmentDbId)
      : undefined;
  const handleChange = useCallback(
    (id) => updateRow(rowIndex, "equipmentInstrumentName", id),
    [rowIndex, updateRow]
  );
  return (
    <Select
      value={selectValue}
      placeholder={equipmentLoading ? "Loading..." : placeholder}
      onChange={handleChange}
      options={equipmentOptions}
      disabled={disabled || equipmentLoading}
      showSearch
      optionFilterProp="label"
      filterOption={(input, option) =>
        (option?.label ?? "").toLowerCase().includes(input.toLowerCase())
      }
      className="!w-full [&_.ant-select-selector]:!h-8 [&_.ant-select-selector]:!rounded-none [&_.ant-select-selector]:!border-transparent [&_.ant-select-selector]:!bg-transparent [&_.ant-select-selector]:!px-2 [&_.ant-select-selector]:!shadow-none [&_.ant-select-selection-item]:!flex [&_.ant-select-selection-item]:!items-center [&_.ant-select-selection-item]:!text-[11px] [&_.ant-select-selection-item]:!font-medium [&_.ant-select-selection-item]:!text-[#263B35] [&_.ant-select-selection-placeholder]:!flex [&_.ant-select-selection-placeholder]:!items-center [&_.ant-select-selection-placeholder]:!text-[11px] [&_.ant-select-selection-placeholder]:!text-[#9AA6A1] disabled:[&_.ant-select-selector]:!bg-[#F9FAF9] disabled:[&_.ant-select-selection-item]:!text-[#263B35]"
    />
  );
});

const RemarkCell = React.memo(function RemarkCell({
  rowIndex, value, disabled, updateRemark,
}) {
  const handleChange = useCallback(
    (e) => updateRemark(rowIndex, e.target.value),
    [rowIndex, updateRemark]
  );
  return (
    <TextArea
      value={value ?? ""}
      onChange={handleChange}
      rows={2}
      className="!h-full !min-h-[64px] !w-full !resize-none !rounded-none !border-transparent !bg-transparent !px-2 !py-1.5 !text-[11px] !font-medium !leading-5 !text-[#263B35] !shadow-none !placeholder:text-[#9AA6A1] disabled:!cursor-not-allowed disabled:!bg-[#F9FAF9] disabled:!text-[#263B35]"
      disabled={disabled}
      placeholder="Enter remark"
    />
  );
});

const PageLoader = ({ visible }) => {
  if (!visible) return null;
  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-b-xl bg-white/70"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex flex-col items-center gap-2 rounded-xl border border-[#E0E7E4] bg-white px-5 py-3 shadow-[0_6px_20px_rgba(38,53,46,0.12)]">
        <div className="h-6 w-6 animate-spin rounded-full border-[2.5px] border-[#D5DFDB] border-t-[#2B5577]" />
        <p className="text-[11px] font-semibold tracking-wide text-[#596760]">
          Loading page…
        </p>
      </div>
    </div>
  );
};

/* -------------------- Main component -------------------- */
const AddendumPreventiveGrid = ({
  value = [],
  onChange,
  equipmentOptions = [],
  equipmentMap = {},
  equipmentLoading = false,
  name = "Addendum Preventive Planner",
  description = "",
  addButtonLabel = "Add Row",
  minRows = 0,
  maxRows,
  onViewChild,
  viewChildLabel = "Child",
  recordId,
  disabled = false,
  canCreateChild = false,
  showAddButton = true,
  pageSize = DEFAULT_PAGE_SIZE,
  // Disabled master items from the detail API ({ id, equipment_id_no }): no child for them.
  disabledItems = [],
}) => {
  const disabledLookup = useMemo(() => buildDisabledLookup(disabledItems), [disabledItems]);
  const mainColumns = [
    { key: "equipmentInstrumentName", title: "Equipment Name", type: "select", placeholder: "Select equipment name", required: true, minWidth: 240 },
    { key: "equipmentInstrumentId", title: "Equipment ID", type: "text", minWidth: 180 },
    { key: "location", title: "Location", type: "text", placeholder: "Enter location", minWidth: 180 },
  ];

  // Dropdown shows "Name (Code)" so the user can tell same-named items apart.
  const labelledEquipmentOptions = useMemo(
    () => withEquipmentCodeLabels(equipmentOptions, equipmentMap),
    [equipmentOptions, equipmentMap]
  );

  const rows = Array.isArray(value) ? value : [];
  const rowsRef = useRef(rows);
  useEffect(() => { rowsRef.current = rows; }, [rows]);

  /* ── Row selection + delete (single and bulk) ── */
  const [selectedRows, setSelectedRows] = useState([]);
  const [rowsToDelete, setRowsToDelete] = useState([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const deletingRef = useRef(false);

  const canSelectRows = !disabled && !equipmentLoading && !isDeleting;

  /* ── Pagination state ── */
  const [currentPage, setCurrentPage] = useState(1);
  const [isPageChanging, setIsPageChanging] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const changeIdRef = useRef(0);

  // const totalRows = rows.length;
  // const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  // const safePage = Math.min(Math.max(1, currentPage), totalPages);
  // const startIndex = (safePage - 1) * pageSize;
  // const endIndex = Math.min(startIndex + pageSize, totalRows);

  // const visibleRows = useMemo(
  //   () => rows.slice(startIndex, endIndex).map((row, i) => ({ row, index: startIndex + i })),
  //   [rows, startIndex, endIndex]
  // );

  /* ── Search filter ── */
const normalizedSearch = searchTerm.trim().toLowerCase();

// PERF: lower-case each row's name + code once, not on every keystroke.
// Also feeds the search suggestions.
const searchIndex = useMemo(
  () =>
    rows.map((row) => {
      const name = String(row?.equipmentInstrumentName ?? "");
      const id = String(row?.equipmentInstrumentId ?? "");
      return { name, id, nameLc: name.toLowerCase(), idLc: id.toLowerCase() };
    }),
  [rows]
);

const filteredRows = useMemo(() => {
  const result = [];
  for (let index = 0; index < rows.length; index += 1) {
    if (normalizedSearch) {
      const entry = searchIndex[index];
      if (
        !entry ||
        (!entry.nameLc.includes(normalizedSearch) && !entry.idLc.includes(normalizedSearch))
      ) {
        continue;
      }
    }
    result.push({ row: rows[index], index });
  }
  return result;
}, [rows, normalizedSearch, searchIndex]);

// Suggestions for the search box: unique equipment name + code pairs.
const searchSuggestions = useMemo(() => {
  const seen = new Set();
  const list = [];
  searchIndex.forEach((entry, i) => {
    if (!entry.name && !entry.id) return;
    const key = `${entry.nameLc}::${entry.idLc}`;
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ key: `${key}-${i}`, primary: entry.name, secondary: entry.id });
  });
  return list;
}, [searchIndex]);

/* ── Pagination based on filtered rows ── */
const totalRows = filteredRows.length;
const totalPages = Math.max(
  1,
  Math.ceil(totalRows / pageSize)
);

const safePage = Math.min(
  Math.max(1, currentPage),
  totalPages
);

const startIndex = (safePage - 1) * pageSize;
const endIndex = Math.min(
  startIndex + pageSize,
  totalRows
);

const visibleRows = useMemo(
  () => filteredRows.slice(startIndex, endIndex),
  [filteredRows, startIndex, endIndex]
);

/* ── Selection state derived from the filtered rows ── */
const filteredRowIndexes = useMemo(
  () => filteredRows.map(({ index }) => index),
  [filteredRows]
);

const selectedRowSet = useMemo(() => new Set(selectedRows), [selectedRows]);

const selectedFilteredCount = filteredRowIndexes.filter((index) =>
  selectedRowSet.has(index)
).length;

const isAllSelected =
  filteredRows.length > 0 && selectedFilteredCount === filteredRows.length;

const isIndeterminate =
  selectedFilteredCount > 0 && selectedFilteredCount < filteredRows.length;

/* ── Search handler ── */
// Called by <GridSearch> after typing pauses (or on Enter / pick / clear).
// Runs as a low-priority transition so the input never waits on the grid.
const handleSearch = useCallback((term) => {
  // Cancel any pending pagination animation
  changeIdRef.current += 1;
  startTransition(() => {
    setSearchTerm(term);
    setIsPageChanging(false);
    setCurrentPage(1);
    // Prevent accidental deletion of rows hidden by the new filter
    setSelectedRows([]);
  });
}, []);


  const pageOptions = useMemo(
    () =>
      Array.from({ length: totalPages }, (_, i) => ({
        value: i + 1,
        label: String(i + 1),
      })),
    [totalPages]
  );

  useEffect(() => {
    if (rows.length === 0 && currentPage !== 1) setCurrentPage(1);
  }, [rows.length, currentPage]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const goToPage = useCallback(
    (page) => {
      const clamped = Math.min(Math.max(1, page), totalPages);
      if (clamped === safePage) return;

      const id = ++changeIdRef.current;
      setIsPageChanging(true);

      requestAnimationFrame(() => {
        if (changeIdRef.current !== id) return;
        requestAnimationFrame(() => {
          if (changeIdRef.current !== id) return;

          setCurrentPage(clamped);

          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              if (changeIdRef.current === id) setIsPageChanging(false);
            });
          });
        });
      });
    },
    [safePage, totalPages]
  );

  /* ── Row actions ── */
  const addRow = () => {
    if (disabled) return;
    if (maxRows !== undefined && rows.length >= maxRows) return;

    const newRow = {};
    mainColumns.forEach((column) => { newRow[column.key] = ""; });
    newRow.equipmentDbId = "";
    newRow.make = "";
    newRow.model = "";
    MONTHS.forEach((m) => {
      newRow[`${m.key}_planned`] = "";
      newRow[`${m.key}_executed`] = "";
      newRow[`${m.key}_frequency`] = "";
    });
    newRow.remark = "";

    const newRows = [...rows, newRow];
    const newPage = Math.max(1, Math.ceil(newRows.length / pageSize));
    onChange(newRows);
    if (newPage !== safePage) goToPage(newPage);
  };

  /* ── Selection handlers ── */
  const handleSelectRow = (rowIndex, checked) => {
    if (!canSelectRows) return;
    setSelectedRows((prev) =>
      checked
        ? [...new Set([...prev, rowIndex])]
        : prev.filter((index) => index !== rowIndex)
    );
  };

  // Selects every row matching the current search, across all pages
  const handleSelectAll = (checked) => {
    if (!canSelectRows) return;
    setSelectedRows(checked ? [...filteredRowIndexes] : []);
  };

  const handleClearSelection = () => setSelectedRows([]);

  // Row indexes are positional, so drop the selection whenever the row set
  // is replaced or shrinks, the record changes, or the grid becomes read-only.
  useEffect(() => {
    setSelectedRows([]);
    setRowsToDelete([]);
    setIsDeleteModalOpen(false);
  }, [rows.length, recordId, disabled]);

  /* ── Delete: single row ── */
  const handleDeleteRow = (rowIndex) => {
    if (!canSelectRows) return;
    if (rows.length <= minRows) return;
    setRowsToDelete([rowIndex]);
    setIsDeleteModalOpen(true);
  };

  /* ── Delete: selected rows ── */
  const handleDeleteSelected = () => {
    if (!canSelectRows || selectedRows.length === 0) return;
    if (rows.length - selectedRows.length < minRows) {
      toast.error(`At least ${minRows} rows must remain.`);
      return;
    }
    setRowsToDelete([...selectedRows]);
    setIsDeleteModalOpen(true);
  };

  /* ── Delete: common confirmation (one API call for all rows) ── */
  const handleConfirmDelete = async () => {
    if (disabled || equipmentLoading || deletingRef.current || rowsToDelete.length === 0) {
      return;
    }

    const deleteIndexes = new Set(rowsToDelete);
    const updatedRows = rows.filter((_, index) => !deleteIndexes.has(index));

    if (updatedRows.length < minRows) {
      toast.error(`At least ${minRows} rows must remain.`);
      return;
    }

    const deletedCount = rows.length - updatedRows.length;
    if (!deletedCount) return;

    try {
      deletingRef.current = true;
      setIsDeleting(true);

      // Removed from the grid only; the change is saved with the form (Update / activity).
      onChange(updatedRows);
      setSelectedRows([]);
      setRowsToDelete([]);
      setIsDeleteModalOpen(false);

      toast.success(
        `${deletedCount} ${deletedCount === 1 ? "row" : "rows"} removed. Click Update to save the change.`
      );
    } catch (error) {
      console.error("Failed to delete addendum preventive rows:", error);
      toast.error(error?.response?.data?.message || "Failed to delete selected rows.");
    } finally {
      deletingRef.current = false;
      setIsDeleting(false);
    }
  };

  const handleCancelDelete = () => {
    if (deletingRef.current) return;
    setRowsToDelete([]);
    setIsDeleteModalOpen(false);
  };

  /* ── Cell updates ── */
  // Perf: the parent passes a new inline `onChange` (and sometimes a new
  // `equipmentMap`) on every render. Reading them through refs keeps
  // `updateRow` / `updateRemark` stable, so the memoised cells only
  // re-render when their own value changes — editing one cell no longer
  // re-renders every cell on the page.
  const onChangeRef = useLatestRef(onChange);
  const equipmentMapRef = useLatestRef(equipmentMap);
  const disabledRef = useLatestRef(disabled);

  const updateRow = useCallback(
    (rowIndex, key, newValue) => {
      if (disabledRef.current) return;
      const currentRows = rowsRef.current;
      const updated = [...currentRows];
      const row = { ...updated[rowIndex] };

      if (key === "equipmentInstrumentName") {
        const equipment = equipmentMapRef.current[String(newValue)];
        if (equipment) {
          row.equipmentDbId = String(equipment.id);
          row.equipmentInstrumentName = equipment.equipment_name || equipment.instrument_name || equipment.name || "";
          row.equipmentInstrumentId = equipment.equipment_id_no || equipment.instrument_id_no || equipment.equipment_id || "";
          row.location = equipment.equipment_location || equipment.location || "";
          row.make = equipment.equipment_make || equipment.make || "";
          row.model = equipment.equipment_model || equipment.sr_no_model_no || equipment.model || "";
        } else {
          row.equipmentDbId = "";
          row.equipmentInstrumentName = "";
          row.equipmentInstrumentId = "";
          row.location = "";
          row.make = "";
          row.model = "";
        }
      } else {
        row[key] = newValue;
      }

      updated[rowIndex] = row;
      rowsRef.current = updated; // keep rapid successive edits consistent
      onChangeRef.current?.(updated);
    },
    [disabledRef, equipmentMapRef, onChangeRef]
  );

  const updateRemark = useCallback(
    (rowIndex, newValue) => {
      if (disabledRef.current) return;
      const currentRows = rowsRef.current;
      const updated = [...currentRows];
      updated[rowIndex] = { ...updated[rowIndex], remark: newValue };
      rowsRef.current = updated;
      onChangeRef.current?.(updated);
    },
    [disabledRef, onChangeRef]
  );

  const renderField = (column, row, rowIndex) => {
    const { key, type, placeholder, options: colOptions, disabled: columnDisabled } = column;
    const fieldValue = row[key] ?? "";
    const isRowFromApi = row.isFromApi === true;
    const apiColumns = ["equipmentInstrumentName", "equipmentInstrumentId", "location"];
    const isApiColumn = apiColumns.includes(key);
    const isDisabled = disabled || columnDisabled || (isRowFromApi && isApiColumn && isApiFieldLocked(row, key));

    if (type === "select") {
      if (key === "equipmentInstrumentName") {
        return (
          <EquipmentSelectCell rowIndex={rowIndex} equipmentDbId={row.equipmentDbId} equipmentOptions={labelledEquipmentOptions}equipmentLoading={equipmentLoading} placeholder={placeholder} disabled={isDisabled} updateRow={updateRow} />
        );
      }
      return (
        <FrequencySelectCell rowIndex={rowIndex} fieldKey={key} value={fieldValue} options={colOptions} placeholder={placeholder} disabled={isDisabled} updateRow={updateRow} />
      );
    }

    return (
      <TextCell rowIndex={rowIndex} fieldKey={key} value={fieldValue} placeholder={placeholder} disabled={isDisabled} updateRow={updateRow} />
    );
  };

 const renderDateField = (row, key, rowIndex, forceDisabled = false) => {
  const val = row[key];

  const monthIndex = MONTHS.findIndex((month) =>
    key.startsWith(`${month.key}_`)
  );

  return (
    <DateCell
      rowIndex={rowIndex}
      fieldKey={key}
      value={val || ""}
      disabled={disabled || forceDisabled}
      updateRow={updateRow}
      monthIndex={monthIndex}
    />
  );
};

  const renderFrequencyField = (row, monthKey, rowIndex) => {
    const fieldKey = `${monthKey}_frequency`;
    return (
      <FrequencySelectCell
        rowIndex={rowIndex}
        fieldKey={fieldKey}
        value={row[fieldKey] ?? ""}
        options={FREQUENCY_OPTIONS}
        placeholder="Freq"
        disabled={disabled}
        updateRow={updateRow}
      />
    );
  };

  const visibleColumns = mainColumns.filter((column) => column.hidden !== true);
  const showChildColumn = typeof onViewChild === "function";
  const showSelectColumn = !disabled;
  const emptyColSpan =
    (showSelectColumn ? 1 : 0) + 1 + visibleColumns.length + 1 + MONTHS.length + 1 + (showChildColumn ? 1 : 0) + 1;

  return (
    <div className="w-full overflow-hidden rounded-xl border border-[#CCD8D3] bg-white shadow-[0_5px_20px_rgba(38,53,46,0.055)]">
      {/* Header */}
      <div className="flex min-h-[68px] items-center justify-between gap-5 border-b border-[#D7E0DC] bg-[#F7F9F8] px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D5E0DF] bg-white text-[#4E7585] shadow-[0_2px_7px_rgba(38,53,46,0.05)]">
            {equipmentLoading ? (
              <Loader2 size={17} strokeWidth={1.8} className="animate-spin" />
            ) : (
              <Table2 size={17} strokeWidth={1.8} />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-[14px] font-bold tracking-[-0.01em] text-[#263B35]">{name}</h3>
            {equipmentLoading ? (
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-[#4E7585]">
                <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#4E7585]" />
                Loading instruments…
              </p>
            ) : description ? (
              <p className="mt-0.5 truncate text-[11px] font-medium text-[#899690]">{description}</p>
            ) : null}
          </div>
        </div>
        {/* Equipment search filter (smooth, with suggestions) */}
          <GridSearch
            onSearch={handleSearch}
            suggestions={searchSuggestions}
            placeholder="Search Equipment Name or Code..."
            ariaLabel="Search Equipment Name or Code"
            disabled={equipmentLoading}
          />
        {!disabled && selectedRows.length > 0 && (
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-md bg-[#EAF0F4] px-2.5 py-1.5 text-[11px] font-semibold text-[#2B5577]">
              {selectedRows.length} selected
            </span>
            <button
              type="button"
              onClick={handleClearSelection}
              disabled={isDeleting}
              className="px-2 text-[11px] font-medium text-[#65746E] hover:text-[#263B35] disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={isDeleting || equipmentLoading}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#F52F3E] px-3.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-[#E52635] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              Delete Selected ({selectedRows.length})
            </button>
          </div>
        )}
        {showAddButton && (
          <button
            type="button"
            onClick={addRow}
            disabled={disabled || isDeleting || equipmentLoading || (maxRows !== undefined && rows.length >= maxRows)}
            className="group flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#2B5577] px-3.5 text-[11px] font-semibold text-white shadow-[0_4px_12px_rgba(43,85,119,0.20)] transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#234766] hover:shadow-[0_7px_16px_rgba(43,85,119,0.25)] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus size={14} strokeWidth={2} className="transition-transform duration-200 group-hover:rotate-90" />
            {addButtonLabel}
          </button>
        )}
      </div>

      {/* Table + overlay */}
      <div className="relative">
        <CustomScrollContainer maxHeight="520px" direction="both" className="w-full rounded-b-xl">
          <table className="w-full min-w-[max-content] border-collapse border border-[#D5DFDB]">
            <thead className="sticky top-0 z-[5]">
              <tr className="bg-[#EEF3F1]">
                {showSelectColumn && (
                  <th className="w-[44px] min-w-[44px] border border-[#D5DFDB] px-2 py-2 text-center">
                    <Checkbox
                      checked={isAllSelected}
                      indeterminate={isIndeterminate}
                      disabled={!canSelectRows || filteredRows.length === 0}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      aria-label={
                        normalizedSearch
                          ? "Select all matching equipment rows"
                          : "Select all rows across all pages"
                      }
                    />
                  </th>
                )}
                <th className="w-[50px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">SR. No.</th>
                {visibleColumns.map((column) => (
                  <th key={column.key} style={{ minWidth: column.minWidth || 180 }} className="border border-[#D5DFDB] px-2 py-2 text-left align-middle text-[10px] font-bold text-[#43564F]">
                    <div className="flex items-center gap-1">
                      {column.title}
                      {column.key === "equipmentInstrumentName" && (
                        <RequiredAsterisk message="Equipment Name is required. Please select an equipment item to continue." />
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-[120px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">CALIBRATION DATES</th>
                {MONTHS.map((month) => (
                  <th key={month.key} className="w-[100px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold text-[#43564F]">{month.label}</th>
                ))}
                <th className="w-[150px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">Remark</th>
                {showChildColumn && (
                  <th className="w-[70px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">{viewChildLabel}</th>
                )}
                <th className="w-[90px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">Action</th>
              </tr>
            </thead>

            <tbody key={safePage} style={{ animation: "preventivePageFade 160ms ease-out" }}>
              {equipmentLoading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <React.Fragment key={`skeleton-${idx}`}>
                    <tr className="bg-white">
                      {showSelectColumn && (
                        <td rowSpan={3} className="border border-[#D5DFDB] px-2 py-2 text-center align-middle">
                          <div className="mx-auto h-4 w-4 animate-pulse rounded bg-[#E5EBE8]" />
                        </td>
                      )}
                      <td className="border border-[#D5DFDB] px-2 py-2 text-center align-middle">
                        <div className="mx-auto h-4 w-5 animate-pulse rounded bg-[#E5EBE8]" />
                      </td>
                      {visibleColumns.map((column) => (
                        <td key={column.key} className="border border-[#D5DFDB] px-2 py-2 align-middle">
                          <div className="h-4 animate-pulse rounded bg-[#E5EBE8]" style={{ width: `${55 + ((idx * 13) % 45)}%` }} />
                        </td>
                      ))}
                      <td className="border border-[#D5DFDB] px-2 py-2 text-center align-middle">
                        <div className="mx-auto h-4 w-10 animate-pulse rounded bg-[#E5EBE8]" />
                      </td>
                      {MONTHS.map((month) => (
                        <td key={`${month.key}_skel_p`} className="border border-[#D5DFDB] px-1 py-2 align-middle">
                          <div className="h-6 w-full animate-pulse rounded bg-[#E5EBE8]" />
                        </td>
                      ))}
                      <td className="border border-[#D5DFDB] px-2 py-2 align-middle">
                        <div className="h-6 w-full animate-pulse rounded bg-[#E5EBE8]" />
                      </td>
                      {showChildColumn && (
                        <td className="border border-[#D5DFDB] px-2 py-2 text-center align-middle">
                          <div className="mx-auto h-7 w-12 animate-pulse rounded bg-[#E5EBE8]" />
                        </td>
                      )}
                      <td className="border border-[#D5DFDB] px-2 py-2 text-center align-middle">
                        <div className="mx-auto h-4 w-4 animate-pulse rounded bg-[#E5EBE8]" />
                      </td>
                    </tr>
                    <tr className="bg-white">
                      <td className="border border-[#D5DFDB] px-2 py-2 text-center align-middle">
                        <div className="mx-auto h-4 w-8 animate-pulse rounded bg-[#E5EBE8]" />
                      </td>
                      {MONTHS.map((month) => (
                        <td key={`${month.key}_skel_e`} className="border border-[#D5DFDB] px-1 py-2 align-middle">
                          <div className="h-6 w-full animate-pulse rounded bg-[#E5EBE8]" />
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-white">
                      <td className="border border-[#D5DFDB] px-2 py-2 text-center align-middle">
                        <div className="mx-auto h-4 w-10 animate-pulse rounded bg-[#E5EBE8]" />
                      </td>
                      {MONTHS.map((month) => (
                        <td key={`${month.key}_skel_f`} className="border border-[#D5DFDB] px-1 py-2 align-middle">
                          <div className="h-6 w-full animate-pulse rounded bg-[#E5EBE8]" />
                        </td>
                      ))}
                    </tr>
                  </React.Fragment>
                ))
              ) : visibleRows.length > 0 ? (
                visibleRows.map(({ row, index: rowIndex }, visibleIdx) => {
                  /* Per-row child button gate: Executor at Close Done, unless the row forbids it */
                  const rowAllowsChild = row?.allow_child_creation !== false;
                  // A permanently disabled equipment never gets a child.
                  const rowMasterDisabled = isRowMasterDisabled(row, disabledLookup);
                  const childEnabled = !rowMasterDisabled && canCreateChild && rowAllowsChild;

                  const isSelected = selectedRowSet.has(rowIndex);
                  const rowTone = isSelected
                    ? "bg-[#EDF5FA] hover:bg-[#E4EFF7]"
                    : "bg-white hover:bg-[#FAFCFB]";

                  return (
                    <React.Fragment key={rowIndex}>
                      {visibleIdx > 0 && (
                        <tr aria-hidden="true">
                          <td colSpan={emptyColSpan} className="!h-3 !border-0 !p-0 !bg-[#F7FAF8]" />
                        </tr>
                      )}

                      <tr className={`transition-colors duration-150 ${rowTone}`}>
                        {showSelectColumn && (
                          <td rowSpan={3} className="border border-[#D5DFDB] px-2 py-1 text-center align-middle">
                            <Checkbox
                              checked={isSelected}
                              disabled={!canSelectRows}
                              onChange={(e) => handleSelectRow(rowIndex, e.target.checked)}
                              aria-label={`Select row ${rowIndex + 1}`}
                            />
                          </td>
                        )}
                        <td rowSpan={3} className="border border-[#D5DFDB] px-2 py-1 text-center align-middle">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center text-[11px] font-medium text-[#263B35]">{rowIndex + 1}.</span>
                        </td>
                        {visibleColumns.map((column) => (
                          <td key={column.key} rowSpan={3} className="border border-[#D5DFDB] p-0 align-middle">
                            {renderField(column, row, rowIndex)}
                          </td>
                        ))}
                        <td className="border border-[#D5DFDB] px-2 py-1 text-center align-middle text-[11px] font-bold text-[#596760]">Planned</td>
                        {MONTHS.map((month) => (
                          <td key={`${month.key}_planned`} className="border border-[#D5DFDB] p-0 align-middle">
                            {renderDateField(row, `${month.key}_planned`, rowIndex)}
                          </td>
                        ))}
                        <td rowSpan={3} className="border border-[#D5DFDB] p-0 align-middle">
                          <RemarkCell rowIndex={rowIndex} value={row.remark} disabled={disabled} updateRemark={updateRemark} />
                        </td>
                        {showChildColumn && (
                          <td rowSpan={3} className="border border-[#D5DFDB] px-2 py-1 text-center align-middle">
                            <button
                              type="button"
                              // onClick={() => {
                              //   if (!childEnabled) return;
                              //   onViewChild(rowIndex, row, getRowBiggestFrequency(row));
                              // }}
                              onClick={() => {
                              if (!childEnabled) return;

                              // Get the currently running month
                              const currentMonthKey = MONTHS[dayjs().month()]?.key;

                              // Get only this month's frequency from the selected equipment row
                              const currentMonthFrequency = currentMonthKey
                                ? row?.[`${currentMonthKey}_frequency`] || ""
                                : "";

                              const frequencyCode = FREQUENCY_VALUE_TO_CODE[currentMonthFrequency] || "";

                              onViewChild(rowIndex, row, {
                                code: frequencyCode,
                                label: currentMonthFrequency,
                              });
                            }}
                              disabled={!childEnabled}
                              className={`inline-flex h-8 items-center justify-center rounded-md px-4 text-sm font-medium text-white shadow-sm transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#4E7585] focus:ring-offset-1 ${
                                childEnabled
                                  ? "bg-[#3d606d] hover:bg-[#2B5577] hover:shadow-md active:scale-95"
                                  : "cursor-not-allowed bg-[#B8C2BE] opacity-50"
                              }`}
                              title={
                                rowMasterDisabled
                                  ? DISABLED_MASTER_CHILD_TITLE
                                  : !canCreateChild
                                  ? "Child creation is available only to Executor at Close Done stage"
                                  : !rowAllowsChild
                                  ? "Child creation is not allowed for this row"
                                  : "Create child preventive record"
                              }
                            >
                              {viewChildLabel}
                            </button>
                          </td>
                        )}
                        <td rowSpan={3} className="border border-[#D5DFDB] px-2 py-1 text-center align-middle">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(rowIndex)}
                            disabled={!canSelectRows || rows.length <= minRows}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#9AA6A1] transition-all duration-200 hover:bg-[#FFF1F1] hover:text-[#DF5B5B] active:scale-90 disabled:cursor-not-allowed disabled:opacity-25"
                            aria-label="Delete row"
                          >
                            <Trash2 size={14} strokeWidth={1.8} />
                          </button>
                        </td>
                      </tr>

                      <tr className={`transition-colors duration-150 ${rowTone}`}>
                        <td className="border border-[#D5DFDB] px-2 py-1 text-center align-middle text-[11px] font-bold text-[#596760]">Executed</td>
                        {MONTHS.map((month) => (
                          <td key={`${month.key}_executed`} className="border border-[#D5DFDB] p-0 align-middle">
                            {/* Executed date is always read-only. */}
                            {renderDateField(row, `${month.key}_executed`, rowIndex, true)}
                          </td>
                        ))}
                      </tr>

                      <tr className={`transition-colors duration-150 ${rowTone}`}>
                        <td className="border border-[#D5DFDB] px-2 py-1 text-center align-middle text-[11px] font-bold text-[#596760]">Frequency</td>
                        {MONTHS.map((month) => (
                          <td key={`${month.key}_frequency`} className="border border-[#D5DFDB] p-0 align-middle">
                            {renderFrequencyField(row, month.key, rowIndex)}
                          </td>
                        ))}
                      </tr>
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={emptyColSpan} className="h-[80px] border border-[#D5DFDB] px-5 text-center text-[11px] font-medium text-[#899690]">
                    No preventive rows added yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CustomScrollContainer>

        <PageLoader visible={isPageChanging} />
      </div>

      {/* ── Pagination ── */}
      {!equipmentLoading && totalPages > 1 && (
        <div className="flex flex-col items-center gap-1.5 border-t border-[#E0E7E4] bg-white px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goToPage(safePage - 1)}
              disabled={safePage === 1}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D5DEDA] bg-white text-[#4E7585] transition-all duration-150 hover:bg-[#F0F4F2] hover:text-[#2B5577] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={15} strokeWidth={2} />
            </button>

            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#596760]">
              <span>Page</span>

              <Select
                value={safePage}
                onChange={(val) => goToPage(Number(val))}
                options={pageOptions}
                listHeight={220}
                showSearch
                optionFilterProp="label"
                virtual
                popupMatchSelectWidth={false}
                className="!w-[76px] [&_.ant-select-selector]:!h-8 [&_.ant-select-selector]:!rounded-md [&_.ant-select-selector]:!border-[#D5DEDA] [&_.ant-select-selector]:!bg-white [&_.ant-select-selector]:!px-2 [&_.ant-select-selector]:!shadow-none [&_.ant-select-selection-item]:!flex [&_.ant-select-selection-item]:!items-center [&_.ant-select-selection-item]:!text-[11px] [&_.ant-select-selection-item]:!font-semibold [&_.ant-select-selection-item]:!text-[#263B35] [&_.ant-select-selection-item]:!leading-[30px] [&_.ant-select-selection-search-input]:!h-8 [&_.ant-select-arrow]:!text-[#4E7585] [&_.ant-select-arrow]:!text-[10px]"
                popupClassName="[&_.ant-select-item-option]:!text-[11px] [&_.ant-select-item-option]:!py-1 [&_.ant-select-item-option-selected]:!bg-[#EAF0F4] [&_.ant-select-item-option-selected]:!text-[#2B5577] [&_.ant-select-item-option-selected]:!font-semibold [&_.ant-select-item-option-active]:!bg-[#F0F4F2]"
              />

              <span>
                of <span className="font-semibold text-[#263B35]">{totalPages}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => goToPage(safePage + 1)}
              disabled={safePage === totalPages}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D5DEDA] bg-white text-[#4E7585] transition-all duration-150 hover:bg-[#F0F4F2] hover:text-[#2B5577] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={15} strokeWidth={2} />
            </button>
          </div>

          <span className="text-[11px] font-medium text-[#899690]">
            {isPageChanging ? (
              <>Loading page <span className="font-semibold text-[#263B35]">{safePage}</span>…</>
            ) : (
              <>Showing <span className="font-semibold text-[#263B35]">{startIndex + 1}–{endIndex}</span> of <span className="font-semibold text-[#263B35]">{totalRows}</span> rows</>
            )}
          </span>
        </div>
      )}

      {/* Footer */}
      <div className="flex min-h-[40px] items-center justify-between border-t border-[#E0E7E4] bg-[#FAFBFA] px-4">
        <span className="text-[10px] font-medium text-[#899690]">
          {equipmentLoading ? "Fetching instruments…" : `${rows.length} ${rows.length === 1 ? "row" : "rows"}`}
        </span>
        {maxRows !== undefined && !equipmentLoading && (
          <span className="text-[10px] font-medium text-[#899690]">{rows.length} / {maxRows} rows</span>
        )}
      </div>

      <UserModal
        isOpen={isDeleteModalOpen}
        onClose={handleCancelDelete}
        title={rowsToDelete.length > 1 ? "Delete Selected Rows" : "Delete Row"}
        description="Please confirm this action before continuing."
        width="max-w-[420px]"
      >
        <div className="space-y-5">
          <p className="text-[13px] leading-6 text-[#596760]">
            Are you sure you want to delete{" "}
            {rowsToDelete.length === 1 ? "this row" : `these ${rowsToDelete.length} selected rows`}?
          </p>
          <GridDeleteSaveNote count={rowsToDelete.length} />
          <div className="flex justify-end gap-3 border-t border-[#E8ECEA] pt-4">
            <button
              type="button"
              onClick={handleCancelDelete}
              disabled={isDeleting}
              className="h-9 rounded-lg border border-[#D5DEDA] bg-white px-4 text-[12px] font-semibold text-[#596760] transition-all duration-200 hover:bg-[#F6F8F7] hover:text-[#263B35] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#F52F3E] px-4 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(245,47,62,0.20)] transition-all duration-200 hover:bg-[#E52635] hover:shadow-[0_6px_15px_rgba(245,47,62,0.28)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isDeleting ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Deleting...
                </>
              ) : (
                `Delete ${rowsToDelete.length} ${rowsToDelete.length === 1 ? "Row" : "Rows"}`
              )}
            </button>
          </div>
        </div>
      </UserModal>

      <style>{`
        @keyframes preventivePageFade {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
      `}</style>
    </div>
  );
};

export default AddendumPreventiveGrid;