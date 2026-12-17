import React, { useRef, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Eye, Wrench, Search, Filter, Building2 } from "lucide-react";
import SrNoLink from "../../../components/common/SrNoLink/SrNoLink";
import DepartmentFilter from "../../../components/common/DepartmentFilter/DepartmentFilter";
import { Input, Select, Button } from "antd";

import DashboardActionBar from "../../../components/common/DashboardActionBar/DashboardActionBar";
import {
    getAllFieldInstruments,
    getFieldInstrumentReport,
} from "../../../services/usersApi/equipmentApi";
import { getAllDepartments } from "../../../services/usersApi/workflowCommonApi"; // ✅ NEW
import DataTable from "../../../components/common/DataTable/DataTable";
import DisableMasterAction from "../../../components/common/DisableMaster/DisableMasterAction";
import { getMasterRowClassName, isMasterDisabled } from "../../../components/common/DisableMaster/masterStatus";
import { MASTER_TYPES } from "../../../services/usersApi/dashboardAllApi";
import { useAuthStore } from "../../../store/authStore";
import { buildReportLoaderHtml } from "../../../components/ui/reportLoaderHtml";


/* report window templates */

const REPORT_ERROR_HTML = `
<!DOCTYPE html>
<html>
<head>
    <title>Report Error</title>
    <style>
        body {
            margin: 0; height: 100vh;
            display: flex; align-items: center; justify-content: center;
            font-family: Arial, sans-serif; background: white;
        }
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
`;

/* ───────────────────────── Filter option constants ───────────────────────── */

const CATEGORY_OPTIONS = [
    { label: "Critical",     value: "critical"     },
    { label: "Non Critical", value: "non critical" },
    { label: "Indicative",   value: "indicative"   },
];

const STAGE_OPTIONS = [
    { label: "Opened",             value: "Opened" },
    { label: "HOD Review",         value: "HOD Review" },
    { label: "QA Approval",        value: "QA Approval" },
    { label: "Closed - Done",      value: "Closed - Done" },
    { label: "Closed - Cancelled", value: "Closed - Cancelled" },
];

const CATEGORY_LABEL_MAP = {
    C:  "Critical",
    NC: "Non Critical",
    I:  "Indicative",
};

