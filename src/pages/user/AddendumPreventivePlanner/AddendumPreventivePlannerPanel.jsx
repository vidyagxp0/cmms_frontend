import { getDisabledMasterItems } from "../../../utils/disabledMasterItems";
import { isClientOnlyRowKey, withApiFilledFields } from "../../../utils/apiFieldLock";
import React, { useCallback, useEffect, useState, useRef } from "react";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";
import { Form, Select } from "antd";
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
  executeAddendumPreventiveActivity,
  getAddendumPreventiveDetail,
  updateAddendumPreventive,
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
  getAllDepartmentMasters, prefetchStageActivities } from "../../../services/usersApi/workflowCommonApi";

import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import AddendumPreventiveGrid from "./AddendumPreventiveGrid";
import { resolveChildFrequency } from "./addendumChildFrequency";

dayjs.extend(customParseFormat);

const MONTHS = [
  { key: "jan" }, { key: "feb" }, { key: "mar" }, { key: "apr" },
  { key: "may" }, { key: "jun" }, { key: "jul" }, { key: "aug" },
  { key: "sep" }, { key: "oct" }, { key: "nov" }, { key: "dec" },
];

const TABS = [
  { id: "general", label: "General Information", stageId: 45 },
  { id: "hod", label: "HOD / Designee Review", stageId: 46 },
  { id: "user-dept-review", label: "Reviewed By (User Department)", stageId: 47 },
  { id: "qa-review", label: "QA Approval Review", stageId: 48 },
  { id: "activity", label: "Activity Log" },
];
// When the record is at the Activity Log stage, open the first tab (General Information).
const ACTIVITY_LOG_STAGE_ID = 49;

const REQUIRED_FIELDS = [
  { name: "shortDescription", label: "Short Description" },
  { name: "selectedDeptId", label: "Select Department" },
];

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

const buildGridPayload = (rows = [], equipmentMap = {}) => {
  return rows.map((row, index) => {
    const rowData = { row_id: row.row_id ?? index + 1 };
    Object.keys(row).forEach((key) => {
      if (key === "row_id") return;
      if (isClientOnlyRowKey(key) || key === "weeklyPreventive") return;

      let value = row[key] !== undefined && row[key] !== null ? row[key] : "";
      if (key === "previousPreventiveDate" && value)
        value = dayjs(value).format("DD/MM/YYYY");
      else if (key === "nextPreventiveDate" && value)
        value = dayjs(value).format("DD/MM/YYYY");

      if (key === "equipmentInstrumentName" && value && equipmentMap[value])
        value = equipmentMap[value]?.equipment_name || equipmentMap[value]?.instrument_name || equipmentMap[value]?.name || value;

      rowData[key] = { key, label: key, value };
    });
    return rowData;
  });
};

const buildProcessData = (values, systemFields) => [
  ...systemFields.map((field) => ({
    key: field.name,
    label: field.label,
    value: values?.[field.name] || field.value || "",
  })),
  { key: "year", label: "Year", value: values?.year || "" },
  { key: "block", label: "Block", value: values?.block || "" },
  {
    key: "master_department",
    label: "Select Department",
    value: values?.selectedDeptId ? Number(values.selectedDeptId) : null,
  },
  {
    key: "short_description",
    label: "Short Description",
    value: values?.shortDescription || "",
  },
  { key: "comment", label: "Comments", value: values?.comments || "" },
  { key: "attachment", label: "Attachment", value: [] },
  {
    key: "hod_review_comments",
    label: "HOD / Designee Review Comments",
    value: values?.hodReviewComments || "",
  },
  {
    key: "hod_review_attachment",
    label: "HOD / Designee Review Attachment",
    value: [],
  },
  // 👇 NEW: User Department review keys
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
  {
    key: "qa_review_comments",
    label: "QA Review Comments",
    value: values?.qaReviewComments || "",
  },
  {
    key: "qa_review_attachment",
    label: "QA Review Attachment",
    value: [],
  },
  {
    key: "cancellation_remark",
    label: "Cancellation Remark",
    value: values?.cancellationRemark || "",
  },
  {
    key: "cancellation_attachment",
    label: "Cancellation Attachment",
    value: [],
  },
];

