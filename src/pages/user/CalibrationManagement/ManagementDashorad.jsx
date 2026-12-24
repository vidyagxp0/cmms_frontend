import React, { useRef, useEffect, useMemo, useState, useCallback } from "react";
import { Eye, Search, Filter, FileText } from "lucide-react";
import SrNoLink from "../../../components/common/SrNoLink/SrNoLink";
import { Input, Select, Button, DatePicker, Dropdown } from "antd";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";

import DashboardActionBar from "../../../components/common/DashboardActionBar/DashboardActionBar";
import DataTable from "../../../components/common/DataTable/DataTable";

import {
    getCalibrationSingleReport,
    getCalibrationChildSingleReport,
    getAddendumChildSingleReport,
    getUnPlannedCalibrationChildSingleReport
} from "../../../services/usersApi/calibrationApi";

import {
    getAllCalibrationManagementRecords,
} from "../../../services/usersApi/dashboardAllApi";
import { buildReportLoaderHtml } from "../../../components/ui/reportLoaderHtml";
import { appConfig } from "../../../config/appConfig";

const { RangePicker } = DatePicker;

// 🔥 STATIC STAGES FROM IMAGE
const STAGE_OPTIONS = [
    { label: "Opened", value: "Opened" },
    { label: "Engineering HOD/Designee Review", value: "Engineering HOD/Designee Review" },
    { label: "QA Approval", value: "QA Approval" },
    { label: "Closed - Done", value: "Closed - Done" },
    { label: "Close - Cancelled", value: "Close - Cancelled" },
];

const RECORD_TYPE_OPTIONS = [
    { label: "All", value: "all" },
    { label: "Calibration Planner", value: "calibration-child" },
    { label: "Addendum Planner", value: "addendum-calibration-management" },
    { label: "UnPlanned Calibration", value: "unplanned-calibration-child" },
];

// Certificates uploaded on Vendor calibrations (process_data key "certificateAttachment").
const getCertificates = (record) => {
    const processData = record?.process_data;
    const items = Array.isArray(processData)
        ? processData
        : processData && typeof processData === "object"
            ? Object.values(processData)
            : [];
    const value = items.find((item) => item?.key === "certificateAttachment")?.value;
    return Array.isArray(value)
        ? value.filter((file) => file && (file.url || file.path))
        : [];
};

