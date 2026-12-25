import React, { useEffect, useRef, useState } from "react";
import { Activity } from "lucide-react";
import { Form, DatePicker, Select } from "antd";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormInput from "../../../components/common/Form/FormInput";
import FormSelect from "../../../components/common/Form/FormSelect";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormDisabledInput from "../../../components/common/Form/FormDisabledInput";
import FormAttachment from "../../../components/common/Attachment/FormAttachment";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";
import "../../../components/common/ProcesStageTabs/Scrollerbar.css";
import ChecklistInput from "../../../components/common/ChecklistInput/ChecklistInput";

import { getProfile } from "../../../services/authApi";
import { getAllEquipmentData } from "../../../services/usersApi/calibrationApi";
import {
  addUnPreventiveMaintence,
  getUnEquipmentMasterChecklist,
} from "../../../services/usersApi/preventive";
import { getRecordNumber } from "../../../services/usersApi/workflowCommonApi";
import { formatDateTime } from "../../../utils/date";
import { addMultipleAttachments } from "../../../components/common/Attachment/attachmentApi";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";

dayjs.extend(customParseFormat);

// 👇 UPDATED: User Department removed, Checklist tab added after General
const TABS = [
  { id: "general", label: "General Information" },
  { id: "checklist", label: "Checklist" },
  { id: "engineer-review", label: "Reviewed By (Engineering Department)" },
  { id: "qa-approval", label: "QA Approval" },
];

const REQUIRED_FIELDS = [
  { name: "shortDescription", label: "Short Description" },
];

const QA_REMARK_OPTIONS = [
  { value: "Verification Required", label: "Verification Required" },
  { value: "Validation Required", label: "Validation Required" },
  { value: "Qualification Required", label: "Qualification Required" },
  { value: "Not Required", label: "Not Required" },
  { value: "If Any", label: "If Any" },
];

const SELECTION_TYPES = [
  "single_select",
  "multi_select",
  "single_select_checkbox",
  "multi_select_checkbox",
];

/** Safe array coercion helper. */
const asArray = (value) => (Array.isArray(value) ? value : []);

/** Extract an array from a variety of API wrapper shapes. */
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

/* 👇 Normalization to send the exact frequency string to the checklist API */
const getNormalizedFrequency = (value) => {
  if (!value) return "";
  const v = String(value).toLowerCase().trim();
  if (v === "m" || v === "monthly") return "monthly";
  if (v === "q" || v === "quarterly") return "quarterly";
  if (v === "h" || v === "half-yearly" || v === "half yearly") return "half-yearly";
  if (v === "y" || v === "yearly") return "yearly";
  if (v === "two-yearly" || v === "two yearly") return "two-yearly";
  if (v === "five-yearly" || v === "five yearly") return "five-yearly";
  return v;
};