const FieldInstrumetsDashboard = () => {
    const navigate = useNavigate();

    const [equipment, setEquipment] = useState([]);
    const [loading, setLoading] = useState(true);

    const user = useAuthStore((state) => state.user);
    const authLoading = useAuthStore((state) => state.loading);

    const showCreateButton =
        !authLoading && user?.roles?.includes("Initiator");

    // ================================================================
    // BACKEND PAGINATION
    // ================================================================
    const [pagination, setPagination] = useState({
        currentPage: 1,
        lastPage: 1,
        perPage: 10,
        total: 0,
    });

    // ================================================================
    // FILTER STATE
    // ================================================================
    const [searchTerm, setSearchTerm]           = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [categoryFilter, setCategoryFilter]   = useState("");
    const [statusFilter, setStatusFilter]       = useState("");

    // ✅ NEW: Department filter state
    const [departments, setDepartments] = useState([]);
    const [departmentsLoading, setDepartmentsLoading] = useState(false);
    const [selectedDepartmentId, setSelectedDepartmentId] = useState("");

    // Debounce search
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 400);
        return () => clearTimeout(t);
    }, [searchTerm]);

    // ✅ NEW: Fetch all departments on mount
    useEffect(() => {
        const fetchDepartments = async () => {
            setDepartmentsLoading(true);
            try {
                const response = await getAllDepartments();
                const data = response?.data?.data ?? [];
                setDepartments(Array.isArray(data) ? data : []);
            } catch (error) {
                console.error("Failed to fetch departments:", error);
            } finally {
                setDepartmentsLoading(false);
            }
        };
        fetchDepartments();
    }, []);

    // ================================================================
    // FETCH FIELD INSTRUMENTS
    // ================================================================
    // Guards against out-of-order responses (fast typing / filter changes).
    const latestRequestRef = useRef(0);

    const fetchFieldInstruments = useCallback(async (page = 1, perPage = 10, filters = {}) => {
        const requestId = ++latestRequestRef.current;
        try {
            setLoading(true);

            const params = { page, per_page: perPage };
            if (filters.search)     params.search        = filters.search;
            if (filters.category)   params.category      = filters.category;
            if (filters.status)     params.status        = filters.status;
            if (filters.department) params.department_id = filters.department; // ✅ NEW

            const response = await getAllFieldInstruments(params);
            if (requestId !== latestRequestRef.current) return; // a newer request superseded this one

            const paginationData = response?.data?.data;
            const equipmentData = paginationData?.data || [];

            setEquipment(Array.isArray(equipmentData) ? equipmentData : []);

            setPagination({
                currentPage: paginationData?.current_page || page,
                lastPage: paginationData?.last_page || 1,
                perPage: paginationData?.per_page || perPage,
                total: paginationData?.total || 0,
            });
        } catch (error) {
            if (requestId !== latestRequestRef.current) return;
            console.error("Failed to fetch field instruments:", error);
            setEquipment([]);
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

    // ✅ Trigger fetch on filters change (now includes department)
    useEffect(() => {
        fetchFieldInstruments(1, pagination.perPage, {
            search:     debouncedSearch,
            category:   categoryFilter,
            status:     statusFilter,
            department: selectedDepartmentId,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [debouncedSearch, categoryFilter, statusFilter, selectedDepartmentId, fetchFieldInstruments]);

    /* view field instrument report */
    const handleViewReport = useCallback(async (instrumentId) => {
        if (!instrumentId) return;

        const reportWindow = window.open("", "_blank");

        if (!reportWindow) {
            alert("Please allow pop-ups to view the report.");
            return;
        }

        try {
            reportWindow.document.write(buildReportLoaderHtml("report"));
            reportWindow.document.close();

            const response = await getFieldInstrumentReport(instrumentId);
            const blob = new Blob([response.data], {
                type: "application/pdf",
            });

            const pdfUrl = window.URL.createObjectURL(blob);
            reportWindow.location.href = pdfUrl;

            setTimeout(() => {
                window.URL.revokeObjectURL(pdfUrl);
            }, 10000);
        } catch (error) {
            console.error("Failed to open field instrument report:", error);

            if (reportWindow && !reportWindow.closed) {
                reportWindow.document.open();
                reportWindow.document.write(REPORT_ERROR_HTML);
                reportWindow.document.close();
            }
        }
    }, []);

    // ================================================================
    // TABLE COLUMNS
    // ================================================================
    // Sr. No. shown to users instead of the database ID. Continues across pages
    // (page 2 starts at perPage + 1). Navigation still uses record.id.
    const serialOffset =
        ((Number(pagination.currentPage) || 1) - 1) * (Number(pagination.perPage) || 0);

    // Department id -> name, used when a record only carries department_id.
    const departmentNameById = useMemo(() => {
        const map = {};
        departments.forEach((dept) => {
            const deptId = String(dept?.id ?? dept?.department_id ?? dept?.dept_id ?? "");
            if (!deptId) return;
            map[deptId] = dept?.name || dept?.department_name || dept?.dept_name || "";
        });
        return map;
    }, [departments]);

    const getDepartmentName = useCallback(
        (record) =>
            record?.department?.name ||
            record?.department?.department_name ||
            record?.department_name ||
            (record?.department_id != null
                ? departmentNameById[String(record.department_id)]
                : "") ||
            "",
        [departmentNameById]
    );

    const columns = useMemo(
        () => [
            {
                accessorKey: "id",
                header: "Sr. No.",
                enableSorting: false,
                cell: ({ row }) => {
                    const record = row.original;
                    const handleClick = () => {
                        if (!record?.id) return;
                        navigate(`/user/field-instruments-panel/${record.id}`);
                    };

                    return (
                        <SrNoLink
                            value={serialOffset + row.index + 1}
                            onClick={handleClick}
                            disabled={isMasterDisabled(record)}
                        />
                    );
                },
            },
            // INSTRUMENT ID NO.
            {
                accessorKey: "instrument_id_no",
                header: "Instrument ID",
                cell: ({ getValue }) => {
                    const value = getValue();
                    return (
                        <span className="inline-flex items-center rounded-[9px] border border-[#E3E8E5] bg-[#F7F9F8] px-2.5 py-1.5 font-mono text-[10.5px] font-bold tracking-[0.03em] text-[#536D64]">
                            {value || "-"}
                        </span>
                    );
                },
            },

            // EQUIPMENT NAME
            {
                accessorKey: "equipment_name",
                header: "Equipment",
                cell: ({ row }) => {
                    const name = row.original?.equipment_name || "-";
                    return (
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#D5E0DB] bg-[#F1F5F3] text-[#56766D]">
                                <Wrench size={14} strokeWidth={1.9} />
                            </div>
                            <div className="min-w-0">
                                <p className="truncate text-[12px] font-bold tracking-[-0.01em] text-[var(--color-text-primary)]" title={name}>
                                    {name}
                                </p>
                            </div>
                        </div>
                    );
                },
            },

            // INSTRUMENT NAME
            {
                accessorKey: "instrument_name",
                header: "Instrument",
                cell: ({ getValue }) => (
                    <span className="text-[11.5px] font-semibold text-[#566560]">
                        {getValue() || "-"}
                    </span>
                ),
            },

            // DEPARTMENT
            {
                id: "department",
                header: "Department",
                accessorFn: (record) => getDepartmentName(record),
                cell: ({ getValue }) => {
                    const deptName = getValue() || "-";
                    return (
                        <div className="flex max-w-[200px] items-center gap-2">
                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-[#D5E0DB] bg-[#F7FAF8] text-[#56766D]">
                                <Building2 size={11} strokeWidth={1.9} />
                            </div>
                            <span className="min-w-0 truncate text-[11.5px] font-semibold text-[#566560]" title={deptName}>
                                {deptName}
                            </span>
                        </div>
                    );
                },
            },

            // CATEGORY
            {
                accessorKey: "category",
                header: "Category",
                cell: ({ getValue }) => {
                    const raw = getValue();
                    const label = CATEGORY_LABEL_MAP[raw] || raw || "-";
                    return (
                        <span className="inline-flex max-w-full items-center rounded-full border border-[#DDE4E0] bg-[#F6F8F6] px-2.5 py-1 text-[10px] font-bold tracking-[0.025em] text-[#61716C]" title={label}>
                            {label}
                        </span>
                    );
                },
            },

            // MAKE
            // {
            //     accessorKey: "make",
            //     header: "Make",
            //     cell: ({ getValue }) => (
            //         <span className="text-[11.5px] font-semibold text-[#566560]">
            //             {getValue() || "-"}
            //         </span>
            //     ),
            // },

            // // SR. NO. / MODEL NO.
            // {
            //     accessorKey: "sr_no_model_no",
            //     header: "Sr. No. / Model No.",
            //     cell: ({ getValue }) => (
            //         <span className="inline-flex rounded-[8px] bg-[#F7F8F6] px-2 py-1 font-mono text-[10.5px] font-semibold tracking-[0.02em] text-[#52625E]">
            //             {getValue() || "-"}
            //         </span>
            //     ),
            // },

            // CREATED
            {
                accessorKey: "created_at",
                header: "Created",
                cell: ({ getValue }) => {
                    const value = getValue();
                    if (!value) return <span className="text-[11px] text-[#6D7874]">-</span>;
                    const date = new Date(value);
                    if (Number.isNaN(date.getTime())) return <span className="text-[11px] text-[#687571]">{value}</span>;
                    return (
                        <div className="flex flex-col gap-0.5">
                            <span className="whitespace-nowrap text-[10.5px] font-bold text-[#4D625B]">
                                {date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                            </span>
                            <span className="whitespace-nowrap font-mono text-[9.5px] font-medium text-[#6B7872]">
                                {date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}
                            </span>
                        </div>
                    );
                },
            },

            // STAGE
            {
                accessorKey: "stage.name",
                header: "Stage",
                cell: ({ row }) => {
                    const stageName = row.original?.stage?.name || row.original?.stage || "-";
                    const isClosed = typeof stageName === 'string' && stageName.toLowerCase().includes("closed");

                    return (
                        <span
                            className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-[0.025em] ${
                                isClosed ? "border-[#D5E0DB] bg-[#F0F5F2] text-[#536D64]" : "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                            }`}
                            title={stageName}
                        >
                            {stageName}
                        </span>
                    );
                },
            },

            // ACTION
            {
                id: "actions",
                header: "Action",
                enableSorting: false,
                cell: ({ row }) => (
                    <button
                        type="button"
                        disabled={isMasterDisabled(row.original)}
                        onClick={(event) => {
                            event.stopPropagation();
                            handleViewReport(row.original?.id);
                        }}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-[9px] border border-[#C9D9D3] bg-[#EEF4F1] px-3 py-1.5 text-[10.5px] font-bold text-[#56766D] shadow-[0_1px_4px_rgba(86,118,109,0.045)] transition-all duration-200 hover:border-[#AFC5BC] hover:bg-[#E2ECE8] hover:text-[#48685F] hover:shadow-[0_3px_9px_rgba(86,118,109,0.09)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-muted)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                        title="View field instrument report"
                    >
                        <Eye size={14} strokeWidth={1.9} />
                        <span>View Report</span>
                    </button>
                ),
            },
            // DISABLED / JUSTIFICATION (last column — stays clickable on disabled rows)
            {
                id: "disable",
                header: "Disabled / Justification",
                enableSorting: false,
                cell: ({ row }) => (
                    <DisableMasterAction
                        record={row.original}
                        type={MASTER_TYPES.FIELD_INSTRUMENT}
                        onSuccess={(id, data) =>
                            setEquipment((prev) =>
                                prev.map((item) =>
                                    item.id === id
                                        ? {
                                              ...item,
                                              disabled_status: 1,
                                              status_remark: data?.status_remark ?? item.status_remark,
                                              status_attachment: data?.status_attachment ?? item.status_attachment,
                                          }
                                        : item
                                )
                            )
                        }
                    />
                ),
            },
        ],
        [navigate, handleViewReport, serialOffset, getDepartmentName]
    );

    // ✅ Include department in active filters check
    const hasActiveFilters =
        Boolean(searchTerm) ||
        Boolean(categoryFilter) ||
        Boolean(statusFilter) ||
        Boolean(selectedDepartmentId);

    const clearFilters = () => {
        setSearchTerm("");
        setCategoryFilter("");
        setStatusFilter("");
        setSelectedDepartmentId(""); // ✅ NEW
    };

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
            {/* ACTION BAR */}
            <DashboardActionBar
                title="Field Instruments Dashboard"
                buttonName="Create Record"
                navigationRoute="/user/create-field-instruments"
                sourceRoute="/user/field-instruments-dashboard"
                sourceType="equipment"
                showCreateButton={showCreateButton}
            />

            {/* MAIN CONTENT */}
            <main className="min-h-0 flex-1 overflow-hidden px-0 pb-0 pt-[58px]">
                <section className="flex h-full min-h-0 flex-col overflow-hidden bg-transparent">

                    {/* ───────────── EXISTING COMPACT FILTER BAR ───────────── */}
                    <div className="flex shrink-0 flex-nowrap items-center gap-2 px-4 py-3 border-b border-gray-100 bg-[#FAFBFA] overflow-x-auto">

                        {/* Search Input */}
                        <Input
                            size="small"
                            placeholder="Search..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            prefix={<Search size={13} className="text-gray-400" />}
                            allowClear
                            style={{
                                width: "140px",
                                minWidth: "300px",
                                maxWidth: "300px",
                                flex: "0 0 140px",
                                height: "32px",
                                fontSize: "14px",
                            }}
                        />

                        {/* Department filter (compact, searchable) */}
                        <DepartmentFilter
                            departments={departments}
                            loading={departmentsLoading}
                            value={selectedDepartmentId}
                            onChange={setSelectedDepartmentId}
                        />

                        {/* Stage Select */}
                        <Select
                            size="middle"
                            placeholder="Stage"
                            value={statusFilter || undefined}
                            onChange={(val) => setStatusFilter(val || "")}
                            options={STAGE_OPTIONS}
                            allowClear
                            className="w-36 text-sm font-medium shadow-sm"
                            popupClassName="rounded-lg"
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
                            data={equipment}
                            getRowClassName={getMasterRowClassName}
                            columns={columns}
                            loading={loading}

                            toolbar={false}
                            searchable={false}

                            className="!rounded-none !border-0 !shadow-none !h-full"

                            pagination
                            pageSize={pagination.perPage}
                            pageSizeOptions={[10, 20, 50]}
                            sortable
                            hoverable

                            manualPagination
                            pageCount={pagination.lastPage}
                            totalRows={pagination.total}
                            onPaginationChange={({ pageIndex, pageSize }) => {
                                const pageSizeChanged = pageSize !== pagination.perPage;
                                const nextPage = pageSizeChanged ? 1 : pageIndex + 1;

                                fetchFieldInstruments(nextPage, pageSize, {
                                    search:     debouncedSearch,
                                    category:   categoryFilter,
                                    status:     statusFilter,
                                    department: selectedDepartmentId, // ✅ NEW
                                });
                            }}
                            emptyTitle="No Field Instruments Master Found"
                            emptyDescription="Try changing filters or create a new field instrument record."
                        />
                    </div>
                </section>
            </main>
        </div>
    );
};

export default FieldInstrumetsDashboard;