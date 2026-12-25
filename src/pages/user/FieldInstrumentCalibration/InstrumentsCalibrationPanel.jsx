import { getDisabledMasterItems } from "../../../utils/disabledMasterItems";
import { isClientOnlyRowKey, withApiFilledFields } from "../../../utils/apiFieldLock";
import React, { useCallback, useEffect, useState, useRef } from "react";
import { Form, Input, Select } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import ProcessStage from "../../../components/common/ProcesStageTabs/ProcessStage";
import ProcessActivities from "../../../components/common/ProcesStageTabs/ProcessActivities";
import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormInput from "../../../components/common/Form/FormInput";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormDisabledInput from "../../../components/common/Form/FormDisabledInput";
import FormAttachment from "../../../components/common/Attachment/FormAttachment";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";
import "../../../components/common/ProcesStageTabs/Scrollerbar.css";
import "../../../components/ui/disabledFields.css";

import { getProfile } from "../../../services/authApi";
import {
  getInstrumentCalibrationDetail,
  executeInstrumentCalibrationActivity,
  updateInstrumentCalibration,
} from "../../../services/usersApi/instrumentCalibration";
import { getCalibrationUser } from "../../../services/usersApi/calibrationApi";
import { addMultipleAttachments } from "../../../components/common/Attachment/attachmentApi";
import {
  getAllActivites,
  getAllActivityLogs,
  getAllPermissions,
  getAllStages,
  getAllDepartments,
  getAllDepartmentMasters,
  getAllDepartmentMastersGlobal, prefetchStageActivities } from "../../../services/usersApi/workflowCommonApi";
import InstrumentCalibrationGrid from "./InstrumentCalibrationGrid";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";

dayjs.extend(customParseFormat);

const TABS = [
  { id: "general", label: "General Information", stageId: 12 },
  { id: "hod", label: "HOD / Designee Review (Engineering Dept)", stageId: 13 },
  { id: "user-dept-review", label: "User Department Review (User Dept)", stageId: 14 },
  { id: "qa-review", label: "QA Approval Review", stageId: 15 },
  { id: "activity", label: "Activity Log" },
];
// When the record is at the Activity Log stage, open the first tab (General Information).
const ACTIVITY_LOG_STAGE_ID = 16;

const REQUIRED_FIELDS = [
  { name: "shortDescription", label: "Short Description" },
  { name: "instrumentType", label: "Instrument Type" },
  { name: "selectedDeptId", label: "Select Department" },
];

