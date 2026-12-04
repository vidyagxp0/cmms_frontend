import React, { useCallback, useEffect, useState, useRef } from "react";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";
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
  executeAddendumPreventiveActivityChild,
  getEquipmentMasterChecklist,
  getAddendumPreventiveChildDetail,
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

dayjs.extend(customParseFormat);

// 👇 UPDATED: two User Department tabs, placed as requested.
// `secondary: true` tells the auto-tab-select effect not to prefer these
// when the record is at the shared stage (68 / HOD). HOD still wins.
const TABS = [
  { id: "general", label: "General Information", stageId: 51 },
  { id: "user-dept-review-first", label: "Reviewed By (User Department)", stageId: 52,  },
  { id: "checklist", label: "Checklist", stageId:53},
  { id: "user-dept-review-second", label: "Reviewed By (User Department)", stageId: 54,  },
  { id: "engineer-review", label: "HOD / Designee Review", stageId: 55 },
  { id: "qa-approval", label: "QA Approval", stageId: 56 },
  { id: "activity", label: "Activity Log", stageId: 57 },
];

const REQUIRED_FIELDS = [
  { name: "shortDescription", label: "Short Description" },
];

const SELECTION_TYPES = [
  "single_select",
  "multi_select",
  "single_select_checkbox",
  "multi_select_checkbox",
];

/* 👇 Normalization to send the full frequency name to the API */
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

