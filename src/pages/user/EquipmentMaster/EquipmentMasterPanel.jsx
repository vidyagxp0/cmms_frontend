import { uploadEquipmentMasterAttachments, deleteEquipmentMasterAttachment, getMasterAttachmentsByField } from "../../../components/common/Attachment/masterAttachmentApi";
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  Activity,
  Building2,
  Wrench,
  Hash,
  Factory,
  Cpu,
  MapPin,
  Gauge,
  ClipboardList,
  Info,
} from "lucide-react";
import { Form, Select } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";
import { clearMissingFieldErrors, findMissingFields, reportMissingFields } from "../../../utils/requiredFields";

import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormInput from "../../../components/common/Form/FormInput";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormAttachment from "../../../components/common/Attachment/FormAttachment";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";
import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import ProcessStage from "../../../components/common/ProcesStageTabs/ProcessStage";
import ProcessActivities from "../../../components/common/ProcesStageTabs/ProcessActivities";
import "../../../components/common/ProcesStageTabs/Scrollerbar.css";
import SymbolicInput from "../../../components/common/SymbolicInput/SymbolicInput"; // 👈 ADDED
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";

import { getProfile } from "../../../services/authApi";
import {
  getAllActivites,
  getAllActivityLogs,
  getAllStages,
  getAllDepartments, prefetchStageActivities } from "../../../services/usersApi/workflowCommonApi";
import ChecklistConfiguration from "../../../components/checklist/ChecklistConfig";
import {
  executeEquipmentMasterActivity,
  getAllEquipmentMasterPermissions,
  getEquipmentMasterDetail,
  updateEquipmentMaster,
  getAllDepartmentEquipmentMaster
} from "../../../services/usersApi/equipmentApi";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";

/* ───────────────────────── Tabs config ───────────────────────── */

const TABS = [
  { id: "instrument", label: "General Information", stageId: 83 },
  { id: "checklist", label: "Checklist Configuration" },
  { id: "hod", label: "HOD / Designee Review ", stageId: 84 },
  { id: "qa-review", label: "QA Approval Review", stageId: 85 },
  { id: "activity", label: "Activity Log" },
];
// When the record is at the Activity Log stage, open the first tab (General Information).
const ACTIVITY_LOG_STAGE_ID = 86;

// First-tab fields that must be filled before the record can be forwarded
// with an activity. The Save/Update button saves without this check.
const REQUIRED_FIELDS = [
  { name: "department_id", label: "Department", message: "Please select a department" },
  { name: "instrument_name", label: "Equipment / Instrument Name", message: "Please enter equipment / instrument name" },
  { name: "instrument_id_no", label: "Equipment / Instrument Code Number", message: "Please enter equipment / instrument code number" },
  { name: "location", label: "Location", message: "Please enter location" },
  { name: "asset_code", label: "Asset Code", message: "Please enter Asset Code" },
  { name: "make", label: "Make", message: "Please enter make" },
  { name: "model", label: "Model", message: "Please enter model" },
  { name: "capacity", label: "Capacity", message: "Please enter capacity" },
];

const MASTER_INSTRUMENT_PROCESS_ID = 16;

const EMPTY_CHECKLIST = {
  checklist_name: "",
  include_serial_number: true,
  question_columns: [],
  data_columns: [],
  questions: [],
  note: {
    heading: "Note:",
    include_serial_number: true,
    items: [],
  },
};

const SELECTION_TYPES = [
  "single_select",
  "multi_select",
  "single_select_checkbox",
  "multi_select_checkbox",
];

/* ───────────────────────── Helpers ───────────────────────── */

