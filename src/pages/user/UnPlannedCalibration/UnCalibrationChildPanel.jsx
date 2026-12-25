import { resolveEquipmentName } from "../../../utils/equipmentName";
import React, { useCallback, useEffect, useState, useRef } from "react";
import { Activity } from "lucide-react";
import { Form, DatePicker } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
dayjs.extend(customParseFormat);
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
import UserDynamicGrid from "../../../components/common/DataTable/UserDynamicGrid";
import "../../../components/ui/disabledFields.css";
import { addSingleAttachment, addMultipleAttachments } from "../../../components/common/Attachment/attachmentApi";
import { getProfile } from "../../../services/authApi";
import {
  getCalibrationUser,
  getAllEquipmentData,
  getCalibrationChildDetail,
  updateCalibrationChild,
  executeUnPlannedCalibrationChildActivity,
  calibrationManagmenDate,
} from "../../../services/usersApi/calibrationApi";
import SymbolicInput from "../../../components/common/SymbolicInput/SymbolicInput";
import { getAllActivites, getAllActivityLogs, getAllPermissions, getAllStages, prefetchStageActivities } from "../../../services/usersApi/workflowCommonApi";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";
import { CALIBRATED_BY_COLUMNS } from "../CalibrationPlanner/calibrationColumn";
import MasterInstrumentsGrid from "../CalibrationPlanner/MasterInstrumentsGrid";
const TABS = [
  { id: "management", label: "General Information", stageId: 26 },
  { id: "implementor", label: "HOD / Designee Review", stageId: 27 },
  { id: "qa-review", label: "QA Review & Approval", stageId: 28 },
  { id: "activity", label: "Activity Log" },
];
// When the record is at the Activity Log stage, open the first tab (General Information).
const ACTIVITY_LOG_STAGE_ID = 29;
const REQUIRED_FIELDS = [{ name: "shortDescription", label: "Short Description" }];
const ATTACHMENT_KEYS = [
  "attachment",
  "implementorAttachment",
  "qaReviewAttachment",
  "certificateAttachment",
];
const CALIBRATION_TYPE_OPTIONS = [
  { label: "In House", value: "In House" },
  { label: "Vendor", value: "Vendor" },
];
/** True when the saved record already has this process_data field. */
const hasProcessKey = (processData, key) => {
  const items = Array.isArray(processData)
    ? processData
    : processData && typeof processData === "object"
      ? Object.values(processData)
      : [];
  return items.some((item) => item?.key === key);
};