/* 👇 Convert ChecklistInput answers into the API payload shape */
const buildChecklistPayload = (structure, answers) => {
  if (!structure) {
    return {
      checklist_name: "",
      include_serial_number: false,
      questions: [],
      notes: { heading: "", include_serial_number: true, items: [] },
    };
  }

  const {
    checklist_name = "",
    include_serial_number = false,
    question_columns = [],
    data_columns = [],
    questions = [],
    notes = null,
  } = structure;

  const getCell = (question, columnId) =>
    question.data_cells?.[columnId] ??
    question.data_cells?.[String(columnId)] ??
    null;

  const getColumnName = (columnId) => {
    const col = data_columns.find(
      (c) => c.id === columnId || String(c.id) === String(columnId)
    );
    return col?.column_header || "";
  };

  const resolveOptionValue = (question, columnId, rawValue) => {
    const cell = getCell(question, columnId);
    const options = cell?.options || [];
    const toLabel = (id) => {
      const opt = options.find((o) => o.id === id);
      return opt ? opt.value : id;
    };
    if (Array.isArray(rawValue)) return rawValue.map(toLabel);
    return toLabel(rawValue);
  };

  return {
    checklist_name,
    include_serial_number,
    questions: questions.map((question) => {
      const questionObj = {};
      question_columns.forEach((col) => {
        const v =
          question.values?.[col.id] ?? question.values?.[String(col.id)];
        if (v !== undefined && v !== null && v !== "") {
          questionObj[col.id] = v;
        }
      });

      const qAnswers = answers?.[question.id] || {};

      const values = Object.entries(qAnswers)
        .filter(([, v]) => {
          if (v === undefined || v === null || v === "") return false;
          if (Array.isArray(v) && v.length === 0) return false;
          return true;
        })
        .map(([columnId, rawValue]) => {
          const cell = getCell(question, columnId);
          const fieldType = cell?.field_type;
          const value = SELECTION_TYPES.includes(fieldType)
            ? resolveOptionValue(question, columnId, rawValue)
            : rawValue;

          return {
            column_id: Number(columnId),
            column_name: getColumnName(columnId),
            value,
          };
        });

      return {
        question_id: question.id,
        question: questionObj,
        values,
      };
    }),

    notes: {
      heading: notes?.heading?.trim() || "",
      include_serial_number: notes?.include_serial_number !== false,
      items: (notes?.items || [])
        .filter((it) => (it?.value || "").trim())
        .map((it, idx) => ({
          id: idx + 1,
          value: it.value.trim(),
        })),
    },
  };
};

