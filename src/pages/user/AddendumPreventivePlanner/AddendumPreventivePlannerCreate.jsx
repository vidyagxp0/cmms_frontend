import { isClientOnlyRowKey } from "../../../utils/apiFieldLock";
import React, { useRef, useEffect, useState } from "react";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";
import { Activity, ArrowLeft, } from "lucide-react";
import { Form, Select } from "antd";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";

import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormInput from "../../../components/common/Form/FormInput";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormDisabledInput from "../../../components/common/Form/FormDisabledInput";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";
import "../../../components/common/ProcesStageTabs/Scrollerbar.css";

import { getProfile } from "../../../services/authApi";
import { getAllEquipmentData } from "../../../services/usersApi/calibrationApi";
import { formatDate, formatDateTime } from "../../../utils/date";

import FormAttachment from "../../../components/common/Attachment/FormAttachment";
import { addAddendumPreventive } from "../../../services/usersApi/preventive";
import { getRecordNumber, getAllDepartments } from "../../../services/usersApi/workflowCommonApi";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import AddendumPreventiveGrid from "./AddendumPreventiveGrid";

const TABS = [
  { id: "general", label: "General Information" },
  { id: "hod", label: "HOD / Designee Review" },
  // 👇 NEW: User Department review tab (after HOD)
  { id: "user-dept-review", label: "Reviewed By (User Department)" },
  { id: "qa-review", label: "QA Approval Review" },
];

const REQUIRED_FIELDS = [{ name: "shortDescription", label: "Short Description" }];

