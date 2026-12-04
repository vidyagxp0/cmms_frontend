import React, { useCallback, useEffect, useState, useRef, useMemo } from "react";
import { Form, DatePicker, Select } from "antd";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { toast } from "sonner";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import ProcessStage from "../../../components/common/ProcesStageTabs/ProcessStage";
import ProcessActivities from "../../../components/common/ProcesStageTabs/ProcessActivities";
import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormInput from "../../../components/common/Form/FormInput";
import FormSelect from "../../../components/common/Form/FormSelect";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormDisabledInput from "../../../components/common/Form/FormDisabledInput";
import FormAttachment from "../../../components/common/Attachment/FormAttachment";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";
import "../../../components/common/ProcesStageTabs/Scrollerbar.css";
import "../../../components/ui/disabledFields.css";

import { getProfile } from "../../../services/authApi";
import { getAllEquipmentData } from "../../../services/usersApi/calibrationApi";
import {
  executePreventiveMaintenceActivity,
  getEquipmentMasterChecklist,
  getPreventiveMaintenceDetail,
  updatePreventiveMaintence,
} from "../../../services/usersApi/preventive";
import {
  addMultipleAttachments,
  addSingleAttachment,
} from "../../../components/common/Attachment/attachmentApi";
import {
  getAllActivites,
  getAllActivityLogs,
  getAllPermissions,
  getAllStages,
  getAllDepartments,
} from "../../../services/usersApi/workflowCommonApi";
import ChecklistInput from "../../../components/common/ChecklistInput/ChecklistInput";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";

dayjs.extend(customParseFormat);

const TABS = [
  { id: "general", label: "General Information", stageId: 37 },
  { id: "user-dept-review", label: "Reviewed By (User Department)", stageId: 38 },
  { id: "checklist", label: "Checklist", stageId: 39 },
  { id: "engineer-review", label: "Reviewed By (Engineering Department)", stageId: 40 },
  { id: "user-dept-review-second", label: "Reviewed By (User Department)", stageId: 41 },
  { id: "qa-approval", label: "QA Approval", stageId: 42 },
  { id: "activity", label: "Activity Log", stageId: 43 },
];

const PM_STAGE_ORDER = [37, 38, 39, 40, 41, 42,43];

const REQUIRED_FIELDS = [
  { name: "shortDescription", label: "Short Description" },
];

const SELECTION_TYPES = [
  "single_select",
  "multi_select",
  "single_select_checkbox",
  "multi_select_checkbox",
];

const QA_REMARK_OPTIONS = [
  { value: "Verification Required", label: "Verification Required" },
  { value: "Validation Required", label: "Validation Required" },
  { value: "Qualification Required", label: "Qualification Required" },
  { value: "Not Required", label: "Not Required" },
  { value: "If Any Other", label: "If Any Other" },
];

/* 👇 Normalization to send the exact string to the API */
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

const getProcessValue = (processData = [], key) => {
  if (Array.isArray(processData)) {
    const field = processData.find((item) => item?.key === key);
    return field?.value ?? "";
  }
  if (processData && typeof processData === "object") {
    if (processData[key] !== undefined) return processData[key] ?? "";
    const field = Object.values(processData).find((item) => item?.key === key);
    return field?.value ?? "";
  }
  return "";
};

const buildProcessData = (values, systemFields) => [
  ...systemFields.map((field) => ({
    key: field.name,
    label: field.label,
    value: values?.[field.name] || "",
  })),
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
    label: "Equipment Code",
    value: values?.equipmentInstrumentId || "",
  },
  { key: "block", label: "Block", value: values?.block || "" },
  { key: "department", label: "Department", value: values?.department || "" },
  { key: "location", label: "Location", value: values?.location || "" },
  {
    key: "previousPreventiveDate",
    label: "Previous Preventive Date",
    value: values?.previousPreventiveDate
      ? dayjs(values.previousPreventiveDate).format("DD/MM/YYYY")
      : "",
  },
  {
    key: "nextPreventiveDate",
    label: "Next Preventive Date",
    value: values?.nextPreventiveDate
      ? dayjs(values.nextPreventiveDate).format("DD/MM/YYYY")
      : "",
  },
  {
    key: "preventive_frequency",
    label: "Preventive Frequency",
    value: values?.preventiveFrequency || "",
  },
  { key: "remark", label: "Remark", value: values?.remark || "" },
  { key: "attachment", label: "Attachment", value: [] },
  // First User Department review
  {
    key: "user_dept_selected_department",
    label: "Select User Department",
    value: values?.userDeptSelectedDeptId
      ? Number(values.userDeptSelectedDeptId)
      : null,
  },
  {
    key: "user_dept_review_comments",
    label: "Review By User Department Comments",
    value: values?.userDeptReviewComments || "",
  },
  {
    key: "user_dept_review_attachment",
    label: "Review By User Department Attachment",
    value: [],
  },
  // 👇 NEW second User Department review (unique keys)
  {
    key: "user_dept_second_selected_department",
    label: "Select User Department (Second Review)",
    value: values?.userDeptSecondSelectedDeptId
      ? Number(values.userDeptSecondSelectedDeptId)
      : null,
  },
  {
    key: "user_dept_second_review_comments",
    label: "Review By User Department Comments (Second Review)",
    value: values?.userDeptSecondReviewComments || "",
  },
  {
    key: "user_dept_second_review_attachment",
    label: "Review By User Department Attachment (Second Review)",
    value: [],
  },
  // Engineer review
  {
    key: "engineer_review_comments",
    label: "Review By Engineer Dept Comments",
    value: values?.engineerReviewComments || "",
  },
  {
    key: "engineer_review_attachment",
    label: "Review By Engineer Dept Attachment",
    value: [],
  },
  // QA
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
  { key: "qa_approval_attachment", label: "QA Approval Attachment", value: [] },
];