const validateAddendumPreventiveForm = (form, storedRequired) => {
  const values = form.getFieldsValue();
  return REQUIRED_FIELDS.filter((field) => field.name === "shortDescription").filter((field) => {
    let value = values?.[field.name];
    if (value === undefined || value === null || value === "")
      value = storedRequired[field.name];
    if (typeof value === "string") return !value.trim();
    return value === undefined || value === null || value === "";
  });
};

const AddendumPreventivePlannerPanel = () => {
  const [activeTab, setActiveTab] = useState("general");
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false); // suppress during load
  const { showModal, setShowModal, confirmLeave, cancelLeave } = useUnsavedChanges(isDirty);
  const [isLoading, setIsLoading] = useState(true);
  const [workflowLoading, setWorkflowLoading] = useState(true);
  const [workflowStages, setWorkflowStages] = useState([]);
  const [processId, setProcessId] = useState(9);
  const [activeStageId, setActiveStageId] = useState(null);
  // Instruments / equipment disabled in their master: their Child button stays disabled.
  const [disabledMasterItems, setDisabledMasterItems] = useState([]);
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLogsLoading, setActivityLogsLoading] = useState(false);
  const [canPerformActivity, setCanPerformActivity] = useState(false);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [preventiveRows, setPreventiveRows] = useState([]);

  const [headerWeekDates, setHeaderWeekDates] = useState({});

  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  const equipmentMapRef = useRef(equipmentMap);
  // equipmentDbId of each row exactly as saved in the record's grid_data
  // (by row_id and by position). A child's equipment_id is taken from here.
  const savedEquipmentDbIdsRef = useRef({ byRowId: new Map(), byIndex: [] });
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [loginUserId, setLoginUserId] = useState("");
  const [userRoles, setUserRoles] = useState([]); // 👈 Added userRoles
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [dateOfInitiation, setDateOfInitiation] = useState("");
  const [siteLocationCode, setSiteLocationCode] = useState("");
  const [processName, setProcessName] = useState("");
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { recordId } = useParams();
  const isFetchingRef = useRef(false);

  const requiredValuesRef = useRef({
    shortDescription: "",
    selectedDeptId: "",
    year: "",
    block: "",
  });

  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);

  const selectedDeptIdWatch = Form.useWatch("selectedDeptId", form);

  useEffect(() => {
    equipmentMapRef.current = equipmentMap;
  }, [equipmentMap]);

  const isStageEditable = (stageId) =>
    Number(activeStageId) === Number(stageId) &&
    canPerformActivity === true &&
    permissionsLoading === false;

  const isGeneralEditable = isStageEditable(45);
  const isHodEditable = isStageEditable(46);
  const isUserDeptReviewEditable = isStageEditable(47);
  const isQaReviewEditable = isStageEditable(48);

  // 👇 NEW — Child creation gate (Close Done = stage 58, initiator only)
  const canCreateChild =
    Number(activeStageId) === 49 &&
    userRoles.some((role) => String(role).toLowerCase() === "executor");

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await getProfile();
        const profile = response?.data?.data;
        if (!profile) return;
        setLoginUserId(profile?.id || "");
        setUserRoles(Array.isArray(profile?.roles) ? profile.roles : []); // 👈 Set userRoles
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
    let isCurrent = true;

    const fetchEquipment = async () => {
      setEquipmentOptions([]);
      setEquipmentMap({});
      equipmentMapRef.current = {};

      if (!selectedDeptIdWatch) {
        setEquipmentLoading(false);
        return;
      }

      try {
        setEquipmentLoading(true);
        const response = await getAllDepartmentMasters(selectedDeptIdWatch, "equipment_master");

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

    return () => {
      isCurrent = false;
    };
  }, [selectedDeptIdWatch]);

  const fetchPreventiveDetail = useCallback(
    async (isInitial = false) => {
      if (!recordId) {
        toast.error("Addendum Preventive record ID is missing.");
        return;
      }
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        if (isInitial) setIsLoading(true);
        const response = await getAddendumPreventiveDetail(recordId);

        let responseData = response?.data?.data;
        let gridRecords = [];
        let processData = [];

        if (Array.isArray(responseData)) {
          gridRecords = responseData;
          processData = [];
        } else if (responseData) {
          processData = responseData?.process_data || [];
          gridRecords = responseData?.grid_records || [];
        } else {
          toast.error("Addendum Preventive record not found.");
          return;
        }

        if (!Array.isArray(responseData)) {
          setProcessId(responseData?.process_id || null);
          const backendStageId =
            responseData?.stage?.id || responseData?.stage_id || null;
          setActiveStageId(backendStageId);
          setDisabledMasterItems(getDisabledMasterItems(responseData));
          // Start the stage activities now, not after the form has rendered.
          prefetchStageActivities(backendStageId);
          setProcessName(responseData?.process?.name || "");
        }

        //const documentNumber = getProcessValue(processData, "documentNumber");
        //const documentType = getProcessValue(processData, "documentType");
        const recordNumber = getProcessValue(processData, "recordNumber");
        const locationCode = getProcessValue(processData, "siteLocationCode");
        const processInitiator = getProcessValue(processData, "initiator");
        const processDateOfInitiation = getProcessValue(processData, "dateOfInitiation");
        const dueDate = getProcessValue(processData, "dueDate");
        const processDepartment = getProcessValue(processData, "initiationDepartment");
        const masterDepartmentId = getProcessValue(processData, "master_department");
        const year = getProcessValue(processData, "year");
        const block = getProcessValue(processData, "block");
        const shortDescription = getProcessValue(processData, "short_description");
        const comments = getProcessValue(processData, "comment");
        const attachment = getProcessValue(processData, "attachment");
        const hodReviewComments = getProcessValue(processData, "hod_review_comments");
        const hodReviewAttachment = getProcessValue(processData, "hod_review_attachment");
        // 👇 NEW: read User Department review values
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
        const qaReviewComments = getProcessValue(processData, "qa_review_comments");
        const qaReviewAttachment = getProcessValue(processData, "qa_review_attachment");
        const cancellationRemark = getProcessValue(processData, "cancellation_remark");
        const cancellationAttachment = getProcessValue(processData, "cancellation_attachment");

        const firstGridRecord = gridRecords[0] || null;
        const savedHeaderDates =
          firstGridRecord?.week_dates_data ||
          responseData?.headerWeekDates ||
          getProcessValue(processData, "headerWeekDates") ||
          {};

        setHeaderWeekDates(savedHeaderDates);
        setSiteLocationCode(locationCode || "");

        const backendInitiatorId =
          responseData?.initiator?.id ?? responseData?.initiator_id ?? "";
        const backendInitiatorName =
          responseData?.initiator?.name ?? processInitiator ?? "";

        setInitiatorId(backendInitiatorId);
        setInitiator(backendInitiatorName);
        setDepartmentId(responseData?.department?.id || responseData?.department_id || "");
        setInitiationDepartment(responseData?.department?.name || processDepartment || "");
        setDateOfInitiation(processDateOfInitiation || responseData?.initiation_date || "");

        requiredValuesRef.current = {
          shortDescription: shortDescription || "",
          selectedDeptId: masterDepartmentId || null,
          year: year || "",
          block: block || "",
        };

        form.setFieldsValue({
          // documentNumber: documentNumber || "SMLJ/ENG/SOP-GEN/OO3/T01-01",
          // documentType: documentType || "Formats",
          recordNumber,
          siteLocationCode: locationCode || "",
          initiator: backendInitiatorName,
          dateOfInitiation:
            processDateOfInitiation || responseData?.initiation_date || "",
          dueDate,
          initiationDepartment: responseData?.department?.name || processDepartment || "",
          year: year || "",
          block: block || "",
          selectedDeptId: masterDepartmentId || null,
          shortDescription,
          comments,
          attachment: attachment || [],
          hodReviewComments,
          hodReviewAttachment: hodReviewAttachment || [],
          // 👇 NEW: hydrate User Department review values
          userDeptSelectedDeptId: userDeptSelectedDeptId
            ? Number(userDeptSelectedDeptId)
            : null,
          userDeptReviewComments: userDeptReviewComments || "",
          userDeptReviewAttachment: userDeptReviewAttachment || [],
          qaReviewComments,
          qaReviewAttachment: qaReviewAttachment || [],
          cancellationRemark: cancellationRemark || "",
          cancellationAttachment: cancellationAttachment || [],
        });

        const currentEquipmentMap = equipmentMapRef.current;
        // Equipment ID No. (e.g. "SMLJ/WHD/113") is unique per equipment.
        const equipmentByIdNo = new Map();
        Object.values(currentEquipmentMap || {}).forEach((eq) => {
          const idNo = String(eq?.equipment_id_no ?? eq?.instrument_id_no ?? "").trim();
          if (idNo && !equipmentByIdNo.has(idNo)) equipmentByIdNo.set(idNo, eq);
        });
        const gridRows = gridRecords.flatMap((record) => record?.grid_data || []);

        const rawRows = gridRows.map((item) => {
          const row = {};
          Object.keys(item).forEach((key) => {
            if (key === "row_id") row.row_id = item.row_id;
            else if (key === "weeklyPreventive") return;
            else if (
              item[key] &&
              typeof item[key] === "object" &&
              Object.prototype.hasOwnProperty.call(item[key], "value")
            )
              row[key] = item[key].value;
            else row[key] = item[key];
          });
          return row;
        });

        savedEquipmentDbIdsRef.current = {
          byRowId: new Map(
            rawRows
              .filter((row) => row.row_id != null && row.equipmentDbId)
              .map((row) => [String(row.row_id), String(row.equipmentDbId)])
          ),
          byIndex: rawRows.map((row) => (row.equipmentDbId ? String(row.equipmentDbId) : "")),
        };

        const normalizedRows = rawRows.map((row, index) => {
          const newRow = withApiFilledFields({ ...row, isFromApi: true, row_id: row.row_id ?? index + 1 });

          MONTHS.forEach(({ key }) => {
            if (newRow[`${key}_planned`] === undefined || newRow[`${key}_planned`] === null) newRow[`${key}_planned`] = "";
            if (newRow[`${key}_executed`] === undefined || newRow[`${key}_executed`] === null) newRow[`${key}_executed`] = "";
            if (newRow[`${key}_frequency`] === undefined || newRow[`${key}_frequency`] === null) newRow[`${key}_frequency`] = "";
          });

          // Resolve the row's equipment by its unique keys first. Names are not
          // unique (two equipments can share a name), so a name match must never
          // replace the saved equipment id, which becomes the child's equipment_id.
          const savedDbId = newRow.equipmentDbId ? String(newRow.equipmentDbId) : "";
          const savedIdNo = String(newRow.equipmentInstrumentId ?? "").trim();
          const found =
            (savedDbId && currentEquipmentMap[savedDbId]) ||
            (savedIdNo && equipmentByIdNo.get(savedIdNo)) ||
            currentEquipmentMap[newRow.equipmentInstrumentName] ||
            (!savedDbId && newRow.equipmentInstrumentName
              ? Object.values(currentEquipmentMap).find(
                  (eq) =>
                    eq.equipment_name === newRow.equipmentInstrumentName ||
                    eq.instrument_name === newRow.equipmentInstrumentName ||
                    eq.name === newRow.equipmentInstrumentName ||
                    String(eq.id) === String(newRow.equipmentInstrumentName)
                )
              : null);
          if (found) {
            newRow.equipmentInstrumentName =
              found.equipment_name ?? found.instrument_name ?? found.name ?? newRow.equipmentInstrumentName;
            newRow.equipmentDbId = String(found.id ?? savedDbId);
          }

          newRow.previousPreventiveDate = newRow.previousPreventiveDate
            ? dayjs(newRow.previousPreventiveDate, "DD/MM/YYYY")
            : "";
          newRow.nextPreventiveDate = newRow.nextPreventiveDate
            ? dayjs(newRow.nextPreventiveDate, "DD/MM/YYYY")
            : "";

          return newRow;
        });

        setPreventiveRows(normalizedRows);
      } catch (error) {
        console.error("Failed to fetch addendum preventive detail:", error);
        toast.error(
          error?.response?.data?.message ||
            "Failed to load Addendum Preventive record."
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
    fetchPreventiveDetail(true);
  }, [fetchPreventiveDetail]);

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

  useEffect(() => {
    if (!activeStageId) return;
    const matchingTab = TABS.find(
      (tab) => Number(tab.stageId) === Number(activeStageId)
    );
    if (matchingTab) setActiveTab(matchingTab.id);
    else if (Number(activeStageId) === ACTIVITY_LOG_STAGE_ID) setActiveTab(TABS[0].id);
  }, [activeStageId]);

  const systemFields = [
    //{ name: "documentNumber", label: "Document Number", value: "SMLJ/ENG/SOP-GEN/OO3/T01-01" },
    //{ name: "documentType", label: "Document Type", value: "Formats" },
    { name: "recordNumber", label: "Record Number", value: form.getFieldValue("recordNumber") || "" },
    { name: "initiator", label: "Initiator", value: initiator },
    { name: "dateOfInitiation", label: "Date of Initiation", value: dateOfInitiation },
    { name: "initiationDepartment", label: "Initiation Department", value: initiationDepartment },
  ];


  // 👇 NEW — Child navigation
  // `frequency` is the { code, label } the grid passes as the 3rd argument
  // (getRowBiggestFrequency(row)). It was read here but never declared,
  // which threw a ReferenceError whenever a row had no `frequency` value.
  const handleViewChild = (rowIndex, rowData, frequency) => {
    const shortDesc = form.getFieldValue("shortDescription") || "";
    const rowId = rowData?.row_id ?? rowIndex + 1;

  // Codes (M/Q/H/Y) → full option names ("monthly", "quarterly", …)
    const normalizedFrequency = resolveChildFrequency(rowData, frequency);

    // Always hand the child the equipment NAME (never the DB id). Legacy rows
    // can still hold the id in equipmentInstrumentName, so resolve it here.
    const equipment =
      equipmentMap[String(rowData?.equipmentDbId ?? "")] ||
      equipmentMap[String(rowData?.equipmentInstrumentName ?? "")];
    const equipmentName = equipment
      ? equipment.equipment_name || equipment.instrument_name || equipment.name || ""
      : rowData?.equipmentInstrumentName || "";
    // equipment_id for the child = equipmentDbId saved in the planner's grid_data.
    const savedIds = savedEquipmentDbIdsRef.current;
    const savedEquipmentDbId =
      (rowData?.row_id != null && savedIds.byRowId.get(String(rowData.row_id))) ||
      savedIds.byIndex[rowIndex] ||
      "";
    const equipmentDbId = savedEquipmentDbId || rowData?.equipmentDbId || equipment?.id || "";

    navigate(`/user/addendum-preventive-management-create/10`, {
      state: {
        rowData: { ...rowData, equipmentInstrumentName: equipmentName, equipmentDbId },
        equipmentDbId,
        shortDescription: shortDesc,
        processId:10, // 👈 Static process ID 13
        parentId: recordId,
        rowId,
        childType: "addendum-preventive-management",
        processName: "Addendum Preventive Maintenance",
        preventiveFrequency: normalizedFrequency,
        preventiveFrequencyCode: frequency?.code || "",
        // Same as PreventivePlannerPanel: backend sends eligible_months as an
        // array (e.g. ["dec"]); the child payload needs a string ("dec").
        eligibleMonths: Array.isArray(rowData?.eligible_months)
          ? rowData.eligible_months.join(",")
          : rowData?.eligible_months || "",
      },
    });
  };

  const handleSave = async () => {
    if (isSaving || isLoading) return;
    const missingFields = validateAddendumPreventiveForm(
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
    form.submit();
  };

  const handleSaveBeforeActivity = async () => {
    if (isSaving || isLoading || !recordId) {
      return false;
    }
    try {
      const validatedValues = await form.validateFields();
      const saved = await handleSubmit(validatedValues);
      return saved === true;
    } catch (error) {
      const firstError = error?.errorFields?.[0]?.errors?.[0];
      if (firstError) {
        toast.error(firstError);
      } else {
        toast.error("Save before activity failed");
        console.error(error);
      }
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
        if (!mergedValues[name] && requiredValuesRef.current[name])
          mergedValues[name] = requiredValuesRef.current[name];
      });

      const processData = buildProcessData(mergedValues, systemFields);
      const gridData = buildGridPayload(preventiveRows, equipmentMap);

      const selectedDeptObj = departments.find(
        (d) => String(d.id || d.department_id || d.dept_id) === String(mergedValues.selectedDeptId)
      );
      const selectedDeptName = selectedDeptObj?.name || selectedDeptObj?.department_name || selectedDeptObj?.dept_name || "";

      const payload = {
        process_id: Number(processId),
        stage_id: Number(activeStageId),
        department_id: mergedValues.selectedDeptId ? Number(mergedValues.selectedDeptId) : null,
        department_name: selectedDeptName,
        initiator_id: Number(initiatorId),
        initiator_name: initiator,
        short_description: mergedValues?.shortDescription || "",
        initiation_date:
          mergedValues?.dateOfInitiation || dateOfInitiation || "",
        process_data: processData,
        gridData,
        headerWeekDates,
        checklistData: [],
      };

      const response = await updateAddendumPreventive(recordId, payload);

      if (response?.data?.success || response?.data?.status === true) {
        toast.success("Addendum Preventive updated successfully.");
        setIsDirty(false);
        await fetchPreventiveDetail();
        // Independent of each other — fetch together.
        await Promise.all([fetchPermissions(), fetchActivityLogs()]);
        return true;
      }
      toast.error(
        response?.data?.message || "Failed to update Addendum Preventive."
      );
      return false;
    } catch (error) {
      console.error("Addendum Preventive update failed:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to update Addendum Preventive. Please try again."
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleActivitySuccess = async () => {
    try {
      // Record was already saved by handleSaveBeforeActivity before the activity ran,
      // so only refresh here — saving again caused a duplicate "updated" toast
      // and re-sent the old stage_id.
      await fetchPreventiveDetail(false);
      // Independent of each other — fetch together.
      await Promise.all([fetchPermissions(), fetchActivityLogs()]);
    } catch (error) {
      console.error("Failed to save addendum preventive after activity:", error);
    }
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    navigate("/user/addendum-preventive-planner-dashboard", { replace: true });
  };

  const handleSaveAndExit = async () => {
    if (isSaving) return;
    setShowModal(false);
    const ok = await handleSaveBeforeActivity();
    if (ok === true) {
      confirmLeave();
      navigate("/user/addendum-preventive-planner-dashboard", { replace: true });
    }
  };
  const handleCancel = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowModal(true);
      return;
    }
    navigate("/user/addendum-preventive-planner-dashboard");
  };

  if (isLoading) {
    return (
      <div className="w-full space-y-6">
        <Skeleton variant="title" className="w-full" />
        <Skeleton variant="form" fields={6} />
      </div>
    );
  }

  const visibleTabs = TABS;

  return (
    <div className="w-full">
      <div className="mb-2 space-y-2">
        <ProcessStage
          stages={workflowStages}
          activeStageId={activeStageId}
          loading={workflowLoading}
          cancelledStageId={50}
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
              activityApi={executeAddendumPreventiveActivity}
              onBeforeActivity={handleSaveBeforeActivity}
              onActivitySuccess={handleActivitySuccess}
              auditRoute={"/user/addendum-preventive-planner-audit"}
              canPerformActivity={canPerformActivity}
              permissionsLoading={permissionsLoading}
              onExit={handleCancel}
            />
          </div>
        </div>
      </div>

      <div className="mb-6">
        <ProcessTabs
          tabs={visibleTabs}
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
              rules={[{ required: true, whitespace: true, message: "Please enter Short Description" }]}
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
          <SectionHeader title="ADDENDUM PREVENTIVE INFORMATION" />
              <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
                <Form.Item name="year" 
                 className="!mb-4"
                  label={
                <span className="inline-flex items-center">
                 Year
                  <RequiredAsterisk message="Year are required to proceed. Please enter your Year." />
                </span>
                }
                 >
              <FormInput
                placeholder="Enter year"
                disabled={!isGeneralEditable}
                type="number"
              />
            </Form.Item>

            <Form.Item name="block" 
                   className="!mb-4"
                    label={
                    <span className="inline-flex items-center">
                    Block
                      <RequiredAsterisk message="Block are required to proceed. Please enter your Block." />
                    </span>
                    }
                   >
              <FormInput
                placeholder="Enter block"
                disabled={!isGeneralEditable}
              />
            </Form.Item>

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
                options={departments.map((dept, idx) => ({
                  label:
                    dept.name ||
                    dept.department_name ||
                    dept.dept_name ||
                    "Unnamed Department",
                  value: dept.id || dept.department_id || dept.dept_id || idx,
                }))}
                showSearch
                optionFilterProp="label"
                allowClear={false}
                disabled={!isGeneralEditable}
                onChange={() => {
                  // Equipment list depends on the department, so start the grid fresh.
                  setPreventiveRows([]);
                  if (allowDirtyTrackingRef.current) setIsDirty(true);
                }}
              />
            </Form.Item>
            </div>

          <div className="mt-5">
            <AddendumPreventiveGrid
              disabledItems={disabledMasterItems}
              value={preventiveRows}
              onChange={(rows) => { setPreventiveRows(rows); if (allowDirtyTrackingRef.current) setIsDirty(true); }}
              equipmentOptions={equipmentOptions}
              equipmentMap={equipmentMap}
              equipmentLoading={equipmentLoading}
              recordId={recordId}
              disabled={!isGeneralEditable}
              showAddButton={isGeneralEditable}
              onViewChild={handleViewChild}
              canCreateChild={canCreateChild}
              viewChildLabel="Child"
            />
          </div>
          <Form.Item name="comments" 
          label={
                <span className="inline-flex items-center mt-5">
                 Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your Comments." />
                </span>
              } 
          className="!mb-4 md:col-span-2">
            <FormTextArea
              rows={5}
              placeholder="Enter comments..."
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

        <section style={{ display: activeTab === "hod" ? "block" : "none" }}>
          <SectionHeader title="HOD / DESIGNEE REVIEW" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item
              name="hodReviewComments"
              label={
                <span className="inline-flex items-center">
                  Comments
                  <RequiredAsterisk message="Comments are required to proceed. Please enter your comments." />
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

        {/* 👇 NEW: User Department review tab */}
        <section style={{ display: activeTab === "user-dept-review" ? "block" : "none" }}>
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

        <section style={{ display: activeTab === "qa-review" ? "block" : "none" }}>
          <SectionHeader title="QA APPROVAL REVIEW" />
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

export default AddendumPreventivePlannerPanel;