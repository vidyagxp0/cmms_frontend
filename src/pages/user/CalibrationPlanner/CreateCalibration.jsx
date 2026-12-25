import { isClientOnlyRowKey } from "../../../utils/apiFieldLock";
import React, { useEffect, useRef, useState } from "react";
import { Activity, MapPin, Workflow, ArrowLeft} from "lucide-react";
import { Form, Input, Select } from "antd";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "../../../components/common/Toast/toast";

import CalibrationGrid from "./CalibrationGrid";
import ProcessTabs from "../../../components/common/ProcesStageTabs/ProcessTabs";
import SectionHeader from "../../../components/common/SectionHeader/SectionHeader";
import FormInput from "../../../components/common/Form/FormInput";
import FormSelect from "../../../components/common/Form/FormSelect";
import FormTextArea from "../../../components/common/Form/FormTextArea";
import FormDisabledInput from "../../../components/common/Form/FormDisabledInput";
import FloatingActionButtons from "../../../components/ui/FloatingActionButtons";
import Skeleton from "../../../components/common/Skeleton/Skeleton";

import "../../../components/common/ProcesStageTabs/Scrollerbar.css";

import { getProfile } from "../../../services/authApi";
import {
    addCalibration,
    getAllEquipmentData,
    getCalibrationUser,
} from "../../../services/usersApi/calibrationApi";

import { formatDate, formatDateTime } from "../../../utils/date";

import {
    addSingleAttachment,
    addMultipleAttachments,
} from "../../../components/common/Attachment/attachmentApi";

import FormAttachment from "../../../components/common/Attachment/FormAttachment";

import { getRecordNumber, getAllDepartments } from "../../../services/usersApi/workflowCommonApi";
import RequiredAsterisk from "../../../components/ui/RequiredAsterisk";
import { useUnsavedChanges } from "../../../components/unSavedChange/useUnsavedChanges";
import UnsavedChangesModal from "../../../components/unSavedChange/UnsavedChangesModal";

const TABS = [
    { id: "general", label: "General Information" },
    { id: "hod", label: "HOD / Designee Review (Engineering Dept)" },
    { id: "user-dept-review", label: "User Department Review (User Dept)" },
    { id: "qa-review", label: "QA Approval Review" },
];

const REQUIRED_FIELDS = [
    { name: "shortDescription", label: "Short Description" },
];

const normalizeGridRows = (rows = [], equipmentMap = {}) => {
    return rows.map((row, index) => {
        const rowData = { row_id: index + 1 };

        Object.keys(row).forEach((key) => {
            if (isClientOnlyRowKey(key)) return; // UI-only lock bookkeeping, never saved
            if (key === "monthlyCalibration" || key === "calibrationFrequencyStartDate") {
                rowData[key] = row[key];
                return;
            }

            let value = row[key] !== undefined && row[key] !== null ? row[key] : "";

            if (key === "equipmentInstrumentName") {
                // The grid stores the instrument NAME; an old id-valued row is converted.
                const equipment = !row.equipmentDbId && value ? equipmentMap[value] : null;
                if (equipment) {
                    value = equipment.instrument_name || equipment.equipment_name || equipment.name || value;
                }
            } else {
                if (key === "previousCalibrationDate" && value) {
                    value = formatDate(value);
                } else if (key === "nextCalibrationDate" && value) {
                    value = formatDate(value);
                } else if (key === "calibrationDate" && value) {
                    value = formatDate(value);
                }
            }

            rowData[key] = { key, label: key, value };
        });

        return rowData;
    });
};

