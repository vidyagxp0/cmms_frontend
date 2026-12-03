import { useEffect, useMemo, useState } from "react";
import {
    Bell,
    BellRing,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Inbox,
    LogOut,
    MailOpen,
    RefreshCw,
    Search,
    ShieldCheck,
    X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getRecordNotifications } from "../../../services/usersApi/workflowCommonApi";
import { resolveNotificationRoute } from "../../../utils/notificationRoutes";
import NotificationCard, {
    NotificationSkeleton,
    NotificationStyles,
} from "./NotificationCard";
import { dayLabel } from "./notificationUtils";

const TABS = [
    { label: "All", value: "all", icon: Bell },
    { label: "Pending", value: "pending", icon: Clock3 },
    { label: "Completed", value: "completed", icon: CheckCircle2 },
];

/* Compact page-number list: 1 … 4 5 6 … 12 */
const buildPages = (current, last) => {
    if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
    const pages = new Set([1, last, current - 1, current, current + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b);
    const out = [];
    sorted.forEach((p, i) => {
        if (i > 0 && p - sorted[i - 1] > 1) out.push("…" + p);
        out.push(p);
    });
    return out;
};


const StatCard = ({ label, value, hint, icon: Icon, tone }) => {
    const tones = {
        green: {
            background: "#F0F6F2",
            border: "#B9D2C3",
            label: "#315B48",
            value: "#204C3B",
            iconBackground: "#DCECE2",
            iconColor: "#285B43",
            bar: "#478566",
        },
        amber: {
            background: "#FFF7E8",
            border: "#E3C99B",
            label: "#805019",
            value: "#805019",
            iconBackground: "#F5E5C6",
            iconColor: "#94601F",
            bar: "#C28B36",
        },
        teal: {
            background: "#EDF7F1",
            border: "#B6D8C4",
            label: "#315E48",
            value: "#236044",
            iconBackground: "#D6EDE0",
            iconColor: "#28734E",
            bar: "#48956B",
        },
        indigo: {
            background: "#EFF3FC",
            border: "#BECDE8",
            label: "#405780",
            value: "#304D89",
            iconBackground: "#DDE6F8",
            iconColor: "#365895",
            bar: "#5578B8",
        },
    };

    const colors = tones[tone] || tones.green;

    return (
        <div
            className="group relative overflow-hidden rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
            style={{
                backgroundColor: colors.background,
                borderColor: colors.border,
                boxShadow: "0 4px 12px rgba(0, 0, 0, 0.05)",
            }}
        >
            <div className="relative flex items-center justify-between gap-3">
                <div className="min-w-0">

                    {/* Card Label */}
                    <p
                        className="text-[12px] font-semibold leading-relaxed"
                        style={{ color: colors.label }}
                    >
                        {label}
                    </p>

                    {/* Card Value */}
                    <h2
                        className="mt-2 text-[29px] font-bold leading-none tracking-tight"
                        style={{ color: colors.value }}
                    >
                        {value}
                    </h2>

                    {/* Card Description */}
                    <p
                        className="mt-2 text-[11px] font-medium leading-relaxed"
                        style={{ color: "#46554D" }}
                    >
                        {hint}
                    </p>
                </div>

                {/* Card Icon */}
                <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-transform duration-200 group-hover:scale-105"
                    style={{
                        backgroundColor: colors.iconBackground,
                        borderColor: colors.border,
                        color: colors.iconColor,
                    }}
                >
                    <Icon size={21} strokeWidth={2} />
                </div>
            </div>

            {/* Bottom Accent */}
            <div
                className="absolute bottom-0 left-0 h-[3px] w-full"
                style={{
                    backgroundColor: colors.bar,
                }}
            />
        </div>
    );
};


const NotificationList = () => {
    const navigate = useNavigate();
    const [notifications, setNotifications] = useState([]);
    const [activeFilter, setActiveFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [page, setPage] = useState(1);
    const [reloadKey, setReloadKey] = useState(0);
    const [pagination, setPagination] = useState({
        currentPage: 1,
        lastPage: 1,
        total: 0,
        perPage: 10,
    });

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            try {
                setLoading(true);
                setError("");

                const params = { page, per_page: 10 };
                if (activeFilter !== "all") params.status = activeFilter;

                const response = await getRecordNotifications(params);
                if (cancelled) return;
                const result = response?.data?.data;

                setNotifications(result?.data || []);
                setPagination({
                    currentPage: result?.current_page || 1,
                    lastPage: result?.last_page || 1,
                    total: result?.total || 0,
                    perPage: result?.per_page || 10,
                });
            } catch (err) {
                if (cancelled) return;
                console.error("Notification fetch error:", err);
                setError(
                    err?.response?.data?.message ||
                        "Unable to load notifications. Please try again."
                );
                setNotifications([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
    }, [page, activeFilter, reloadKey]);

    const filteredNotifications = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return notifications;
        return notifications.filter((item) =>
            [
                item.title,
                item.message,
                item.role_name,
                item.status,
                item.record_id,
                item.process_id,
                item.process?.name,
            ]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q))
        );
    }, [notifications, search]);

    /* group by day, preserving API order */
    const groups = useMemo(() => {
        const map = new Map();
        filteredNotifications.forEach((item, index) => {
            const key = dayLabel(item.created_at);
            if (!map.has(key)) map.set(key, []);
            map.get(key).push({ item, index });
        });
        return [...map.entries()];
    }, [filteredNotifications]);

    const pendingCount = notifications.filter((i) => i.status === "pending").length;
    const completedCount = notifications.filter((i) => i.status === "completed").length;
    const unreadCount = notifications.filter((i) => !i.read_at).length;

    const handleFilterChange = (filter) => {
        setActiveFilter(filter);
        setPage(1);
        setSearch("");
    };

    const handleRefresh = () => setReloadKey((k) => k + 1);
    const handleExit = () => navigate("/user/engineering-dashboard");

    const handleOpenRecord = (item) => {
        const route = resolveNotificationRoute(item);
        if (route) navigate(route);
    };

    const goTo = (p) => {
        if (p >= 1 && p <= pagination.lastPage && p !== page) {
            setPage(p);
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    };

    const from = pagination.total === 0 ? 0 : (pagination.currentPage - 1) * pagination.perPage + 1;
    const to = Math.min(pagination.currentPage * pagination.perPage, pagination.total);

    return (
        <div className="min-h-screen bg-gradient-to-br from-[#F5F4EF] via-[#F0F3EE] to-[#E9F0EB] px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8">
            <NotificationStyles />

            {/* HERO HEADER */}
         
{/* HERO HEADER */}
<div
    className="relative mb-6 overflow-hidden rounded-[20px] border border-[#CCDCD4] px-5 py-6 shadow-[0_6px_20px_rgba(36,86,78,0.08)] sm:px-7"
    style={{
        backgroundColor: "#F0F6F2",
        color: "#1F4B42",
    }}
>
    <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
            
            {/* Notification Icon */}
            <div
                className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#C5DCD0]"
                style={{
                    backgroundColor: "#DCEBE2",
                    color: "#24564E",
                }}
            >
                <BellRing
                    size={25}
                    strokeWidth={1.8}
                    className="notif-bell"
                />

                {pagination.total > 0 && (
                    <span
                        className="absolute -right-2 -top-2 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-[#F0F6F2] px-1 text-[10px] font-bold shadow-sm"
                        style={{
                            backgroundColor: "#E2B25C",
                            color: "#3A2A0A",
                        }}
                    >
                        {pagination.total > 99
                            ? "99+"
                            : pagination.total}
                    </span>
                )}
            </div>

            {/* Header Content */}
            <div>
                <div className="flex flex-wrap items-center gap-2">
                    <h1
                        className="text-[23px] font-bold tracking-[-0.6px]"
                        style={{ color: "#1F4B42" }}
                    >
                        Notifications
                    </h1>
                </div>

                <p
                    className="mt-1 text-[12px] font-medium leading-relaxed"
                    style={{ color: "#465D53" }}
                >
                    Every workflow update on your records — click any card
                    to open it
                </p>
            </div>
        </div>

        {/* Action Buttons */}
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            
            {/* Refresh Button */}
            <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                className="inline-flex h-[38px] items-center justify-center gap-2 rounded-[10px] border border-[#B8CEC2] px-4 text-[12px] font-semibold shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
                style={{
                    backgroundColor: "#FFFFFF",
                    color: "#24564E",
                }}
            >
                <RefreshCw
                    size={14}
                    className={loading ? "animate-spin" : ""}
                />
                Refresh
            </button>

            {/* Exit Button */}
            <button
                type="button"
                onClick={handleExit}
                className="inline-flex h-[38px] items-center justify-center gap-2 rounded-[10px] border border-[#24564E] px-4 text-[12px] font-bold shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                style={{
                    backgroundColor: "#24564E",
                    color: "#FFFFFF",
                }}
            >
                <LogOut size={14} />
                Exit
            </button>
        </div>
    </div>
