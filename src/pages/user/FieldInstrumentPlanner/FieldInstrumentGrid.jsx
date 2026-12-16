import React, { useState } from "react";
import { Plus, Trash2, Table2 } from "lucide-react";
import { Input, Select, DatePicker } from "antd";
import dayjs from "dayjs";
import UserModal from "../../../components/common/UserModal/UserModal";
import CustomScrollContainer from "../../../components/common/CustomScrollbar/CustomScrollContainer";
import { updateCalibration } from "../../../services/usersApi/calibrationApi";
import "../../../components/ui/disabledFields.css";
import { API_FILLED_FIELDS_KEY, getFilledFields, isApiFieldLocked } from "../../../utils/apiFieldLock";

const { TextArea } = Input;

// Columns filled from the instrument master when an instrument is picked.
// They are read-only unless the API left them blank.
const INSTRUMENT_PREFILL_KEYS = ["equipmentInstrumentId", "location"];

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

const FieldInstrumentGrid = ({
  value = [],
  onChange,
  equipmentOptions = [],
  equipmentMap = {},
  equipmentLoading = false,
  name = "Field Instrument Planner",
  description = "",
  addButtonLabel = "Add Row",
  minRows = 0,
  maxRows,
  recordId,
  disabled = false,
  showAddButton = false,
}) => {
  const mainColumns = [
    { key: "equipmentInstrumentName", title: "INSTRUMENT NAME.", type: "select", placeholder: "Select instrument", required: true, minWidth: 180 },
    { key: "equipmentInstrumentId", title: "INSTRUMENT ID No.", type: "text", placeholder: "", required: true, minWidth: 150, disabled: true },
    { key: "location", title: "INSTRUMENT LOCATION", type: "text", placeholder: "", minWidth: 140, disabled: true },
    { key: "category", title: "CATEGORY", type: "select", placeholder: "Select", minWidth: 110, options: [{ value: "critical", label: "Critical" }, { value: "non-critical", label: "Non-Critical" }, { value: "indicative", label: "Indicative" }] },
  ];

  const rows = Array.isArray(value) ? value : [];
  const [deleteRowIndex, setDeleteRowIndex] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const addRow = () => {
    if (disabled) return;
    if (maxRows !== undefined && rows.length >= maxRows) return;
    const newRow = {};
    mainColumns.forEach((column) => { newRow[column.key] = ""; });
    
    // Initialize all date fields
    newRow.calibrationPlannedDate = "";
    newRow.calibrationExecutedDate = "";
    MONTHS.forEach((m) => {
      newRow[`${m.key}_planned`] = "";
      newRow[`${m.key}_executed`] = "";
    });
    newRow.remark = "";

    onChange([...rows, newRow]);
  };

  const handleDeleteRow = (rowIndex) => {
    if (disabled) return;
    if (rows.length <= minRows) return;
    setSelectedId(recordId);
    setDeleteRowIndex(rowIndex);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (deleteRowIndex === null || rows.length <= minRows) return;
    try {
      const updatedRows = rows.filter((_, index) => index !== deleteRowIndex);
      const payload = { gridData: updatedRows };
      if (selectedId) await updateCalibration(selectedId, payload);
      onChange(updatedRows);
      setDeleteRowIndex(null);
      setIsDeleteModalOpen(false);
    } catch (error) {
      console.error("Failed to delete row:", error);
    }
  };

  const handleCancelDelete = () => {
    setDeleteRowIndex(null);
    setIsDeleteModalOpen(false);
  };

  const updateRow = (rowIndex, key, newValue) => {
    if (disabled) return;
    const updated = [...rows];
    const row = { ...updated[rowIndex] };
    row[key] = newValue;

    if (key === "equipmentInstrumentName") {
      const equipmentId = newValue;
      if (equipmentId && equipmentMap[equipmentId]) {
        const eq = equipmentMap[equipmentId];
        row.equipmentInstrumentId = eq.instrument_id_no || eq.equipment_id || "";
        row.location = eq.location || "";
        // Lock only what the instrument master actually supplied.
        row[API_FILLED_FIELDS_KEY] = getFilledFields(row, INSTRUMENT_PREFILL_KEYS);
      } else {
        // No instrument picked: back to fully locked until one is selected.
        delete row[API_FILLED_FIELDS_KEY];
        row.equipmentInstrumentId = "";
        row.location = "";
      }
    }

    updated[rowIndex] = row;
    onChange(updated);
  };

  const renderField = (column, row, rowIndex) => {
    const { key, type, placeholder, options: colOptions, disabled: columnDisabled } = column;
    const fieldValue = row[key] ?? "";
    const handleChange = (newValue) => updateRow(rowIndex, key, newValue);
    const isColumnLocked =
      Boolean(columnDisabled) &&
      (!INSTRUMENT_PREFILL_KEYS.includes(key) || isApiFieldLocked(row, key));
    const isDisabled = disabled || isColumnLocked;
    
    const commonProps = {
      disabled: isDisabled,
      className: "!w-full !rounded-none !border-transparent !bg-transparent !shadow-none hover:!border-[#A8B9B2] focus:!border-[#4E7585] focus:!shadow-none disabled:!cursor-not-allowed disabled:!bg-transparent disabled:!text-[#65746E]",
    };

    if (type === "select") {
      return (
        <Select
          {...commonProps}
          value={fieldValue || undefined}
          placeholder={equipmentLoading ? "Loading..." : placeholder}
          onChange={handleChange}
          options={key === "equipmentInstrumentName" ? equipmentOptions : colOptions}
          disabled={isDisabled || (key === "equipmentInstrumentName" && equipmentLoading)}
          showSearch={key === "equipmentInstrumentName"}
          filterOption={(input, option) => (option?.label ?? "").toLowerCase().includes(input.toLowerCase())}
          className="!w-full [&_.ant-select-selector]:!h-8 [&_.ant-select-selector]:!rounded-none [&_.ant-select-selector]:!border-transparent [&_.ant-select-selector]:!bg-transparent [&_.ant-select-selector]:!px-2 [&_.ant-select-selector]:!shadow-none [&_.ant-select-selection-item]:!flex [&_.ant-select-selection-item]:!items-center [&_.ant-select-selection-item]:!text-[11px] [&_.ant-select-selection-item]:!font-medium [&_.ant-select-selection-item]:!text-[#263B35] [&_.ant-select-selection-placeholder]:!flex [&_.ant-select-selection-placeholder]:!items-center [&_.ant-select-selection-placeholder]:!text-[11px] [&_.ant-select-selection-placeholder]:!text-[#9AA6A1]"
        />
      );
    }

    return (
      <Input
        {...commonProps}
        value={fieldValue}
        placeholder={placeholder}
        onChange={(e) => handleChange(e.target.value)}
        className="!h-8 !w-full !rounded-none !border-transparent !bg-transparent !px-2 !text-[11px] !font-medium !text-[#263B35] !shadow-none !placeholder:text-[#9AA6A1]"
      />
    );
  };

  const renderDateField = (row, key, rowIndex) => {
    const val = row[key];
    return (
      <DatePicker
        value={val ? dayjs(val) : null}
        onChange={(date) => updateRow(rowIndex, key, date ? date.format("YYYY-MM-DD") : "")}
        format="DD-MM-YYYY"
        variant="borderless"
        className="!h-8 !w-full !px-1 !text-[10px] !font-medium !text-[#263B35] hover:bg-[#F3F6F4] cursor-pointer"
        disabled={disabled}
        placeholder="DD/MM/YYYY" // Clear placeholder
      />
    );
  };

  return (
    <div className="w-full overflow-hidden rounded-xl border border-[#CCD8D3] bg-white shadow-[0_5px_20px_rgba(38,53,46,0.055)]">
      <div className="flex min-h-[60px] items-center justify-between gap-5 border-b border-[#D7E0DC] bg-[#F7F9F8] px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D5E0DF] bg-white text-[#4E7585] shadow-[0_2px_7px_rgba(38,53,46,0.05)]">
            <Table2 size={17} strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-[14px] font-bold tracking-[-0.01em] text-[#263B35]">{name}</h3>
            {description && <p className="mt-0.5 truncate text-[11px] font-medium text-[#899690]">{description}</p>}
          </div>
        </div>
        {showAddButton && (
          <button
            type="button"
            onClick={addRow}
            disabled={disabled || (maxRows !== undefined && rows.length >= maxRows)}
            className="group flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#2B5577] px-3.5 text-[11px] font-semibold text-white shadow-[0_4px_12px_rgba(43,85,119,0.20)] transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#234766] hover:shadow-[0_7px_16px_rgba(43,85,119,0.25)] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus size={14} strokeWidth={2} className="transition-transform duration-200 group-hover:rotate-90" />
            {addButtonLabel}
          </button>
        )}
      </div>

      <CustomScrollContainer maxHeight="600px" direction="both" className="w-full rounded-b-xl">
        <table className="w-full min-w-[max-content] border-collapse border border-[#D5DFDB]">
          <thead className="sticky top-0 z-[5]">
            <tr className="bg-[#EEF3F1]">
              <th className="w-[50px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">SR. No.</th>
              {mainColumns.map((column) => (
                <th 
                  key={column.key} 
                  style={{ minWidth: column.minWidth || 120 }} 
                  className="border border-[#D5DFDB] px-2 py-2 text-left align-middle text-[10px] font-bold text-[#43564F]"
                >
                  <div className="flex items-center gap-1">{column.title}{column.required && <span className="text-red-500">*</span>}</div>
                </th>
              ))}
              <th className="w-[120px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">CALIBRATION DATES</th>
              {MONTHS.map((month) => (
                <th key={month.key} className="w-[100px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold text-[#43564F]">{month.label}</th>
              ))}
              <th className="w-[150px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">Remarks</th>
              <th className="w-[60px] border border-[#D5DFDB] px-2 py-2 text-center text-[10px] font-bold uppercase text-[#43564F]">Action</th>
            </tr>
          </thead>
        <tbody>
  {rows.length > 0 ? (
    rows.map((row, rowIndex) => (
      <React.Fragment key={rowIndex}>
        {/* Spacer between logical rows */}
        {rowIndex > 0 && (
          <tr aria-hidden="true">
            <td colSpan={20} className="!h-3 !border-0 !p-0 !bg-[#F7FAF8]" />
          </tr>
        )}

        {/* Planned Row */}
        <tr className="bg-white transition-colors duration-150 hover:bg-[#FAFCFB]">
          <td rowSpan={2} className="border border-[#D5DFDB] px-2 py-1 text-center align-middle">
            <span className="inline-flex h-6 min-w-6 items-center justify-center text-[11px] font-medium text-[#263B35]">{rowIndex + 1}.</span>
          </td>
          {mainColumns.map((column) => (
            <td key={column.key} rowSpan={2} className="border border-[#D5DFDB] p-0 align-middle">
              {renderField(column, row, rowIndex)}
            </td>
          ))}

          {/* Row Label: Planned */}
          <td className="border border-[#D5DFDB] px-2 py-1 text-center align-middle text-[11px] font-medium text-[#596760]">
            Planned
          </td>

          {/* Months - Planned */}
          {MONTHS.map((month) => (
            <td key={`${month.key}_planned`} className="border border-[#D5DFDB] p-0 align-middle">
              {renderDateField(row, `${month.key}_planned`, rowIndex)}
            </td>
          ))}

          <td rowSpan={2} className="border border-[#D5DFDB] p-0 align-middle">
            <TextArea
              value={row.remark ?? ""}
              onChange={(e) => updateRow(rowIndex, "remark", e.target.value)}
              rows={2}
              className="!h-full !min-h-[64px] !w-full !resize-none !rounded-none !border-transparent !bg-transparent !px-2 !py-1.5 !text-[11px] !font-medium !leading-5 !text-[#263B35] !shadow-none !placeholder:text-[#9AA6A1]"
              disabled={disabled}
            />
          </td>
          <td rowSpan={2} className="border border-[#D5DFDB] px-2 py-1 text-center align-middle">
            <button
              type="button"
              onClick={() => handleDeleteRow(rowIndex)}
              disabled={disabled || rows.length <= minRows}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#9AA6A1] transition-all duration-200 hover:bg-[#FFF1F1] hover:text-[#DF5B5B] active:scale-90 disabled:cursor-not-allowed disabled:opacity-25"
              aria-label="Delete row"
            >
              <Trash2 size={14} strokeWidth={1.8} />
            </button>
          </td>
        </tr>

        {/* Executed Row */}
        <tr className="bg-white transition-colors duration-150 hover:bg-[#FAFCFB]">
          {/* Row Label: Executed */}
          <td className="border border-[#D5DFDB] px-2 py-1 text-center align-middle text-[11px] font-medium text-[#596760]">
            Executed
          </td>

          {/* Months - Executed */}
          {MONTHS.map((month) => (
            <td key={`${month.key}_executed`} className="border border-[#D5DFDB] p-0 align-middle">
              {renderDateField(row, `${month.key}_executed`, rowIndex)}
            </td>
          ))}
        </tr>
      </React.Fragment>
    ))
  ) : (
    <tr>
      <td colSpan={20} className="h-[80px] border border-[#D5DFDB] px-5 text-center text-[11px] font-medium text-[#899690]">
        No rows added yet.
      </td>
    </tr>
  )}
</tbody>
        </table>
      </CustomScrollContainer>

      <div className="flex min-h-[40px] items-center justify-between border-t border-[#E0E7E4] bg-[#FAFBFA] px-4">
        <span className="text-[10px] font-medium text-[#899690]">{rows.length} {rows.length === 1 ? "row" : "rows"}</span>
        {maxRows !== undefined && <span className="text-[10px] font-medium text-[#899690]">{rows.length} / {maxRows} rows</span>}
      </div>

      <UserModal isOpen={isDeleteModalOpen} onClose={handleCancelDelete} title="Delete Row" description="Please confirm this action before continuing." width="max-w-[420px]">
        <div className="space-y-5">
          <p className="text-[13px] leading-6 text-[#596760]">Are you sure you want to delete this row? This action cannot be undone.</p>
          <div className="flex justify-end gap-3 border-t border-[#E8ECEA] pt-4">
            <button type="button" onClick={handleCancelDelete} className="h-9 rounded-lg border border-[#D5DEDA] bg-white px-4 text-[12px] font-semibold text-[#596760] transition-all duration-200 hover:bg-[#F6F8F7] hover:text-[#263B35] active:scale-[0.98]">Cancel</button>
            <button type="button" onClick={handleConfirmDelete} className="h-9 rounded-lg bg-[#F52F3E] px-4 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(245,47,62,0.20)] transition-all duration-200 hover:bg-[#E52635] hover:shadow-[0_6px_15px_rgba(245,47,62,0.28)] active:scale-[0.98]">Delete Row</button>
          </div>
        </div>
      </UserModal>
    </div>
  );
};

export default FieldInstrumentGrid;