// 👇 UPDATED: process data includes both User Department reviews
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
    key: "preventive_frequency",
    label: "Preventive Frequency",
    value: values?.preventiveFrequency || "",
  },
  { key: "remark", label: "Remark", value: values?.remark || "" },
  { key: "attachment", label: "Attachment", value: [] },
  // 👇 First User Department review
  {
    key: "user_dept_selected_department",
    label: "Select User Department",
    value: values?.userDeptSelectedDeptId
      ? Number(values.userDeptSelectedDeptId)
      : null,
  },
  {
    key: "user_dept_review_comments",
    label: "Reviewed By (User Department) Comments",
    value: values?.userDeptReviewComments || "",
  },
  {
    key: "user_dept_review_attachment",
    label: "Reviewed By (User Department) Attachment",
    value: [],
  },
  // 👇 Second User Department review (unique keys)
  {
    key: "user_dept_second_selected_department",
    label: "Select User Department (Second Review)",
    value: values?.userDeptSecondSelectedDeptId
      ? Number(values.userDeptSecondSelectedDeptId)
      : null,
  },
  {
    key: "user_dept_second_review_comments",
    label: "Reviewed By (User Department) Comments (Second Review)",
    value: values?.userDeptSecondReviewComments || "",
  },
  {
    key: "user_dept_second_review_attachment",
    label: "Reviewed By (User Department) Attachment (Second Review)",
    value: [],
  },
  {
    key: "engineer_review_comments",
    label: "HOD / Designee Review Comments",
    value: values?.engineerReviewComments || "",
  },
  {
    key: "engineer_review_attachment",
    label: "HOD / Designee Review Attachment",
    value: [],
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

/* ─────────────── Required-field validation for checklist ─────────────── */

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

/* ─────────────── Saved answers → ChecklistInput answer shape ─────────────── */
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

/* ───────────────────────── Checklist payload builder ───────────────────── */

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

/* ───────────────────────── Main component ───────────────────────── */

const AddendumPreventiveChildPanel = () => {
  const [activeTab, setActiveTab] = useState("general");
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false); // suppress during load
  const { showModal, setShowModal, confirmLeave, cancelLeave } = useUnsavedChanges(isDirty);
  const [isLoading, setIsLoading] = useState(true);
  const [workflowLoading, setWorkflowLoading] = useState(true);
  const [workflowStages, setWorkflowStages] = useState([]);
  const [processId, setProcessId] = useState(13);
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
  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [loginUserId, setLoginUserId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [dateOfInitiation, setDateOfInitiation] = useState("");
  const [siteLocationCode, setSiteLocationCode] = useState("");
  const [processName, setProcessName] = useState("");
  const [userRoles, setUserRoles] = useState([]);

  // 👇 NEW: departments for the two User Department tabs
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);

  // checklist state
  const [checklistData, setChecklistData] = useState(null);
  const [checklistAnswers, setChecklistAnswers] = useState({});
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [savedChecklistRaw, setSavedChecklistRaw] = useState(null);

  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { recordId } = useParams();
  const location = useLocation();
  const passedFrequency = location.state?.preventiveFrequency || "";
  const passedFrequencyCode = location.state?.preventiveFrequencyCode || "";
  const isFetchingRef = useRef(false);
  const requiredValuesRef = useRef({ shortDescription: "" });
  const hasHydratedChecklistRef = useRef(false);

  const equipmentNameWatch = Form.useWatch("equipmentInstrumentName", form);
  const preventiveFreqWatch = Form.useWatch("preventiveFrequency", form);

  // Resolve the equipment object from the map
  const equipmentObj =
    equipmentMap[equipmentNameWatch] ||
    Object.values(equipmentMap).find(
      (eq) =>
        String(eq?.id) === String(equipmentNameWatch) ||
        String(eq?.instrument_id_no) === String(equipmentNameWatch) ||
        String(eq?.equipment_id_no) === String(equipmentNameWatch)
    ) ||
    null;

  const equipmentIdForApi =
    equipmentObj?.id ||
    location.state?.rowData?.equipmentDbId ||
    "";

  const frequencyLabel = preventiveFreqWatch || passedFrequency || "";
  const frequencyCodeForApi = getNormalizedFrequency(
    frequencyLabel || passedFrequencyCode
  );

  useEffect(() => {
    equipmentMapRef.current = equipmentMap;
  }, [equipmentMap]);

  const isStageEditable = (stageId) =>
    Number(activeStageId) === Number(stageId) &&
    canPerformActivity === true &&
    permissionsLoading === false;

      const isGeneralEditable               = isStageEditable(51);
      const isUserDeptReviewFirstEditable   = isStageEditable(52);
      const isChecklistEditable             = isStageEditable(53);
      const isUserDeptReviewSecondEditable  = isStageEditable(54);
      const isEngineerReviewEditable        = isStageEditable(55);
      const isQaApprovalEditable            = isStageEditable(56);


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

  // 👇 NEW: fetch departments for the two User Department tabs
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

  // ── Fetch equipment master ──
  useEffect(() => {
    const fetchEquipment = async () => {
      try {
        setEquipmentLoading(true);
        const response = await getAllEquipmentData();
        const data = response?.data?.data || [];

        const options = data.map((item) => {
          const name = item.equipment_name || item.instrument_name || item.name || "";
          return { value: name, label: name };
        });
        setEquipmentOptions(options);

        const map = {};
        data.forEach((item) => {
          const name = item.equipment_name || item.instrument_name || item.name || "";
          map[name] = item;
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

  // ── Fetch equipment master checklist ──
  useEffect(() => {
    if (!equipmentIdForApi || !frequencyCodeForApi) {
      setChecklistData(null);
      return;
    }

    let cancelled = false;

    const fetchChecklist = async () => {
      try {
        setChecklistLoading(true);
        const response = await getEquipmentMasterChecklist(
          equipmentIdForApi,
          frequencyCodeForApi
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
  }, [equipmentIdForApi, frequencyCodeForApi, equipmentNameWatch, frequencyLabel]);

  // ── Once master is loaded AND saved answers exist, hydrate once ──
  useEffect(() => {
    if (!checklistData) return;
    if (hasHydratedChecklistRef.current) return;
    if (!savedChecklistRaw) {
      hasHydratedChecklistRef.current = true;
      return;
    }

    setChecklistAnswers(
      hydrateChecklistAnswers(savedChecklistRaw, checklistData)
    );
    hasHydratedChecklistRef.current = true;
  }, [checklistData, savedChecklistRaw]);

  const fetchPreventiveMaintenceDetail = useCallback(
    async (isInitial = false) => {
      if (!recordId) {
        toast.error("Addendum Preventive Maintenance record ID is missing.");
        return;
      }
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        if (isInitial) setIsLoading(true);
        const response = await getAddendumPreventiveChildDetail(recordId);
        const responseData = response?.data?.data;
        if (!responseData) {
          toast.error("Addendum Preventive Maintenance record not found.");
          return;
        }
        setProcessId(responseData?.process_id || null);
        const backendStageId =
          responseData?.stage?.id || responseData?.stage_id || null;
        setActiveStageId(backendStageId);
        setProcessName(responseData?.process?.name || "Addendum Preventive Maintenance");

        const processData = responseData?.process_data || [];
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
        // 👇 NEW: First User Department review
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
        // 👇 NEW: Second User Department review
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

        const savedChecklist =
          responseData?.checklist_records?.[0]?.checklist_data || null;
        setSavedChecklistRaw(savedChecklist);
        hasHydratedChecklistRef.current = false;

        requiredValuesRef.current = {
          shortDescription: shortDescription || "",
        };

        const currentEquipmentMap = equipmentMapRef.current;
        let equipmentValue = equipmentName || undefined;
        if (equipmentName && !currentEquipmentMap[equipmentName]) {
          const found = Object.values(currentEquipmentMap).find(
            (eq) =>
              eq.equipment_name === equipmentName ||
              eq.instrument_name === equipmentName ||
              eq.name === equipmentName ||
              String(eq.id) === String(equipmentName)
          );
          if (found) {
            equipmentValue =
              found.equipment_name ?? found.instrument_name ?? found.name ?? equipmentName;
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
          // 👇 First User Department review
          userDeptSelectedDeptId: userDeptSelectedDeptId
            ? Number(userDeptSelectedDeptId)
            : null,
          userDeptReviewComments: userDeptReviewComments || "",
          userDeptReviewAttachment: userDeptReviewAttachment || [],
          // 👇 Second User Department review
          userDeptSecondSelectedDeptId: userDeptSecondSelectedDeptId
            ? Number(userDeptSecondSelectedDeptId)
            : null,
          userDeptSecondReviewComments: userDeptSecondReviewComments || "",
          userDeptSecondReviewAttachment: userDeptSecondReviewAttachment || [],
          engineerReviewComments: engineerReviewComments || "",
          engineerReviewAttachment: engineerReviewAttachment || [],
          qaApprovalComments: qaApprovalComments || "",
          qaApprovalAttachment: qaApprovalAttachment || [],
          preventiveFrequency: preventiveFrequencyVal || "",
        });
      } catch (error) {
        console.error("Failed to fetch preventive maintenance detail:", error);
        toast.error(
          error?.response?.data?.message ||
            "Failed to load Addendum Preventive Maintenance record."
        );
      } finally {
        setIsLoading(false);
        isFetchingRef.current = false;
      setIsDirty(false);
      allowDirtyTrackingRef.current = false;
      window.requestAnimationFrame(() => { allowDirtyTrackingRef.current = true; });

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
        console.error("Failed to fetch workflow stages:", error);
        toast.error(
          error?.response?.data?.message || "Failed to load workflow stages."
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

  // 👇 UPDATED: prefer non-secondary tabs (so HOD wins at stage 68)
  useEffect(() => {
    if (!activeStageId) return;
    const candidates = TABS.filter(
      (tab) => Number(tab.stageId) === Number(activeStageId)
    );
    const matchingTab =
      candidates.find((tab) => !tab.secondary) || candidates[0];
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
    if (isSaving || isLoading || !recordId) return false;

    // 1. Required custom fields
    const missingFields = validatePreventiveMaintenceForm(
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
      return false;
    }

    // 2. Checklist required cells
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
        return false;
      }
    }

    // 3. Ant Design field validation → then save
    try {
      const values = await form.validateFields();
      const saved = await handleSubmit(values);
      return saved === true;
    } catch (error) {
      const firstError = error?.errorFields?.[0]?.errors?.[0];
      if (firstError) toast.error(firstError);
      return false;
    }
  };

  const handleSubmit = async (values) => {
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
      const checklistPayload = buildChecklistPayload(
        checklistData,
        checklistAnswers
      );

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
        toast.success("Addendum Preventive Maintenance updated successfully.");
        setIsDirty(false);
        await fetchPreventiveMaintenceDetail();
        // Independent of each other — fetch together.
        await Promise.all([fetchPermissions(), fetchActivityLogs()]);
        return true;
      }
      toast.error(
        response?.data?.message || "Failed to update Addendum Preventive Maintenance."
      );
      return false;
    } catch (error) {
      console.error("Addendum Preventive Maintenance update failed:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to update Addendum Preventive Maintenance. Please try again."
      );
      return false;
    } finally {
      setIsSaving(false);
    }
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
        "Failed to save addendum preventive maintenance after activity:",
        error
      );
    }
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    navigate("/user/preventive-maintenance-dashboard", { replace: true });
  };

  const handleSaveAndExit = async () => {
    if (isSaving) return;
    setShowModal(false);
    const ok = await handleSaveBeforeActivity();
    if (ok === true) {
      confirmLeave();
      navigate("/user/preventive-maintenance-dashboard", { replace: true });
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

  // Seed form fields from the parent grid row + nav state.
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

    setIfEmpty("preventiveFrequency", passedFrequency);
  }, [isLoading, location.state, passedFrequency, form]);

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
          stages={workflowStages}
          activeStageId={activeStageId}
          loading={workflowLoading}
          cancelledStageId={58}
        />
        <div className="flex flex-col gap-2 rounded-xl border border-[#DCE8E2] bg-white p-2 shadow-[0_3px_14px_rgba(21,44,32,0.04)] lg:flex-row lg:items-center">
          <div className="flex min-w-0 shrink-0 items-center gap-4 rounded-lg bg-[#F7FAF8] px-3 py-2 lg:w-[40%]">
            <div className="h-7 w-px shrink-0 bg-[#DCE8E2]" />
            <div className="min-w-0 flex-1">
              <p className="mb-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-[#8A9992]">
                Process
              </p>
              <p className="truncate text-[11px] font-semibold text-[#344A43]">
                {processName || "Addendum Preventive Maintenance"}
              </p>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <ProcessActivities
              activities={activities}
              loading={activitiesLoading}
              recordId={recordId}
              userId={loginUserId}
              activityApi={executeAddendumPreventiveActivityChild}
              onActivitySuccess={handleActivitySuccess}
              onBeforeActivity={handleSaveBeforeActivity}
              canPerformActivity={canPerformActivity}
              permissionsLoading={permissionsLoading}
              auditRoute={"/user/addendum-preventive-planner-audit"}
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
        onValuesChange={() => {
          if (allowDirtyTrackingRef.current) setIsDirty(true);
        }}
        onFinishFailed={({ errorFields }) => {
          if (errorFields && errorFields.length > 0) {
            const firstError = errorFields[0]?.errors?.[0];
            if (firstError) toast.error(firstError);
          }
        }}
        className="w-full [&_.ant-form-item-label>label]:!text-[12px] [&_.ant-form-item-label>label]:!font-semibold [&_.ant-form-item-label]:!pb-1.5 [&_.ant-form-item-explain-error]:!text-[11px]"
      >
        {/* General Information */}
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
              rows={3}
                placeholder="Enter short description"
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
              <FormInput placeholder="Block" disabled={!isGeneralEditable} />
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
                disabled={!isGeneralEditable}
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

        {/* 👇 NEW: First User Department review (after General) */}
        <section
          style={{
            display: activeTab === "user-dept-review-first" ? "block" : "none",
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
                disabled={!isUserDeptReviewFirstEditable}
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
                disabled={!isUserDeptReviewFirstEditable}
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
                disabled={!isUserDeptReviewFirstEditable}
              />
            </Form.Item>
          </div>
        </section>

        {/* Checklist */}
        <section
          style={{ display: activeTab === "checklist" ? "block" : "none" }}
        >
          <SectionHeader title="CHECKLIST" />

          <div className="mt-5">
            {checklistLoading ? (
              <Skeleton variant="form" fields={5} />
            ) : !checklistData ? (
              <div className="rounded-lg border border-[#DCE3EA] bg-white p-5 text-center text-sm text-slate-500">
                {!equipmentIdForApi
                  ? "No equipment associated with this record."
                  : !frequencyCodeForApi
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
              />
            )}
          </div>
        </section>

        {/* 👇 NEW: Second User Department review (after Checklist) */}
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

        {/* HOD / Designee Review */}
        <section
          style={{
            display: activeTab === "engineer-review" ? "block" : "none",
          }}
        >
          <SectionHeader title="HOD / DESIGNEE REVIEW" />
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
                label="HOD / Designee Review Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isEngineerReviewEditable}
              />
            </Form.Item>
          </div>
        </section>

        {/* QA Approval */}
        <section
          style={{ display: activeTab === "qa-approval" ? "block" : "none" }}
        >
          <SectionHeader title="QA APPROVAL" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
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

        {/* Activity Log */}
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

export default AddendumPreventiveChildPanel;