const normalizeIncomingChecklist = (raw) => {
  if (!raw) return { ...EMPTY_CHECKLIST };

  if (
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    (raw.question_columns || raw.data_columns || raw.questions)
  ) {
    return {
      checklist_name: raw.checklist_name || "",
      include_serial_number: raw.include_serial_number !== false,
      question_columns: Array.isArray(raw.question_columns)
        ? raw.question_columns.map((c, i) => ({
            id: c.id ?? `qc-${i}`,
            column_header: c.column_header || "",
          }))
        : [],
      data_columns: Array.isArray(raw.data_columns)
        ? raw.data_columns.map((c, i) => ({
            id: c.id ?? `dc-${i}`,
            column_header: c.column_header || "",
          }))
        : [],
      questions: Array.isArray(raw.questions)
        ? raw.questions.map((q, i) => ({
            id: q.id ?? `q-${i}`,
            values: q.values || {},
            data_cells:
              q.data_cells && typeof q.data_cells === "object"
                ? Object.fromEntries(
                    Object.entries(q.data_cells).map(([colId, cell], ci) => {
                      const base = {
                        field_type: cell?.field_type || "text",
                        required: cell?.required === true,
                        options: Array.isArray(cell?.options)
                          ? cell.options.map((o, oi) =>
                              typeof o === "string"
                                ? { id: `opt-${i}-${ci}-${oi}`, value: o }
                                : {
                                    id: o.id ?? `opt-${i}-${ci}-${oi}`,
                                    value: o.value || "",
                                  }
                            )
                          : [],
                      };

                      if (base.field_type === "checkbox") {
                        base.checkbox_variant =
                          cell?.checkbox_variant || "normal";
                        if (base.checkbox_variant === "esign") {
                          base.esign_type = cell?.esign_type || "simple";
                        }
                      }

                      return [colId, base];
                    })
                  )
                : {},
            frequency_enabled: q.frequency_enabled !== false,
            frequency: q.frequency || "",
          }))
        : [],

      note: (() => {
        const rawNotes = raw?.notes ?? raw?.note ?? null;
        const heading =
          typeof rawNotes?.heading === "string" && rawNotes.heading.trim()
            ? rawNotes.heading
            : "Note:";
        const items = Array.isArray(rawNotes?.items)
          ? rawNotes.items.map((it, i) =>
              typeof it === "string"
                ? { id: `note-${i}`, value: it }
                : { id: it.id ?? `note-${i}`, value: it.value || "" }
            )
          : [];

        return {
          heading,
          include_serial_number: rawNotes?.include_serial_number !== false,
          items,
        };
      })(),
    };
  }

  if (Array.isArray(raw)) {
    const questionColumns = [{ id: "qc-1", column_header: "Question" }];

    const questions = [];
    raw.forEach((cat, catIdx) => {
      (cat.checkpoints || []).forEach((cp, cpIdx) => {
        const text = typeof cp === "string" ? cp : cp?.text || "";
        if (!text.trim()) return;
        questions.push({
          id: `q-${catIdx}-${cpIdx}`,
          values: { "qc-1": text },
          data_cells: {},
        });
      });
    });

    return {
      checklist_name: "",
      include_serial_number: true,
      question_columns: questionColumns,
      data_columns: [],
      questions,
      note: {
        heading: "Note:",
        include_serial_number: true,
        items: [],
      },
    };
  }

  return { ...EMPTY_CHECKLIST };
};

/* ───────────────────────── Component ───────────────────────── */

// API value of is_workflow_required → true (Yes) / false (No) / null (not chosen).
const parseWorkflowRequired = (value) => {
  if (value === true || value === 1 || value === "1" || value === "true") return true;
  if (value === false || value === 0 || value === "0" || value === "false") return false;
  return null;
};

