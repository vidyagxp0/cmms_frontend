import React, { useEffect, useRef, useState } from "react";
import { Activity } from "lucide-react";
import { Form, DatePicker } from "antd";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormInput from "../../../components/common/Form/FormInput";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormSelect from "../../../components/common/Form/FormSelect";
import FormDisabledInput from "../../../components/common/Form/FormDisabledInput";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";
import UserDynamicGrid from "../../../components/common/DataTable/UserDynamicGrid";

import { getProfile } from "../../../services/authApi";
import {
  getCalibrationUser,
  getAllEquipmentData,
  addAddendumChild,
} from "../../../services/usersApi/calibrationApi";
import FormAttachment from "../../../components/common/Attachment/FormAttachment";
import SymbolicInput from "../../../components/common/SymbolicInput/SymbolicInput";
import { getRecordNumber } from "../../../services/usersApi/workflowCommonApi";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { CALIBRATED_BY_COLUMNS } from "../CalibrationPlanner/calibrationColumn";
import MasterInstrumentsGrid from "../CalibrationPlanner/MasterInstrumentsGrid";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";

dayjs.extend(customParseFormat);

const TABS = [
  { id: "management", label: "General Information" },
  { id: "implementor", label: "HOD / Designee Review" },
  { id: "qa-review", label: "QA Approval Review" },
];

const REQUIRED_FIELDS = [{ name: "shortDescription", label: "Short Description" }];

const SYSTEM_FIELDS = [
  // { key: "documentNumber", label: "Document Number" },
  // { key: "documentType", label: "Document Type" },
  { key: "recordNumber", label: "Record Number" },
  { key: "initiator", label: "Initiator" },
  { key: "dateOfInitiation", label: "Date of Initiation" },
  { key: "initiationDepartment", label: "Initiation Department" },
];

const FIELD_LABELS = {
  shortDescription: "Short Description",
  previousCalibrationDate: "Calibration Done Date",
  nextCalibrationDate: "Calibration Next Due Date",
  equipmentName: "Equipment Name",
  instrumentName: "Instrument Name",
  instrumentId: "ID No.",
  location: "Location",
  make: "Make",
  model: "Sr.No/ Model No.",
  instrumentRange: "Instrument Range",
  leastCount: "Least Count",
  accuracy: "Accuracy",
  calibrationTestPoints: "Calibration test points",
  operatingRange: "Operating Range",
  envTemperature: "Environmental Condition Temperature",
  envHumidity: "Environmental Condition Relative Humidity",
  category: "Category",
  remarks: "Remarks",
  comments: "Remarks",
  attachment: "Attachment",
};

/** Same codes as CalibrationChildPanel's Category dropdown. */
const CATEGORY_OPTIONS = [
  { label: "Non-Critical", value: "NC" },
  { label: "Critical", value: "C" },
  { label: "Indicative", value: "Indicative" },
];

/** Grid stores critical / non-critical / indicative; map to NC / C / Indicative. */
const toCategoryCode = (raw) => {
  if (raw === undefined || raw === null) return "";
  const s = String(raw).trim().toLowerCase();
  if (!s) return "";
  if (["nc", "non-critical", "non critical", "noncritical"].includes(s)) return "NC";
  if (["c", "critical"].includes(s)) return "C";
  if (["i", "indicative", "ind"].includes(s)) return "Indicative";
  return String(raw);
};

/** Safe array coercion. */
const asArray = (value) => (Array.isArray(value) ? value : []);

/** Extract array from common API wrapper shapes. */
const extractArray = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.data)) return raw.data;
  if (Array.isArray(raw?.results)) return raw.results;
  if (Array.isArray(raw?.items)) return raw.items;
  if (raw && typeof raw === "object") {
    // eslint-disable-next-line no-console
    console.warn("Unexpected array response shape:", raw);
  }
  return [];
};

const toDayjs = (val) => {
  if (!val) return null;
  if (
    typeof val === "object" &&
    val.$d !== undefined &&
    typeof val.clone !== "function"
  ) {
    const parsed = dayjs(val.$d);
    return parsed.isValid() ? parsed : null;
  }
  if (dayjs.isDayjs(val) && typeof val.clone === "function") {
    return val.isValid() ? val.clone() : null;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const strict = dayjs(trimmed, "DD/MM/YYYY", true);
    if (strict.isValid()) return strict;
    const iso = dayjs(trimmed, "DD-MM-YYYY", true);
    if (iso.isValid()) return iso;
    const generic = dayjs(trimmed);
    return generic.isValid() ? generic : null;
  }
  const d = dayjs(val);
  return d.isValid() ? d : null;
};

