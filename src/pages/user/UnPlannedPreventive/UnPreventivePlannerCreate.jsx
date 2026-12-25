import { isClientOnlyRowKey } from "../../../utils/apiFieldLock";
import React, { useEffect, useRef, useState } from "react";
import { Activity, ArrowLeft, } from "lucide-react";
import { Form, Select } from "antd";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";

import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormDisabledInput from "../../../components/common/Form/FormDisabledInput";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";
import "../../../components/common/ProcesStageTabs/Scrollerbar.css";

import { getProfile } from "../../../services/authApi";
import { getAllEquipmentData } from "../../../services/usersApi/calibrationApi";
import { formatDate, formatDateTime } from "../../../utils/date";

import FormAttachment from "../../../components/common/Attachment/FormAttachment";
import { addUnPreventive } from "../../../services/usersApi/preventive";
import {
  getRecordNumber,
  getAllDepartments,
} from "../../../services/usersApi/workflowCommonApi";
import UnPreventiveGrid from "./UnPreventiveGrid";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";

const TABS = [
  { id: "general", label: "General Information" },
  { id: "hod", label: "HOD / Designee Review" },
  { id: "user-dept-review", label: "User Department Review (HOD/Designee)" },
  { id: "qa-review", label: "QA Approval Review" },
];

const REQUIRED_FIELDS = [
  { name: "shortDescription", label: "Short Description" },
];

const normalizePreventivePlannerGridRows = (rows = [], equipmentMap = {}) => {
  return rows.map((row, index) => {
    const rowData = { row_id: index + 1 };

    Object.keys(row).forEach((key) => {
      if (isClientOnlyRowKey(key)) return; // UI-only lock bookkeeping, never saved
      // row_id is set above as a plain number; don't overwrite it with a {key,label,value} object
      if (key === "row_id") return;
      if (
        key === "monthlyPreventive" ||
        key === "preventiveFrequencyStartDate"
      ) {
        rowData[key] = row[key];
        return;
      }

      let value = row[key] !== undefined && row[key] !== null ? row[key] : "";

      if (key === "equipmentInstrumentName") {
        const id = value;
        if (id && equipmentMap[id]) value = equipmentMap[id].name;
        else value = "";
      } else if (key === "previousPreventiveDate" && value) {
        value = formatDate(value);
      } else if (key === "nextPreventiveDate" && value) {
        value = formatDate(value);
      }

      rowData[key] = { key, label: key, value };
    });

    return rowData;
  });
};

const buildPreventivePlannerProcessData = (values, systemFields) => [
  ...systemFields.map((field) => ({
    key: field.name,
    label: field.label,
    value: values?.[field.name] || "",
  })),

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
  { key: "attachment", label: "Attachment", value: values?.attachment || [] },
  {
    key: "hod_review_comments",
    label: "HOD / Designee Review Comments",
    value: values?.hodReviewComments || "",
  },
  {
    key: "hod_review_attachment",
    label: "HOD / Designee Review Attachment",
    value: values?.hodReviewAttachment || [],
  },
  {
    key: "user_dept_selected_department",
    label: "Select User Department",
    value: values?.userDeptSelectedDeptId
      ? Number(values.userDeptSelectedDeptId)
      : null,
  },
  {
    key: "user_dept_review_comments",
    label: "User Dept Review Comments",
    value: values?.userDeptReviewComments || "",
  },
  {
    key: "user_dept_review_attachment",
    label: "User Dept Review Attachment",
    value: values?.userDeptReviewAttachment || [],
  },
  {
    key: "qa_review_comments",
    label: "QA Review Comments",
    value: values?.qaReviewComments || "",
  },
  {
    key: "qa_review_attachment",
    label: "QA Review Attachment",
    value: values?.qaReviewAttachment || [],
  },
];

const validatePreventivePlannerForm = (form) => {
  const values = form.getFieldsValue();

  return REQUIRED_FIELDS.filter((field) => {
    const value = values?.[field.name];
    if (typeof value === "string") return !value.trim();
    return value === undefined || value === null || value === "";
  });
};

