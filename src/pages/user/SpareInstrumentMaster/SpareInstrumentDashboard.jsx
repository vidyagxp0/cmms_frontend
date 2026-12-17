import React, { useRef, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Eye, Wrench, Search, Filter } from "lucide-react";
import SrNoLink from "../../../components/common/SrNoLink/SrNoLink";
import { Input, Select, Button } from "antd";

import DashboardActionBar from "../../../components/common/DashboardActionBar/DashboardActionBar";
import { getSpareInstrumentReport } from "../../../services/usersApi/spareInstrumentApi";
import DataTable from "../../../components/common/DataTable/DataTable";
import DisableMasterAction from "../../../components/common/DisableMaster/DisableMasterAction";
import { getMasterRowClassName, isMasterDisabled } from "../../../components/common/DisableMaster/masterStatus";
import { useAuthStore } from "../../../store/authStore";
import { getAllSpareInstrumentRecords, MASTER_TYPES } from "../../../services/usersApi/dashboardAllApi";
import { buildReportLoaderHtml } from "../../../components/ui/reportLoaderHtml";

/* ───────────────────────── Report window templates ───────────────────────── */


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

const SpareInstrumentDashboard = () => {
    const navigate = useNavigate();

    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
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

    // Debounce search
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 400);
        return () => clearTimeout(t);
    }, [searchTerm]);

    // ================================================================
    // FETCH EQUIPMENT
    // ================================================================
    // Guards against out-of-order responses (fast typing / filter changes).
    const latestRequestRef = useRef(0);

    const fetchEquipment = useCallback(async (page = 1, perPage = 10, filters = {}) => {
        const requestId = ++latestRequestRef.current;
        try {
            setLoading(true);

            const params = { page, per_page: perPage };
            if (filters.search)     params.search        = filters.search;
            if (filters.category)   params.category      = filters.category;
            if (filters.status)     params.status        = filters.status;

            const response = await getAllSpareInstrumentRecords(params);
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
            console.error("Failed to fetch spare instruments:", error);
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

    // Trigger fetch on filters change
    useEffect(() => {
        fetchEquipment(1, pagination.perPage, {
            search:     debouncedSearch,
            category:   categoryFilter,
            status:     statusFilter,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [debouncedSearch, categoryFilter, statusFilter, fetchEquipment]);

    // ================================================================
    // VIEW REPORT
    // ================================================================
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

            const response = await getSpareInstrumentReport(instrumentId);
            const blob = new Blob([response.data], { type: "application/pdf" });
            const pdfUrl = window.URL.createObjectURL(blob);

            reportWindow.location.href = pdfUrl;

            setTimeout(() => {
                window.URL.revokeObjectURL(pdfUrl);
            }, 10000);
        } catch (error) {
            console.error("Failed to open instrument report:", error);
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
                        navigate(`/user/spare-instrument-calibration-master-panel/${record.id}`);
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

            // INSTRUMENT NAME
            {
                accessorKey: "instrument_name",
                header: "Instrument",
                cell: ({ row }) => {
                    const name = row.original?.instrument_name || "-";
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
                    const stageName = row.original?.stage?.name || "-";
                    const isClosed = stageName.toLowerCase().includes("closed");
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
                        title="View instrument report"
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
                        type={MASTER_TYPES.SPARE_INSTRUMENT}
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
        [navigate, handleViewReport, serialOffset]
    );

    // Active filters check
    const hasActiveFilters =
        Boolean(searchTerm) ||
        Boolean(categoryFilter) ||
        Boolean(statusFilter);

    const clearFilters = () => {
        setSearchTerm("");
        setCategoryFilter("");
        setStatusFilter("");
    };

    return (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white">
            {/* SECONDARY ACTION BAR */}
            <DashboardActionBar
                title="Spare Instrument Dashboard"
                buttonName="Create Record"
                navigationRoute="/user/spare-instrument-calibration-master-create"
                sourceRoute="/user/spare-instrument-calibration-master-dashboard"
                sourceType="spare-instrument"
                showCreateButton={showCreateButton}
            />

            {/* MAIN CONTENT */}
            <main className="min-h-0 flex-1 overflow-hidden px-0 pb-0 pt-[58px]">
                <section className="flex h-full min-h-0 flex-col overflow-hidden bg-transparent">

                    {/* ───────────── EXISTING COMPACT FILTER BAR ───────────── */}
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
                                width: "140px",
                                minWidth: "300px",
                                maxWidth: "300px",
                                flex: "0 0 140px",
                                height: "32px",
                                fontSize: "14px",
                            }}
                        />

                        {/* Status Select - Static STAGE_OPTIONS */}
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

                                fetchEquipment(nextPage, pageSize, {
                                    search:     debouncedSearch,
                                    category:   categoryFilter,
                                    status:     statusFilter,
                                });
                            }}
                            emptyTitle="No Spare Instrument Master Found"
                            emptyDescription="Try changing filters or create a new record."
                        />
                    </div>
                </section>
            </main>
        </div>
    );
};

export default SpareInstrumentDashboard;