const normalizeGridRows = (rows = []) => {
  return asArray(rows).map((row, index) => {
    const rowData = { row_id: index + 1 };
    Object.keys(row).forEach((key) => {
      if (key.startsWith("_")) return;
      let value = row[key] !== undefined && row[key] !== null ? row[key] : "";
      if (dayjs.isDayjs(value)) value = value.format("DD/MM/YYYY");
      rowData[key] = { key, label: key, value };
    });
    return rowData;
  });
};

const buildChildProcessData = (values, systemValues, { includeEquipmentName = false } = {}) => {
  const processData = SYSTEM_FIELDS.map((field) => ({
    key: field.key,
    label: field.label,
    value: systemValues[field.key] || "",
  }));

  const fieldsToInclude = [
    "shortDescription",
    ...(includeEquipmentName ? ["equipmentName"] : []),
    "instrumentName",
    "instrumentId",
    "location",
    "make",
    "model",
    "instrumentRange",
    "leastCount",
    "accuracy",
    "calibrationTestPoints",
    "operatingRange",
    "envTemperature",
    "envHumidity",
    "category",
    "previousCalibrationDate",
    "nextCalibrationDate",
    "remarks",
    "comments",
    "attachment",
  ];

  fieldsToInclude.forEach((key) => {
    let value = values[key] !== undefined && values[key] !== null ? values[key] : "";
    if (dayjs.isDayjs(value)) value = value.format("DD/MM/YYYY");
    processData.push({ key, label: FIELD_LABELS[key] || key, value });
  });

  return processData;
};