const UnPreventiveMaintenanceCreate = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams();

  const state = location.state || {};
  const {
    rowData = {},
    shortDescription: parentShortDescription = "",
    processId: stateProcessId,
    parentId: stateParentId,
    preventiveFrequency: passedFrequency = "",
    preventiveFrequencyCode: passedFrequencyCode = "",
    childType,
    parentDepartmentName = "",
    rowId: passedRowId = null,
    eligibleMonths: passedEligibleMonths = "",
    // equipmentDbId from the planner's saved grid_data (sent as equipment_id)
    equipmentDbId: passedEquipmentDbId = "",
  } = state;

  

  const routeProcessId = params.processId || stateProcessId || null;
  const routeParentId =
    params.parentId || params.recordId || stateParentId || null;

  const [form] = Form.useForm();
  const [activeTab, setActiveTab] = useState("general");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [recordNumber, setRecordNumber] = useState("");
  const [dateOfInitiation] = useState(() => formatDateTime(new Date()));

  // ✅ NEW: track initial values + form readiness
  const [formInitialValues, setFormInitialValues] = useState({});
  const [formReady, setFormReady] = useState(false);

  // 👇 NEW: checklist state
  const [checklistData, setChecklistData] = useState(null);
  const [checklistAnswers, setChecklistAnswers] = useState({});
  const [checklistLoading, setChecklistLoading] = useState(false);

  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false);

  const { showModal, setShowModal, confirmLeave, cancelLeave } =
    useUnsavedChanges(isDirty);

  // Prefill sources from the parent row
  const rowEquipmentName = rowData?.equipmentInstrumentName || "";
  const rowEquipmentDbId = passedEquipmentDbId || rowData?.equipmentDbId || "";
  const rowEquipmentCode = rowData?.equipmentInstrumentId || "";
  const rowBlock = rowData?.block || "";
  const rowDepartment = rowData?.department || "";
  const rowLocation = rowData?.location || "";
  const rowPrevDate = rowData?.previousPreventiveDate || "";
  const rowNextDate = rowData?.nextPreventiveDate || "";
  const rowRemark = rowData?.remark || "";

  // ✅ Safety net — re-apply values AFTER the Form actually mounts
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

  // 👇 NEW: Fetch checklist master when the Checklist tab is opened
  useEffect(() => {
    if (activeTab !== "checklist") return;

    if (!rowEquipmentDbId || !passedFrequency) {
      setChecklistData(null);
      return;
    }

    let cancelled = false;

    const fetchChecklist = async () => {
      try {
        setChecklistLoading(true);
        const normalized = getNormalizedFrequency(passedFrequency);
        const response = await getUnEquipmentMasterChecklist(
          rowEquipmentDbId,
          normalized
        );
        if (cancelled) return;
        setChecklistData(response?.data?.data || null);
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to fetch checklist:", error);
        toast.error(
          error?.response?.data?.message || "Failed to load checklist."
        );
        setChecklistData(null);
      } finally {
        if (!cancelled) setChecklistLoading(false);
      }
    };

    fetchChecklist();
    return () => {
      cancelled = true;
    };
  }, [activeTab, rowEquipmentDbId, passedFrequency]);

  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      setIsLoading(true);
      setEquipmentLoading(true);
      allowDirtyTrackingRef.current = false;

      try {
        const [profileRes, recordNumRes, equipmentRes] =
          await Promise.allSettled([
            getProfile(),
            routeProcessId
              ? getRecordNumber(routeProcessId)
              : Promise.resolve(null),
            getAllEquipmentData(),
          ]);

        if (!isMounted) return;

        let userName = "";
        let departmentName = "";
        let generatedRecordNumber = "";

        if (profileRes.status === "fulfilled" && profileRes.value?.data?.data) {
          const profile = profileRes.value.data.data;
          userName = profile?.name || "";
          setInitiator(userName);
          setInitiatorId(profile?.id || "");
          setDepartmentId(profile?.department?.id || "");
          departmentName = profile?.department?.name || "";
          setInitiationDepartment(departmentName);
        } else if (profileRes.status === "rejected") {
          console.error("Failed to fetch profile:", profileRes.reason);
        }

        if (
          recordNumRes.status === "fulfilled" &&
          recordNumRes.value?.data?.data
        ) {
          generatedRecordNumber =
            recordNumRes.value.data.data.record_number || "";
          setRecordNumber(generatedRecordNumber);
        } else if (recordNumRes.status === "rejected") {
          console.error("Failed to fetch record number:", recordNumRes.reason);
        }

        // ✅ Equipment — guarded extraction
        let equipmentData = [];
        const map = {};
        let options = [];

        if (
          equipmentRes.status === "fulfilled" &&
          equipmentRes.value?.data?.data !== undefined
        ) {
          equipmentData = extractArray(equipmentRes.value.data.data);

          options = equipmentData.map((item) => ({
            value: item.equipment_name || item.instrument_name,
            label: item.equipment_name || item.instrument_name,
          }));

          equipmentData.forEach((item) => {
            if (item.equipment_name) map[item.equipment_name] = item;
            if (item.instrument_name) map[item.instrument_name] = item;
          });
        } else if (equipmentRes.status === "rejected") {
          console.error("Failed to fetch equipment:", equipmentRes.reason);
        }

        // Prefer the name passed from the grid; fall back to DB ID lookup
        let equipmentValue = rowEquipmentName || "";

        if (!equipmentValue && rowEquipmentDbId) {
          const found = equipmentData.find(
            (item) => String(item.id) === String(rowEquipmentDbId)
          );
          if (found)
            equipmentValue = found.equipment_name || found.instrument_name;
        }

        // Make sure the prefilled name exists in options so the disabled
        // Select can render it
        if (
          equipmentValue &&
          !options.some((opt) => opt.value === equipmentValue)
        ) {
          options.push({ value: equipmentValue, label: equipmentValue });
        }

        setEquipmentOptions(options);
        setEquipmentMap(map);

        // ✅ Build values ONCE, then hand to state + form
        const values = {
          recordNumber: generatedRecordNumber,
          initiator: userName,
          dateOfInitiation,
          initiationDepartment: departmentName,
          shortDescription: parentShortDescription || "",
          equipmentInstrumentName: equipmentValue || undefined,
          equipmentInstrumentId:
            rowEquipmentCode ||
            map[equipmentValue]?.instrument_id_no ||
            "",
          block: rowBlock || parentDepartmentName,
          department: rowDepartment || parentDepartmentName,
          location: rowLocation,
          previousPreventiveDate: rowPrevDate ? dayjs(rowPrevDate) : null,
          nextPreventiveDate: rowNextDate ? dayjs(rowNextDate) : null,
          remark: rowRemark,
          attachment: [],
          engineerReviewComments: "",
          engineerReviewAttachment: [],
          qaRemark: "",
          qaApprovalComments: "",
          qaApprovalAttachment: [],
          preventiveFrequency: passedFrequency || "",
        };

        setFormInitialValues(values);
        form.setFieldsValue(values);
        setFormReady(true);
      } catch (error) {
        console.error("Error loading initial data:", error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
          setEquipmentLoading(false);
          allowDirtyTrackingRef.current = true;
        }
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeProcessId, form, dateOfInitiation, passedFrequency]);

  const systemFields = [
    { name: "recordNumber", label: "Record Number" },
    { name: "initiator", label: "Initiator" },
    { name: "dateOfInitiation", label: "Date of Initiation" },
    { name: "initiationDepartment", label: "Initiation Department" },
  ];

  const buildProcessData = (values) => [
    ...systemFields.map((field) => ({
      key: field.name,
      label: field.label,
      value: values?.[field.name] || "",
    })),
    {
      key: "equipmentDbId",
      label: "Equipment DB ID",
      value: rowEquipmentDbId || "",
    },
    {
      key: "short_description",
      label: "Short Description",
      value: values?.shortDescription || "",
    },
    {
      key: "equipmentInstrumentName",
      label: "Equipment Name",
      value: values?.equipmentInstrumentName || "",
    },
    {
      key: "equipmentInstrumentId",
      label: "Equipment ID",
      value: values?.equipmentInstrumentId || "",
    },
    { key: "block", label: "Block", value: values?.block || "" },
    { key: "department", label: "Department", value: values?.department || "" },
    { key: "location", label: "Location", value: values?.location || "" },
    { key: "remark", label: "Remark", value: values?.remark || "" },
    {
      key: "attachment",
      label: "Attachment",
      value: values?.attachment || [],
    },
    {
      key: "engineer_review_comments",
      label: "Reviewed By (Engineering Department) Comments",
      value: values?.engineerReviewComments || "",
    },
    {
      key: "engineer_review_attachment",
      label: "Reviewed By (Engineering Department) Attachment",
      value: values?.engineerReviewAttachment || [],
    },
    {
      key: "qa_approval_remark",
      label: "QA Approval Remark",
      value: values?.qaRemark || "",
    },
    {
      key: "qa_approval_comments",
      label: "QA Approval Comments",
      value: values?.qaApprovalComments || "",
    },
    {
      key: "qa_approval_attachment",
      label: "QA Approval Attachment",
      value: values?.qaApprovalAttachment || [],
    },
    {
      key: "preventive_frequency",
      label: "Preventive Frequency",
      value: values?.preventiveFrequency || "",
    },
  ];

  const validateCalibrationForm = (formInstance) => {
    const values = formInstance.getFieldsValue();
    return REQUIRED_FIELDS.filter((field) => {
      const value = values?.[field.name];
      if (typeof value === "string") return !value.trim();
      return value === undefined || value === null || value === "";
    });
  };

  // 👇 UPDATED: allow navigating away from General once required fields are filled
  const handleTabChange = (tabId) => {
    if (tabId === "general") {
      setActiveTab(tabId);
      return;
    }
    const missingFields = validateCalibrationForm(form);
    if (missingFields.length > 0) {
      toast.warning(
        "Please complete all mandatory fields in General Information before accessing other tabs."
      );
      return;
    }
    setActiveTab(tabId);
  };

  const handleSave = async () => {
    if (isSaving) return;
    const missingFields = validateCalibrationForm(form);
    if (missingFields.length > 0) {
      const names = missingFields.map((f) => f.label).join(", ");
      toast.error(`Required fields missing: ${names}`);
      form.setFields(
        missingFields.map((f) => ({
          name: f.name,
          errors: [`${f.label} is required`],
        }))
      );
      setActiveTab("general");
      return;
    }
    form.submit();
  };

  const handleSubmit = async (values) => {
    if (isSaving) return false;
    try {
      setIsSaving(true);

      const processData = buildProcessData(values);
      // 👇 NEW: include checklist in the payload
      const checklistPayload = buildChecklistPayload(
        checklistData,
        checklistAnswers
      );

      const payload = {
        process_id: Number(routeProcessId),
        stage_id: 62,
        childType,
        department_id: Number(departmentId),
        initiator_id: Number(initiatorId),
        initiator_name: initiator,
        short_description: values?.shortDescription || "",
        initiation_date: dateOfInitiation,
        parent_id: Number(routeParentId),
        is_child: 1,
        process_data: processData,
        gridData: [],
        checklistData: checklistPayload,
        equipment_id: rowEquipmentDbId ? Number(rowEquipmentDbId) : null,
        frequency: passedFrequency || "",
        // From the planner row's eligible_months, as a string (e.g. "dec")
        eligible_months: passedEligibleMonths || "",
        // row_id of the planner row this child was created from
        row_id:
          (passedRowId ?? rowData?.row_id) != null
            ? Number(passedRowId ?? rowData?.row_id)
            : null,
      };

      const response = await addUnPreventiveMaintence(payload);

      if (response?.data?.success || response?.data?.status === true) {
        setIsDirty(false);
        toast.success("Preventive Maintenance created successfully.");
        form.resetFields();
        navigate("/user/preventive-maintenance-dashboard");
        return true;
      }

      toast.error(
        response?.data?.message || "Failed to create Preventive Maintenance."
      );
      return false;
    } catch (error) {
      console.error("Preventive Maintenance submission failed:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to create Preventive Maintenance. Please try again."
      );
      return false;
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
    form.resetFields();
    navigate(-1);
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    form.resetFields();
    navigate("/user/preventive-maintenance-dashboard", { replace: true });
  };

  const handleSaveAndExit = async () => {
    if (isSaving) return;
    setShowModal(false);

    const missingFields = validateCalibrationForm(form);
    if (missingFields.length > 0) {
      const names = missingFields.map((f) => f.label).join(", ");
      toast.error(`Required fields missing: ${names}`);
      form.setFields(
        missingFields.map((f) => ({
          name: f.name,
          errors: [`${f.label} is required`],
        }))
      );
      setActiveTab("general");
      return;
    }

    try {
      const values = await form.validateFields();
      const ok = await handleSubmit(values);
      if (ok === true) {
        confirmLeave();
        navigate("/user/preventive-maintenance-dashboard", { replace: true });
      }
    } catch (err) {
      const firstError = err?.errorFields?.[0]?.errors?.[0];
      if (firstError) toast.error(firstError);
    }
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
              Create Preventive Maintenance
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-8 border-l border-slate-200 pl-6">
          <div className="h-9 w-px bg-slate-200" />
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8983]">
              Process
            </p>
            <p className="text-sm font-semibold text-[#344A43]">
              Preventive Maintenance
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
        className="w-full [&_.ant-form-item-label>label]:!text-[12px] [&_.ant-form-item-label>label]:!font-semibold [&_.ant-form-item-label]:!pb-1.5 [&_.ant-form-item-explain-error]:!text-[11px]"
        onValuesChange={() => {
          if (allowDirtyTrackingRef.current) setIsDirty(true);
        }}
      >
        {activeTab === "general" && (
          <section>
            <SectionHeader title="GENERAL INFORMATION" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              {systemFields.map((field) => (
                <Form.Item
                  key={field.name}
                  name={field.name}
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
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: "Please enter Short Description",
                  },
                ]}
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={3} placeholder="Enter short description" />
              </Form.Item>
            </div>

            <div className="my-9 h-px w-full bg-slate-200" />
            <SectionHeader title="EQUIPMENT DETAILS" />

            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                name="equipmentInstrumentName"
                label="Equipment Name"
                className="!mb-4"
              >
                <FormSelect
                  placeholder={equipmentLoading ? "Loading..." : "Equipment name"}
                  options={equipmentOptions}
                  disabled
                />
              </Form.Item>

              <Form.Item
                name="equipmentInstrumentId"
                label="Equipment ID"
                className="!mb-4"
              >
                <FormInput placeholder="Equipment ID" disabled />
              </Form.Item>

              <Form.Item name="block" label="Block" className="!mb-4">
                <FormInput placeholder="Block" disabled />
              </Form.Item>

              <Form.Item name="department" label="Department" className="!mb-4">
                <FormInput placeholder="Department" disabled />
              </Form.Item>

              <Form.Item name="location" label="Location" className="!mb-4">
                <FormInput placeholder="Location" disabled />
              </Form.Item>

              <Form.Item
                name="preventiveFrequency"
                label="Preventive Frequency"
                className="!mb-4"
              >
                <FormSelect
                  placeholder="—"
                  options={[
                    { value: "monthly", label: "Monthly" },
                    { value: "quarterly", label: "Quarterly" },
                    { value: "half-yearly", label: "Half Yearly" },
                    { value: "yearly", label: "Yearly" },
                    { value: "two-yearly", label: "Two Yearly" },
                    { value: "five-yearly", label: "Five Yearly" },
                  ]}
                  disabled
                />
              </Form.Item>
            </div>

            <Form.Item name="remark" label="Remark" className="!mb-4 md:col-span-2">
              <FormTextArea rows={4} placeholder="Enter remark..." disabled />
            </Form.Item>

            <Form.Item
              name="attachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment disabled />
            </Form.Item>
          </section>
        )}

        {/* 👇 NEW: Checklist tab */}
        {activeTab === "checklist" && (
          <section>
            <SectionHeader title="CHECKLIST" />
            <div className="mt-5">
              {checklistLoading ? (
                <Skeleton variant="form" fields={5} />
              ) : !checklistData ? (
                <div className="rounded-lg border border-[#DCE3EA] bg-white p-5 text-center text-sm text-slate-500">
                  {!rowEquipmentDbId
                    ? "No equipment associated with this record."
                    : !passedFrequency
                    ? "No frequency was found on this record."
                    : "No checklist found for this equipment and frequency."}
                </div>
              ) : (
                <ChecklistInput
                  data={checklistData}
                  value={checklistAnswers}
                  onChange={(answers) => {
                    setChecklistAnswers(answers);
                    if (allowDirtyTrackingRef.current) setIsDirty(true);
                  }}
                />
              )}
            </div>
          </section>
        )}

        {activeTab === "engineer-review" && (
          <section>
            <SectionHeader title="Reviewed By (Engineering Department)" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                name="engineerReviewComments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={5} placeholder="Enter comments..." />
              </Form.Item>

              <Form.Item
                name="engineerReviewAttachment"
                label="Attachment"
                valuePropName="value"
                className="!mb-4 md:col-span-2"
              >
                <FormAttachment disabled />
              </Form.Item>
            </div>
          </section>
        )}

        {activeTab === "qa-approval" && (
          <section>
            <SectionHeader title="QA APPROVAL" />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                name="qaRemark"
                label={
                  <span className="inline-flex items-center">
                    Remark
                    <RequiredAsterisk message="Please select a remark to proceed." />
                  </span>
                }
                className="!mb-4 md:col-span-2"
              >
                <Select
                  placeholder="Select remark"
                  options={QA_REMARK_OPTIONS}
                  allowClear
                />
              </Form.Item>

              <Form.Item
                name="qaApprovalComments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={5} placeholder="Enter comments..." />
              </Form.Item>

              <Form.Item
                name="qaApprovalAttachment"
                label="Attachment"
                valuePropName="value"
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
        saveLabel="Save"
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

export default UnPreventiveMaintenanceCreate;