const validatePreventiveMaintenceForm = (form, storedRequired) => {
  const values = form.getFieldsValue();
  return REQUIRED_FIELDS.filter((field) => {
    let value = values?.[field.name];
    if (value === undefined || value === null || value === "")
      value = storedRequired[field.name];
    if (typeof value === "string") return !value.trim();
    return value === undefined || value === null || value === "";
  });
};

const getEmptyChecklistFields = (structure, answers) => {
  if (!structure?.questions?.length) return [];

  const missing = [];

  structure.questions.forEach((question) => {
    const cells = question.data_cells || {};

    Object.keys(cells).forEach((colId) => {
      const cell = cells[colId];
      if (cell?.required !== true) return;

      const val = answers?.[question.id]?.[colId];

      const isEmpty =
        val === undefined ||
        val === null ||
        val === "" ||
        val === false ||
        (Array.isArray(val) && val.length === 0) ||
        (typeof val === "object" &&
          !Array.isArray(val) &&
          val.checked !== true);

      if (!isEmpty) return;

      const col = (structure.data_columns || []).find(
        (c) => String(c.id) === String(colId)
      );

      const questionText =
        Object.values(question.values || {})
          .filter(Boolean)
          .join(" ") || `Question ${question.id}`;

      missing.push({
        columnName: col?.column_header || `Column ${colId}`,
        questionText,
      });
    });
  });

  return missing;
};

const hydrateChecklistAnswers = (savedChecklist, masterChecklist) => {
  if (!savedChecklist?.questions?.length) return {};

  const getMasterCell = (questionId, columnId) => {
    const q = masterChecklist?.questions?.find(
      (mq) => mq.id === questionId || String(mq.id) === String(questionId)
    );
    if (!q) return null;
    return (
      q.data_cells?.[columnId] ?? q.data_cells?.[String(columnId)] ?? null
    );
  };

  const resolveLabelToId = (cell, labelOrLabels) => {
    const options = cell?.options || [];
    const toId = (label) => {
      const opt = options.find((o) => o.value === label);
      return opt ? opt.id : label;
    };
    if (Array.isArray(labelOrLabels)) return labelOrLabels.map(toId);
    return toId(labelOrLabels);
  };

  const out = {};

  savedChecklist.questions.forEach((savedQ) => {
    const qId = savedQ.question_id;
    out[qId] = {};

    (savedQ.values || []).forEach(({ column_id, value }) => {
      const cell = getMasterCell(qId, column_id);
      const fieldType = cell?.field_type;

      if (SELECTION_TYPES.includes(fieldType)) {
        out[qId][column_id] = resolveLabelToId(cell, value);
      } else {
        out[qId][column_id] = value;
      }
    });
  });

  return out;
};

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