// Same URL rule as FormAttachment: use the stored url, otherwise build it from the path.
const getCertificateUrl = (file) => {
    if (file?.url) return file.url;
    const path = String(file?.path || "");
    if (/^https?:\/\//i.test(path)) return path;
    const apiBase = appConfig.apiUrl || "";
    const origin = apiBase.startsWith("http")
        ? apiBase.replace(/\/api\/?$/, "")
        : window.location.origin;
    return `${origin}/${path.replace(/^\//, "")}`;
};

const getCertificateName = (file, index) =>
    file?.name || file?.file_name || `Certificate ${index + 1}`;

const openCertificate = (file) => {
    window.open(getCertificateUrl(file), "_blank", "noopener,noreferrer");
};


// Enabled: blue, clickable, lifts on hover.
const CERTIFICATE_ENABLED_CLASS =
    "inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[9px] border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-[10.5px] font-bold text-[#2563EB] shadow-[0_1px_4px_rgba(37,99,235,0.045)] transition-all duration-200 hover:-translate-y-px hover:border-[#93C5FD] hover:bg-[#DBEAFE] hover:text-[#1D4ED8] hover:shadow-[0_3px_9px_rgba(37,99,235,0.12)] active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-1";

// Disabled: grey, dashed border, faded, no hover effect, not-allowed cursor.
const CERTIFICATE_DISABLED_CLASS =
    "inline-flex cursor-not-allowed select-none items-center gap-2 whitespace-nowrap rounded-[9px] border border-dashed border-[#D5DBE1] bg-[#F5F6F8] px-3 py-1.5 text-[10.5px] font-semibold text-[#A3ACB6] opacity-70";

const ViewCertificateButton = ({ record }) => {
    const certificates = getCertificates(record);

    if (certificates.length === 0) {
        return (
            // The hint sits on a wrapper because browsers may not show a title on a disabled button.
            <span className="inline-flex" title="No certificate uploaded">
                <button type="button" disabled aria-disabled="true" className={CERTIFICATE_DISABLED_CLASS}>
                    <FileText size={14} strokeWidth={1.9} />
                    <span>View Certificate</span>
                </button>
            </span>
        );
    }

    if (certificates.length === 1) {
        return (
            <button
                type="button"
                onClick={() => openCertificate(certificates[0])}
                className={CERTIFICATE_ENABLED_CLASS}
                title={getCertificateName(certificates[0], 0)}
            >
                <FileText size={14} strokeWidth={1.9} />
                <span>View Certificate</span>
            </button>
        );
    }

    return (
        <Dropdown
            trigger={["click"]}
            menu={{
                items: certificates.map((file, index) => ({
                    key: String(index),
                    label: getCertificateName(file, index),
                })),
                onClick: ({ key }) => openCertificate(certificates[Number(key)]),
            }}
        >
            <button type="button" className={CERTIFICATE_ENABLED_CLASS} title="Choose a certificate">
                <FileText size={14} strokeWidth={1.9} />
                <span>View Certificate ({certificates.length})</span>
            </button>
        </Dropdown>
    );
};

const ManagementDashboard = () => {
    const navigate = useNavigate();

    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [recordTypeFilter, setRecordTypeFilter] = useState("all"); 

    // Backend pagination state
    const [pagination, setPagination] = useState({
        currentPage: 1,
        lastPage: 1,
        perPage: 10,
        total: 0,
    });

    // ================================================================
    // FILTER STATE
    // ================================================================
    const [searchTerm, setSearchTerm] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [dateRange, setDateRange] = useState(null); // [start_date, end_date]

    // Debounce search
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 400);
        return () => clearTimeout(t);
    }, [searchTerm]);

    // ================================================================
    // FETCH RECORDS
    // ================================================================
    // Guards against out-of-order responses (fast typing / filter changes).
    const latestRequestRef = useRef(0);

    const fetchRecords = useCallback(async (page = 1, perPage = 10, filters = {}) => {
        const requestId = ++latestRequestRef.current;
        try {
            setLoading(true);

            const params = { page, per_page: perPage };
            if (filters.search)     params.search     = filters.search;
            if (filters.status)     params.status     = filters.status;
            if (filters.start_date) params.start_date = filters.start_date;
            if (filters.end_date)   params.end_date   = filters.end_date;
            if (filters.child_type && filters.child_type !== "all") {
                params.child_type = filters.child_type;
            }

            const response = await getAllCalibrationManagementRecords(params);
            if (requestId !== latestRequestRef.current) return; // a newer request superseded this one

            const paginationData = response?.data?.data;
            const recordsData = paginationData?.data || [];

            setRecords(Array.isArray(recordsData) ? recordsData : []);

            setPagination({
                currentPage: paginationData?.current_page || page,
                lastPage: paginationData?.last_page || 1,
                perPage: paginationData?.per_page || perPage,
                total: paginationData?.total || 0,
            });
        } catch (error) {
            if (requestId !== latestRequestRef.current) return;
            console.error("Failed to fetch engineering records:", error);
            setRecords([]);
            setPagination({
                currentPage: 1,
                lastPage: 1,
                perPage,
                total: 0,
            });
        } finally {
            if (requestId === latestRequestRef.current) setLoading(false);
        }
    }, []);

    // Trigger fetch on filters change
    useEffect(() => {
        fetchRecords(1, pagination.perPage, {
            search: debouncedSearch,
            status: statusFilter,
            start_date: dateRange?.[0] || "",
            end_date: dateRange?.[1] || "",
            child_type: recordTypeFilter,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [debouncedSearch, statusFilter, dateRange, recordTypeFilter, fetchRecords]);

    // Picks the correct report API based on the record's child_type
    const getReportApiByChildType = (childType) => {
        switch (childType) {
            case "unplanned-calibration-child":
                return getUnPlannedCalibrationChildSingleReport;
            case "addendum-calibration-management":
                return getAddendumChildSingleReport;
            case "calibration-child":
            default:
                return getCalibrationChildSingleReport; // original behaviour as fallback
        }
    };

    // ================================================================
    // VIEW REPORT
    // ================================================================
    const handleViewReport = async (record) => {
        const recordId = record?.id;
        const reportWindow = window.open("", "_blank");

        try {
            if (!reportWindow) {
                alert("Please allow pop-ups to view the report.");
                return;
            }

            reportWindow.document.write(buildReportLoaderHtml("report"));

            reportWindow.document.close();

            // 👇 Choose the API based on child_type
            const reportApi = getReportApiByChildType(record?.child_type);
            const response = await reportApi(recordId);

            const blob = new Blob([response.data], { type: "application/pdf" });
            const pdfUrl = window.URL.createObjectURL(blob);

            reportWindow.location.href = pdfUrl;

            setTimeout(() => {
                window.URL.revokeObjectURL(pdfUrl);
            }, 10000);
        } catch (error) {
            console.error("Failed to open calibration report:", error);

            if (reportWindow && !reportWindow.closed) {
                reportWindow.document.open();
                reportWindow.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <title>Report Error</title>
                        <style>
                            body { margin: 0; height: 100vh; display: flex; align-items: center; justify-content: center; font-family: Arial, sans-serif; background: white; }
                            .error { text-align: center; }
                            .error-title { font-size: 16px; font-weight: 600; color: #b91c1c; }
                            .error-message { margin-top: 8px; font-size: 12px; color: #94a3b8; }
                        </style>
                    </head>
                    <body>
                        <div class="error">
                            <div class="error-title">Failed to generate report</div>
                            <div class="error-message">Please close this tab and try again.</div>
                        </div>
                    </body>
                    </html>
                `);
                reportWindow.document.close();
            }
        }
    };

    // ================================================================
    // PROCESS VALUE HELPER
    // ================================================================
    const getProcessValue = (record, key) => {
        const processData = record?.process_data;

        if (Array.isArray(processData)) {
            const field = processData.find((item) => item?.key === key);
            return field?.value ?? "-";
        }

        if (processData && typeof processData === "object") {
            if (processData[key] !== undefined) {
                return processData[key] ?? "-";
            }
            const field = Object.values(processData).find((item) => item?.key === key);
            return field?.value ?? "-";
        }

        return "-";
    };

    // ================================================================
    // TABLE COLUMNS
    // ================================================================
    // Sr. No. shown to users instead of the database ID. Continues across pages
    // (page 2 starts at perPage + 1). Navigation still uses record.id.
    const serialOffset =
        ((Number(pagination.currentPage) || 1) - 1) * (Number(pagination.perPage) || 0);

    const columns = useMemo(
        () => [
            // ID
            {
                accessorKey: "id",
                header: "Sr. No.",
                cell: ({ row }) => {
                    const record = row.original;
                    
                    // 👇 UPDATED ROUTING LOGIC BASED ON CHILD_TYPE
                    const handleClick = () => {
                        if (!record?.id) return;
                        
                        const type = record.child_type;
                        
                        if (type === "addendum-calibration-management") {
                            navigate(`/user/addendum-calibration-management-panel/${record.id}`);
                        } else if (type === "unplanned-calibration-child") {
                            navigate(`/user/unplanned-calibration-management-panel/${record.id}`);
                        } else if (type === "calibration-child") {
                            navigate(`/user/calibration-management-panel/${record.id}`);
                        } else {
                            navigate(`/user/calibration-planner-panel/${record.id}`);
                        }
                    };

                    return (
                        <SrNoLink value={serialOffset + row.index + 1} onClick={handleClick} />
                    );
                },
            },

            // RECORD NUMBER
            {
                id: "recordNumber",
                header: "Record Number",
                accessorFn: (row) => row?.record_number || getProcessValue(row, "recordNumber"),
                cell: ({ getValue }) => (
                    <span className="text-[11.5px] font-bold tracking-[-0.01em] text-[#475A55]">
                        {getValue() || "-"}
                    </span>
                ),
            },



// INSTRUMENT NAME
{
    id: "instrumentName",
    header: "Instrument Name",
    accessorFn: (row) => getProcessValue(row, "instrumentName"),
    cell: ({ getValue }) => (
        <div className="min-w-[160px] max-w-[250px]">
            <p
                className="truncate text-[11.5px] font-semibold text-[#53635E]"
                title={getValue() || "-"}
            >
                {getValue() || "-"}
            </p>
        </div>
    ),
},

            // EQUIPMENT NAME (saved only on Field Instrument records; NA otherwise)
{
    id: "equipmentName",
    header: "Equipment Name",
    accessorFn: (row) => {
        const value = getProcessValue(row, "equipmentName");
        return value && value !== "-" && String(value).trim() ? value : "NA";
    },
    cell: ({ getValue }) => (
        <div className="min-w-[160px] max-w-[250px]">
            <p
                className="truncate text-[11.5px] font-semibold text-[#53635E]"
                title={getValue()}
            >
                {getValue()}
            </p>
        </div>
    ),
},


// EQUIPMENT / INSTRUMENT ID
{
    id: "instrumentId",
    header: "Equipment / Instrument ID No.",
    accessorFn: (row) => getProcessValue(row, "instrumentId"),
    cell: ({ getValue }) => (
        <span
            className="inline-flex whitespace-nowrap rounded-[8px] bg-[#F1F5F3] px-2.5 py-1 font-mono text-[10.5px] font-semibold tracking-[0.02em] text-[#536D64]"
            title={getValue() || "-"}
        >
            {getValue() || "-"}
        </span>
    ),
},

            // PROCESS
            {
                id: "process",
                header: "Process",
                accessorFn: (row) => row?.process?.name || "-",
                cell: ({ getValue }) => (
                    <span
                        className="inline-flex max-w-full items-center rounded-full border border-[#D9E3DE] bg-[#F1F5F3] px-2.5 py-1 text-[10px] font-bold tracking-[0.02em] text-[#56766D]"
                        title={getValue() || "-"}
                    >
                        {getValue() || "-"}
                    </span>
                ),
            },

            // SHORT DESCRIPTION
            {
                accessorKey: "short_description",
                header: "Short Description",
                cell: ({ getValue }) => (
                    <div className="max-w-[280px]">
                        <p
                            className="truncate text-[11.5px] font-semibold text-[#53635E]"
                            title={getValue() || "-"}
                        >
                            {getValue() || "-"}
                        </p>
                    </div>
                ),
            },

            // INITIATOR
            {
                id: "initiator",
                header: "Initiator",
                accessorFn: (row) => row?.initiator?.name || getProcessValue(row, "initiator") || "-",
                cell: ({ getValue }) => (
                    <span className="text-[11.5px] font-medium text-[#687773]">
                        {getValue() || "-"}
                    </span>
                ),
            },

            // DEPARTMENT
            {
                id: "department",
                header: "Department",
                accessorFn: (row) => row?.department?.name || getProcessValue(row, "initiationDepartment") || "-",
                cell: ({ getValue }) => (
                    <span
                        className="inline-flex max-w-full items-center rounded-full border border-[#E0E5E2] bg-[#F6F7F5] px-2.5 py-1 text-[10px] font-bold text-[#65736E]"
                        title={getValue() || "-"}
                    >
                        {getValue() || "-"}
                    </span>
                ),
            },

            // STAGE
            {
                id: "stage",
                header: "Stage",
                accessorFn: (row) => row?.stage?.name || "-",
                cell: ({ getValue }) => {
                    const stage = String(getValue() || "-").trim();
                    const isClosedDone = stage.toLowerCase() === "closed - done";

                    return (
                        <span
                            className={`
                                inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold
                                ${
                                    isClosedDone
                                        ? "border-[#B83E43] bg-[#F8E8E8] text-[#B83E43]"
                                        : "border-[#CFE1D9] bg-[#EEF5F2] text-[#56766D]"
                                }
                            `}
                        >
                            {stage}
                        </span>
                    );
                },
            },

            // INITIATED
            {
                id: "dateOfInitiation",
                header: "Initiated",
                accessorFn: (row) => getProcessValue(row, "dateOfInitiation"),
                cell: ({ getValue }) => (
                    <span className="whitespace-nowrap font-mono text-[10.5px] font-semibold text-[#5F7770]">
                        {getValue() || "-"}
                    </span>
                ),
            },

            // ACTION
            {
                id: "actions",
                header: "Action",
                enableSorting: false,
                cell: ({ row }) => (
                    <button
                        type="button"
                        onClick={() => handleViewReport(row.original)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-[9px] border border-[#C9D9D3] bg-[#EEF4F1] px-3 py-1.5 text-[10.5px] font-bold text-[#56766D] shadow-[0_1px_4px_rgba(86,118,109,0.045)] transition-all duration-200 hover:border-[#AFC5BC] hover:bg-[#E2ECE8] hover:text-[#48685F] hover:shadow-[0_3px_9px_rgba(86,118,109,0.09)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-muted)] focus-visible:ring-offset-1"
                        title="View Calibration Management Report"
                    >
                        <Eye size={14} strokeWidth={1.9} />
                        <span>View Report</span>
                    </button>
                ),
            },

            // CERTIFICATE
            {
                id: "certificate",
                header: "Certificate",
                enableSorting: false,
                cell: ({ row }) => <ViewCertificateButton record={row.original} />,
            },
        ],
        [navigate, serialOffset]
    );

    const hasActiveFilters = Boolean(searchTerm) || Boolean(statusFilter) || Boolean(dateRange) || recordTypeFilter !== "all";
    
    const clearFilters = () => {
        setSearchTerm("");
        setStatusFilter("");
        setDateRange(null);
        setRecordTypeFilter("all");
    };

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
            {/* DARK SECONDARY ACTION BAR */}
            <DashboardActionBar
                navigationRoute="/user/create-record"
                sourceRoute="/user/calibration-management-dashboard"
                sourceType="calibration-management"
                showCreateButton={false}
            />

            {/* MAIN CONTENT */}
            <main className="min-h-0 flex-1 overflow-hidden px-0 pb-0 pt-[58px]">
                <section className="flex h-full min-h-0 flex-col overflow-hidden bg-transparent">
                    
                    {/* ───────────── SIDE-BY-SIDE COMPACT FILTER BAR ───────────── */}
                    <div className="flex shrink-0 flex-nowrap items-center gap-2 px-4 py-3 border-b border-gray-100 bg-[#FAFBFA] overflow-x-auto">
                        
                        {/* Search Input - Strict Fixed Width */}
                        <Input
                            size="small"
                            placeholder="Search..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            prefix={<Search size={13} className="text-gray-400" />}
                            allowClear
                            style={{
                                width: "160px",
                                minWidth: "160px",
                                maxWidth: "160px",
                                flex: "0 0 160px",
                                height: "32px",
                                fontSize: "14px",
                            }}
                        />

                        {/* Status Select - Widened to fit long stages */}
                        <Select
                            size="middle"
                            placeholder="Stage"
                            value={statusFilter || undefined}
                            onChange={(val) => setStatusFilter(val || "")}
                            options={STAGE_OPTIONS}
                            allowClear
                            className="w-64 text-sm font-medium shadow-sm"
                            popupClassName="rounded-lg"
                        />

                        {/* Record Type Select */}
                        <Select
                            size="middle"
                            value={recordTypeFilter}
                            onChange={(val) => setRecordTypeFilter(val || "all")}
                            options={RECORD_TYPE_OPTIONS}
                            className="w-56 text-sm font-medium shadow-sm"
                            popupClassName="rounded-lg"
                        />

                        {/* Date Range Picker */}
                        <RangePicker
                            size="middle"
                            value={dateRange ? [dayjs(dateRange[0]), dayjs(dateRange[1])] : null}
                            onChange={(dates) => {
                                if (dates && dates[0] && dates[1]) {
                                    setDateRange([
                                        dates[0].format("YYYY-MM-DD"),
                                        dates[1].format("YYYY-MM-DD")
                                    ]);
                                } else {
                                    setDateRange(null);
                                }
                            }}
                            className="w-56 text-sm font-medium shadow-sm rounded-lg"
                        />

                        {/* Clear Filters Button */}
                        {hasActiveFilters && (
                            <Button
                                size="middle"
                                icon={<Filter size={14} className="mr-1" />}
                                onClick={clearFilters}
                                className="rounded-lg font-semibold text-gray-600 shadow-sm hover:text-gray-900 border-gray-200"
                            >
                                Clear
                            </Button>
                        )}
                    </div>

                    {/* TABLE WRAPPER */}
                    <div className="min-h-0 flex-1 overflow-hidden w-full bg-white">
                        <DataTable
                            data={records}
                            columns={columns}
                            loading={loading}
                            
                            /* Removes the gap & internal toolbar */
                            toolbar={false}
                            searchable={false}
                            
                            /* Makes the table completely flat and stretches to edges */
                            className="!rounded-none !border-0 !shadow-none !h-full"
                            
                            pagination
                            pageSize={pagination.perPage}
                            pageSizeOptions={[10, 20, 50]}
                            sortable
                            hoverable
                            
                            /* Backend pagination */
                            manualPagination
                            pageCount={pagination.lastPage}
                            totalRows={pagination.total}
                            onPaginationChange={({ pageIndex, pageSize }) => {
                                const pageSizeChanged = pageSize !== pagination.perPage;
                                const nextPage = pageSizeChanged ? 1 : pageIndex + 1;

                                fetchRecords(nextPage, pageSize, {
                                    search: debouncedSearch,
                                    status: statusFilter,
                                    start_date: dateRange?.[0] || "",
                                    end_date: dateRange?.[1] || "",
                                    child_type: recordTypeFilter,
                                });
                            }}
                            emptyTitle="No calibration management records found"
                            emptyDescription="Try changing filters or create a new record."
                        />
                    </div>
                </section>
            </main>
        </div>
    );
};

export default ManagementDashboard;