const buildProcessData = (values, systemFields) => [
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

    { key: "short_description", label: "Short Description", value: values?.shortDescription || "" },
    { key: "comment", label: "Comments", value: values?.comments || "" },
    { key: "attachment", label: "Attachment", value: values?.attachment || [] },
    { key: "year", label: "Year", value: values?.year || "" },
    { key: "block", label: "Block", value: values?.block || "" },
    { key: "area", label: "Area", value: values?.area || "" },

    {
        key: "instrumentType",
        label: "Instrument Type",
        value: values?.instrumentType || "",
    },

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

    // 👇 NEW: Select User Department (in payload)
    {
        key: "user_dept_selected_department",
        label: "Select User Department",
        value: values?.userDeptSelectedDeptId ? Number(values.userDeptSelectedDeptId) : null,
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
    { key: "qa_review_comments", label: "QA Review Comments", value: values?.qaReviewComments || "" },
    {
        key: "qa_review_attachment",
        label: "QA Review Attachment",
        value: values?.qaReviewAttachment || [],
    },
];

const validateCalibrationForm = (form) => {
    const values = form.getFieldsValue();

    return REQUIRED_FIELDS.filter((field) => {
        const value = values?.[field.name];

        if (typeof value === "string") {
            return !value.trim();
        }

        return value === undefined || value === null || value === "";
    });
};

const CreateCalibration = () => {
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [equipmentLoading, setEquipmentLoading] = useState(false);
    const [usersLoading, setUsersLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("general");
    const [calibrationRows, setCalibrationRows] = useState([]);
    const [equipmentOptions, setEquipmentOptions] = useState([]);
    const [equipmentMap, setEquipmentMap] = useState({});
    const [initiator, setInitiator] = useState("");
    const [initiatorId, setInitiatorId] = useState("");
    const [departmentId, setDepartmentId] = useState("");
    const [initiationDepartment, setInitiationDepartment] = useState("");
    const [recordNumber, setRecordNumber] = useState("");
    const [dateOfInitiation] = useState(() => formatDateTime(new Date()));
    const [hodUsers, setHodUsers] = useState([]);
    const [qaReviewers, setQaReviewers] = useState([]);

    // Departments
    const [departments, setDepartments] = useState([]);
    const [departmentsLoading, setDepartmentsLoading] = useState(false);

    const [isDirty, setIsDirty] = useState(false);
    const allowDirtyTrackingRef = useRef(false); // suppress during initial load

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
            setUsersLoading(true);
            setDepartmentsLoading(true);
            // allow future changes to mark the form dirty
            allowDirtyTrackingRef.current = true;

            try {
                const [profileRes, recordNumRes, equipmentRes, usersRes, deptRes] =
                    await Promise.allSettled([
                        getProfile(),
                        processId ? getRecordNumber(processId) : Promise.resolve(null),
                        getAllEquipmentData(),
                        getCalibrationUser(),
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

                form.setFieldsValue({
                    initiator: userName,
                    initiationDepartment: departmentName,
                    dateOfInitiation,
                    //documentNumber: "SMLJ/ENG/SOP-GEN/OOS/FI 9-02",
                    //documentType: "Formats",
                    recordNumber: generatedRecordNumber,
                });

                if (equipmentRes.status === "fulfilled" && equipmentRes.value?.data?.data) {
                    const data = equipmentRes.value.data.data || [];
                    const options = data.map((item) => ({ value: item.id, label: item.name }));
                    const map = {};
                    data.forEach((item) => { map[item.id] = item; });
                    setEquipmentOptions(options);
                    setEquipmentMap(map);
                } else if (equipmentRes.status === "rejected") {
                    console.error("Failed to fetch equipment:", equipmentRes.reason);
                    toast.error("Could not load equipment list.");
                }

                if (usersRes.status === "fulfilled" && usersRes.value?.data?.data) {
                    const data = usersRes.value.data.data || {};
                    setHodUsers(data?.hod || []);
                    setQaReviewers(data?.qa_reviewer || []);
                } else if (usersRes.status === "rejected") {
                    console.error("Failed to fetch calibration users:", usersRes.reason);
                    toast.error(
                        usersRes.reason?.response?.data?.message ||
                            "Failed to load workflow users."
                    );
                    setHodUsers([]);
                    setQaReviewers([]);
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
                    setUsersLoading(false);
                    setDepartmentsLoading(false);
                }
            }
        };

        loadInitialData();

        return () => { isMounted = false; };
    }, [processId, form, dateOfInitiation]);

    const systemFields = [
        //{ name: "documentNumber", label: "Document Number", value: "SMLJ/ENG/SOP-GEN/OOS/FI 9-02" },
        //{ name: "documentType", label: "Document Type", value: "Formats" },
        { name: "recordNumber", label: "Record Number", value: recordNumber },
        { name: "initiator", label: "Initiator", value: initiator },
        { name: "dateOfInitiation", label: "Date of Initiation", value: dateOfInitiation },
        { name: "initiationDepartment", label: "Initiation Department", value: initiationDepartment },
    ];

    const handleTabChange = (tabId) => {
        if (tabId !== "general") {
            const missingFields = validateCalibrationForm(form);
            if (missingFields.length > 0) {
                toast.warning(
                    "Please complete all mandatory fields in General Information and save the record before accessing the other tabs."
                );
                setActiveTab("general");
                return;
            }
        }
        setActiveTab(tabId);
    };

    const handleSave = async () => {
        if (isSaving) return;

        const missingFields = validateCalibrationForm(form);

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

            const processData = buildProcessData(values, systemFields);
            const gridData = normalizeGridRows(calibrationRows, equipmentMap);

            const payload = {
                process_id: Number(processId),
                stage_id: 1,
                department_id: departmentId,
                initiator_id: initiatorId,
                initiator_name: initiator,
                short_description: values?.shortDescription || "",
                initiation_date: dateOfInitiation,
                process_data: processData,
                gridData,
                checklistData: [],
            };

            const response = await addCalibration(payload);

            if (response?.data?.success) {
                setIsDirty(false);
                toast.success("Calibration Planner created successfully.");
                form.resetFields();
                setCalibrationRows([]);
                navigate("/user/engineering-dashboard");
                return;
            }

            toast.error(response?.data?.message || "Failed to create Calibration Planner.");
        } catch (error) {
            console.error("Calibration Planner submission failed:", error);
            toast.error(
                error?.response?.data?.message ||
                    "Failed to create Calibration Planner. Please try again."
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
        form.resetFields();
        setCalibrationRows([]);
        navigate("/user/engineering-dashboard");
    };

    const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    confirmLeave();
    form.resetFields();
    setCalibrationRows([]);
    navigate("/user/engineering-dashboard", { replace: true });
    };

        const handleSaveAndExit = () => {
        if (isSaving) return;
        setShowModal(false);
        handleSave(); // existing handler — navigates on success
        };

    return (
        <div className="w-full min-h-full bg-transparent pb-6">
            <header className="mb-4 w-full">
                <div className="flex min-h-[60px] flex-col gap-3 py-1 sm:gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[11px] border border-[#C6D8D0] bg-[#E8F0EC] text-[#4F7064]">
                            <Activity size={19} strokeWidth={1.9} />
                        </div>

                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate font-[var(--font-display)] text-[20px] font-bold tracking-[-0.02em] text-[#244F4A]">
                                    Create Calibration Planner
                                </h1>
                                <span className="hidden rounded-full border border-[#D0BE97] bg-[#F7F0E3] px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.08em] text-[#896B38] sm:inline-flex">
                                    New Record
                                </span>
                            </div>
                            <p className="mt-0.5 text-[10.5px] font-medium text-[#74857D]">
                                Create and submit a new controlled calibration record.
                            </p>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 rounded-none border-0 bg-transparent px-0 py-0">

                        <button
                           type="button"
                           onClick={handleCancel}
                           disabled={isSaving}
                           className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C7D8D2] bg-white px-3 py-1.5 text-sm font-semibold text-[#405F54] shadow-sm transition hover:bg-[#E8F0ED] disabled:cursor-not-allowed disabled:opacity-50"
                       >
                           <ArrowLeft size={15} />
                           Exit
                       </button>                       
                        <div className="mx-1 h-7 w-px bg-[#DCE5E0]" />

                        <div className="flex items-center gap-2 rounded-none bg-transparent px-0 py-0">
                            <span className="flex h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-[#EAF1ED] text-[#58776C]">
                                <Workflow size={12} strokeWidth={1.9} />
                            </span>
                            <div>
                                <p className="font-[var(--font-display)] text-[7.5px] font-extrabold uppercase tracking-[0.12em] text-[#82928B]">
                                    Process
                                </p>
                                <p className="max-w-[150px] truncate font-[var(--font-display)] text-[10.5px] font-bold tracking-[-0.01em] text-[#344A43]">
                                    {processName || "Calibration Planner"}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            <div className="mb-5">
                <ProcessTabs tabs={TABS} activeTab={activeTab} onTabChange={handleTabChange} />
            </div>

            <Form
                form={form}
                layout="vertical"
                requiredMark={false}
                onFinish={handleSubmit}
                className="w-full [&_.ant-form-item-label>label]:!text-[11px] [&_.ant-form-item-label>label]:!font-semibold [&_.ant-form-item-label]:!pb-1 [&_.ant-form-item-explain-error]:!text-[10px]"
                onValuesChange={() => {
                    if (allowDirtyTrackingRef.current) setIsDirty(true);
                }}
            >
                {activeTab === "general" && (
                    <>
                        <section className="overflow-hidden bg-transparent shadow-none">
                            <SectionHeader title="GENERAL INFORMATION" />

                            {isLoading ? (
                                <div className="px-4 py-4 sm:px-5">
                                    <Skeleton variant="formskeleton" />
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 gap-x-8 gap-y-1 px-1 pb-1 pt-4 md:grid-cols-2 md:px-1">
                                    {systemFields.map((field) => (
                                        <Form.Item
                                            key={field.name}
                                            name={field.name}
                                            label={field.label}
                                            className="!mb-3"
                                        >
                                            <FormDisabledInput />
                                        </Form.Item>
                                    ))}

                                    <Form.Item
                                        name="shortDescription"
                                        label={
                                            <span>
                                                Short Description
                                                <RequiredAsterisk message="This field is required to proceed. Please enter a Short Description." />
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
                                        <FormTextArea placeholder="Enter short description" rows={3} />
                                    </Form.Item>
                                </div>
                            )}
                        </section>

                        <section className="overflow-hidden bg-transparent shadow-none">
                            <SectionHeader title="CALIBRATION INFORMATION" />

                            <div className="px-1 pb-1 pt-4">
                                <div className="grid grid-cols-1 gap-x-7 md:grid-cols-2">
                                    <Form.Item name="year" label="Year" className="!mb-3">
                                        <Input placeholder="Enter Year" disabled />
                                    </Form.Item>

                                    <Form.Item name="block" label="Block" className="!mb-3">
                                        <Input placeholder="Enter Block" disabled />
                                    </Form.Item>

                                    <Form.Item name="area" label="Area" className="!mb-3">
                                        <Input placeholder="Enter Area" disabled />
                                    </Form.Item>

                                    <Form.Item name="instrumentType" label="Select Instrument Type" className="!mb-3">
                                        <Select
                                            placeholder="Select Instrument Type"
                                            disabled
                                            options={[
                                                { label: "Master Instrument", value: "Master Instrument" },
                                                { label: "Field Instrument", value: "Field Instrument" },
                                                { label: "Spare Instrument", value: "Spare Instrument" },
                                            ]}
                                        />
                                    </Form.Item>

                                    <Form.Item name="selectedDeptId" label="Select Department" className="!mb-3">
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

                                <div className="mt-1">
                                    <CalibrationGrid
                                        value={calibrationRows}
                                        // onChange={setCalibrationRows}
                                         onChange={(rows) => {
                                        setCalibrationRows(rows);
                                        if (allowDirtyTrackingRef.current) setIsDirty(true);
                                    }}
                                        equipmentOptions={equipmentOptions}
                                        equipmentMap={equipmentMap}
                                        equipmentLoading={equipmentLoading}
                                        showAddButton={false}
                                    />
                                </div>

                                <Form.Item name="comments" label="Comments" className="!mb-3 mt-4">
                                    <FormTextArea rows={4} placeholder="Enter comments..." disabled />
                                </Form.Item>

                                <Form.Item
                                    name="attachment"
                                    label="Attachment"
                                    valuePropName="value"
                                    className="!mb-0"
                                >
                                    <FormAttachment disabled />
                                </Form.Item>
                            </div>
                        </section>
                    </>
                )}

                {activeTab === "hod" && (
                    <section className="overflow-hidden bg-transparent shadow-none">
                        <SectionHeader title="HOD / DESIGNEE REVIEW (ENGINEERING DEPT)" />

                        <div className="px-1 pb-1 pt-4">
                            <Form.Item name="hodReviewComments" label="Comments" className="!mb-4">
                                <FormTextArea rows={4} placeholder="Enter comments..." />
                            </Form.Item>

                            <Form.Item
                                name="hodReviewAttachment"
                                label="Attachment"
                                valuePropName="fileList"
                                getValueFromEvent={(event) =>
                                    Array.isArray(event) ? event : event?.fileList
                                }
                                className="!mb-0"
                            >
                                <FormAttachment disabled />
                            </Form.Item>
                        </div>
                    </section>
                )}

                {/* =====================================================
                    USER DEPARTMENT REVIEW — Select User Department
                ===================================================== */}
                {activeTab === "user-dept-review" && (
                    <section className="overflow-hidden bg-transparent shadow-none">
                        <SectionHeader title="USER DEPARTMENT REVIEW (USER DEPT)" />

                        <div className="px-1 pb-1 pt-4">
                            <Form.Item
                                name="userDeptSelectedDeptId"
                                label={
                                    <span className="inline-flex items-center">
                                        Select User Department
                                        <RequiredAsterisk message="Please select a user department." />
                                    </span>
                                }
                                className="!mb-4"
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

                            <Form.Item name="userDeptReviewComments" label="Comments" className="!mb-4">
                                <FormTextArea rows={4} placeholder="Enter comments..." />
                            </Form.Item>

                            <Form.Item
                                name="userDeptReviewAttachment"
                                label="Attachment"
                                valuePropName="fileList"
                                getValueFromEvent={(event) =>
                                    Array.isArray(event) ? event : event?.fileList
                                }
                                className="!mb-0"
                            >
                                <FormAttachment disabled />
                            </Form.Item>
                        </div>
                    </section>
                )}

                {activeTab === "qa-review" && (
                    <section className="overflow-hidden bg-transparent shadow-none">
                        <SectionHeader title="QA APPROVAL REVIEW" />

                        <div className="px-1 pb-1 pt-4">
                            <Form.Item name="qaReviewComments" label="Comments" className="!mb-4">
                                <FormTextArea rows={4} placeholder="Enter comments..." />
                            </Form.Item>

                            <Form.Item
                                name="qaReviewAttachment"
                                label="Attachment"
                                valuePropName="fileList"
                                getValueFromEvent={(event) =>
                                    Array.isArray(event) ? event : event?.fileList
                                }
                                className="!mb-0"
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

export default CreateCalibration;