const AddendumCalibrationChildCreate = () => {
  const { processId: urlProcessId } = useParams();
  const [activeTab, setActiveTab] = useState("management");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [form] = Form.useForm();
  const remarksValue = Form.useWatch("remarks", form);
  const location = useLocation();
  const navigate = useNavigate();

  const {
    rowData,
    shortDescription: parentShortDesc,
    processId: passedProcessId,
    parentId,
    rowId: parentRowId,
    childType,
    processName,
    siteName,
    instrumentType,
  } = location.state || {};
  const processId = passedProcessId || urlProcessId;
  // Equipment Name is shown (and saved) only when the parent's instrument type is Field Instrument.
  const isFieldInstrument = instrumentType === "Field Instrument";

  const [hodUsers, setHodUsers] = useState([]);
  const [qaReviewers, setQaReviewers] = useState([]);
  const [qaApprovers, setQaApprovers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [equipmentMap, setEquipmentMap] = useState({});
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [calibrationResultRows, setCalibrationResultRows] = useState([]);
  const [calibrationResultTest, setCalibrationResultTest] = useState([]);
  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [recordNumber, setRecordNumber] = useState("");
  const [dateOfInitiation, setDateOfInitiation] = useState("");

  // ✅ NEW
  const [formInitialValues, setFormInitialValues] = useState({});
  const [formReady, setFormReady] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false); // suppress during initial load
  const { showModal, setShowModal, confirmLeave, cancelLeave } =
    useUnsavedChanges(isDirty);

  // ✅ Safety net — re-apply values once the Form is mounted
  useEffect(() => {
    if (
      !isLoading &&
      formReady &&
      formInitialValues &&
      Object.keys(formInitialValues).length > 0
    ) {
      form.setFieldsValue(formInitialValues);
    }
  }, [isLoading, formReady, formInitialValues, form]);

  useEffect(() => {
    let isMounted = true;

    if (!rowData) {
      toast.error("No data provided for this addendum calibration item.");
      // ✅ Reset loading flags so we don't get stuck on Skeleton forever
      setIsLoading(false);
      setEquipmentLoading(false);
      setUsersLoading(false);
      navigate(-1);
      return;
    }

    const loadInitialData = async () => {
      setIsLoading(true);
      setEquipmentLoading(true);
      setUsersLoading(true);

      let profileName = "";
      let profileId = "";
      let profileDeptId = "";
      let profileDeptName = "";
      const now = dayjs().format("DD/MM/YYYY HH:mm:ss");
      let recNum = "";

      try {
        const [profileRes, recordNumRes, equipmentRes, usersRes] =
          await Promise.allSettled([
            getProfile(),
            processId ? getRecordNumber(processId) : Promise.resolve(null),
            getAllEquipmentData(),
            getCalibrationUser(),
          ]);

        if (!isMounted) return;

        // Profile
        if (profileRes.status === "fulfilled" && profileRes.value?.data?.data) {
          const profile = profileRes.value.data.data;
          profileName = profile?.name || "";
          profileId = profile?.id || "";
          profileDeptId = profile?.department?.id || "";
          profileDeptName = profile?.department?.name || "";
          setInitiator(profileName);
          setInitiatorId(profileId);
          setDepartmentId(profileDeptId);
          setInitiationDepartment(profileDeptName);
          setDateOfInitiation(now);
        } else if (profileRes.status === "rejected") {
          console.error("Failed to fetch profile:", profileRes.reason);
        }

        // Record number
        if (
          recordNumRes.status === "fulfilled" &&
          recordNumRes.value?.data?.data
        ) {
          recNum = recordNumRes.value.data.data.record_number || "";
          setRecordNumber(recNum);
        } else if (recordNumRes.status === "rejected") {
          console.error("Failed to fetch record number:", recordNumRes.reason);
        }

        // ✅ Equipment — guarded
        if (
          equipmentRes.status === "fulfilled" &&
          equipmentRes.value?.data?.data !== undefined
        ) {
          const data = extractArray(equipmentRes.value.data.data);
          const map = {};
          data.forEach((item) => {
            if (item?.id !== undefined && item?.id !== null) map[item.id] = item;
          });
          setEquipmentMap(map);
        } else if (equipmentRes.status === "rejected") {
          console.error("Failed to fetch equipment:", equipmentRes.reason);
        }

        // ✅ Users — guarded
        if (usersRes.status === "fulfilled" && usersRes.value?.data?.data) {
          const data = usersRes.value.data.data || {};
          setHodUsers(asArray(data?.hod));
          setQaReviewers(asArray(data?.qa_reviewer));
          setQaApprovers(asArray(data?.qa_approver));
        } else if (usersRes.status === "rejected") {
          console.error("Failed to fetch calibration users:", usersRes.reason);
        }
      } catch (error) {
        console.error("❌ Failed to load initial data (unexpected):", error);
      } finally {
        if (!isMounted) return;

        // ── Resolve Instrument Name (the name text, never the DB id) ──
        const resolvedInstrumentName =
          rowData?.instrumentName || rowData?.equipmentName || "";

        // ✅ Build values UNCONDITIONALLY — never skip on error
        const values = {
          // documentNumber: "SMLJ/ENG/SOP-GEN/005/F08-02",
          // documentType: "Formats",
          recordNumber: recNum || "",
          initiator: rowData?.initiator || profileName || "",
          dateOfInitiation: rowData?.dateOfInitiation || now,
          initiationDepartment:
            rowData?.initiationDepartment || profileDeptName || "",
          shortDescription: rowData?.shortDescription || parentShortDesc || "",

          equipmentName: isFieldInstrument ? rowData?.equipmentName || "" : "",
          instrumentName: resolvedInstrumentName,
          instrumentId: rowData?.instrumentId || rowData?.equipmentInstrumentId || "",

          location: rowData?.location || "",
          make: rowData?.make || "",
          model: rowData?.modelNo || rowData?.model || "",
          instrumentRange: rowData?.instrumentRange || rowData?.instrumentrange || "",
          leastCount: rowData?.leastCount || "",
          accuracy: rowData?.accuracy || "",
          calibrationTestPoints:
            rowData?.calibrationTestPoint || rowData?.calibrationTestPoints || "",
          operatingRange:
            rowData?.operatingRange || rowData?.operatingrange || "",
          envTemperature: rowData?.envTemperature || "",
          envHumidity: rowData?.envHumidity || "",
          category: toCategoryCode(rowData?.category),

          // Dates are filled later in the child panel from the Master Instruments grid.
          previousCalibrationDate: null,
          nextCalibrationDate: null,

          comments: "",
          attachment: asArray(rowData?.attachment),
        };

        setFormInitialValues(values);
        setCalibrationResultRows(asArray(rowData?.calibrationResultRows));
        setCalibrationResultTest(asArray(rowData?.calibrationResultTest));
        setFormReady(true);

        setIsLoading(false);
        setEquipmentLoading(false);
        setUsersLoading(false);
        // Only changes made by the user after loading mark the form dirty.
        window.requestAnimationFrame(() => {
          allowDirtyTrackingRef.current = true;
        });
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
    // ✅ Removed `location.state` — not referentially stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowData, processId, parentShortDesc, navigate]);

  const handleTabChange = (tabId) => {
    if (tabId !== "management") {
      toast.warning(
        "Please fill all mandatory fields and save the record before accessing other tabs."
      );
      return;
    }
    setActiveTab(tabId);
  };

  const handleSave = async () => {
    if (isSaving) return;
    const values = form.getFieldsValue();
    const missing = REQUIRED_FIELDS.filter((field) => {
      const val = values[field.name];
      if (typeof val === "string") return !val.trim();
      return val === undefined || val === null || val === "";
    });
    if (missing.length > 0) {
      const names = missing.map((f) => f.label).join(", ");
      toast.error(`Required fields missing: ${names}`);
      setActiveTab("management");
      return;
    }
    form.submit();
  };

  const buildFullProcessData = (values) => {
    const systemValues = {
      // documentNumber: values.documentNumber || "SMLJ/ENG/SOP-GEN/005/F08-02",
      // documentType: values.documentType || "Formats",
      recordNumber: values.recordNumber || recordNumber,
      initiator: values.initiator || initiator,
      dateOfInitiation: values.dateOfInitiation || dateOfInitiation,
      initiationDepartment: values.initiationDepartment || initiationDepartment,
    };
    return buildChildProcessData(values, systemValues, { includeEquipmentName: isFieldInstrument });
  };

  const handleSubmit = async (values) => {
    if (isSaving) return;
    try {
      setIsSaving(true);
      const processData = buildFullProcessData(values);

      const normalizedCalibrationRows = normalizeGridRows(calibrationResultRows);
      const normalizedTestRows = normalizeGridRows(calibrationResultTest);

      const gridData = [
        { name: "calibrationResults", rows: normalizedCalibrationRows },
        { name: "masterInstrumentsDetails", rows: normalizedTestRows },
      ];

      const initiationDate = values.dateOfInitiation || dateOfInitiation;
      const formattedInitiationDate = dayjs(
        initiationDate,
        "DD/MM/YYYY HH:mm:ss"
      ).format("DD/MM/YYYY HH:mm:ss");

      const payload = {
        process_id: Number(processId) || 4,
        stage_id: 18,
        is_child: true,
        parent_id: Number(parentId),
        ...(parentRowId != null ? { row_id: Number(parentRowId) } : {}),
        childType,
        department_id: Number(departmentId),
        initiator_id: Number(initiatorId),
        short_description: values.shortDescription || "",
        initiation_date: formattedInitiationDate,
        process_data: processData,
        gridData: gridData,
        checklistData: [],
      };

      const response = await addAddendumChild(payload);
      if (response?.data?.success || response?.data?.status === true) {
        setIsDirty(false);
        confirmLeave();
        toast.success("Addendum Calibration created successfully.");
        navigate("/user/calibration-management-dashboard");
      } else {
        toast.error(
          response?.data?.message ||
            "Failed to Create Addendum Calibration Management."
        );
      }
    } catch (error) {
      console.error("Addendum calibration creation failed:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to Create Addendum Calibration Management."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowModal(true);
      return;
    }
    navigate("/user/calibration-management-dashboard");
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    form.resetFields();
    navigate("/user/calibration-management-dashboard", { replace: true });
  };

  const handleSaveAndExit = () => {
    if (isSaving) return;
    setShowModal(false);
    handleSave(); // navigates to the dashboard on success
  };

  if (isLoading) {
    return (
      <div className="w-full space-y-6">
        <Skeleton variant="title" className="w-full" />
        <Skeleton variant="form" fields={6} />
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Activity size={20} />
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-[#263B35]">
              Create Addendum Calibration Management
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-8 border-l border-slate-200 pl-6">
          {/* <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8983]">
              Site
            </p>
            <p className="text-sm font-semibold text-[#344A43]">{siteName || "—"}</p>
          </div> */}
          <div className="h-9 w-px bg-slate-200" />
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8983]">
              Process
            </p>
            <p className="text-sm font-semibold text-[#344A43]">
              {processName || "Addendum Calibration Management"}
            </p>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <ProcessTabs
          tabs={TABS}
          activeTab={activeTab}
          onTabChange={handleTabChange}
        />
      </div>

      <Form
        form={form}
        initialValues={formInitialValues}
        preserve={true}
        layout="vertical"
        requiredMark={false}
        onFinish={handleSubmit}
        onValuesChange={() => {
          if (allowDirtyTrackingRef.current) setIsDirty(true);
        }}
        className="w-full [&_.ant-form-item-label>label]:!text-[12px] [&_.ant-form-item-label>label]:!font-semibold [&_.ant-form-item-label]:!pb-1.5 [&_.ant-form-item-explain-error]:!text-[11px]"
      >
        {activeTab === "management" && (
          <section>
            <SectionHeader title="SYSTEM INFORMATION" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              {SYSTEM_FIELDS.map((field) => (
                <Form.Item
                  key={field.key}
                  name={field.key}
                  label={field.label}
                  className="!mb-4"
                >
                  <FormDisabledInput />
                </Form.Item>
              ))}
              <Form.Item
                name="shortDescription"
                label={
                  <span className="inline-flex items-center">
                    Short Description
                    <RequiredAsterisk message="Short Description are required to proceed. Please enter your Short Description." />
                  </span>
                }
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={3} placeholder="Enter short description" />
              </Form.Item>
            </div>

            <div className="my-9 h-px w-full bg-slate-200" />
            <SectionHeader title="INSTRUMENT / EQUIPMENT DETAILS" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                name="previousCalibrationDate"
                label="Calibration Done Date"
                className="!mb-4"
              >
                <DatePicker
                  className="w-full"
                  format="DD/MM/YYYY"
                  placeholder="Select date"
                  disabled
                />
              </Form.Item>
              <Form.Item
                name="nextCalibrationDate"
                label="Calibration Next Due Date"
                className="!mb-4"
              >
                <DatePicker
                  className="w-full"
                  format="DD/MM/YYYY"
                  placeholder="Select date"
                  disabled
                />
              </Form.Item>

              {isFieldInstrument && (
                <Form.Item name="equipmentName" label="Equipment Name" className="!mb-4">
                  <FormInput placeholder="Equipment name" disabled />
                </Form.Item>
              )}
              <Form.Item name="instrumentName" label="Instrument Name" className="!mb-4">
                <FormInput placeholder="Instrument name" disabled />
              </Form.Item>
              <Form.Item name="instrumentId" label="ID No." className="!mb-4">
                <FormInput placeholder="e.g. EQ-001" disabled />
              </Form.Item>

              <Form.Item name="make" label="Make" className="!mb-4">
                <FormInput placeholder="e.g. Fluke" disabled />
              </Form.Item>
              <Form.Item
                name="instrumentRange"
                label="Instrument Range"
                className="!mb-4"
              >
                <SymbolicInput
                  placeholder="e.g. 0-1000 V"
                  defaultDiscipline="Range"
                  disabled
                />
              </Form.Item>

              <Form.Item name="model" label="Sr.No/ Model No." className="!mb-4">
                <FormInput placeholder="e.g. 87V" disabled />
              </Form.Item>
              <Form.Item
                name="operatingRange"
                label="Operating Range"
                className="!mb-4"
              >
                <SymbolicInput
                  placeholder="e.g. 0-500 V"
                  defaultDiscipline="Operating Range"
                  disabled
                />
              </Form.Item>

              <Form.Item name="leastCount" label="Least Count" className="!mb-4">
                <SymbolicInput
                  placeholder="e.g. 0.01"
                  defaultDiscipline="Least Count"
                  disabled
                />
              </Form.Item>
              <Form.Item name="accuracy" label="Accuracy" className="!mb-4">
                <SymbolicInput
                  placeholder="e.g. ±0.5%"
                  defaultDiscipline="Accuracy"
                  disabled
                />
              </Form.Item>

              <Form.Item
                name="calibrationTestPoints"
                label="Calibration test points"
                className="!mb-4"
              >
                <SymbolicInput
                  placeholder="e.g. 0, 50, 100"
                  defaultDiscipline="Test Points"
                  disabled
                />
              </Form.Item>
              <Form.Item name="location" label="Location" className="!mb-4">
                <FormInput placeholder="Lab A, Room 101" disabled />
              </Form.Item>

              <Form.Item
                name="envTemperature"
                label="Environmental Condition Temperature"
                className="!mb-4"
              >
                <SymbolicInput placeholder="e.g. 25" defaultDiscipline="Temperature" fixedUnit="°C" disabled />
              </Form.Item>
              <Form.Item
                name="envHumidity"
                label="Environmental Condition Relative Humidity"
                className="!mb-4"
              >
                <SymbolicInput
                  placeholder="e.g. 45% RH ± 5%"
                  defaultDiscipline="Relative Humidity"
                  fixedUnit="%RH"
                  disabled
                />
              </Form.Item>
              <Form.Item name="category" label="Category" className="!mb-4">
                <FormSelect
                  placeholder="Category"
                  options={CATEGORY_OPTIONS}
                  disabled
                />
              </Form.Item>
            </div>

            <div className="my-9 h-px w-full bg-slate-200" />
            <SectionHeader title="CALIBRATION RESULT" />
            <div className="mt-4">
              <UserDynamicGrid
                name="Calibration Results"
                description="Add parameter-wise calibration results"
                columns={CALIBRATED_BY_COLUMNS}
                value={calibrationResultRows}
                onChange={(rows) => {
                  setCalibrationResultRows(rows);
                  if (allowDirtyTrackingRef.current) setIsDirty(true);
                }}
                allowAdd={false}
                allowDelete={true}
                addButtonLabel="Add Parameter"
                minRows={0}
                rowKey="_rowId"
              />
            </div>
            <div className="mt-4">
              <MasterInstrumentsGrid
                name="Master Instruments Details"
                value={calibrationResultTest}
                onChange={(rows) => {
                  setCalibrationResultTest(rows);
                  if (allowDirtyTrackingRef.current) setIsDirty(true);
                }}
                allowAdd={false}
                allowDelete={true}
                addButtonLabel="Add Parameter"
                minRows={0}
              />
            </div>

            <div className="my-9 h-px w-full bg-slate-200" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              {/* REMARKS FIELD (PASS / FAIL) */}
              <Form.Item
                name="remarks"
                label="Result"
                className="!mb-4 md:col-span-2"
                extra={
                  remarksValue === "Pass" ? (
                    <span className="text-[12px] font-medium text-slate-600 mt-1 block">
                      Result: The Calibration Results found within of specified accuracy and calibration of instruments
                    </span>
                  ) : remarksValue === "Fail" ? (
                    <span className="text-[12px] font-medium text-slate-600 mt-1 block">
                      Result: The Calibration Results found out of specified accuracy and calibration of instruments
                    </span>
                  ) : null
                }
              >
                <FormSelect
                  placeholder="PASS/FAIL"
                  options={[
                    { value: "Pass", label: "PASS" },
                    { value: "Fail", label: "FAIL" },
                  ]}
                />
              </Form.Item>
              <Form.Item name="comments" label="Comments" className="!mb-4 md:col-span-2">
                <FormTextArea rows={4} placeholder="Additional remarks..." disabled />
              </Form.Item>
              <Form.Item
                name="attachment"
                label="Attachment"
                valuePropName="fileList"
                getValueFromEvent={(e) => (Array.isArray(e) ? e : e?.fileList)}
                className="!mb-4 md:col-span-2"
              >
                <FormAttachment disabled />
              </Form.Item>
            </div>
          </section>
        )}

        {activeTab === "implementor" && (
          <section>
            <SectionHeader title="HOD / DESIGNEE REVIEW" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                name="implementorComments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={5} placeholder="Enter review comments..." />
              </Form.Item>
              <Form.Item
                name="implementorAttachment"
                label="Attachment"
                valuePropName="fileList"
                getValueFromEvent={(e) => (Array.isArray(e) ? e : e?.fileList)}
                className="!mb-4 md:col-span-2"
              >
                <FormAttachment disabled />
              </Form.Item>
            </div>
          </section>
        )}

        {activeTab === "qa-review" && (
          <section>
            <SectionHeader title="QA APPROVAL REVIEW" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                name="qaReviewComments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea
                  rows={5}
                  placeholder="Enter QA approval review comments..."
                />
              </Form.Item>
              <Form.Item
                name="qaReviewAttachment"
                label="Attachment"
                valuePropName="fileList"
                getValueFromEvent={(e) => (Array.isArray(e) ? e : e?.fileList)}
                className="!mb-4 md:col-span-2"
              >
                <FormAttachment disabled />
              </Form.Item>
            </div>
          </section>
        )}
      </Form>

      <FloatingActionButtons
        onSave={handleSave}
        onCancel={handleCancel}
        isSaving={isSaving}
        saveLabel="Create"
        cancelLabel="Cancel"
      />
      <UnsavedChangesModal
        open={showModal}
        isSaving={isSaving}
        onStay={cancelLeave}
        onLeaveWithoutSaving={handleLeaveWithoutSaving}
        onSaveAndLeave={handleSaveAndExit}
      />
    </div>
  );
};

export default AddendumCalibrationChildCreate;