const UnPreventivePlannerCreate = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("general");
  const [preventivePlannerRows, setPreventivePlannerRows] = useState([]);

  const [headerWeekDates, setHeaderWeekDates] = useState({});

  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [recordNumber, setRecordNumber] = useState("");
  const [dateOfInitiation] = useState(() => formatDateTime(new Date()));

  // Departments
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);

  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false);

  const { showModal, setShowModal, confirmLeave, cancelLeave } =
    useUnsavedChanges(isDirty);

  const [form] = Form.useForm();
  const location = useLocation();
  const navigate = useNavigate();
  const { processId } = useParams();
  const { processName, siteName } = location.state || {};

  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      setIsLoading(true);
      setEquipmentLoading(true);
      setDepartmentsLoading(true);
      allowDirtyTrackingRef.current = false;

      try {
        const [profileRes, recordNumRes, equipmentRes, deptRes] =
          await Promise.allSettled([
            getProfile(),
            processId ? getRecordNumber(processId) : Promise.resolve(null),
            getAllEquipmentData(),
            getAllDepartments(),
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
          console.error(
            "Failed to generate record number:",
            recordNumRes.reason
          );
          toast.error(
            recordNumRes.reason?.response?.data?.message ||
              "Failed to generate record number."
          );
        }

        form.resetFields(["instrumentType", "selectedDeptId"]);

        form.setFieldsValue({
          // documentNumber: "SMLJ/ENG/SOP-GEN/OO3/T01-01",
          // documentType: "Formats",
          initiator: userName,
          initiationDepartment: departmentName,
          dateOfInitiation,
          recordNumber: generatedRecordNumber,
          instrumentType: undefined,
          selectedDeptId: undefined,
        });

        if (
          equipmentRes.status === "fulfilled" &&
          equipmentRes.value?.data?.data
        ) {
          const data = equipmentRes.value.data.data || [];
          const options = data.map((item) => ({
            value: item.id,
            label: item.name,
          }));
          const map = {};
          data.forEach((item) => {
            map[item.id] = item;
          });
          setEquipmentOptions(options);
          setEquipmentMap(map);
        } else if (equipmentRes.status === "rejected") {
          console.error("Failed to fetch equipment:", equipmentRes.reason);
          toast.error("Could not load equipment list.");
        }

        if (deptRes.status === "fulfilled" && deptRes.value?.data?.data) {
          setDepartments(deptRes.value.data.data || []);
        } else if (deptRes.status === "rejected") {
          console.error("Failed to fetch departments:", deptRes.reason);
        }
      } catch (error) {
        console.error("Error loading initial data:", error);
      } finally {
        if (isMounted) {
          setIsLoading(false);
          setEquipmentLoading(false);
          setDepartmentsLoading(false);
          // Allow dirty tracking only after hydration completes
          allowDirtyTrackingRef.current = true;
        }
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [processId, form, dateOfInitiation]);

  const systemFields = [
    // {
    //   name: "documentNumber",
    //   label: "Document Number",
    //   value: "SMLJ/ENG/SOP-GEN/OO3/T01-01",
    // },
    // {
    //   name: "documentType",
    //   label: "Document Type",
    //   value: "Formats",
    // },
    { name: "recordNumber", label: "Record Number", value: recordNumber },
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

  const handleTabChange = (tabId) => {
    if (tabId !== "general") {
      const missingFields = validatePreventivePlannerForm(form);

      if (missingFields.length > 0) {
        toast.warning(
          "Please fill all mandatory fields in General Information before accessing other tabs."
        );
        setActiveTab("general");
        return;
      }
    }

    setActiveTab(tabId);
  };

  const handleSave = async () => {
    if (isSaving) return;

    const missingFields = validatePreventivePlannerForm(form);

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

  const handleSubmit = async (values) => {
    if (isSaving) return false;

    try {
      setIsSaving(true);

      const processData = buildPreventivePlannerProcessData(
        values,
        systemFields
      );
      const gridData = normalizePreventivePlannerGridRows(
        preventivePlannerRows,
        equipmentMap
      );

      const payload = {
        process_id: Number(processId),
        stage_id: 59,
        department_id: Number(departmentId),
        initiator_id: Number(initiatorId),
        initiator_name: initiator,
        short_description: values?.shortDescription || "",
        initiation_date: dateOfInitiation,
        process_data: processData,
        gridData,
        headerWeekDates,
        checklistData: [],
      };

      const response = await addUnPreventive(payload);

      if (response?.data?.success || response?.data?.status === true) {
        setIsDirty(false);
        toast.success("Unplanned Preventive Planner created successfully.");
        form.resetFields();
        setPreventivePlannerRows([]);
        setHeaderWeekDates({});
        navigate("/user/unplanned-preventive-planner-dashboard");
        return true;
      }

      toast.error(
        response?.data?.message || "Failed to create Unplanned Preventive Planner."
      );
      return false;
    } catch (error) {
      console.error("Unplanned Preventive Planner submission failed:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to create Unplanned Preventive Planner. Please try again."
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
    setPreventivePlannerRows([]);
    setHeaderWeekDates({});
    navigate("/user/unplanned-preventive-planner-dashboard");
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    form.resetFields();
    setPreventivePlannerRows([]);
    setHeaderWeekDates({});
    navigate("/user/unplanned-preventive-planner-dashboard", { replace: true });
  };

  const handleSaveAndExit = async () => {
    if (isSaving) return;
    setShowModal(false);

    // Validation first — if it fails, stay on the page
    const missingFields = validatePreventivePlannerForm(form);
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
      // handleSubmit navigates to the dashboard on success.
      // On failure, user stays on the page with dirty state intact.
      await handleSubmit(values);
    } catch (err) {
      const firstError = err?.errorFields?.[0]?.errors?.[0];
      if (firstError) toast.error(firstError);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Activity size={20} />
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-[#263B35]">
              Create Unplanned Preventive Planner
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
  <button
    type="button"
    onClick={handleCancel}
    disabled={isSaving}
    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C7D8D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#405F54] shadow-sm transition hover:bg-[#E8F0ED] disabled:cursor-not-allowed disabled:opacity-50"
  >
    <ArrowLeft size={14} />
    Exit
  </button>

  <div className="flex items-center gap-4">
          <div className="h-9 w-px bg-slate-200" />

          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8983]">
              Process
            </p>
            <p className="text-sm font-semibold text-[#344A43]">
              {processName || "Unplanned Preventive Planner"}
            </p>
            </div>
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
        {activeTab === "general" && (
          <section>
            <SectionHeader title="GENERAL INFORMATION" />

            {isLoading ? (
              <Skeleton variant="formskeleton" />
            ) : (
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
                  />
                </Form.Item>

                <Form.Item
                  name="selectedDeptId"
                  label={
                    <span className="inline-flex items-center">
                      Select Department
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
                      value:
                        dept.id || dept.department_id || dept.dept_id || idx,
                    }))}
                    showSearch
                    optionFilterProp="label"
                    allowClear={false}
                    disabled
                  />
                </Form.Item>
              </div>
            )}

            <div className="mt-5">
              <SectionHeader title="UNPLANNED PREVENTIVE PLANNER INFORMATION" />

              <UnPreventiveGrid
                value={preventivePlannerRows}
                onChange={(rows) => {
                  setPreventivePlannerRows(rows);
                  if (allowDirtyTrackingRef.current) setIsDirty(true);
                }}
                equipmentOptions={equipmentOptions}
                equipmentMap={equipmentMap}
                equipmentLoading={equipmentLoading}
                showAddButton={false}
                weekDates={headerWeekDates}
                onWeekDatesChange={(dates) => {
                  setHeaderWeekDates(dates);
                  if (allowDirtyTrackingRef.current) setIsDirty(true);
                }}
              />

              <Form.Item
                name="comments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea
                  rows={5}
                  placeholder="Enter comments..."
                  disabled
                />
              </Form.Item>

              <Form.Item
                name="attachment"
                label="Attachment"
                valuePropName="value"
                className="!mb-4 md:col-span-2"
              >
                <FormAttachment disabled />
              </Form.Item>
            </div>

            <div className="my-9 h-px w-full bg-slate-200" />
          </section>
        )}

        {activeTab === "hod" && (
          <section>
            <SectionHeader title="HOD / DESIGNEE REVIEW" />

            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <Form.Item
                name="hodReviewComments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={5} placeholder="Enter comments..." />
              </Form.Item>

              <Form.Item
                name="hodReviewAttachment"
                label="Attachment"
                valuePropName="value"
                className="!mb-4 md:col-span-2"
              >
                <FormAttachment disabled />
              </Form.Item>
            </div>
          </section>
        )}

        {activeTab === "user-dept-review" && (
          <section>
            <SectionHeader title="QA REVIEW" />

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
                />
              </Form.Item>

              <Form.Item
                name="userDeptReviewComments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={5} placeholder="Enter comments..." />
              </Form.Item>

              <Form.Item
                name="userDeptReviewAttachment"
                label="Attachment"
                valuePropName="value"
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
                <FormTextArea rows={5} placeholder="Enter comments..." />
              </Form.Item>

              <Form.Item
                name="qaReviewAttachment"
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

export default UnPreventivePlannerCreate;