const PreventiveMaintenancePanel = () => {
  const [activeTab, setActiveTab] = useState("general");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [workflowLoading, setWorkflowLoading] = useState(true);
  const [workflowStages, setWorkflowStages] = useState([]);
  const [processId, setProcessId] = useState(4);
  const [activeStageId, setActiveStageId] = useState(null);
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLogsLoading, setActivityLogsLoading] = useState(false);
  const [canPerformActivity, setCanPerformActivity] = useState(false);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  const equipmentMapRef = useRef(equipmentMap);
  const [equipmentLoading, setEquipmentLoading] = useState(false);

  // 👇 Extract exact ID and Frequency from root payload
  const [apiEquipmentId, setApiEquipmentId] = useState("");
  const [apiFrequency, setApiFrequency] = useState("");

  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [loginUserId, setLoginUserId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [dateOfInitiation, setDateOfInitiation] = useState("");
  const [siteLocationCode, setSiteLocationCode] = useState("");
  const [processName, setProcessName] = useState("");
  const [userRoles, setUserRoles] = useState([]);

  // Departments
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);

  const [checklistData, setChecklistData] = useState(null);
  const [checklistAnswers, setChecklistAnswers] = useState({});
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [savedChecklistRaw, setSavedChecklistRaw] = useState(null);

  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false);

  const { showModal, setShowModal, confirmLeave, cancelLeave } =
    useUnsavedChanges(isDirty);


  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { recordId } = useParams();
  const location = useLocation();
  const isFetchingRef = useRef(false);
  const requiredValuesRef = useRef({ shortDescription: "" });

  const qaRemarkWatch = Form.useWatch("qaRemark", form);
  const showQaComments = qaRemarkWatch === "If Any Other";

  const orderedWorkflowStages = useMemo(() => {
    const orderMap = new Map(
      PM_STAGE_ORDER.map((id, index) => [id, index])
    );
    return [...workflowStages].sort((a, b) => {
      const orderA =
        orderMap.get(Number(a.id)) ??
        Number.MAX_SAFE_INTEGER;
      const orderB =
        orderMap.get(Number(b.id)) ??
        Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });
  }, [workflowStages]);

  useEffect(() => {
    equipmentMapRef.current = equipmentMap;
  }, [equipmentMap]);

  const isStageEditable = (stageId) =>
    Number(activeStageId) === Number(stageId) &&
    canPerformActivity === true &&
    permissionsLoading === false;

  const isGeneralEditable = isStageEditable(37);
  const isUserDeptReviewEditable = isStageEditable(38);
  const isChecklistEditable = isStageEditable(39);
  const isEngineerReviewEditable = isStageEditable(40);
  const isUserDeptReviewSecondEditable = isStageEditable(41);
  const isQaApprovalEditable = isStageEditable(42);
  // Second user-dept review shares stage 14 with the first (per original config).
  // Update to a dedicated stage id if your workflow uses a separate stage.

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await getProfile();
        const profile = response?.data?.data;
        if (!profile) return;
        setLoginUserId(profile?.id || "");
        setUserRoles(Array.isArray(profile?.roles) ? profile.roles : []);
      } catch (error) {
        console.error("Failed to fetch profile:", error);
      }
    };
    fetchProfile();
  }, []);

  // 👇 NEW: Fetch departments for Select User Department
  useEffect(() => {
    const fetchDepartments = async () => {
      setDepartmentsLoading(true);
      try {
        const response = await getAllDepartments();
        const data = response?.data?.data ?? [];
        setDepartments(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch departments:", error);
        toast.error("Could not load departments.");
      } finally {
        setDepartmentsLoading(false);
      }
    };
    fetchDepartments();
  }, []);

  useEffect(() => {
    const fetchEquipment = async () => {
      try {
        setEquipmentLoading(true);
        const response = await getAllEquipmentData();
        const data = response?.data?.data || [];
        setEquipmentOptions(
          data.map((item) => ({
            value: item.instrument_name || item.equipment_name,
            label: item.instrument_name || item.equipment_name,
          }))
        );
        const map = {};
        data.forEach((item) => {
          if (item.instrument_name) map[item.instrument_name] = item;
          if (item.equipment_name) map[item.equipment_name] = item;
        });
        setEquipmentMap(map);
      } catch (error) {
        console.error("Failed to fetch equipment:", error);
      } finally {
        setEquipmentLoading(false);
      }
    };
    fetchEquipment();
  }, []);

  // 👇 Trigger API exactly when the Checklist tab is opened
  useEffect(() => {
    if (activeTab !== "checklist") return;

    if (!apiEquipmentId || !apiFrequency) {
      setChecklistData(null);
      return;
    }

    let cancelled = false;

    const fetchChecklist = async () => {
      try {
        setChecklistLoading(true);
        // Send the exact strings normalized from the backend (e.g., "half-yearly")
        const response = await getEquipmentMasterChecklist(
          apiEquipmentId,
          apiFrequency
        );
        if (cancelled) return;
        setChecklistData(response?.data?.data || null);
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to fetch equipment checklist:", error);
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
  }, [activeTab, apiEquipmentId, apiFrequency]);

  // 👇 Hydrate answers immediately when both master config and saved data exist
  useEffect(() => {
    if (!checklistData) return;

    if (!savedChecklistRaw) {
      setChecklistAnswers({});
      return;
    }

    setChecklistAnswers(
      hydrateChecklistAnswers(savedChecklistRaw, checklistData)
    );
  }, [checklistData, savedChecklistRaw]);

  const fetchPreventiveMaintenceDetail = useCallback(
    async (isInitial = false) => {
      if (!recordId) {
        toast.error("Preventive Maintenance record ID is missing.");
        return;
      }
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        allowDirtyTrackingRef.current = false;
        if (isInitial) setIsLoading(true);
        const response = await getPreventiveMaintenceDetail(recordId);
        const responseData = response?.data?.data;
        if (!responseData) {
          toast.error("Preventive Maintenance record not found.");
          return;
        }
        setProcessId(responseData?.process_id || null);
        const backendStageId =
          responseData?.stage?.id || responseData?.stage_id || null;
        setActiveStageId(backendStageId);
        setProcessName(responseData?.process?.name || "");

        const processData = responseData?.process_data || [];

        // 👇 EXACT DB ID AND FREQUENCY FROM ROOT LEVEL
        const rootEquipmentId = responseData?.equipment_id;
        const rootFrequency = responseData?.frequency;

        setApiEquipmentId(rootEquipmentId || getProcessValue(processData, "equipmentDbId"));
        setApiFrequency(getNormalizedFrequency(rootFrequency || getProcessValue(processData, "preventive_frequency")));

        const recordNumber = getProcessValue(processData, "recordNumber");
        const locationCode = getProcessValue(processData, "siteLocationCode");
        const processInitiator = getProcessValue(processData, "initiator");
        const processDateOfInitiation = getProcessValue(
          processData,
          "dateOfInitiation"
        );
        const processDepartment = getProcessValue(
          processData,
          "initiationDepartment"
        );
        const shortDescription = getProcessValue(
          processData,
          "short_description"
        );
        const equipmentName = getProcessValue(
          processData,
          "equipmentInstrumentName"
        );
        const equipmentCode = getProcessValue(
          processData,
          "equipmentInstrumentId"
        );
        const block = getProcessValue(processData, "block");
        const department = getProcessValue(processData, "department");
        const locationVal = getProcessValue(processData, "location");
        const prevDate = getProcessValue(processData, "previousPreventiveDate");
        const nextDate = getProcessValue(processData, "nextPreventiveDate");
        const remark = getProcessValue(processData, "remark");
        const attachment = getProcessValue(processData, "attachment");
        // 👇 NEW: read User Dept selected department
        const userDeptSelectedDeptId = getProcessValue(
          processData,
          "user_dept_selected_department"
        );
        const userDeptReviewComments = getProcessValue(
          processData,
          "user_dept_review_comments"
        );
        const userDeptReviewAttachment = getProcessValue(
          processData,
          "user_dept_review_attachment"
        );
        // 👇 NEW: read second User Dept review values
        const userDeptSecondSelectedDeptId = getProcessValue(
          processData,
          "user_dept_second_selected_department"
        );
        const userDeptSecondReviewComments = getProcessValue(
          processData,
          "user_dept_second_review_comments"
        );
        const userDeptSecondReviewAttachment = getProcessValue(
          processData,
          "user_dept_second_review_attachment"
        );
        const engineerReviewComments = getProcessValue(
          processData,
          "engineer_review_comments"
        );
        const engineerReviewAttachment = getProcessValue(
          processData,
          "engineer_review_attachment"
        );
        const qaApprovalRemark = getProcessValue(
          processData,
          "qa_approval_remark"
        );
        const qaApprovalComments = getProcessValue(
          processData,
          "qa_approval_comments"
        );
        const qaApprovalAttachment = getProcessValue(
          processData,
          "qa_approval_attachment"
        );
        const preventiveFrequencyVal = getProcessValue(
          processData,
          "preventive_frequency"
        );

        setSiteLocationCode(locationCode || "");

        const backendInitiatorId =
          responseData?.initiator?.id ?? responseData?.initiator_id ?? "";
        const backendInitiatorName =
          responseData?.initiator?.name ?? processInitiator ?? "";

        setInitiatorId(backendInitiatorId);
        setInitiator(backendInitiatorName);
        setDepartmentId(
          responseData?.department?.id || responseData?.department_id || ""
        );
        setInitiationDepartment(
          responseData?.department?.name || processDepartment || ""
        );
        setDateOfInitiation(
          processDateOfInitiation || responseData?.initiation_date || ""
        );

        // Parse string if needed
        let savedChecklist =
          responseData?.checklist_records?.[0]?.checklist_data || null;
        if (typeof savedChecklist === "string") {
          try {
            savedChecklist = JSON.parse(savedChecklist);
          } catch (e) {
            console.error("Failed to parse saved checklist", e);
            savedChecklist = null;
          }
        }
        setSavedChecklistRaw(savedChecklist);

        requiredValuesRef.current = {
          shortDescription: shortDescription || "",
        };

        const currentEquipmentMap = equipmentMapRef.current;
        let equipmentValue = equipmentName || undefined;
        if (equipmentName && !currentEquipmentMap[equipmentName]) {
          const found = Object.values(currentEquipmentMap).find(
            (eq) =>
              eq.instrument_name === equipmentName ||
              eq.equipment_name === equipmentName ||
              eq.name === equipmentName ||
              String(eq.id) === String(equipmentName)
          );
          if (found) {
            equipmentValue =
              found.instrument_name ?? found.equipment_name ?? found.name ?? equipmentName;
          }
        } else if (!equipmentName && equipmentCode) {
          // Fallback: Find equipment by code if name is null
          const found = Object.values(currentEquipmentMap).find(
            (eq) =>
              eq.instrument_id_no === equipmentCode ||
              eq.equipment_id_no === equipmentCode
          );
          if (found) {
            equipmentValue = found.instrument_name || found.equipment_name;
          }
        }

        form.setFieldsValue({
          recordNumber,
          siteLocationCode: locationCode || "",
          initiator: backendInitiatorName,
          dateOfInitiation:
            processDateOfInitiation || responseData?.initiation_date || "",
          initiationDepartment:
            responseData?.department?.name || processDepartment || "",
          shortDescription,
          equipmentInstrumentName: equipmentValue,
          equipmentInstrumentId: equipmentCode || "",
          block: block || "",
          department: department || "",
          location: locationVal || "",
          previousPreventiveDate: prevDate
            ? dayjs(prevDate, "DD/MM/YYYY")
            : null,
          nextPreventiveDate: nextDate ? dayjs(nextDate, "DD/MM/YYYY") : null,
          remark: remark || "",
          attachment: attachment || [],
          // 👇 First User Dept review
          userDeptSelectedDeptId: userDeptSelectedDeptId
            ? Number(userDeptSelectedDeptId)
            : null,
          userDeptReviewComments: userDeptReviewComments || "",
          userDeptReviewAttachment: userDeptReviewAttachment || [],
          // 👇 NEW second User Dept review
          userDeptSecondSelectedDeptId: userDeptSecondSelectedDeptId
            ? Number(userDeptSecondSelectedDeptId)
            : null,
          userDeptSecondReviewComments: userDeptSecondReviewComments || "",
          userDeptSecondReviewAttachment: userDeptSecondReviewAttachment || [],
          engineerReviewComments: engineerReviewComments || "",
          engineerReviewAttachment: engineerReviewAttachment || [],
          qaRemark: qaApprovalRemark || null,
          qaApprovalComments: qaApprovalComments || "",
          qaApprovalAttachment: qaApprovalAttachment || [],
          preventiveFrequency: preventiveFrequencyVal || "",
        });
      } catch (error) {
        console.error("Failed to fetch preventive maintenance detail:", error);
        toast.error(
          error?.response?.data?.message ||
            "Failed to load Preventive Maintenance record."
        );
      } finally {
        setIsLoading(false);
        isFetchingRef.current = false;
        setIsDirty(false);
        allowDirtyTrackingRef.current = false;
        requestAnimationFrame(() => {
          allowDirtyTrackingRef.current = true;
        });
      }
    },
    [recordId, form]
  );

  useEffect(() => {
    fetchPreventiveMaintenceDetail(true);
  }, [fetchPreventiveMaintenceDetail]);

  useEffect(() => {
    if (!processId) return;
    const fetchStages = async () => {
      try {
        setWorkflowLoading(true);
        const response = await getAllStages(processId);
        const stages = response?.data?.data || [];
        const activeStages = stages.filter(
          (stage) => stage?.is_active !== false
        );
        setWorkflowStages(activeStages);
      } catch (error) {
        console.error(
          "Failed to fetch workflow stages:",
          error
        );
        toast.error(
          error?.response?.data?.message ||
          "Failed to load workflow stages."
        );
        setWorkflowStages([]);
      } finally {
        setWorkflowLoading(false);
      }
    };
    fetchStages();
  }, [processId]);

  useEffect(() => {
    if (!activeStageId) {
      setActivities([]);
      setActivitiesLoading(false);
      return;
    }
    const fetchActivities = async () => {
      try {
        setActivitiesLoading(true);
        const response = await getAllActivites(activeStageId);
        const activityList = response?.data?.data || [];
        setActivities(
          activityList.filter((activity) => activity?.is_active !== false)
        );
      } catch (error) {
        console.error("Failed to fetch activities:", error);
        toast.error(
          error?.response?.data?.message || "Failed to load activities."
        );
        setActivities([]);
      } finally {
        setActivitiesLoading(false);
      }
    };
    fetchActivities();
  }, [activeStageId]);

  const fetchPermissions = useCallback(async () => {
    if (!recordId) {
      setCanPerformActivity(false);
      setPermissionsLoading(false);
      return;
    }
    try {
      setPermissionsLoading(true);
      const response = await getAllPermissions(recordId);
      const canPerform =
        response?.data?.data?.permission?.can_perform_action === true;
      setCanPerformActivity(canPerform);
    } catch (error) {
      console.error("Failed to fetch record permissions:", error);
      setCanPerformActivity(false);
      toast.error(
        error?.response?.data?.message ||
          "Failed to check activity permissions."
      );
    } finally {
      setPermissionsLoading(false);
    }
  }, [recordId]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  const fetchActivityLogs = useCallback(async () => {
    if (!recordId) {
      setActivityLogs([]);
      return;
    }
    try {
      setActivityLogsLoading(true);
      const response = await getAllActivityLogs(recordId, processId);
      setActivityLogs(response?.data?.data || []);
    } catch (error) {
      console.error("Failed to fetch activity history:", error);
      toast.error(
        error?.response?.data?.message || "Failed to load activity history."
      );
      setActivityLogs([]);
    } finally {
      setActivityLogsLoading(false);
    }
  }, [recordId, processId]);

  useEffect(() => {
    fetchActivityLogs();
  }, [fetchActivityLogs]);

  useEffect(() => {
    if (!activeStageId) return;
    const matchingTab = TABS.find(
      (tab) => Number(tab.stageId) === Number(activeStageId)
    );
    if (matchingTab) setActiveTab(matchingTab.id);
  }, [activeStageId]);

  const systemFields = [
    {
      name: "recordNumber",
      label: "Record Number",
      value: form.getFieldValue("recordNumber") || "",
    },
    { name: "initiator", label: "Initiator", value: initiator },
    {
      name: "dateOfInitiation",
      label: "Date of Initiation",
      value: dateOfInitiation,
    },
    {
      name: "initiationDepartment",
      label: "Initiation Department",
      value: initiationDepartment,
    },
  ];

  const handleSave = async () => {
    if (isSaving || isLoading) return;

    const missingFields = validatePreventiveMaintenceForm(
      form,
      requiredValuesRef.current
    );
    if (missingFields.length > 0) {
      const missingFieldNames = missingFields
        .map((field) => field.label)
        .join(", ");
      toast.error(`Required fields missing: ${missingFieldNames}`);
      form.setFields(
        missingFields.map((field) => ({
          name: field.name,
          errors: [`${field.label} is required`],
        }))
      );
      setActiveTab("general");
      return;
    }

    if (checklistData) {
      const missingChecklist = getEmptyChecklistFields(
        checklistData,
        checklistAnswers
      );

      if (missingChecklist.length > 0) {
        const first = missingChecklist[0];
        const remaining = missingChecklist.length - 1;

        toast.error(
          `Checklist field "${first.columnName}" is required for: ${first.questionText}` +
            (remaining > 0
              ? ` (+${remaining} more required field${
                  remaining === 1 ? "" : "s"
                } missing)`
              : "")
        );

        setActiveTab("checklist");
        return;
      }
    }

    form.submit();
  };

  const handleSaveBeforeActivity = async () => {
    if (isSaving || isLoading || !recordId) {
      return false;
    }
    try {
      const values = form.getFieldsValue(true);
      const saved = await handleSubmit(values);
      return saved === true;
    } catch (error) {
      const firstError = error?.errorFields?.[0]?.errors?.[0];
      if (firstError) {
        toast.error(firstError);
      } else {
        console.error(
          "Failed to save Preventive Maintenance before activity:",
          error
        );
      }
      return false;
    }
  };

  const handleSubmit = async (values, overrideChecklistAnswers) => {
    if (isSaving || !recordId) return false;
    try {
      setIsSaving(true);
      const allFormValues = form.getFieldsValue(true);
      const mergedValues = { ...allFormValues, ...values };
      REQUIRED_FIELDS.forEach(({ name }) => {
        if (!mergedValues[name] && requiredValuesRef.current[name])
          mergedValues[name] = requiredValuesRef.current[name];
      });

      const processData = buildProcessData(mergedValues, systemFields);
      const answersToUse = overrideChecklistAnswers ?? checklistAnswers;

      let checklistPayload;
      if (checklistData) {
        checklistPayload = buildChecklistPayload(checklistData, answersToUse);
      } else if (savedChecklistRaw) {
        checklistPayload = savedChecklistRaw;
      } else {
        checklistPayload = buildChecklistPayload(null, {});
      }

      const payload = {
        process_id: Number(processId),
        stage_id: Number(activeStageId),
        department_id: Number(departmentId),
        initiator_id: Number(initiatorId),
        initiator_name: initiator,
        short_description: mergedValues?.shortDescription || "",
        initiation_date:
          mergedValues?.dateOfInitiation || dateOfInitiation || "",
        process_data: processData,
        gridData: [],
        checklistData: checklistPayload,
      };

      const response = await updatePreventiveMaintence(recordId, payload);

      if (response?.data?.success || response?.data?.status === true) {
        toast.success("Preventive Maintenance updated successfully.");
        await fetchPreventiveMaintenceDetail();
        // Independent of each other — fetch together.
        await Promise.all([fetchPermissions(), fetchActivityLogs()]);
        return true;
      }
      toast.error(
        response?.data?.message || "Failed to update Preventive Maintenance."
      );
      return false;
    } catch (error) {
      console.error("Preventive Maintenance update failed:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to update Preventive Maintenance. Please try again."
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAfterEsign = async (newAnswers) => {
    if (isSaving || isLoading || !recordId) {
      toast.error("Cannot save right now. Please try again.");
      return false;
    }
    const values = form.getFieldsValue(true);
    return await handleSubmit(values, newAnswers);
  };


  const handleActivitySuccess = async () => {
    try {
      const values = form.getFieldsValue(true);
      if (canPerformActivity) {
        await handleSubmit(values);
      } else {
        await fetchPreventiveMaintenceDetail(false);
        // Independent of each other — fetch together.
        await Promise.all([fetchPermissions(), fetchActivityLogs()]);
      }
    } catch (error) {
      console.error(
        "Failed to save preventive maintenance after activity:",
        error
      );
    }
  };

  const handleCancel = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowModal(true);
      return;
    }
    navigate(-1);
  };


  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    form.resetFields();
    navigate("/user/preventive-maintenance-dashboard", { replace: true });                    // ← matches handleCancel
  };

  const handleSaveAndExit = async () => {
    if (isSaving) return;
    setShowModal(false);

    // 1. Required text fields (shortDescription)
    const missingFields = validatePreventiveMaintenceForm(   // ← correct name
      form,
      requiredValuesRef.current
    );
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

    // 2. Checklist required cells (same check as handleSave)
    if (checklistData) {
      const missingChecklist = getEmptyChecklistFields(
        checklistData,
        checklistAnswers
      );
      if (missingChecklist.length > 0) {
        const first = missingChecklist[0];
        const remaining = missingChecklist.length - 1;
        toast.error(
          `Checklist field "${first.columnName}" is required for: ${first.questionText}` +
            (remaining > 0
              ? ` (+${remaining} more required field${remaining === 1 ? "" : "s"} missing)`
              : "")
        );
        setActiveTab("checklist");
        return;
      }
    }

    // 3. antd form rules, then save
    try {
      const values = await form.validateFields();
      const ok = await handleSubmit(values);
      if (ok === true) {
        // handleSubmit only refreshes data; we navigate here
        confirmLeave();
        navigate("/user/preventive-maintenance-dashboard", { replace: true });
      }
    } catch (err) {
      const firstError = err?.errorFields?.[0]?.errors?.[0];
      if (firstError) toast.error(firstError);
    }
  };


  useEffect(() => {
    if (isLoading) return;

    const setIfEmpty = (field, value) => {
      if (value === undefined || value === null || value === "") return;
      if (form.getFieldValue(field)) return;
      form.setFieldValue(field, value);
    };

    const rowData = location.state?.rowData;

    if (rowData) {
      setIfEmpty("equipmentInstrumentName", rowData.equipmentInstrumentName);
      setIfEmpty("equipmentInstrumentId", rowData.equipmentInstrumentId);
      setIfEmpty("location", rowData.location);
      setIfEmpty("remark", rowData.remark);
    }
  }, [isLoading, location.state, form]);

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
      <div className="mb-2 space-y-2">
        <ProcessStage
          stages={orderedWorkflowStages}
          activeStageId={activeStageId}
          loading={workflowLoading}
          cancelledStageId={44}
        />
        <div className="flex flex-col gap-2 rounded-xl border border-[#DCE8E2] bg-white p-2 shadow-[0_3px_14px_rgba(21,44,32,0.04)] lg:flex-row lg:items-center">
          <div className="flex min-w-0 shrink-0 items-center gap-4 rounded-lg bg-[#F7FAF8] px-3 py-2 lg:w-[40%]">
            <div className="h-7 w-px shrink-0 bg-[#DCE8E2]" />
            <div className="min-w-0 flex-1">
              <p className="mb-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-[#8A9992]">
                Process
              </p>
              <p className="truncate text-[11px] font-semibold text-[#344A43]">
                {processName || "—"}
              </p>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <ProcessActivities
              activities={activities}
              loading={activitiesLoading}
              recordId={recordId}
              userId={loginUserId}
              activityApi={executePreventiveMaintenceActivity}
              onActivitySuccess={handleActivitySuccess}
              canPerformActivity={canPerformActivity}
              permissionsLoading={permissionsLoading}
              onBeforeActivity={handleSaveBeforeActivity}
              auditRoute={"/user/preventive-maintenance-audit"}
              // onExit={() => navigate(-1)}
              onExit={handleCancel}
            />
          </div>
        </div>
      </div>

      <div className="mb-6">
        <ProcessTabs
          tabs={TABS}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />
      </div>

      <Form
        form={form}
        preserve={true}
        layout="vertical"
        requiredMark={false}
        onFinish={handleSubmit}
        onFinishFailed={({ errorFields }) => {
          if (errorFields && errorFields.length > 0) {
            const firstError = errorFields[0]?.errors?.[0];
            if (firstError) toast.error(firstError);
          }
        }}
        className="w-full [&_.ant-form-item-label>label]:!text-[12px] [&_.ant-form-item-label>label]:!font-semibold [&_.ant-form-item-label]:!pb-1.5 [&_.ant-form-item-explain-error]:!text-[11px]"
        onValuesChange={() => {
          if (allowDirtyTrackingRef.current) setIsDirty(true);
        }}
      >
        <section style={{ display: activeTab === "general" ? "block" : "none" }}>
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
              <FormTextArea
                placeholder="Enter short description"
                row={3}
                disabled={!isGeneralEditable}
              />
            </Form.Item>
          </div>

          <div className="my-9 h-px w-full bg-slate-200" />
          <SectionHeader title="EQUIPMENT DETAILS" />

          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="equipmentInstrumentName"
              label={
                <span className="inline-flex items-center">
                  Equipment Name
                  <RequiredAsterisk message="Equipment Name are required to proceed. Please enter your Equipment Name." />
                </span>
              }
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
              label={
                <span className="inline-flex items-center">
                  Equipment Code
                  <RequiredAsterisk message="Equipment Code are required to proceed. Please enter your Equipment Code." />
                </span>
              }
              className="!mb-4"
            >
              <FormInput placeholder="Equipment code" disabled />
            </Form.Item>

            <Form.Item
              name="block"
              label={
                <span className="inline-flex items-center">
                  Block
                  <RequiredAsterisk message="Block are required to proceed. Please enter your Block." />
                </span>
              }
              className="!mb-4">
              <FormInput placeholder="Block" disabled />
            </Form.Item>

            <Form.Item
              name="department"
              label={
                <span className="inline-flex items-center">
                  Department
                  <RequiredAsterisk message="Department are required to proceed. Please enter your Department." />
                </span>
              }
              className="!mb-4">
              <FormInput
                placeholder="Department"
                disabled
              />
            </Form.Item>

            <Form.Item
              name="location"
              label={
                <span className="inline-flex items-center">
                  Location
                  <RequiredAsterisk message="Location are required to proceed. Please enter your Location." />
                </span>
              }
              className="!mb-4">
              <FormInput placeholder="Location" disabled={!isGeneralEditable} />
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

          <Form.Item
            name="remark"
            label={
              <span className="inline-flex items-center">
                Remark
                <RequiredAsterisk message="Remark are required to proceed. Please enter your Remark." />
              </span>
            }
            className="!mb-4 md:col-span-2"
          >
            <FormTextArea
              rows={4}
              placeholder="Enter remark..."
              disabled={!isGeneralEditable}
            />
          </Form.Item>

          <Form.Item
            name="attachment"
            label="Attachment"
            valuePropName="value"
            className="!mb-4 md:col-span-2"
          >
            <FormAttachment
              multiple={true}
              recordId={recordId}
              attachmentField="attachment"
              label="Attachment"
              uploadApi={addMultipleAttachments}
              disabled={!isGeneralEditable}
            />
          </Form.Item>
        </section>

        {/* =====================================================
            USER DEPT REVIEW — first pass
        ===================================================== */}
        <section
          style={{
            display: activeTab === "user-dept-review" ? "block" : "none",
          }}
        >
          <SectionHeader title="Reviewed By (User Department)" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="userDeptSelectedDeptId"
              label={
                <span className="inline-flex items-center">
                  Select User Department
                  <RequiredAsterisk message="Please select a user department." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <Select
                placeholder="Select user department"
                loading={departmentsLoading}
                options={departments.map((dept) => ({
                  label: dept.name || "Unnamed Department",
                  value: dept.id,
                }))}
                showSearch
                optionFilterProp="label"
                allowClear={false}
                disabled={!isUserDeptReviewEditable}
              />
            </Form.Item>

            <Form.Item
              name="userDeptReviewComments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your comments." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea
                rows={5}
                placeholder="Enter comments..."
                disabled={!isUserDeptReviewEditable}
              />
            </Form.Item>

            <Form.Item
              name="userDeptReviewAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="user_dept_review_attachment"
                label="Review By User Dept Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isUserDeptReviewEditable}
              />
            </Form.Item>
          </div>
        </section>

        <section
          style={{
            display: activeTab === "engineer-review" ? "block" : "none",
          }}
        >
          <SectionHeader title="REVIEW BY ENGINEER DEPT" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="engineerReviewComments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your comments." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea
                rows={5}
                placeholder="Enter comments..."
                disabled={!isEngineerReviewEditable}
              />
            </Form.Item>

            <Form.Item
              name="engineerReviewAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="engineer_review_attachment"
                label="Review By Engineer Dept Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isEngineerReviewEditable}
              />
            </Form.Item>
          </div>
        </section>


        {/* =====================================================
            USER DEPT REVIEW — 👇 NEW second pass (unique keys)
        ===================================================== */}
        <section
          style={{
            display: activeTab === "user-dept-review-second" ? "block" : "none",
          }}
        >
          <SectionHeader title="Reviewed By (User Department)" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="userDeptSecondSelectedDeptId"
              label={
                <span className="inline-flex items-center">
                  Select User Department
                  <RequiredAsterisk message="Please select a user department." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <Select
                placeholder="Select user department"
                loading={departmentsLoading}
                options={departments.map((dept) => ({
                  label: dept.name || "Unnamed Department",
                  value: dept.id,
                }))}
                showSearch
                optionFilterProp="label"
                allowClear={false}
                disabled={!isUserDeptReviewSecondEditable}
              />
            </Form.Item>

            <Form.Item
              name="userDeptSecondReviewComments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your comments." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea
                rows={5}
                placeholder="Enter comments..."
                disabled={!isUserDeptReviewSecondEditable}
              />
            </Form.Item>

            <Form.Item
              name="userDeptSecondReviewAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="user_dept_second_review_attachment"
                label="Review By User Dept Attachment (Second Review)"
                uploadApi={addMultipleAttachments}
                disabled={!isUserDeptReviewSecondEditable}
              />
            </Form.Item>
          </div>
        </section>

        <section
          style={{ display: activeTab === "qa-approval" ? "block" : "none" }}
        >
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
                disabled={!isQaApprovalEditable}
                allowClear
                onChange={(value) => {
                  // Clear comments when the user moves away from "If Any Other"
                  if (value !== "If Any Other") {
                    form.setFieldValue("qaApprovalComments", "");
                  }
                }}
              />
            </Form.Item>

            {showQaComments && (
              <Form.Item
                name="qaApprovalComments"
                label={
                  <span className="inline-flex items-center">
                    Comments
                    <RequiredAsterisk message="Comments are required to proceed. Please enter your comments." />
                  </span>
                }
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea
                  rows={5}
                  placeholder="Enter comments..."
                  disabled={!isQaApprovalEditable}
                />
              </Form.Item>
            )}

            <Form.Item
              name="qaApprovalAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="qa_approval_attachment"
                label="QA Approval Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isQaApprovalEditable}
              />
            </Form.Item>
          </div>
        </section>

        <section
          style={{ display: activeTab === "checklist" ? "block" : "none" }}
        >
          <SectionHeader title="CHECKLIST" />

          <div className="mt-5">
            {checklistLoading ? (
              <Skeleton variant="form" fields={5} />
            ) : !checklistData ? (
              <div className="rounded-lg border border-[#DCE3EA] bg-white p-5 text-center text-sm text-slate-500">
                {!apiEquipmentId
                  ? "No equipment associated with this record."
                  : !apiFrequency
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
                disabled={!isChecklistEditable}
                onSaveAfterEsign={handleSaveAfterEsign}
              />
            )}
          </div>
        </section>

        <section style={{ display: activeTab === "activity" ? "block" : "none" }}>
          <SectionHeader title="ACTIVITY LOG" />
          <div className="mt-5 space-y-4">
            {activityLogsLoading ? (
              <Skeleton variant="activityLog" />
            ) : activityLogs.length === 0 ? (
              <div className="rounded-lg border border-[#DCE3EA] bg-white p-5 text-center text-sm text-slate-500">
                No activity history found.
              </div>
            ) : (
              activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-[#DCE3EA] bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.04)]"
                >
                  <div className="mb-5">
                    <p className="text-[13px] font-semibold text-[#3E4A5C]">
                      Activity Name
                    </p>
                    <p className="mt-1 text-[14px] font-semibold text-[#182234]">
                      {log.activity_name || "—"}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#3E4A5C]">
                        Performed By
                      </p>
                      <div className="flex min-h-11 items-center rounded-md border border-[#DCE3EA] bg-[#F3F4F6] px-3">
                        <span className="text-[14px] text-[#526071]">
                          {log.performed_by || "—"}
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#3E4A5C]">
                        Date Performed
                      </p>
                      <div className="flex min-h-11 items-center rounded-md border border-[#DCE3EA] bg-[#F3F4F6] px-3">
                        <span className="text-[14px] text-[#526071]">
                          {log.performed_at || "—"}
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#3E4A5C]">
                        Comments
                      </p>
                      <div className="h-11 overflow-y-auto rounded-md border border-[#DCE3EA] bg-[#F3F4F6] px-3 py-2">
                        <p className="break-words text-[14px] leading-5 text-[#526071]">
                          {log.comment || "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </Form>

      <FloatingActionButtons
        onSave={handleSave}
        onCancel={handleCancel}
        isSaving={isSaving || isLoading}
        saveLabel="Update"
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

export default PreventiveMaintenancePanel;