const CATEGORY_OPTIONS = [
    { label: "Non-Critical", value: "NC" },
    { label: "Critical", value: "C" },
    { label: "Indicative", value: "Indicative" },
];
/** Safe array coercion: returns `value` if it's already an array, `[]` otherwise. */
const asArray = (value) => (Array.isArray(value) ? value : []);
/** Extract an array from a variety of common API wrapper shapes. */
const extractArray = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.data)) return raw.data;
  if (Array.isArray(raw?.results)) return raw.results;
  if (Array.isArray(raw?.items)) return raw.items;
  if (raw && typeof raw === "object") {
    // Log unexpected shapes once so they're easy to spot in DevTools.
    // eslint-disable-next-line no-console
    console.warn("Unexpected array response shape:", raw);
  }
  return [];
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
// Normalise a backend date value into DD/MM/YYYY for the grid
const getQaVerifiedDate = (value) => {
  if (!value) return "";
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return dayjs(raw.slice(0, 10)).format("DD/MM/YYYY");
  }
  const parsed = dayjs(raw, "DD/MM/YYYY", true);
  return parsed.isValid() ? parsed.format("DD/MM/YYYY") : "";
};
// Robust dayjs parser
const toDayjs = (val) => {
  if (!val) return null;
  if (typeof val === "object" && val.$d !== undefined && typeof val.clone !== "function") {
    const parsed = dayjs(val.$d);
    return parsed.isValid() ? parsed : null;
  }
  if (dayjs.isDayjs(val) && typeof val.clone === "function") {
    return val.isValid() ? val.clone() : null;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;
    // Day-first first: the backend stores DD/MM/YYYY, and a generic parse
    // would read "08/12/2026" as 12 August instead of 8 December.
    const dmy = dayjs(trimmed, "DD/MM/YYYY", true);
    if (dmy.isValid()) return dmy;
    const generic = dayjs(trimmed);
    return generic.isValid() ? generic : null;
  }
  const d = dayjs(val);
  return d.isValid() ? d : null;
};
// Build row payload for a single grid (without wrapping in name)
const buildGridRows = (rows = []) => {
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
const buildGridPayload = (calibrationRows, testRows) => {
  return [
    { name: "calibrationResults", rows: buildGridRows(calibrationRows) },
    { name: "masterInstrumentsDetails", rows: buildGridRows(testRows) },
  ];
};
const getUserPair = (userId, users) => {
  const user = asArray(users).find((u) => String(u.id) === String(userId));
  return { id: user?.id || userId || "", name: user?.name || "" };
};
const buildProcessData = (values, systemValues, equipmentMap = {}) => {
  const systemFields = [
    // { key: "documentNumber", label: "Document Number" },
    // { key: "documentType", label: "Document Type" },
    { key: "recordNumber", label: "Record Number" },
    { key: "initiator", label: "Initiator" },
    { key: "dateOfInitiation", label: "Date of Initiation" },
    { key: "initiationDepartment", label: "Initiation Department" },
  ];
  const baseData = systemFields.map((field) => ({
    key: field.key,
    label: field.label,
    value: systemValues[field.key] || "",
  }));
  const otherFields = [
    "shortDescription", "instrumentName", "instrumentId", "location", "make", "model",
    "instrumentRange", "leastCount", "accuracy", "calibrationTestPoints", "operatingRange",
    "envTemperature", "envHumidity", "previousCalibrationDate", "nextCalibrationDate", "remarks",
    "comments", "attachment", "calibrationType", "certificateAttachment",
    "implementorComments", "implementorAttachment",
    "qaReviewComments", "qaReviewAttachment", "category"
  ];
  // Equipment Name exists only on Field Instrument children; keep it when saved.
  if (values.equipmentName) otherFields.splice(1, 0, "equipmentName");
  const labelMap = {
    shortDescription: "Short Description",
    equipmentName: "Equipment Name",
    instrumentName: "Instrument Name",
    instrumentId: "Equipment / Instrument ID No.",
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
    previousCalibrationDate: "Previous Calibration Date",
    nextCalibrationDate: "Next Calibration Date",
    comments: "Comments",
    remarks: "Remarks",
    attachment: "Attachment",
    calibrationType: "Type of Calibration",
    certificateAttachment: "Certificate",
    implementorComments: "HOD / Designee Review Comments",
    implementorAttachment: "HOD / Designee Review Attachment",
    qaReviewComments: "QA Review Comments",
    qaReviewAttachment: "QA Review Attachment",
  };
  otherFields.forEach((key) => {
    let value = values[key] !== undefined && values[key] !== null ? values[key] : "";
    if (ATTACHMENT_KEYS.includes(key)) {
      value = [];
    } else if (dayjs.isDayjs(value)) {
      value = value.format("DD/MM/YYYY");
    } else if (key === "instrumentName") {
      // Always send the Equipment / Instrument NAME, never the id.
      value = resolveEquipmentName(value, equipmentMap);
    }
    baseData.push({ key, label: labelMap[key] || key, value });
  });
  return baseData;
};
const UnCalibrationChildPanel = () => {
  const [activeTab, setActiveTab] = useState("management");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);
  const [workflowLoading, setWorkflowLoading] = useState(true);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [form] = Form.useForm();
  const calibrationTypeValue = Form.useWatch("calibrationType", form);
  const certificateKeySavedRef = useRef(false);
  const navigate = useNavigate();
  const { recordId } = useParams();
  const [workflowStages, setWorkflowStages] = useState([]);
  const [processId, setProcessId] = useState(6);
  const [activeStageId, setActiveStageId] = useState(null);
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLogsLoading, setActivityLogsLoading] = useState(false);
  const [canPerformActivity, setCanPerformActivity] = useState(false);
  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  // Set only for Field Instrument children (saved from the planner grid).
  const [savedEquipmentName, setSavedEquipmentName] = useState("");
  const equipmentMapRef = useRef(equipmentMap);
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [hodUsers, setHodUsers] = useState([]);
  const [qaReviewers, setQaReviewers] = useState([]);
  const [qaApprovers, setQaApprovers] = useState([]);
  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [loginUserId, setLoginUserId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [dateOfInitiation, setDateOfInitiation] = useState("");
  const [processName, setProcessName] = useState("");
  const [recordNumber, setRecordNumber] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [calibrationResultRows, setCalibrationResultRows] = useState([]);
  const [calibrationResultTest, setCalibrationResultTest] = useState([]);
  const [parentId, setParentId] = useState(null);
  // Keep both string (for payload) and dayjs (for grid)
  const [calibrationDoneDate, setCalibrationDoneDate] = useState("");
  const [formInitialValues, setFormInitialValues] = useState({});
  const [formReady, setFormReady] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false);
  const { showModal, setShowModal, confirmLeave, cancelLeave } =
    useUnsavedChanges(isDirty);
  const remarksValue = Form.useWatch("remarks", form);
  const isFetchingRef = useRef(false);
  useEffect(() => { equipmentMapRef.current = equipmentMap; }, [equipmentMap]);
  const STAGE_IDS = { management: 26, implementor: 27, qaApproval: 28 };
  const isStageEditable = (stageId) =>
    Number(activeStageId) === Number(stageId) &&
    canPerformActivity === true &&
    permissionsLoading === false;
  const isManagementEditable = isStageEditable(STAGE_IDS.management);
  const isImplementorEditable = isStageEditable(STAGE_IDS.implementor);
  const isQaApprovalEditable = isStageEditable(STAGE_IDS.qaApproval);
  // QA Review tab shares the same stage as QA Approval in this workflow.
  const isQaReviewEditable = isQaApprovalEditable;
  useEffect(() => {
    if (!isLoading && formReady && formInitialValues && Object.keys(formInitialValues).length > 0) {
      form.setFieldsValue(formInitialValues);
    }
  }, [isLoading, formReady, formInitialValues, form]);
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await getProfile();
        const profile = response?.data?.data;
        if (!profile) return;
        setLoginUserId(profile?.id || "");
      } catch (error) {
        console.error("Failed to fetch profile:", error);
      }
    };
    fetchProfile();
  }, []);
  // ✅ FIXED: guard against non-array response shapes
  useEffect(() => {
    const fetchEquipment = async () => {
      try {
        setEquipmentLoading(true);
        const response = await getAllEquipmentData();
        const raw = response?.data?.data;
        const data = extractArray(raw);
        const options = data.map((item) => ({
          value: item.id,
          label: item.instrument_name || item.name || `Instrument ${item.id}`,
        }));
        const map = {};
        data.forEach((item) => {
          if (item?.id !== undefined && item?.id !== null) {
            map[item.id] = item;
          }
        });
        setEquipmentOptions(options);
        setEquipmentMap(map);
      } catch (error) {
        console.error("Failed to fetch equipment:", error);
        toast.error("Could not load equipment list.");
        setEquipmentOptions([]);
        setEquipmentMap({});
      } finally {
        setEquipmentLoading(false);
      }
    };
    fetchEquipment();
  }, []);
  // ✅ FIXED: guard each list
  useEffect(() => {
    const fetchCalibrationUsers = async () => {
      try {
        setUsersLoading(true);
        const response = await getCalibrationUser();
        const data = response?.data?.data || {};
        setHodUsers(asArray(data?.hod));
        setQaReviewers(asArray(data?.qa_reviewer));
        setQaApprovers(asArray(data?.qa_approver));
      } catch (error) {
        console.error("Failed to fetch calibration users:", error);
        toast.error(error?.response?.data?.message || "Failed to load workflow users.");
        setHodUsers([]);
        setQaReviewers([]);
        setQaApprovers([]);
      } finally {
        setUsersLoading(false);
      }
    };
    fetchCalibrationUsers();
  }, []);

  const resolveInstrumentId = (val) => {
    if (val === undefined || val === null || val === "") return "";
    if (typeof val === "number") return val;
    if (typeof val === "string") {
      if (!isNaN(Number(val))) return Number(val);
      const found = Object.values(equipmentMapRef.current).find(
        (eq) => eq.instrument_name === val || eq.name === val
      );
      if (found) return found.id;
    }
    return val;
  };
  const fetchChildDetail = useCallback(async (isInitial = false) => {
    if (!recordId) { toast.error("Child record ID is missing."); return; }
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      allowDirtyTrackingRef.current = false;
      if (isInitial) setIsLoading(true);
      const response = await getCalibrationChildDetail(recordId);
      const data = response?.data?.data;
      if (!data) { toast.error("Unplanned Calibration Management record not found."); return; }
      setProcessId(data?.process_id || null);
      setActiveStageId(data?.stage?.id || data?.stage_id || null);
      // Start the stage activities now, not after the form has rendered.
      prefetchStageActivities(data?.stage?.id || data?.stage_id || null);
      setProcessName(data?.process?.name || "");
      setParentId(data?.parent_id || null);
      const processData = data?.process_data || [];
      const recNum = getProcessValue(processData, "recordNumber");
      const initiatorName = getProcessValue(processData, "initiator");
      const backendInitiatorId = data?.initiator?.id ?? data?.initiator_id ?? "";
      const backendInitiatorName = data?.initiator?.name ?? initiatorName ?? "";
      const initDate = getProcessValue(processData, "dateOfInitiation");
      const dept = getProcessValue(processData, "initiationDepartment");
      const shortDesc = getProcessValue(processData, "shortDescription");
      const instrumentName = getProcessValue(processData, "instrumentName");
      const equipmentName = getProcessValue(processData, "equipmentName");
      setSavedEquipmentName(equipmentName || "");
      const instrumentId = getProcessValue(processData, "instrumentId");
      const location = getProcessValue(processData, "location");
      const make = getProcessValue(processData, "make");
      const model = getProcessValue(processData, "model");
      const instrumentRange = getProcessValue(processData, "instrumentRange");
      const leastCount = getProcessValue(processData, "leastCount");
      const accuracy = getProcessValue(processData, "accuracy");
      const category = getProcessValue(processData, "category");
      const calibrationTestPoints = getProcessValue(processData, "calibrationTestPoints");
      const operatingRange = getProcessValue(processData, "operatingRange");
      const envTemperature = getProcessValue(processData, "envTemperature");
      const envHumidity = getProcessValue(processData, "envHumidity");
      const prevCalDate = getProcessValue(processData, "previousCalibrationDate");
      const nextCalDate = getProcessValue(processData, "nextCalibrationDate");
      const comments = getProcessValue(processData, "comments");
      const attachment = getProcessValue(processData, "attachment");
      const calibrationType = getProcessValue(processData, "calibrationType");
      const certificateAttachment = getProcessValue(processData, "certificateAttachment");
      certificateKeySavedRef.current = hasProcessKey(processData, "certificateAttachment");
      const implementorComments =
        getProcessValue(processData, "implementorComments") ||
        getProcessValue(processData, "implementor_review_comments");
      const implementorAttachment =
        getProcessValue(processData, "implementorAttachment") ||
        getProcessValue(processData, "implementor_review_attachment");
      const qaReviewComments =
        getProcessValue(processData, "qaReviewComments") ||
        getProcessValue(processData, "qa_review_comments");
      const qaReviewAttachment =
        getProcessValue(processData, "qaReviewAttachment") ||
        getProcessValue(processData, "qa_review_attachment");
      const remarks = getProcessValue(processData, "remarks");
      setRecordNumber(recNum || "");
      setInitiator(backendInitiatorName);
      setInitiatorId(backendInitiatorId);
      setDepartmentId(data?.department?.id || "");
      setInitiationDepartment(dept || data?.department?.name || "");
      setDateOfInitiation(initDate || data?.initiation_date || "");
      setShortDescription(shortDesc || "");
      const formData = {
        // documentNumber: "SMLJ/ENG/SOP-GEN/005/F08-02",
        // documentType: "Formats",
        recordNumber: recNum || "",
        initiator: backendInitiatorName || "",
        dateOfInitiation: initDate || data?.initiation_date || "",
        initiationDepartment: dept || data?.department?.name || "",
        shortDescription: shortDesc || "",
        equipmentName: equipmentName || "",
        instrumentName: resolveInstrumentId(instrumentName),
        instrumentId: instrumentId || "",
        location: location || "",
        make: make || "",
        model: model || "",
        instrumentRange: instrumentRange || "",
        leastCount: leastCount || "",
        accuracy: accuracy || "",
        calibrationTestPoints: calibrationTestPoints || "",
        operatingRange: operatingRange || "",
        envTemperature: envTemperature || "",
        envHumidity: envHumidity || "",
        category: category || "",
        previousCalibrationDate: toDayjs(prevCalDate),
        nextCalibrationDate: toDayjs(nextCalDate),
        hod: "",
        qaReviewer: "",
        qaApproval: "",
        comments: comments || "",
        remarks: remarks || null,
        attachment: asArray(attachment),
        calibrationType: calibrationType || null,
        certificateAttachment: Array.isArray(certificateAttachment) ? certificateAttachment : [],
        implementorComments: implementorComments || "",
        implementorAttachment: asArray(implementorAttachment),
        qaReviewComments: qaReviewComments || "",
        qaReviewAttachment: asArray(qaReviewAttachment),
      };
      setFormInitialValues(formData);
      form.setFieldsValue(formData);
      const qaVerifiedDateStr = getQaVerifiedDate(data?.qaVerifiedAt);
      setCalibrationDoneDate(qaVerifiedDateStr);
      const gridRecords = asArray(data?.grid_records);
      const allGridData = gridRecords.flatMap((rec) => asArray(rec?.grid_data));
      const calibrationRows = [];
      const testRows = [];
      allGridData.forEach((gridEntry) => {
        if (!gridEntry) return;
        const { name, rows } = gridEntry;
        const plainRows = asArray(rows).map((row) => {
          const plainRow = {};
          Object.keys(row).forEach((key) => {
            if (key === "row_id") plainRow.row_id = row.row_id;
            else if (
              row[key] &&
              typeof row[key] === "object" &&
              Object.prototype.hasOwnProperty.call(row[key], "value")
            ) {
              plainRow[key] = row[key].value;
            } else {
              plainRow[key] = row[key];
            }
          });
          return plainRow;
        });
        if (name === "calibrationResults") {
          calibrationRows.push(...plainRows);
        } else if (name === "masterInstrumentsDetails") {
          testRows.push(...plainRows);
        }
      });
      setCalibrationResultRows(calibrationRows);
      // Pass dayjs objects for date cells so DatePicker can render them
      setCalibrationResultTest(
        testRows.map((row) => ({
          ...row,
          calibrationdoneDATE: toDayjs(row.calibrationdoneDATE) || null,
        }))
      );
      setFormReady(true);
    } catch (error) {
      console.error("Failed to fetch child detail:", error);
      toast.error(error?.response?.data?.message || "Failed to load Unplanned Calibration Management record.");
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
      setIsDirty(false);
      // allow future user changes to mark dirty
      allowDirtyTrackingRef.current = false;
      requestAnimationFrame(() => {
        allowDirtyTrackingRef.current = true;
      });
    }
  }, [recordId, form]);
  useEffect(() => { fetchChildDetail(true); }, [fetchChildDetail]);
  // ✅ FIXED: guard stages array
  useEffect(() => {
    if (!processId) return;
    const fetchStages = async () => {
      try {
        setWorkflowLoading(true);
        const response = await getAllStages(processId);
        const stages = asArray(response?.data?.data);
        setWorkflowStages(stages.filter((stage) => stage?.is_active !== false));
      } catch (error) {
        console.error("Failed to fetch workflow stages:", error);
        toast.error(error?.response?.data?.message || "Failed to load workflow stages.");
        setWorkflowStages([]);
      } finally {
        setWorkflowLoading(false);
      }
    };
    fetchStages();
  }, [processId]);
  // ✅ FIXED: guard activities array
  useEffect(() => {
    if (!activeStageId) { setActivities([]); setActivitiesLoading(false); return; }
    const fetchActivities = async () => {
      try {
        setActivitiesLoading(true);
        const response = await getAllActivites(activeStageId);
        const activityList = asArray(response?.data?.data);
        setActivities(activityList.filter((activity) => activity?.is_active !== false));
      } catch (error) {
        console.error("Failed to fetch activities:", error);
        toast.error(error?.response?.data?.message || "Failed to load activities.");
        setActivities([]);
      } finally {
        setActivitiesLoading(false);
      }
    };
    fetchActivities();
  }, [activeStageId]);
  const fetchPermissions = useCallback(async () => {
    if (!recordId) { setCanPerformActivity(false); setPermissionsLoading(false); return; }
    try {
      setPermissionsLoading(true);
      const response = await getAllPermissions(recordId);
      const canPerform = response?.data?.data?.permission?.can_perform_action === true;
      setCanPerformActivity(canPerform);
    } catch (error) {
      console.error("Failed to fetch permissions:", error);
      setCanPerformActivity(false);
      toast.error(error?.response?.data?.message || "Failed to check activity permissions.");
    } finally {
      setPermissionsLoading(false);
    }
  }, [recordId]);
  // ✅ FIXED: guard activity logs array
  const fetchActivityLogs = useCallback(async () => {
    if (!recordId) { setActivityLogs([]); return; }
    try {
      setActivityLogsLoading(true);
      const response = await getAllActivityLogs(recordId, processId);
      setActivityLogs(asArray(response?.data?.data));
    } catch (error) {
      console.error("Failed to fetch activity history:", error);
      toast.error(error?.response?.data?.message || "Failed to load activity history.");
      setActivityLogs([]);
    } finally {
      setActivityLogsLoading(false);
    }
  }, [recordId, processId]);
  useEffect(() => { fetchActivityLogs(); }, [fetchActivityLogs]);
  useEffect(() => { fetchPermissions(); }, [fetchPermissions]);
  useEffect(() => {
    if (!activeStageId) return;
    const matchingTab = TABS.find((tab) => Number(tab.stageId) === Number(activeStageId));
    if (matchingTab) setActiveTab(matchingTab.id);
    else if (Number(activeStageId) === ACTIVITY_LOG_STAGE_ID) setActiveTab(TABS[0].id);
  }, [activeStageId]);
  const handleTabChange = (tabId) => {
    if (tabId === "activity") { setActiveTab(tabId); return; }
    setActiveTab(tabId);
  };
  /* Master Instruments → Name selected: send the current record_id and the picked
     instrument_id, then show the returned date in that row's Calibration Done Date. */
  const handleMasterInstrumentSelect = useCallback(
    async (instrumentId, rowIndex) => {
      // A new Name was picked: drop the previous instrument's date straight away,
      // so it never stays on screen when the new instrument has no date.
      setCalibrationResultTest((prevRows) =>
        prevRows.map((row, index) =>
          index === rowIndex ? { ...row, calibrationdoneDATE: null } : row
        )
      );
      if (!recordId || !instrumentId) return;
      try {
        const response = await calibrationManagmenDate({
          record_id: recordId,
          instrument_id: instrumentId,
        });
        const calibrationDate = response?.data?.data?.calibration_done_date;
        // No date for this instrument: the field stays empty.
        if (!calibrationDate) return;
        const parsedDate = dayjs(calibrationDate, ["DD/MM/YYYY", "YYYY-MM-DD"], true);
        if (!parsedDate.isValid()) return;
        setCalibrationResultTest((prevRows) =>
          prevRows.map((row, index) =>
            // Apply only if the row still has this instrument (the user may
            // have picked another one while the request was running).
            index === rowIndex && String(row.name) === String(instrumentId)
              ? { ...row, calibrationdoneDATE: parsedDate }
              : row
          )
        );
      } catch (error) {
        console.error("Failed to fetch instrument calibration history:", error);
        toast.error(
          error?.response?.data?.message || "Failed to fetch instrument calibration history."
        );
      }
    },
    [recordId]
  );
  // Master Instruments: Calibration Done Date comes only from the instrument API
  // (on Name select) or from the saved grid value; it is never overridden.
  const handleCalibrationTestChange = useCallback((rows = []) => {
    setCalibrationResultTest(asArray(rows));
  }, []);
  const systemValues = {
    // documentNumber: "SMLJ/ENG/SOP-GEN/005/F08-02",
    // documentType: "Formats",
    recordNumber: recordNumber,
    initiator: initiator,
    dateOfInitiation: dateOfInitiation,
    initiationDepartment: initiationDepartment,
  };
  const handleSave = async () => {
    if (isSaving || isLoading || usersLoading) return;
    const values = form.getFieldsValue(true);
    const missing = REQUIRED_FIELDS.filter((field) => {
      const val = values[field.name];
      if (typeof val === "string") return !val.trim();
      return val === undefined || val === null || val === "";
    });
    if (missing.length > 0) {
      const names = missing.map((f) => f.label).join(", ");
      toast.error(`Required fields missing: ${names}`);
      form.setFields(missing.map((f) => ({ name: f.name, errors: [`${f.label} is required`] })));
      setActiveTab("management");
      return;
    }
    form.submit();
  };
  const handleSaveBeforeActivity = async () => {
    if (isSaving || isLoading || usersLoading || !recordId) {
      return false;
    }
    const values = form.getFieldsValue(true);
    const missing = REQUIRED_FIELDS.filter((field) => {
      const value = values[field.name];
      if (typeof value === "string") return !value.trim();
      return value === undefined || value === null || value === "";
    });
    if (missing.length > 0) {
      const names = missing.map((field) => field.label).join(", ");
      toast.error(`Required fields missing: ${names}`);
      form.setFields(
        missing.map((field) => ({
          name: field.name,
          errors: [`${field.label} is required`],
        }))
      );
      setActiveTab("management");
      return false;
    }
    try {
      const validatedValues = await form.validateFields();
      return await handleSubmit(validatedValues);
    } catch (error) {
      if (error?.errorFields) {
        const firstError = error.errorFields[0];
        if (firstError?.errors?.[0]) {
          toast.error(firstError.errors[0]);
        }
        if (firstError?.name?.length) {
          const fieldName = firstError.name[0];
          if (["implementorComments", "implementorAttachment"].includes(fieldName)) {
            setActiveTab("implementor");
          } else if (["qaReviewComments", "qaReviewAttachment"].includes(fieldName)) {
            setActiveTab("qa-review");
          } else {
            setActiveTab("management");
          }
        }
        return false;
      }
      console.error("Save before activity failed:", error);
      return false;
    }
  };
  // The backend links an uploaded file to a form field only when that field is
  // already saved on the record. Save once first if Certificate is not saved yet.
  const uploadCertificate = async (params) => {
    if (!certificateKeySavedRef.current) {
      const saved = await handleSubmit(form.getFieldsValue(true));
      if (saved !== true) {
        throw new Error("Please update the form before uploading the certificate.");
      }
    }
    return addMultipleAttachments(params);
  };
  const handleSubmit = async (values) => {
    if (isSaving || !recordId) return;
    try {
      setIsSaving(true);
      const allFormValues = form.getFieldsValue(true);
      const mergedValues = { ...allFormValues, ...values };
      const processData = buildProcessData(mergedValues, systemValues, equipmentMapRef.current);
      const gridData = buildGridPayload(calibrationResultRows, calibrationResultTest);
      const payload = {
        process_id: Number(processId),
        stage_id: Number(activeStageId),
        department_id: Number(departmentId),
        initiator_id: Number(initiatorId),
        initiator_name: initiator,
        short_description: mergedValues.shortDescription || "",
        initiation_date: dayjs(mergedValues.dateOfInitiation || dateOfInitiation).format(
          "DD/MM/YYYY HH:mm"
        ),
        process_data: processData,
        gridData: gridData,
        checklistData: [],
      };
      const response = await updateCalibrationChild(recordId, payload);
      if (response?.data?.success || response?.data?.status === true) {
        toast.success("Unplanned Calibration Management updated successfully.");
        await fetchChildDetail();
        // Independent of each other — fetch together.
        await Promise.all([fetchPermissions(), fetchActivityLogs()]);
        return true;
      }
      toast.error(response?.data?.message || "Failed to update child calibration.");
      return false;
    } catch (error) {
      console.error("Update failed:", error);
      toast.error(error?.response?.data?.message || "Failed to update child calibration.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };
  const handleActivitySuccess = async () => {
    try {
      await fetchChildDetail();
      // Independent of each other — fetch together.
      await Promise.all([fetchPermissions(), fetchActivityLogs()]);
    } catch (error) {
      console.error("Failed to refresh after activity:", error);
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
  navigate("/user/calibration-management-dashboard", { replace: true });
};
const handleSaveAndExit = async () => {
  if (isSaving) return;
  setShowModal(false);
  // Same required-field guard as handleSave (REQUIRED_FIELDS is
  // currently [] so this is a no-op today, but keeps behaviour aligned)
  const values = form.getFieldsValue(true);
  const missing = REQUIRED_FIELDS.filter((field) => {
    const val = values[field.name];
    if (typeof val === "string") return !val.trim();
    return val === undefined || val === null || val === "";
  });
  if (missing.length > 0) {
    const names = missing.map((f) => f.label).join(", ");
    toast.error(`Required fields missing: ${names}`);
    form.setFields(
      missing.map((f) => ({
        name: f.name,
        errors: [`${f.label} is required`],
      }))
    );
    setActiveTab("management");
    return;
  }
  try {
    const validatedValues = await form.validateFields();
    const ok = await handleSubmit(validatedValues);
    if (ok === true) {
      confirmLeave();
      navigate("/user/calibration-management-dashboard", { replace: true });
    }
  } catch (err) {
    const firstError = err?.errorFields?.[0];
    if (firstError?.errors?.[0]) toast.error(firstError.errors[0]);
    // Jump to the tab that owns the offending field
    if (firstError?.name?.length) {
      const fieldName = firstError.name[0];
      if (["implementorComments", "implementorAttachment"].includes(fieldName)) {
        setActiveTab("implementor");
      } else if (
        ["qaReviewComments", "qaReviewAttachment"].includes(fieldName)
      ) {
        setActiveTab("qa-review");
      } else {
        setActiveTab("management");
      }
    }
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
      <div className="mb-2 space-y-2">
        <ProcessStage
          stages={workflowStages}
          activeStageId={activeStageId}
          loading={workflowLoading}
          cancelledStageId={30}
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
              auditRoute={"/user/unplanned-calibration-management-audit"}
              recordId={recordId}
              userId={loginUserId}
              activityApi={executeUnPlannedCalibrationChildActivity}
              onActivitySuccess={handleActivitySuccess}
              onBeforeActivity={handleSaveBeforeActivity}
              canPerformActivity={canPerformActivity}
              permissionsLoading={permissionsLoading}
              // onExit={() => navigate("/user/calibration-management-dashboard")}
              onExit={handleCancel}
            />
          </div>
        </div>
      </div>
      <div className="mb-6">
        <ProcessTabs tabs={TABS} activeTab={activeTab} onTabChange={handleTabChange} />
      </div>
      <Form
        form={form}
        initialValues={formInitialValues}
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
        onValuesChange={() => {
          if (allowDirtyTrackingRef.current) setIsDirty(true);
        }}
        className="w-full [&_.ant-form-item-label>label]:!text-[12px] [&_.ant-form-item-label>label]:!font-semibold [&_.ant-form-item-label]:!pb-1.5 [&_.ant-form-item-explain-error]:!text-[11px]"
      >
        {/* Management tab */}
        <section style={{ display: activeTab === "management" ? "block" : "none" }}>
          <SectionHeader title="SYSTEM INFORMATION" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            {/* <Form.Item name="documentNumber" label="Document Number" className="!mb-4">
              <FormDisabledInput />
            </Form.Item>
            <Form.Item name="documentType" label="Document Type" className="!mb-4">
              <FormDisabledInput />
            </Form.Item> */}
            <Form.Item name="recordNumber" label="Record Number" className="!mb-4">
              <FormDisabledInput />
            </Form.Item>
            <Form.Item name="initiator" label="Initiator" className="!mb-4">
              <FormDisabledInput />
            </Form.Item>
            <Form.Item name="dateOfInitiation" label="Date of Initiation" className="!mb-4">
              <FormDisabledInput />
            </Form.Item>
            <Form.Item name="initiationDepartment" label="Initiation Department" className="!mb-4">
              <FormDisabledInput />
            </Form.Item>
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
              <FormTextArea rows={3} placeholder="Enter short description" disabled={!isManagementEditable} />
            </Form.Item>
          </div>
          <div className="my-9 h-px w-full bg-slate-200" />
          <SectionHeader title="INSTRUMENT / EQUIPMENT DETAILS" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item name="previousCalibrationDate" label="Calibration Done Date" className="!mb-4">
              <DatePicker className="w-full" format="DD/MM/YYYY" placeholder="Select date" disabled />
            </Form.Item>
            <Form.Item name="nextCalibrationDate" label="Calibration Next Due Date" className="!mb-4">
              <DatePicker className="w-full" format="DD/MM/YYYY" placeholder="Select date" disabled />
            </Form.Item>
            {savedEquipmentName && (
              <Form.Item name="equipmentName" label="Equipment Name" className="!mb-4">
                <FormInput disabled />
              </Form.Item>
            )}
            <Form.Item name="instrumentName" label="Instrument Name" className="!mb-4">
              <FormSelect
                placeholder={equipmentLoading ? "Loading..." : "Select Instrument"}
                options={equipmentOptions}
                // disabled={equipmentLoading || !isManagementEditable}
                disabled
              />
            </Form.Item>
            <Form.Item name="instrumentId" label="Equipment / Instrument ID No." className="!mb-4">
              <FormInput placeholder="e.g. EQ-001" 
              // disabled={!isManagementEditable}
              disabled
               />
            </Form.Item>
            <Form.Item name="make" label="Make" className="!mb-4">
              <FormInput placeholder="e.g. Fluke" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="instrumentRange" label="Instrument Range" className="!mb-4">
              <SymbolicInput placeholder="e.g. 0-1000 V" defaultDiscipline="Range" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="model" label="Sr.No/ Model No." className="!mb-4">
              <FormInput placeholder="e.g. 87V" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="operatingRange" label="Operating Range" className="!mb-4">
              <SymbolicInput placeholder="e.g. 0-500 V" defaultDiscipline="Operating Range" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="leastCount" label="Least Count" className="!mb-4">
              <SymbolicInput placeholder="e.g. 0.01" defaultDiscipline="Least Count" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="accuracy" label="Accuracy" className="!mb-4">
              <SymbolicInput placeholder="e.g. ±0.5%" defaultDiscipline="Accuracy" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="calibrationTestPoints" label="Calibration test points" className="!mb-4">
              <SymbolicInput placeholder="e.g. 0, 50, 100" defaultDiscipline="Test Points" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="location" label="Location" className="!mb-4">
              <FormInput placeholder="Lab A, Room 101" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="envTemperature" label="Environmental Condition Temperature" className="!mb-4">
              <SymbolicInput placeholder="e.g. 25" defaultDiscipline="Temperature" fixedUnit="°C" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="envHumidity" label="Environmental Condition Relative Humidity" className="!mb-4">
              <SymbolicInput placeholder="e.g. 45% RH ± 5%" defaultDiscipline="Relative Humidity" fixedUnit="%RH" disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item
              name="category"
              label="Category"
              className="!mb-4"
          >
              <FormSelect
                  placeholder="Select Category"
                  options={CATEGORY_OPTIONS}
                  disabled={!isManagementEditable}
              />
          </Form.Item>
            <Form.Item name="calibrationType" label="Type of Calibration" className="!mb-4">
              <FormSelect
                placeholder="Select Type of Calibration"
                options={CALIBRATION_TYPE_OPTIONS}
                disabled={!isManagementEditable}
              />
            </Form.Item>
            {calibrationTypeValue === "Vendor" ? (
              <Form.Item name="certificateAttachment" label="Certificate" valuePropName="value" className="!mb-4 md:col-span-2">
                <FormAttachment
                  multiple={true}
                  recordId={recordId}
                  attachmentField="certificateAttachment"
                  label="Certificate"
                  uploadApi={uploadCertificate}
                  disabled={!isManagementEditable}
                />
              </Form.Item>
            ) : null}
          </div>
          <div className="my-9 h-px w-full bg-slate-200" />
          <SectionHeader title="CALIBRATION RESULT" />
          <div className="mt-4">
            <UserDynamicGrid
              name="Calibration Results"
              description="Parameter-wise calibration results"
              columns={CALIBRATED_BY_COLUMNS}
              value={calibrationResultRows}
              // onChange={setCalibrationResultRows}
              onChange={(rows) => {
              setCalibrationResultRows(rows);
              if (allowDirtyTrackingRef.current) setIsDirty(true);
            }}
              allowAdd={isManagementEditable}
              allowDelete={isManagementEditable}
              disabled={!isManagementEditable}
              addButtonLabel="Add Parameter"
              minRows={0}
              rowKey="_rowId"
            />
          </div>
          <div className="mt-4">
            <MasterInstrumentsGrid
              onInstrumentSelect={handleMasterInstrumentSelect}
              name="Master Instruments Details"
              value={calibrationResultTest}
              // onChange={handleCalibrationTestChange}
              onChange={(rows) => {
              handleCalibrationTestChange(rows);
              if (allowDirtyTrackingRef.current) setIsDirty(true);
            }}
              allowAdd={isManagementEditable}
              allowDelete={isManagementEditable}
              disabled={!isManagementEditable}
              addButtonLabel="Add Parameter"
              minRows={0}
            />
          </div>
          <div className="my-9 h-px w-full bg-slate-200" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            {/* REMARKS FIELD */}
            <Form.Item
              name="remarks"
              label="Result"
              className="!mb-4 md:col-span-2"
              // rules={[{ required: true, message: "Please select Pass or Fail" }]}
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
                disabled={!isManagementEditable}
              />
            </Form.Item>
            {/* COMMENTS FIELD */}
            <Form.Item
              name="comments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your comments." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea rows={4} placeholder="Additional comments..." disabled={!isManagementEditable} />
            </Form.Item>
            <Form.Item name="attachment" label="Attachment" valuePropName="value" className="!mb-4 md:col-span-2">
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="attachment"
                label="Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isManagementEditable}
              />
            </Form.Item>
          </div>
        </section>
        {/* Implementor tab */}
        <section style={{ display: activeTab === "implementor" ? "block" : "none" }}>
          <SectionHeader title="HOD / DESIGNEE REVIEW" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="implementorComments"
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
                placeholder="Enter HOD / Designee review comments..."
                disabled={!isImplementorEditable}
              />
            </Form.Item>
            <Form.Item name="implementorAttachment" label="Attachment" valuePropName="value" className="!mb-4 md:col-span-2">
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="implementorAttachment"
                label="HOD / Designee Review Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isImplementorEditable}
              />
            </Form.Item>
          </div>
        </section>
        {/* QA Review tab */}
        <section style={{ display: activeTab === "qa-review" ? "block" : "none" }}>
          <SectionHeader title="QA REVIEW & APPROVAL" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="qaReviewComments"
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
                placeholder="Enter QA review and approval comments..."
                disabled={!isQaReviewEditable && !isQaApprovalEditable}
              />
            </Form.Item>
            <Form.Item name="qaReviewAttachment" label="Attachment" valuePropName="value" className="!mb-4 md:col-span-2">
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="qaReviewAttachment"
                label="QA Review Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isQaReviewEditable && !isQaApprovalEditable}
              />
            </Form.Item>
          </div>
        </section>
        {/* Activity Log tab */}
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
                    <p className="text-[13px] font-semibold text-[#3E4A5C]">Activity Name</p>
                    <p className="mt-1 text-[14px] font-semibold text-[#182234]">
                      {log.activity_name || "—"}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#3E4A5C]">Performed By</p>
                      <div className="flex min-h-11 items-center rounded-md border border-[#DCE3EA] bg-[#F3F4F6] px-3">
                        <span className="text-[14px] text-[#526071]">{log.performed_by || "—"}</span>
                      </div>
                    </div>
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#3E4A5C]">Date Performed</p>
                      <div className="flex min-h-11 items-center rounded-md border border-[#DCE3EA] bg-[#F3F4F6] px-3">
                        <span className="text-[14px] text-[#526071]">{log.performed_at || "—"}</span>
                      </div>
                    </div>
                    <div>
                      <p className="mb-1 text-[13px] font-semibold text-[#3E4A5C]">Comments</p>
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
        isSaving={isSaving || isLoading || usersLoading}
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
export default UnCalibrationChildPanel;