const EquipmentMasterPanel = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("instrument");

  const [checklistConfig, setChecklistConfig] = useState(EMPTY_CHECKLIST);

  /* ───────── Workflow state ───────── */
  const [processId, setProcessId] = useState(MASTER_INSTRUMENT_PROCESS_ID);
  const [activeStageId, setActiveStageId] = useState(null);
  const [workflowStages, setWorkflowStages] = useState([]);
  const [workflowLoading, setWorkflowLoading] = useState(true);

  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);

  const [activityLogs, setActivityLogs] = useState([]);
  const [activityLogsLoading, setActivityLogsLoading] = useState(false);

  const [canPerformActivity, setCanPerformActivity] = useState(false);
  const [permissionsLoading, setPermissionsLoading] = useState(true);

  const [loginUserId, setLoginUserId] = useState("");
  const [userRoles, setUserRoles] = useState([]);
  const [processName, setProcessName] = useState("Equipment Master");

  const isFetchingRef = useRef(false);

  /* ── Unsaved changes ── */
  const [isDirty, setIsDirty] = useState(false);
  const { showModal, setShowModal, confirmLeave, cancelLeave } =
    useUnsavedChanges(isDirty);

  const handleChecklistChange = (next) => {
    setChecklistConfig(next);
    setIsDirty(true);
  };

  /* ───────── Departments ───────── */
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [currentDeptFallback, setCurrentDeptFallback] = useState(null);


  /* ───────── Equipment list for Checklist Import ───────── */
  const [equipmentList, setEquipmentList] = useState([]);
  const [equipmentListLoading, setEquipmentListLoading] = useState(false);
  const [importEquipmentId, setImportEquipmentId] = useState(null);

  // track whether we've already loaded once so we don't refetch on every tab revisit
  const equipmentLoadedRef = useRef(false);

  useEffect(() => {
    // only fire when the user actually opens the Checklist tab
    if (activeTab !== "checklist") return;

    // already fetched once — skip
    if (equipmentLoadedRef.current) return;

    let isMounted = true;

    const fetchEquipmentList = async () => {
      setEquipmentListLoading(true);
      try {
        const response = await getAllDepartmentEquipmentMaster();
        const data = response?.data?.data ?? [];
        if (isMounted) {
          setEquipmentList(Array.isArray(data) ? data : []);
          equipmentLoadedRef.current = true;
        }
      } catch (error) {
        console.error("Failed to fetch equipment list:", error);
        if (isMounted) setEquipmentList([]);
      } finally {
        if (isMounted) setEquipmentListLoading(false);
      }
    };

    fetchEquipmentList();
    return () => {
      isMounted = false;
    };
  }, [activeTab]);

  
  const equipmentImportOptions = useMemo(() => {
    return equipmentList
      .filter((item) => String(item.id) !== String(id)) // exclude the record you're on
      .map((item) => {
        const name =
          item.equipment_name ||
          item.instrument_name ||
          item.name ||
          "Unnamed Equipment";
        const code =
          item.equipment_id_no ||
          item.instrument_id_no ||
          item.equipment_id ||
          "";
        return {
          label: code ? `${name} (${code})` : name,
          value: item.id,
        };
      });
  }, [equipmentList, id]);

    /* ───────── Import checklist from selected equipment ───────── */
  const handleImportEquipmentChange = (value) => {
    setImportEquipmentId(value ?? null);

    if (!value) return;

    const selected = equipmentList.find(
      (item) => String(item.id) === String(value)
    );
    if (!selected) return;

    const imported = normalizeIncomingChecklist(selected.checklist_config);

    // Only import if the source actually has content — otherwise the user's
    // current checklist would be silently wiped by an empty template.
    const hasContent =
      (imported.questions?.length || 0) > 0 ||
      (imported.question_columns?.length || 0) > 0 ||
      (imported.data_columns?.length || 0) > 0 ||
      (imported.checklist_name || "").trim().length > 0;

    if (!hasContent) {
      toast.warning(
        "Selected equipment has no checklist configuration to import."
      );
      return;
    }

    setChecklistConfig(imported);
    setIsDirty(true);

    const eqName =
      selected.equipment_name ||
      selected.instrument_name ||
      selected.name ||
      "equipment";
    toast.success(`Checklist imported from "${eqName}".`);
  };
  

  useEffect(() => {
    let isMounted = true;

    const fetchDepartments = async () => {
      setDepartmentsLoading(true);
      try {
        const response = await getAllDepartments();
        const data = response?.data?.data ?? [];
        if (isMounted) setDepartments(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch departments:", error);
        if (isMounted) setDepartments([]);
      } finally {
        if (isMounted) setDepartmentsLoading(false);
      }
    };

    fetchDepartments();
    return () => {
      isMounted = false;
    };
  }, []);

  const departmentOptions = useMemo(() => {
    const base = departments.map((dept, idx) => ({
      label:
        dept.name ||
        dept.department_name ||
        dept.dept_name ||
        "Unnamed Department",
      value: dept.id || dept.department_id || dept.dept_id || idx,
    }));

    if (
      currentDeptFallback &&
      !base.some(
        (opt) => String(opt.value) === String(currentDeptFallback.value)
      )
    ) {
      base.unshift(currentDeptFallback);
    }

    return base;
  }, [departments, currentDeptFallback]);

  /* ───────── "Is Workflow Required?" choice (loaded from / saved to the API as is_workflow_required) ───────── */
  // null = not chosen yet (workflow hidden), true = Yes (show workflow), false = No (no workflow).
  const [savedWorkflowChoice, setSavedWorkflowChoice] = useState(null);
  const handleWorkflowRequiredChange = (required) => {
    setSavedWorkflowChoice(required);
    setIsDirty(true);
  };

  // The choice can only be made at the first stage (83 = General Information).
  // Once the record has moved past it, the workflow is running: the choice is
  // locked to "Yes" and the "Is Workflow Required?" button is hidden.
  const FIRST_STAGE_ID = 83;
  const isPastFirstStage =
    activeStageId != null && Number(activeStageId) !== FIRST_STAGE_ID;
  const workflowRequired = isPastFirstStage ? true : savedWorkflowChoice;
  const canChooseWorkflow = !isPastFirstStage;

  /* ───────── Stage-based editability ───────── */
  const isStageEditable = (stageId) =>
    Number(activeStageId) === Number(stageId) &&
    canPerformActivity === true &&
    permissionsLoading === false;

  // With "No" there is no workflow, so the data can be edited directly.
  const noWorkflow = workflowRequired === false;
  const isInstrumentEditable = noWorkflow || isStageEditable(83);
  const isHodEditable = noWorkflow || isStageEditable(84);
  const isQaReviewEditable = noWorkflow || isStageEditable(85);

  /* ───────── Profile ───────── */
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

  /* ───────── Fetch detail ───────── */
  const fetchDetail = useCallback(
    async (isInitial = false) => {
      if (!id) {
        toast.error("Equipment ID is missing.");
        navigate(-1);
        return;
      }
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;

      try {
        if (isInitial) setIsLoading(true);

        const response = await getEquipmentMasterDetail(id);
        const data = response?.data?.data;

        if (!data) {
          toast.error("Equipment not found.");
          navigate(-1);
          return;
        }

        /* Resolve department info for Select display */
        const deptId =
          data.department_id ||
          data.department?.id ||
          data.department?.department_id ||
          null;
        const deptName =
          data.department?.name ||
          data.department_name ||
          data.dept_name ||
          null;

        if (deptId && deptName) {
          setCurrentDeptFallback({ label: deptName, value: deptId });
        } else {
          setCurrentDeptFallback(null);
        }

        form.setFieldsValue({
          department_id: deptId,
          instrument_name:
            data.equipment_name || data.instrument_name || data.name || "",
          instrument_id_no:
            data.equipment_id_no ||
            data.instrument_id_no ||
            data.equipment_id ||
            "",
          location: data.equipment_location || data.location || "",
          asset_code: data.asset_code || "",
          make: data.equipment_make || data.make || "",
          model: data.equipment_model || data.model || data.sr_no_model_no || "",
          capacity: data.capacity || "",
          stage_id: data.stage_id?.id || data.stage_id || null,
          process_id: data.process_id || null,

          hodReviewComments: data.hod_review_comments || "",
          hodReviewAttachment: getMasterAttachmentsByField(data, "hod_review_attachment"),
          qaReviewComments: data.qa_review_comments || "",
          qaReviewAttachment: getMasterAttachmentsByField(data, "qa_review_attachment"),
          cancellationRemark: data.cancellation_remark || "",
          cancellationAttachment: data.cancellation_attachment || [],
        });

        setChecklistConfig(normalizeIncomingChecklist(data.checklist_config));
        setSavedWorkflowChoice(parseWorkflowRequired(data.is_workflow_required));

        // Keep the same value when only the type differs ("16" vs 16), so the
        // activity history is not fetched a second time for the same process.
        if (data.process_id) setProcessId((prev) => (Number(prev) === Number(data.process_id) ? prev : data.process_id));
        setProcessName(data?.process?.name || "Equipment Master");

        const backendStageId = data?.stage_id?.id ?? data?.stage_id ?? null;
        setActiveStageId(backendStageId);
        // Start the stage activities now, not after the form has rendered.
        prefetchStageActivities(backendStageId);
      } catch (error) {
        console.error("Failed to fetch equipment detail:", error);
        toast.error(
          error?.response?.data?.message ||
            "Failed to load Equipment Master details."
        );
        navigate(-1);
      } finally {
        if (isInitial) setIsLoading(false);
        isFetchingRef.current = false;
      }
    },
    [id, form, navigate]
  );

  useEffect(() => {
    fetchDetail(true);
  }, [fetchDetail]);

  /* ───────── Workflow stages ───────── */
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

  /* ───────── Activities ───────── */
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

  /* ───────── Permissions ───────── */
  const fetchPermissions = useCallback(async () => {
    if (!id) {
      setCanPerformActivity(false);
      setPermissionsLoading(false);
      return;
    }
    try {
      setPermissionsLoading(true);
      const response = await getAllEquipmentMasterPermissions(id);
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
  }, [id]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  /* ───────── Activity logs ───────── */
  // Needs only the route id and the (constant) process id, so it starts
  // together with the record detail instead of after it.
  const fetchActivityLogs = useCallback(async () => {
    if (!id) {
      setActivityLogs([]);
      return;
    }
    try {
      setActivityLogsLoading(true);
      const response = await getAllActivityLogs(id, processId);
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
  }, [id, processId]);

  useEffect(() => {
    fetchActivityLogs();
  }, [fetchActivityLogs]);

  /* ───────── Auto-switch tab based on active stage ───────── */
  useEffect(() => {
    if (!activeStageId) return;

    const matchingTab = TABS.find(
      (tab) => Number(tab.stageId) === Number(activeStageId)
    );
    if (matchingTab) setActiveTab(matchingTab.id);
    else if (Number(activeStageId) === ACTIVITY_LOG_STAGE_ID) setActiveTab(TABS[0].id);
  }, [activeStageId]);

  /* ───────── Tab switch ───────── */
  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
  };

  /* ───────── Submit ───────── */
  const handleSubmit = async (values) => {
    if (isSaving) return false;

    const questionColumnIdMap = {};
    const dataColumnIdMap = {};

    const cleanedQuestionColumns = checklistConfig.question_columns
      .filter((column) => column?.column_header?.trim() !== "")
      .map((column, idx) => {
        const newId = idx + 1;
        questionColumnIdMap[column.id] = newId;
        return {
          id: newId,
          column_header: column.column_header.trim(),
        };
      });

    const cleanedDataColumns = checklistConfig.data_columns
      .filter((column) => column?.column_header?.trim() !== "")
      .map((column, idx) => {
        const newId = idx + 1;
        dataColumnIdMap[column.id] = newId;
        return {
          id: newId,
          column_header: column.column_header.trim(),
        };
      });

    let questionCounter = 0;

    const cleanedQuestions = checklistConfig.questions
      .map((row) => {
        const questionValues = {};
        let hasAny = false;

        checklistConfig.question_columns.forEach((col) => {
          const newColId = questionColumnIdMap[col.id];
          if (!newColId) return;

          const v = row.values?.[col.id]?.trim() || "";
          if (v) hasAny = true;

          questionValues[newColId] = v;
        });

        if (!hasAny) return null;

        const data_cells = {};
        checklistConfig.data_columns.forEach((col) => {
          const newColId = dataColumnIdMap[col.id];
          if (!newColId) return;

          const cell = row.data_cells?.[col.id] || {
            field_type: "text",
            options: [],
          };
          const isSelection = SELECTION_TYPES.includes(cell.field_type);

          const nextCell = {
            field_type: cell.field_type || "text",
            required: cell.required === true,
            options: isSelection
              ? (cell.options || [])
                  .filter((o) => o?.value?.trim())
                  .map((o, optIdx) => ({
                    id: optIdx + 1,
                    value: o.value.trim(),
                  }))
              : [],
          };

          if (cell.field_type === "checkbox") {
            nextCell.checkbox_variant = cell.checkbox_variant || "normal";
            if (nextCell.checkbox_variant === "esign") {
              nextCell.esign_type = cell.esign_type || "simple";
            }
          }

          data_cells[newColId] = nextCell;
        });

        questionCounter += 1;
        return {
          id: questionCounter,
          values: questionValues,
          data_cells,
          frequency_enabled: row.frequency_enabled !== false,
          frequency: row.frequency || "",
        };
      })
      .filter(Boolean);

    const cleanedChecklistConfig = {
      checklist_name: checklistConfig.checklist_name?.trim() || "",
      include_serial_number: checklistConfig.include_serial_number !== false,
      question_columns: cleanedQuestionColumns,
      data_columns: cleanedDataColumns,
      questions: cleanedQuestions,

      notes: {
        heading: checklistConfig.note?.heading?.trim() || "",
        include_serial_number:
          checklistConfig.note?.include_serial_number !== false,
        items: (checklistConfig.note?.items || [])
          .filter((it) => it?.value?.trim())
          .map((it, idx) => ({
            id: idx + 1,
            value: it.value.trim(),
          })),
      },
    };

    /* ── Resolve department name from options (includes fallback) ── */
    const selectedDeptOption = departmentOptions.find(
      (opt) => String(opt.value) === String(values.department_id)
    );
    const selectedDepartmentName = selectedDeptOption?.label || "";

    try {
      setIsSaving(true);

      const payload = {
        department_id: values.department_id ?? null,
        department_name: selectedDepartmentName,

        equipment_name: values.instrument_name?.trim() || "",
        equipment_id_no: values.instrument_id_no?.trim() || "",
        equipment_make: values.make?.trim() || "",
        equipment_model: values.model?.trim() || "",
        equipment_location: values.location?.trim() || "",
        asset_code: values.asset_code?.trim() || "",
        capacity: values.capacity?.trim() || "",

        checklist_config: cleanedChecklistConfig,

        hod_review_comments: values.hodReviewComments || "",
        qa_review_comments: values.qaReviewComments || "",
        cancellation_remark: values.cancellationRemark || "",
        cancellation_attachment: values.cancellationAttachment || [],
        // Yes → true, No → false; left out while not chosen yet.
        ...(workflowRequired !== null && workflowRequired !== undefined
          ? { is_workflow_required: workflowRequired }
          : {}),
      };

      await updateEquipmentMaster(id, payload);

      setIsDirty(false);
      toast.success("Equipment Master updated successfully.");

      // Refresh detail first, then permissions and logs.
      await fetchDetail(false);
      await Promise.all([fetchPermissions(), fetchActivityLogs()]);
      return true;
    } catch (error) {
      console.error("Failed to update equipment:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to update equipment. Please try again."
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Save the record BEFORE the activity runs (same flow as Calibration Planner).
  // ProcessActivities calls this first and executes the activity only when it
  // returns true, so the data is saved at the current stage, by the user who
  // has permission there, and a failed save stops the activity.
  const handleSaveBeforeActivity = async () => {
    if (isSaving) return false;

    // Mandatory first-tab fields are enforced only when forwarding the record.
    const missing = findMissingFields(form, REQUIRED_FIELDS);
    if (reportMissingFields(form, missing)) {
      toast.error(`Required fields missing: ${missing.map((field) => field.label).join(", ")}`);
      setActiveTab(TABS[0].id);
      return false;
    }

    return (await handleSubmit(form.getFieldsValue(true))) === true;
  };

  /* ───────── Activity success callback ───────── */
  const handleActivitySuccess = async () => {
    try {
      // The record was already saved by handleSaveBeforeActivity, so only
      // refresh here. Detail first: permissions/logs read refs it sets.
      await fetchDetail(false);
      await Promise.all([fetchPermissions(), fetchActivityLogs()]);
    } catch (error) {
      console.error("Failed to refresh equipment after activity:", error);
    }
  };

  const handleCancel = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowModal(true);
      return;
    }
    navigate("/user/equipment-master-dashboard");
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    navigate("/user/equipment-master-dashboard", { replace: true });
  };

  const handleSaveAndExit = async () => {
    if (isSaving) return;
    setShowModal(false);

    let values;
    try {
      values = await form.validateFields();
    } catch {
      toast.warning("Please fix the highlighted fields before saving.");
      return;
    }

    const success = await handleSubmit({ ...form.getFieldsValue(true), ...values });
    if (success) {
      setIsDirty(false);
      confirmLeave();
      navigate("/user/equipment-master-dashboard", { replace: true });
    }
  };

  /* ───────── Visible tabs ───────── */
  const visibleTabs = TABS;

  /* ───────── Loading state ───────── */
  if (isLoading) {
    return (
      <div className="w-full space-y-6">
        <Skeleton variant="title" className="w-full" />
        <Skeleton variant="form" fields={6} />
      </div>
    );
  }

  /* ───────── Render ───────── */
  return (
    <div className="w-full">
      {/* ═══════════════ WORKFLOW: STAGES + ACTIVITIES ═══════════════ */}
        <div className="mb-2 space-y-2">
          {workflowRequired === true && (
            <>
              <ProcessStage
                stages={workflowStages}
                activeStageId={activeStageId}
                loading={workflowLoading}
                cancelledStageId={87}
              />
              <div className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2">
                <Info size={14} strokeWidth={2} className="mt-0.5 shrink-0 text-[#B45309]" />
                <p className="text-[11px] font-medium leading-relaxed text-[#92400E]">
                  <span className="font-bold">Note:</span> The Checklist can only be configured
                  while the record is in the <span className="font-bold">Opened</span> stage.
                  Please make sure the checklist is set up before moving the record to the next stage.
                </p>
              </div>
            </>
          )}
          {workflowRequired === false && (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F59E0B]/10 text-[#B45309]">
                  <ClipboardList size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#B45309]">
                    Imported Equipment / Instrument
                  </h3>
                  <p className="text-xs font-medium text-[#D97706]">
                    This is an imported Equipment / Instrument. The workflow (Stages &amp; Activities) is not available for this record. You can edit the data directly.
                  </p>
                </div>
              </div>
            </div>
          )}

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
                recordId={id}
                userId={loginUserId}
                activityApi={executeEquipmentMasterActivity}
                onActivitySuccess={handleActivitySuccess}
                onBeforeActivity={handleSaveBeforeActivity}
                canPerformActivity={canPerformActivity}
                permissionsLoading={permissionsLoading}
                auditRoute={"/user/equipment-master-audit"}
                onExit={handleCancel}
                showWorkflowToggle={canChooseWorkflow}
                workflowRequired={workflowRequired}
                onWorkflowRequiredChange={handleWorkflowRequiredChange}
              />
            </div>
          </div>
        </div>

      {/* ═══════════════ TABS ═══════════════ */}
      <div className="mb-6">
        <ProcessTabs
          tabs={visibleTabs}
          activeTab={activeTab}
          onTabChange={handleTabChange}
        />
      </div>

      {/* ═══════════════ FORM ═══════════════ */}
      <Form
        form={form}
        preserve={true}
        layout="vertical"
        requiredMark={false}
        onFinish={handleSubmit}
        onValuesChange={(changedValues) => {
          setIsDirty(true);
          clearMissingFieldErrors(form, changedValues);
        }}
        className="w-full [&_.ant-form-item-label>label]:!text-[12px] [&_.ant-form-item-label>label]:!font-semibold [&_.ant-form-item-label]:!pb-1.5 [&_.ant-form-item-explain-error]:!text-[11px]"
      >
        {/* ─── TAB 1: GENERAL INFORMATION ─── */}
        <section style={{ display: activeTab === "instrument" ? "block" : "none" }}>
          <SectionHeader title="GENERAL INFORMATION" />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            {/* SELECT DEPARTMENT */}
            <Form.Item
              name="department_id"
              label={
                <span className="flex items-center gap-1.5">
                  <Building2 size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Select Department
                </span>
              }
              className="!mb-4"
            >
              <Select
                placeholder="Select a department"
                options={departmentOptions}
                loading={departmentsLoading}
                showSearch
                optionFilterProp="label"
                allowClear={false}
                style={{ width: "100%" }}
                disabled={!isInstrumentEditable}
              />
            </Form.Item>

            {/* EQUIPMENT / INSTRUMENT NAME */}
            <Form.Item
              name="instrument_name"
              label={
                <span className="flex items-center gap-1.5">
                  <Wrench size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Equipment / Instrument Name
                </span>
              }
              className="!mb-4"
            >
              <FormInput placeholder="Enter equipment / instrument name" disabled={!isInstrumentEditable} />
            </Form.Item>

            {/* EQUIPMENT / INSTRUMENT CODE NUMBER */}
            <Form.Item
              name="instrument_id_no"
              label={
                <span className="flex items-center gap-1.5">
                  <Hash size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Equipment / Instrument Code Number
                </span>
              }
              className="!mb-4"
            >
              <FormInput placeholder="Enter equipment / instrument code number" disabled={!isInstrumentEditable} />
            </Form.Item>

            {/* LOCATION */}
            <Form.Item
              name="location"
              label={
                <span className="flex items-center gap-1.5">
                  <MapPin size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Location
                </span>
              }
              className="!mb-4"
            >
              <FormInput placeholder="Enter location" disabled={!isInstrumentEditable} />
            </Form.Item>

            {/* 👇 SYMBOLIC INPUT — ASSET CODE 👇 */}
            <Form.Item
              name="asset_code"
              label={
                <span className="flex items-center gap-1.5">
                  <ClipboardList size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Asset Code
                </span>
              }
              className="!mb-4"
            >
              <SymbolicInput
                placeholder="Enter Asset Code"
                defaultDiscipline="Asset Code"
                disabled={!isInstrumentEditable}
              />
            </Form.Item>

            {/* MAKE */}
            <Form.Item
              name="make"
              label={
                <span className="flex items-center gap-1.5">
                  <Factory size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Make
                </span>
              }
              className="!mb-4"
            >
              <FormInput placeholder="Enter make" disabled={!isInstrumentEditable} />
            </Form.Item>

            {/* MODEL */}
            <Form.Item
              name="model"
              label={
                <span className="flex items-center gap-1.5">
                  <Cpu size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Model
                </span>
              }
              className="!mb-4"
            >
              <FormInput placeholder="Enter model" disabled={!isInstrumentEditable} />
            </Form.Item>

            {/* 👇 SYMBOLIC INPUT — CAPACITY 👇 */}
            <Form.Item
              name="capacity"
              label={
                <span className="flex items-center gap-1.5">
                  <Gauge size={12} strokeWidth={1.9} className="text-[#56766D]" />
                  Capacity
                </span>
              }
              className="!mb-4"
            >
              <SymbolicInput
                placeholder="Enter Capacity"
                defaultDiscipline="Capacity"
                disabled={!isInstrumentEditable}
              />
            </Form.Item>
          </div>
        </section>

        {/* ─── TAB 2: HOD REVIEW ─── */}
        <section style={{ display: activeTab === "hod" ? "block" : "none" }}>
          <SectionHeader title="HOD / Designee Review " />
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            <Form.Item name="hodReviewComments" 
             label={
            <span className="inline-flex items-center">
              Comments
              <RequiredAsterisk message="Comments are required to proceed. Please enter your Comments." />
            </span>
            }
             className="!mb-4 md:col-span-2">
              <FormTextArea
                rows={5}
                placeholder="Enter comments..."
                disabled={!isHodEditable}
              />
            </Form.Item>

            <Form.Item
              name="hodReviewAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={id}
                attachmentField="hod_review_attachment"
                label="HOD / Designee Review Attachment"
                uploadApi={uploadEquipmentMasterAttachments}
                deleteApi={deleteEquipmentMasterAttachment}
                disabled={!isHodEditable}
              />
            </Form.Item>
          </div>
        </section>

        {/* ─── TAB 3: QA REVIEW ─── */}
        <section style={{ display: activeTab === "qa-review" ? "block" : "none" }}>
          <SectionHeader title="QA APPROVAL REVIEW" />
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
              <FormTextArea
                rows={5}
                placeholder="Enter comments..."
                disabled={!isQaReviewEditable}
              />
            </Form.Item>

            <Form.Item
              name="qaReviewAttachment"
              label="Attachment"
              valuePropName="value"
              className="!mb-4 md:col-span-2"
            >
              <FormAttachment
                multiple={true}
                recordId={id}
                attachmentField="qa_review_attachment"
                label="QA Review Attachment"
                uploadApi={uploadEquipmentMasterAttachments}
                deleteApi={deleteEquipmentMasterAttachment}
                disabled={!isQaReviewEditable}
              />
            </Form.Item>
          </div>
        </section>

        {/* ─── TAB 4: CHECKLIST CONFIGURATION ─── */}
        {/* ─── TAB 4: CHECKLIST CONFIGURATION ─── */}
        <section style={{ display: activeTab === "checklist" ? "block" : "none" }}>
          <SectionHeader title="CHECKLIST CONFIGURATION" />

          {/* ───────── CHECKLIST IMPORT (new) ───────── */}
          <div className="mt-5 rounded-lg border border-[#DCE8E2] bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.04)]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                <ClipboardList size={16} />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-[#263B35]">
                  Checklist Import
                </h3>
                <p className="text-[11px] text-[#8A9992]">
                  Select an equipment / instrument to import an existing
                  checklist configuration.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                label={
                  <span className="flex items-center gap-1.5">
                    <ClipboardList
                      size={12}
                      strokeWidth={1.9}
                      className="text-[#56766D]"
                    />
                    Select Equipment / Instrument
                  </span>
                }
                className="!mb-0"
              >
                <Select
                  placeholder="Select an equipment / instrument"
                  options={equipmentImportOptions}
                  loading={equipmentListLoading}
                  showSearch
                  optionFilterProp="label"
                  allowClear
                  value={importEquipmentId}
                  // onChange={setImportEquipmentId}
                  onChange={handleImportEquipmentChange}
                  style={{ width: "100%" }}
                  disabled={!isInstrumentEditable}
                />
              </Form.Item>
            </div>
          </div>

          {/* ───────── CHECKLIST CONFIGURATION ───────── */}
          <div className="mt-5">
            <ChecklistConfiguration
              value={checklistConfig}
              onChange={handleChecklistChange}
              description="Define categorical inspection checkpoints for the field engineers."
            />
          </div>
        </section>

        {/* ─── TAB 5: ACTIVITY LOG ─── */}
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

      {/* ═══════════════ FLOATING ACTIONS ═══════════════ */}
      <FloatingActionButtons
        onSave={() => form.submit()}
        onCancel={handleCancel}
        isSaving={isSaving}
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

export default EquipmentMasterPanel;