</div>


            {/* STATS */}
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Total Notifications" value={pagination.total} hint="Across all pages" icon={Bell} tone="green" delay={40} />
                <StatCard label="Pending on This Page" value={pendingCount} hint="Awaiting your action" icon={Clock3} tone="amber" delay={90} />
                <StatCard label="Completed on This Page" value={completedCount} hint="No action needed" icon={CheckCircle2} tone="teal" delay={140} />
                <StatCard label="Unread on This Page" value={unreadCount} hint="New since last visit" icon={MailOpen} tone="indigo" delay={190} />
            </div>

            {/* PANEL */}
            <div className="overflow-hidden rounded-2xl border border-[#D5DED8] bg-white/80 shadow-[0_8px_30px_rgba(35,67,56,0.07)] backdrop-blur-sm">
                {/* TOOLBAR */}
                <div className="sticky top-0 z-10 border-b border-[#E5EAE5] bg-white/95 px-4 py-3.5 backdrop-blur sm:px-5">
                    <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                        <div className="inline-flex w-full rounded-[12px] border border-[#DDE5DF] bg-[#F2F6F3] p-1 sm:w-auto">
                            {TABS.map((tab) => {
                                const active = activeFilter === tab.value;
                                const Icon = tab.icon;
                                return (
                                    <button
                                        key={tab.value}
                                        type="button"
                                        onClick={() => handleFilterChange(tab.value)}
                                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-[9px] px-4 py-2 text-[11.5px] font-semibold transition-all duration-300 sm:flex-none ${
                                            active
                                                ? "bg-[#24564E] text-white shadow-[0_4px_10px_-2px_rgba(36,86,78,0.4)]"
                                                : "text-[#6C7C73] hover:bg-white hover:text-[#315E54]"
                                        }`}
                                    >
                                        <Icon size={13} />
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="relative w-full lg:max-w-[320px]">
                            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#899A91]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search record no, module, stage…"
                                className="h-[40px] w-full rounded-[10px] border border-[#D9E1DA] bg-white pl-9 pr-9 text-[12px] text-[#354540] outline-none transition placeholder:text-[#A1AAA6] focus:border-[#7E9F91] focus:ring-4 focus:ring-[#DCE8E1]"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[#8A9A92] hover:bg-[#EEF3F0] hover:text-[#3E6852]"
                                    title="Clear"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* BODY */}
                <div className="bg-[#F8FAF8]/60 px-3 py-4 sm:px-5 sm:py-5">
                    {loading && <NotificationSkeleton count={5} />}

                    {!loading && error && (
                        <div className="notif-fade-in flex min-h-[300px] flex-col items-center justify-center px-5 text-center">
                            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F0D6D0] bg-[#FCF0ED] text-[#B45F50]">
                                <Bell size={23} />
                            </div>
                            <p className="text-[14px] font-bold text-[#354540]">Something went wrong</p>
                            <p className="mt-1 max-w-md text-[11.5px] text-[#89938F]">{error}</p>
                            <button
                                type="button"
                                onClick={handleRefresh}
                                className="mt-4 inline-flex items-center gap-2 rounded-[10px] bg-[#24564E] px-5 py-2.5 text-[11.5px] font-semibold text-white shadow-sm transition hover:bg-[#19463F] hover:shadow-md"
                            >
                                <RefreshCw size={13} /> Try Again
                            </button>
                        </div>
                    )}

                    {!loading && !error && filteredNotifications.length === 0 && (
                        <div className="notif-fade-in flex min-h-[320px] flex-col items-center justify-center px-5 text-center">
                            <div className="relative mb-4">
                                <div className="absolute inset-0 animate-ping rounded-[24px] bg-[#CFE3D6] opacity-30" />
                                <div className="relative flex h-[72px] w-[72px] items-center justify-center rounded-[24px] border border-[#D7E5DA] bg-gradient-to-br from-white to-[#E8F1EA] text-[#6C8B7D] shadow-sm">
                                    {search ? <Search size={28} strokeWidth={1.5} /> : <Inbox size={30} strokeWidth={1.5} />}
                                </div>
                            </div>
                            <h3 className="text-[16px] font-bold text-[#354F44]">
                                {search ? "No matching notifications" : "You're all caught up"}
                            </h3>
                            <p className="mt-1 max-w-sm text-[11.5px] leading-5 text-[#89938F]">
                                {search
                                    ? "Try a different record number, module or stage name."
                                    : "There are no notifications in this category."}
                            </p>
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className="mt-3 text-[11.5px] font-semibold text-[#3E7460] hover:underline"
                                >
                                    Clear search
                                </button>
                            )}
                        </div>
                    )}

                    {!loading && !error && groups.length > 0 && (
                        <div className="space-y-6">
                            {groups.map(([label, items]) => (
                                <section key={label}>
                                    <div className="mb-3 flex items-center gap-3 px-1">
                                        <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#5E7D6E]">
                                            {label}
                                        </span>
                                        <span className="rounded-full bg-[#E4EEE8] px-2 py-[1px] text-[10px] font-bold text-[#3E6852]">
                                            {items.length}
                                        </span>
                                        <span className="h-px flex-1 bg-gradient-to-r from-[#D9E4DD] to-transparent" />
                                    </div>
                                    <div className="space-y-3">
                                        {items.map(({ item, index }) => (
                                            <NotificationCard
                                                key={item.id}
                                                item={item}
                                                index={index}
                                                onOpen={handleOpenRecord}
                                            />
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>
                    )}
                </div>

                {/* PAGINATION */}
                {!loading && !error && (
                    <div className="flex flex-col gap-3 border-t border-[#E1E7E1] bg-gradient-to-r from-[#F8F9F5] to-[#F1F5F0] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                        <p className="text-[11px] font-medium text-[#849087]">
                            Showing <span className="font-bold text-[#354F44]">{from}</span>–
                            <span className="font-bold text-[#354F44]">{to}</span> of{" "}
                            <span className="font-bold text-[#354F44]">{pagination.total}</span> notifications
                        </p>

                        <div className="flex items-center gap-1.5 self-end sm:self-auto">
                            <button
                                type="button"
                                onClick={() => goTo(page - 1)}
                                disabled={page <= 1}
                                className="flex h-[32px] w-[32px] items-center justify-center rounded-[9px] border border-[#D9E2DA] bg-white text-[#64736D] shadow-sm transition hover:border-[#9FBAA8] hover:bg-[#EAF2EC] disabled:cursor-not-allowed disabled:opacity-40"
                                title="Previous"
                            >
                                <ChevronLeft size={15} />
                            </button>

                            {buildPages(page, pagination.lastPage).map((p) =>
                                typeof p === "string" ? (
                                    <span key={p} className="px-1 text-[11px] text-[#9AA69F]">…</span>
                                ) : (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => goTo(p)}
                                        className={`flex h-[32px] min-w-[32px] items-center justify-center rounded-[9px] border px-2 text-[11.5px] font-bold transition-all duration-200 ${
                                            p === page
                                                ? "border-[#24564E] bg-[#24564E] text-white shadow-[0_4px_10px_-3px_rgba(36,86,78,0.45)]"
                                                : "border-[#D9E2DA] bg-white text-[#5A6E64] hover:border-[#9FBAA8] hover:bg-[#EAF2EC]"
                                        }`}
                                    >
                                        {p}
                                    </button>
                                )
                            )}

                            <button
                                type="button"
                                onClick={() => goTo(page + 1)}
                                disabled={page >= pagination.lastPage}
                                className="flex h-[32px] w-[32px] items-center justify-center rounded-[9px] border border-[#D9E2DA] bg-white text-[#64736D] shadow-sm transition hover:border-[#9FBAA8] hover:bg-[#EAF2EC] disabled:cursor-not-allowed disabled:opacity-40"
                                title="Next"
                            >
                                <ChevronRight size={15} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* <div className="mt-4 flex items-center justify-center gap-2 text-center">
                <ShieldCheck size={12} className="text-[#8AA294]" />
                <p className="text-[9.5px] font-medium tracking-wide text-[#9AA69F]">
                    VidyaGxP • Notification Activity Center
                </p>
            </div> */}
        </div>
    );
};

export default NotificationList;