const normalizeAddendumPreventiveGridRows = (rows = [], equipmentMap = {}) => {
  return rows.map((row, index) => {
    const rowData = { row_id: index + 1 };

    Object.keys(row).forEach((key) => {
      if (isClientOnlyRowKey(key)) return; // UI-only lock bookkeeping, never saved
      if (
        key === "monthlyPreventive" ||
        key === "preventiveFrequencyStartDate"
      ) {
        rowData[key] = row[key];
        return;
      }

      let value = row[key] !== undefined && row[key] !== null ? row[key] : "";

      if (key === "equipmentInstrumentName") {
        // The grid stores the equipment name; older rows may hold the db id.
        const equipment = value ? equipmentMap[String(value)] : null;
        if (equipment)
          value = equipment.equipment_name || equipment.instrument_name || equipment.name || value;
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

const buildAddendumPreventiveProcessData = (values, systemFields) => [
  ...systemFields.map((field) => ({
    key: field.name,
    label: field.label,
    value: values?.[field.name] || "",
  })),
  // ✅ NEW: Year & Block
  { key: "year", label: "Year", value: values?.year || "" },
  { key: "block", label: "Block", value: values?.block || "" },
  {
    key: "master_department",
    label: "Select Department",
    value: values?.selectedDeptId ? Number(values.selectedDeptId) : null,
  },
  {
    key: "instrumentType",
    label: "Instrument Type",
    value: values?.instrumentType || null,
  },
  { key: "short_description", label: "Short Description", value: values?.shortDescription || "" },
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

const validateAddendumPreventiveForm = (form) => {
  const values = form.getFieldsValue();

  return REQUIRED_FIELDS.filter((field) => {
    const value = values?.[field.name];
    if (typeof value === "string") return !value.trim();
    return value === undefined || value === null || value === "";
  });
};

const AddendumPreventivePlannerCreate = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const allowDirtyTrackingRef = useRef(false); // suppress during load
  const { showModal, setShowModal, confirmLeave, cancelLeave } = useUnsavedChanges(isDirty);
  const [equipmentLoading, setEquipmentLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("general");
  const [preventiveRows, setPreventiveRows] = useState([]);
  const [headerWeekDates, setHeaderWeekDates] = useState({});

  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [equipmentMap, setEquipmentMap] = useState({});
  const [initiator, setInitiator] = useState("");
  const [initiatorId, setInitiatorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [initiationDepartment, setInitiationDepartment] = useState("");
  const [recordNumber, setRecordNumber] = useState("");
  const [dateOfInitiation] = useState(() => formatDateTime(new Date()));

  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);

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

      try {
        const [profileRes, recordNumRes, equipmentRes, deptRes] = await Promise.allSettled([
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

        if (recordNumRes.status === "fulfilled" && recordNumRes.value?.data?.data) {
          generatedRecordNumber = recordNumRes.value.data.data.record_number || "";
          setRecordNumber(generatedRecordNumber);
        } else if (recordNumRes.status === "rejected") {
          console.error("Failed to generate record number:", recordNumRes.reason);
          toast.error(
            recordNumRes.reason?.response?.data?.message ||
              "Failed to generate record number."
          );
        }

        // Clear preserved state for selectable/typed fields
        form.resetFields(["instrumentType", "selectedDeptId", "year", "block"]);

        form.setFieldsValue({
          // documentNumber: "SMLJ/ENG/SOP-GEN/OO3/T01-01",
          // documentType: "Formats",
          initiator: userName,
          initiationDepartment: departmentName,
          dateOfInitiation,
          recordNumber: generatedRecordNumber,

          year: undefined,
          block: undefined,
          instrumentType: undefined,
          selectedDeptId: undefined,

          // 👇 NEW: initial values for the User Department tab
          userDeptSelectedDeptId: undefined,
          userDeptReviewComments: "",
          userDeptReviewAttachment: [],
        });

        if (equipmentRes.status === "fulfilled" && equipmentRes.value?.data?.data) {
          const data = equipmentRes.value.data.data || [];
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
          window.requestAnimationFrame(() => { allowDirtyTrackingRef.current = true; });
          setEquipmentLoading(false);
          setDepartmentsLoading(false);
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
    //    name: "documentNumber",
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
    { name: "dateOfInitiation", label: "Date of Initiation", value: dateOfInitiation },
    {
      name: "initiationDepartment",
      label: "Initiation Department",
      value: initiationDepartment,
    },
  ];

  const handleTabChange = (tabId) => {
    if (tabId !== "general") {
      const missingFields = validateAddendumPreventiveForm(form);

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

    const missingFields = validateAddendumPreventiveForm(form);

    if (missingFields.length > 0) {
      const missingFieldNames = missingFields.map((field) => field.label).join(", ");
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
    if (isSaving) return;

    try {
      setIsSaving(true);

      const processData = buildAddendumPreventiveProcessData(values, systemFields);
      const gridData = normalizeAddendumPreventiveGridRows(
        preventiveRows,
        equipmentMap
      );

      const payload = {
        process_id: Number(processId),
        stage_id: 45,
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

      const response = await addAddendumPreventive(payload);

      if (response?.data?.success || response?.data?.status === true) {
        toast.success("Addendum Preventive created successfully.");
        setIsDirty(false);
        confirmLeave();
        form.resetFields();
        setPreventiveRows([]);
        setHeaderWeekDates({});
        navigate("/user/addendum-preventive-planner-dashboard");
        return;
      }

      toast.error(
        response?.data?.message || "Failed to create Addendum Preventive."
      );
    } catch (error) {
      console.error("Addendum Preventive submission failed:", error);
      toast.error(
        error?.response?.data?.message ||
          "Failed to create Addendum Preventive. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    navigate("/user/addendum-preventive-planner-dashboard", { replace: true });
  };

  const handleSaveAndExit = () => {
    if (isSaving) return;
    setShowModal(false);
    handleSave(); // navigates away on success
  };
  const handleCancel = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowModal(true);
      return;
    }

    form.resetFields();
    setPreventiveRows([]);
    setHeaderWeekDates({});
    navigate("/user/addendum-preventive-planner-dashboard");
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
              Create Addendum Preventive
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
    <ArrowLeft size={15} />
    Exit
  </button>

  <div className="flex items-center gap-4 ">
          <div className="h-9 w-px bg-slate-200" />

          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B8983]">
              Process
            </p>
            <p className="text-sm font-semibold text-[#344A43]">
              {processName || "Addendum Preventive"}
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
                  <FormTextArea rows={3} placeholder="Enter short description" />
                </Form.Item>

                

              
              </div>
            )}

            <div className="mt-5">
              <SectionHeader title="ADDENDUM PREVENTIVE INFORMATION" />
              <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
                {/* ✅ NEW: Year (text) */}
                <Form.Item
                  name="year"
                  label="Year"
                  className="!mb-4"
                >
                  <FormInput placeholder="Enter year" disabled />
                </Form.Item>

                {/* ✅ NEW: Block (text) */}
                <Form.Item
                  name="block"
                  label="Block"
                  className="!mb-4"
                >
                  <FormInput placeholder="Enter block" disabled />
                </Form.Item>

                {/* FIELDS - DISABLED ON CREATE */}
                <Form.Item
                  name="instrumentType"
                  label="Select Instrument Type"
                  className="!mb-4"
                >
                  <Select
                    placeholder="Select Instrument Type"
                    disabled
                    options={[
                      { label: "Master Instrument", value: "Master Instrument" },
                      { label: "Field Instrument", value: "Field Instrument" },
                      { label: "Spare Instrument", value: "Spare Instrument" },
                      { label: "Equipment Master", value: "Equipment Master" },
                    ]}
                  />
                </Form.Item>

                <Form.Item
                  name="selectedDeptId"
                  label="Select Department"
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
                    disabled
                  />
                </Form.Item>
                </div>

              <AddendumPreventiveGrid
                value={preventiveRows}
                onChange={(rows) => { setPreventiveRows(rows); if (allowDirtyTrackingRef.current) setIsDirty(true); }}
                equipmentOptions={equipmentOptions}
                equipmentMap={equipmentMap}
                equipmentLoading={equipmentLoading}
                showAddButton
              />

              <Form.Item
                name="comments"
                label="Comments"
                className="!mb-4 md:col-span-2"
              >
                <FormTextArea rows={5} placeholder="Enter comments..." disabled />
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

        {/* 👇 NEW: User Department review tab */}
        {activeTab === "user-dept-review" && (
          <section>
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

export default AddendumPreventivePlannerCreate;