const GRID_LABELS = {
  equipmentName: "Equipment Name",
  instrumentName: "Instrument Name",
  instrumentId: "Instrument ID No.",
  make: "Make",
  modelNo: "Sr. No./ Model No.",
  leastCount: "Least Count",
  location: "Location",
  accuracy: "Accuracy",
  instrumentRange: "Instrument Range",
  operatingRange: "Operating Range",
  calibrationTestPoint: "Calibration test point",
  category: "*Category",
  calibrationNextDueDate: "Calibration Next Due Date",
  calibrationDoneDate: "Calibration Done Date",
  remark: "Remarks",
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

const buildGridPayload = (rows = []) => {
  return rows.map((row, index) => {
    const rowData = { row_id: row.row_id ?? index + 1 };
    Object.keys(row).forEach((key) => {
      if (key === "row_id") return;
      if (isClientOnlyRowKey(key)) return;
      let value = row[key] !== undefined && row[key] !== null ? row[key] : "";

      if (["calibrationNextDueDate", "calibrationDoneDate"].includes(key) && value) {
        value = dayjs(value).format("DD/MM/YYYY");
      }

      rowData[key] = { key, label: GRID_LABELS[key] || key, value };
    });
    return rowData;
  });
};

const buildProcessData = (values, systemFields) => [
  ...systemFields.map((field) => ({ key: field.name, label: field.label, value: values?.[field.name] || "" })),
  {
    key: "master_department",
    label: "Select Department",
    value: values?.selectedDeptId ? Number(values.selectedDeptId) : null,
  },
  {
    key: "instrumentType",
    label: "Instrument Type",
    value: values?.instrumentType || "",
  },
  { key: "short_description", label: "Short Description", value: values?.shortDescription || "" },
  { key: "year", label: "Year", value: values?.year || "" },
  { key: "block", label: "Block", value: values?.block || "" },
  { key: "area", label: "Area", value: values?.area || "" },
  { key: "comment", label: "Comments", value: values?.comments || "" },
  { key: "attachment", label: "Attachment", value: [] },
  { key: "hod_review_comments", label: "HOD / Designee Review Comments", value: values?.hodReviewComments || "" },
  { key: "hod_review_attachment", label: "HOD / Designee Review Attachment", value: [] },
  // 👇 NEW: Select User Department
  {
    key: "user_dept_selected_department",
    label: "Select User Department",
    value: values?.userDeptSelectedDeptId ? Number(values.userDeptSelectedDeptId) : null,
  },
  { key: "user_dept_review_comments", label: "User Dept Review Comments", value: values?.userDeptReviewComments || "" },
  { key: "user_dept_review_attachment", label: "User Dept Review Attachment", value: values?.userDeptReviewAttachment || [] },
  { key: "qa_review_comments", label: "QA Review Comments", value: values?.qaReviewComments || "" },
  { key: "qa_review_attachment", label: "QA Review Attachment", value: [] },
];

const validateCalibrationForm = (form, storedRequired) => {
  const values = form.getFieldsValue();
  const currentType = values?.instrumentType;

  return REQUIRED_FIELDS.filter((field) => field.name === "shortDescription").filter((field) => {
    if (field.name === "selectedDeptId" && currentType !== "Field Instrument") {
      return false;
    }

    let value = values?.[field.name];
    if (value === undefined || value === null || value === "") value = storedRequired[field.name];
    if (typeof value === "string") return !value.trim();
    return value === undefined || value === null || value === "";
  });
};

const InstrumentCalibrationPanel = () => {
  const [activeTab, setActiveTab] = useState("general");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);
  const [workflowLoading, setWorkflowLoading] = useState(true);
  const [workflowStages, setWorkflowStages] = useState([]);
  const [processId, setProcessId] = useState(3);
  const [activeStageId, setActiveStageId] = useState(null);
  // Instruments / equipment disabled in their master: their Child button stays disabled.
  const [disabledMasterItems, setDisabledMasterItems] = useState([]);
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLogsLoading, setActivityLogsLoading] = useState(false);
  const [canPerformActivity, setCanPerformActivity] = useState(false);
  const [permissionsLoading, setPermissionsLoading] = useState(true);

  const [calibrationRows, setCalibrationRows] = useState([]);

  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const equipmentMapRef = useRef({});

  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [loginUserId, setLoginUserId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [dateOfInitiation, setDateOfInitiation] = useState("");
  const [processName, setProcessName] = useState("");
  const [hodUsers, setHodUsers] = useState([]);
  const [qaReviewers, setQaReviewers] = useState([]);
  const [userRoles, setUserRoles] = useState([]);

  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false);

  const { showModal, setShowModal, confirmLeave, cancelLeave } =
  useUnsavedChanges(isDirty);

  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { recordId } = useParams();
  const isFetchingRef = useRef(false);
  const requiredValuesRef = useRef({ shortDescription: "", selectedDeptId: "", instrumentType: "" });

  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);

  const instrumentTypeWatch = Form.useWatch("instrumentType", form);
  const selectedDeptIdWatch = Form.useWatch("selectedDeptId", form);

  useEffect(() => {
    equipmentMapRef.current = equipmentMap;
  }, [equipmentMap]);

  const isStageEditable = (stageId) => Number(activeStageId) === Number(stageId) && canPerformActivity === true && permissionsLoading === false;
  const isGeneralEditable = isStageEditable(12);
  const isHodEditable = isStageEditable(13);
  const isUserDeptEditable = isStageEditable(14);
  const isQaReviewEditable = isStageEditable(15);

  const canCreateChild =
    Number(activeStageId) === 16 &&
    userRoles.some((role) => String(role).toLowerCase() === "executor");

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
    const fetchCalibrationUsers = async () => {
      try {
        setUsersLoading(true);
        const response = await getCalibrationUser();
        const data = response?.data?.data || {};
        setHodUsers(data?.hod || []);
        setQaReviewers(data?.qa_reviewer || []);
      } catch (error) {
        console.error("Failed to fetch calibration users:", error);
        toast.error(error?.response?.data?.message || "Failed to load workflow users.");
        setHodUsers([]);
        setQaReviewers([]);
      } finally {
        setUsersLoading(false);
      }
    };
    fetchCalibrationUsers();
  }, []);

  useEffect(() => {
    let isCurrent = true;

    const fetchEquipment = async () => {
      setEquipmentOptions([]);
      setEquipmentMap({});
      equipmentMapRef.current = {};

      if (!instrumentTypeWatch) {
        setEquipmentLoading(false);
        return;
      }

      const requiresDept = instrumentTypeWatch === "Field Instrument";

      if (requiresDept && !selectedDeptIdWatch) {
        setEquipmentLoading(false);
        return;
      }

      const typeMap = {
        "Master Instrument": "instrument_masters",
        "Field Instrument": "field_instrument_master",
        "Spare Instrument": "spare_instrument_master",
      };

      const apiType = typeMap[instrumentTypeWatch];
      if (!apiType) {
        setEquipmentLoading(false);
        return;
      }

      try {
        setEquipmentLoading(true);

        let response;
        if (requiresDept) {
          response = await getAllDepartmentMasters(selectedDeptIdWatch, apiType);
        } else {
          response = await getAllDepartmentMastersGlobal(apiType);
        }

        if (!isCurrent) return;

        const data = response?.data?.data || [];

        const options = data.map((item) => ({
          value: String(item.id),
          label: item.equipment_name || item.instrument_name || item.name || "",
        }));

        const map = {};
        data.forEach((item) => {
          map[String(item.id)] = item;
        });

        setEquipmentOptions(options);
        setEquipmentMap(map);
        equipmentMapRef.current = map;

      } catch (error) {
        if (!isCurrent) return;
        console.error("Failed to fetch equipment:", error);
        toast.error("Could not load equipment list.");
      } finally {
        if (isCurrent) {
          setEquipmentLoading(false);
        }
      }
    };

    fetchEquipment();
    return () => { isCurrent = false; };
  }, [instrumentTypeWatch, selectedDeptIdWatch]);

  const fetchCalibrationDetail = useCallback(
    async (isInitial = false) => {
      if (!recordId) { toast.error("Record ID is missing."); return; }
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        allowDirtyTrackingRef.current = false;
        if (isInitial) setIsLoading(true);

        const response = await getInstrumentCalibrationDetail(recordId);
        const responseData = response?.data?.data;
        if (!responseData) { toast.error("Field Instrument Calibration record not found."); return; }

        setProcessId(responseData?.process_id || null);
        const backendStageId = responseData?.stage?.id || responseData?.stage_id || null;
        setActiveStageId(backendStageId);
        setDisabledMasterItems(getDisabledMasterItems(responseData));
        // Start the stage activities now, not after the form has rendered.
        prefetchStageActivities(backendStageId);
        setProcessName(responseData?.process?.name || "Addendum Planner");
        const processData = responseData?.process_data || [];

        const recordNumber = getProcessValue(processData, "recordNumber");
        // const documentNumber = getProcessValue(processData, "documentNumber");
        // const documentType = getProcessValue(processData, "documentType");
        const processInitiator = getProcessValue(processData, "initiator");
        const processDateOfInitiation = getProcessValue(processData, "dateOfInitiation");
        const dueDate = getProcessValue(processData, "dueDate");
        const processDepartment = getProcessValue(processData, "initiationDepartment");
        const masterDepartmentId = getProcessValue(processData, "master_department");
        const instrumentType = getProcessValue(processData, "instrumentType");
        const shortDescription = getProcessValue(processData, "short_description");
        const comments = getProcessValue(processData, "comment");
        const attachment = getProcessValue(processData, "attachment");
        const year = getProcessValue(processData, "year");
        const block = getProcessValue(processData, "block");
        const area = getProcessValue(processData, "area");
        const hodReviewComments = getProcessValue(processData, "hod_review_comments");
        const hodReviewAttachment = getProcessValue(processData, "hod_review_attachment");
        // 👇 NEW: read User Dept selected department
        const userDeptSelectedDeptId = getProcessValue(processData, "user_dept_selected_department");
        const userDeptReviewComments = getProcessValue(processData, "user_dept_review_comments");
        const userDeptReviewAttachment = getProcessValue(processData, "user_dept_review_attachment");
        const qaReviewComments = getProcessValue(processData, "qa_review_comments");
        const qaReviewAttachment = getProcessValue(processData, "qa_review_attachment");

        const backendInitiatorId = responseData?.initiator?.id ?? responseData?.initiator_id ?? "";
        const backendInitiatorName = responseData?.initiator?.name ?? processInitiator ?? "";

        setInitiatorId(backendInitiatorId);
        setInitiator(backendInitiatorName);
        setDepartmentId(responseData?.department?.id || responseData?.department_id || "");
        setInitiationDepartment(responseData?.department?.name || processDepartment || "");
        setDateOfInitiation(processDateOfInitiation || responseData?.initiation_date || "");

        requiredValuesRef.current = {
          shortDescription: shortDescription || "",
          selectedDeptId: masterDepartmentId || null,
          instrumentType: instrumentType || "",
        };

        form.setFieldsValue({
          recordNumber,
          // documentNumber,
          // documentType,
          initiator: backendInitiatorName,
          dateOfInitiation: processDateOfInitiation || responseData?.initiation_date || "",
          dueDate,
          initiationDepartment: responseData?.department?.name || processDepartment || "",
          selectedDeptId: masterDepartmentId || null,
          instrumentType: instrumentType || null,
          shortDescription,
          year,
          block,
          area,
          comments,
          attachment: attachment || [],
          hodReviewComments,
          hodReviewAttachment: hodReviewAttachment || [],
          // 👇 NEW: set User Dept selected department
          userDeptSelectedDeptId: userDeptSelectedDeptId ? Number(userDeptSelectedDeptId) : null,
          userDeptReviewComments,
          userDeptReviewAttachment: userDeptReviewAttachment || [],
          qaReviewComments,
          qaReviewAttachment: qaReviewAttachment || [],
        });

        const currentEquipmentMap = equipmentMapRef.current;
        const gridRows = (responseData?.grid_records || []).flatMap((record) => record?.grid_data || []);

        const rawRows = gridRows.map((item) => {
          const row = {};
          Object.keys(item).forEach((key) => {
            if (key === "row_id") row.row_id = item.row_id;
            else if (item[key] && typeof item[key] === "object" && Object.prototype.hasOwnProperty.call(item[key], "value")) row[key] = item[key].value;
            else row[key] = item[key];
          });
          return row;
        });

        const normalizedRows = rawRows.map((row, index) => {
          const newRow = withApiFilledFields({ ...row, isFromApi: true, row_id: row.row_id ?? index + 1 });

          if (!newRow.equipmentDbId && newRow.equipmentName && currentEquipmentMap) {
            const found = Object.values(currentEquipmentMap).find(
              (eq) =>
                eq.equipment_name === newRow.equipmentName ||
                eq.instrument_name === newRow.equipmentName ||
                eq.name === newRow.equipmentName
            );
            if (found) newRow.equipmentDbId = String(found.id);
          }

          Object.keys(newRow).forEach((k) => {
            if (k === "calibrationNextDueDate" || k === "calibrationDoneDate") {
              if (newRow[k]) {
                const parsed = dayjs(newRow[k], "DD/MM/YYYY");
                if (parsed.isValid()) newRow[k] = parsed.format("YYYY-MM-DD");
              }
            }
          });

          return newRow;
        });

        setCalibrationRows(normalizedRows);
      } catch (error) {
        console.error("Failed to fetch detail:", error);
        toast.error(error?.response?.data?.message || "Failed to load record.");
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

  useEffect(() => { fetchCalibrationDetail(true); }, [fetchCalibrationDetail]);

  useEffect(() => {
    if (!processId) return;
    const fetchStages = async () => {
      try {
        setWorkflowLoading(true);
        const response = await getAllStages(processId);
        const stages = response?.data?.data || [];
        const activeStages = stages.filter((stage) => stage?.is_active !== false);
        setWorkflowStages(activeStages);
      } catch (error) {
        console.error("Failed to fetch workflow stages:", error);
        toast.error(error?.response?.data?.message || "Failed to load workflow stages.");
        setWorkflowStages([]);
      } finally { setWorkflowLoading(false); }
    };
    fetchStages();
  }, [processId]);

  useEffect(() => {
    if (!activeStageId) { setActivities([]); setActivitiesLoading(false); return; }
    const fetchActivities = async () => {
      try {
        setActivitiesLoading(true);
        const response = await getAllActivites(activeStageId);
        const activityList = response?.data?.data || [];
        setActivities(activityList.filter((activity) => activity?.is_active !== false));
      } catch (error) {
        console.error("Failed to fetch activities:", error);
        toast.error(error?.response?.data?.message || "Failed to load activities.");
        setActivities([]);
      } finally { setActivitiesLoading(false); }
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
      console.error("Failed to fetch record permissions:", error);
      setCanPerformActivity(false);
      toast.error(error?.response?.data?.message || "Failed to check activity permissions.");
    } finally { setPermissionsLoading(false); }
  }, [recordId]);

  useEffect(() => { fetchPermissions(); }, [fetchPermissions]);

  const fetchActivityLogs = useCallback(async () => {
    if (!recordId) { setActivityLogs([]); return; }
    try {
      setActivityLogsLoading(true);
      const response = await getAllActivityLogs(recordId, processId);
      setActivityLogs(response?.data?.data || []);
    } catch (error) {
      console.error("Failed to fetch activity history:", error);
      toast.error(error?.response?.data?.message || "Failed to load activity history.");
      setActivityLogs([]);
    } finally { setActivityLogsLoading(false); }
  }, [recordId, processId]);

  useEffect(() => {
    if (!processId) return;
    fetchActivityLogs();
  }, [processId, fetchActivityLogs]);

  useEffect(() => {
    if (!activeStageId) return;
    const matchingTab = TABS.find((tab) => Number(tab.stageId) === Number(activeStageId));
    if (matchingTab) setActiveTab(matchingTab.id);
    else if (Number(activeStageId) === ACTIVITY_LOG_STAGE_ID) setActiveTab(TABS[0].id);
  }, [activeStageId]);

  const systemFields = [
    // { name: "documentNumber", label: "Document Number", value: form.getFieldValue("documentNumber") || "" },
    // { name: "documentType", label: "Document Type", value: form.getFieldValue("documentType") || "" },
    { name: "recordNumber", label: "Record Number", value: form.getFieldValue("recordNumber") || "" },
    { name: "initiator", label: "Initiator", value: initiator },
    { name: "dateOfInitiation", label: "Date of Initiation", value: dateOfInitiation },
    { name: "initiationDepartment", label: "Initiation Department", value: initiationDepartment },
  ];

  const handleViewChild = (rowIndex, rowData) => {
    const shortDesc = form.getFieldValue("shortDescription") || "";
    const rowId = rowData?.row_id ?? rowIndex + 1;
    navigate(`/user/addendum-calibration-management-create/4`, {
      state: {
        rowData: { ...rowData, category: rowData?.category ?? "" },
        // The child shows "Equipment Name" only for Field Instrument.
        instrumentType: instrumentTypeWatch,
        shortDescription: shortDesc,
        processId: 4,
        parentId: recordId,
        rowId,
        childType: "addendum-calibration-management",
        processName: "Addendum Calibration Management",
      },
    });
  };

  const handleSave = async () => {
    if (isSaving || isLoading || usersLoading) return;
    const missingFields = validateCalibrationForm(form, requiredValuesRef.current);
    if (missingFields.length > 0) {
      const missingFieldNames = missingFields.map((field) => field.label).join(", ");
      toast.error(`Required fields missing: ${missingFieldNames}`);
      form.setFields(missingFields.map((field) => ({ name: field.name, errors: [`${field.label} is required`] })));
      setActiveTab("general");
      return;
    }
    form.submit();
  };

  const handleSaveBeforeActivity = async () => {
    if (isSaving || isLoading || !recordId) return false;
    try {
      const values = await form.validateFields();
      const saved = await handleSubmit(values);
      return saved === true;
    } catch (error) {
      const firstError = error?.errorFields?.[0]?.errors?.[0];
      if (firstError) toast.error(firstError);
      else console.error("Failed to save Calibration Addendum before activity:", error);
      return false;
    }
  };

  const handleSubmit = async (values) => {
    if (isSaving || !recordId) return;
    try {
      setIsSaving(true);
      const allFormValues = form.getFieldsValue(true);
      const mergedValues = { ...allFormValues, ...values };
      REQUIRED_FIELDS.forEach(({ name }) => {
        if (!mergedValues[name] && requiredValuesRef.current[name]) mergedValues[name] = requiredValuesRef.current[name];
      });
      const processData = buildProcessData(mergedValues, systemFields);
      const gridData = buildGridPayload(calibrationRows);

      const selectedDeptObj = departments.find(
        (d) => String(d.id || d.department_id || d.dept_id) === String(mergedValues.selectedDeptId)
      );
      const selectedDeptName = selectedDeptObj?.name || selectedDeptObj?.department_name || selectedDeptObj?.dept_name || initiationDepartment || "";

      const payload = {
        process_id: Number(processId),
        stage_id: Number(activeStageId),
        department_id: mergedValues.selectedDeptId ? Number(mergedValues.selectedDeptId) : (departmentId ? Number(departmentId) : null),
        department_name: selectedDeptName,
        initiator_id: Number(initiatorId),
        initiator_name: initiator,
        short_description: mergedValues?.shortDescription || "",
        initiation_date: mergedValues?.dateOfInitiation || dateOfInitiation || "",
        process_data: processData,
        gridData,
        checklistData: [],
      };

      const response = await updateInstrumentCalibration(recordId, payload);
      if (response?.data?.success || response?.data?.status === true) {
        toast.success("Addendum Planner updated successfully.");
        await fetchCalibrationDetail();
        // Independent of each other — fetch together.
        await Promise.all([fetchPermissions(), fetchActivityLogs()]);
        return true;
      }
      toast.error(response?.data?.message || "Failed to update Addendum Planner.");
      return false;
    } catch (error) {
      console.error("Update failed:", error);
      toast.error(error?.response?.data?.message || "Failed to update Addendum Planner. Please try again.");
      return false;
    } finally { setIsSaving(false); }
  };

  const handleActivitySuccess = async () => {
    try {
      // Record was already saved by handleSaveBeforeActivity before the activity ran,
      // so only refresh here — saving again caused a duplicate "updated" toast
      // and re-sent the old stage_id.
      await fetchCalibrationDetail(false);
      // Independent of each other — fetch together.
      await Promise.all([fetchPermissions(), fetchActivityLogs()]);
    } catch (error) { console.error("Failed to save after activity:", error); }
  };

  const handleCancel = () => {
    if (isSaving) return;
       if (isDirty) {
      setShowModal(true);
      return;
      }
    navigate("/user/field-instrument-calibration-addendum-dashboard");
  };

  const handleLeaveWithoutSaving = () => {
  setIsDirty(false);
  confirmLeave();
  navigate("/user/field-instrument-calibration-addendum-dashboard", { replace: true });
};

const handleSaveAndExit = async () => {
  if (isSaving) return;
  setShowModal(false);

  try {
    const values = await form.validateFields();
    const ok = await handleSubmit(values);
    if (ok === true) {
      confirmLeave();
      navigate("/user/field-instrument-calibration-addendum-dashboard", {
        replace: true,
      });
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
      <div className="mb-2 space-y-2">
        <ProcessStage stages={workflowStages} activeStageId={activeStageId} loading={workflowLoading} cancelledStageId={17} />
        <div className="flex flex-col gap-2 rounded-xl border border-[#DCE8E2] bg-white p-2 shadow-[0_3px_14px_rgba(21,44,32,0.04)] lg:flex-row lg:items-center">
          <div className="flex min-w-0 shrink-0 items-center gap-4 rounded-lg bg-[#F7FAF8] px-3 py-2 lg:w-[40%]">
            <div className="h-7 w-px shrink-0 bg-[#DCE8E2]" />
            <div className="min-w-0 flex-1">
              <p className="mb-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-[#8A9992]">Process</p>
              <p className="truncate text-[11px] font-semibold text-[#344A43]">{processName || "Addendum Planner"}</p>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <ProcessActivities
              activities={activities}
              loading={activitiesLoading}
              recordId={recordId}
              userId={loginUserId}
              activityApi={executeInstrumentCalibrationActivity}
              onActivitySuccess={handleActivitySuccess}
              canPerformActivity={canPerformActivity}
              permissionsLoading={permissionsLoading}
              onBeforeActivity={handleSaveBeforeActivity}
              auditRoute={"/user/field-instrument-calibration-addendum-audit"}
              // onExit={() => navigate("/user/field-instrument-calibration-addendum-dashboard")}
              onExit={handleCancel}
            />
          </div>
        </div>
      </div>

      <div className="mb-6">
        <ProcessTabs tabs={TABS} activeTab={activeTab} onTabChange={setActiveTab} />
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
              <Form.Item key={field.name} name={field.name} label={field.label} className="!mb-4">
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
              rules={[{ required: true, whitespace: true, message: "Please enter Short Description" }]}
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea rows={3} placeholder="Enter short description" disabled={!isGeneralEditable} />
            </Form.Item>
          </div>
          <div className="my-9 h-px w-full bg-slate-200" />

          <SectionHeader title="FIELD INSTRUMENT INFORMATION" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="year"
              label={
                <span className="inline-flex items-center">
                  Year
                  <RequiredAsterisk message="Year are required to proceed. Please enter your Year." />
                </span>
              }
              className="!mb-4"
            >
              <Input placeholder="Enter Year" disabled={!isGeneralEditable} type="number" />
            </Form.Item>
            <Form.Item
              name="block"
              label={
                <span className="inline-flex items-center">
                  Block
                  <RequiredAsterisk message="Block are required to proceed. Please enter your Block." />
                </span>
              }
              className="!mb-4"
            >
              <Input placeholder="Enter Block" disabled={!isGeneralEditable} />
            </Form.Item>
            <Form.Item
              name="area"
              label={
                <span className="inline-flex items-center">
                  Area
                  <RequiredAsterisk message="Area are required to proceed. Please enter your Area." />
                </span>
              }
              className="!mb-4"
            >
              <Input placeholder="Enter Area" disabled={!isGeneralEditable} />
            </Form.Item>

            <Form.Item
              name="instrumentType"
              label={
                <span className="inline-flex items-center">
                  Select Instrument Type
                  <RequiredAsterisk message="Instrument Type is required. Please select an instrument type to proceed." />
                </span>
              }
              className="!mb-4"
            >
              <Select
                placeholder="Select Instrument Type"
                disabled={!isGeneralEditable}
                onChange={(val) => {
                  setCalibrationRows([]);
                  if (val !== "Field Instrument") {
                    form.setFieldsValue({ selectedDeptId: null });
                  }
                }}
                options={[
                  { label: "Master Instrument", value: "Master Instrument" },
                  { label: "Field Instrument", value: "Field Instrument" },
                  { label: "Spare Instrument", value: "Spare Instrument" },
                ]}
              />
            </Form.Item>

            {instrumentTypeWatch === "Field Instrument" && (
              <Form.Item
                name="selectedDeptId"
                label={
                  <span className="inline-flex items-center">
                    Select Department
                    <RequiredAsterisk message="Department is required to proceed. Please select a department." />
                  </span>
                }
                className="!mb-4"
              >
                <Select
                  placeholder="Select a department"
                  loading={departmentsLoading}
                  options={departments.map((dept) => ({
                    label: dept.name || "Unnamed Department",
                    value: dept.id,
                  }))}
                  showSearch
                  optionFilterProp="label"
                  allowClear={false}
                  disabled={!isGeneralEditable}
                  onChange={() => {
                    setCalibrationRows([]);
                  }}
                />
              </Form.Item>
            )}
          </div>

          <div className="mt-5">
            <InstrumentCalibrationGrid
              disabledItems={disabledMasterItems}
              name="Addendum Planner"
              value={calibrationRows}
              // onChange={setCalibrationRows}
              onChange={(rows) => {
              setCalibrationRows(rows);
              if (allowDirtyTrackingRef.current) setIsDirty(true);
            }}
              recordId={recordId}
              disabled={!isGeneralEditable}
              showAddButton={isGeneralEditable}
              equipmentOptions={equipmentOptions}
              equipmentMap={equipmentMap}
              equipmentLoading={equipmentLoading}
              onViewChild={handleViewChild}
              canCreateChild={canCreateChild}
              viewChildLabel="Child"
            />
          </div>

          <Form.Item
            name="comments"
            label={
              <span className="inline-flex items-center mt-5">
                Comments
                <RequiredAsterisk message="Comments are required to proceed. Please enter your Comments." />
              </span>
            }
            className="!mb-4 md:col-span-2 mt-4"
          >
            <FormTextArea rows={5} placeholder="Enter comments..." disabled={!isGeneralEditable} />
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

        <section style={{ display: activeTab === "hod" ? "block" : "none" }}>
          <SectionHeader title="HOD / DESIGNEE REVIEW (ENGINEERING DEPT)" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="hodReviewComments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your Comments." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea rows={5} placeholder="Enter comments..." disabled={!isHodEditable} />
            </Form.Item>
            <Form.Item
              name="hodReviewAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="hod_review_attachment"
                label="HOD / Designee Review Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isHodEditable}
              />
            </Form.Item>
          </div>
        </section>

        {/* =====================================================
            USER DEPT REVIEW — 👇 NEW: Select User Department
        ===================================================== */}
        <section style={{ display: activeTab === "user-dept-review" ? "block" : "none" }}>
          <SectionHeader title="USER DEPT REVIEW (USER DEPT)" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            {/* 👇 NEW: Select User Department before Comments */}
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
                disabled={!isUserDeptEditable}
              />
            </Form.Item>
            <Form.Item
              name="userDeptReviewComments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your Comments." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea rows={5} placeholder="Enter comments..." disabled={!isUserDeptEditable} />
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
                label="User Dept Review Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isUserDeptEditable}
              />
            </Form.Item>
          </div>
        </section>

        <section style={{ display: activeTab === "qa-review" ? "block" : "none" }}>
          <SectionHeader title="QA REVIEW" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="qaReviewComments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your Comments." />
                </span>
              }
              className="!mb-4 md:col-span-2"
            >
              <FormTextArea rows={5} placeholder="Enter comments..." disabled={!isQaReviewEditable} />
            </Form.Item>
            <Form.Item
              name="qaReviewAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={recordId}
                attachmentField="qa_review_attachment"
                label="QA Review Attachment"
                uploadApi={addMultipleAttachments}
                disabled={!isQaReviewEditable}
              />
            </Form.Item>
          </div>
        </section>

        {/* Cancellation tab removed — cancelled stage still shown via
            cancelledStageId={45} on <ProcessStage /> */}

        <section style={{ display: activeTab === "activity" ? "block" : "none" }}>
          <SectionHeader title="ACTIVITY LOG" />
          <div className="mt-5 space-y-4">
            {activityLogsLoading ? (
              <Skeleton variant="activityLog" />
            ) : activityLogs.length === 0 ? (
              <div className="rounded-lg border border-[#DCE3EA] bg-white p-5 text-center text-sm text-slate-500">No activity history found.</div>
            ) : (
              activityLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-[#DCE3EA] bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.04)]">
                  <div className="mb-5">
                    <p className="text-[13px] font-semibold text-[#3E4A5C]">Activity Name</p>
                    <p className="mt-1 text-[14px] font-semibold text-[#182234]">{log.activity_name || "—"}</p>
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
                        <p className="break-words text-[14px] leading-5 text-[#526071]">{log.comment || "—"}</p>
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

export default InstrumentCalibrationPanel;