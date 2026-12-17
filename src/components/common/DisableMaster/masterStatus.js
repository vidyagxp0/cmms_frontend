import { appConfig } from "../../../config/appConfig";

/** True when a master record is disabled (`disabled_status` = 1). */
export const isMasterDisabled = (record) => {
    const value = record?.disabled_status;
    return value === true || value === 1 || value === "1";
};

/**
 * DataTable `getRowClassName` for master dashboards: dims disabled rows.
 * The last cell (View Justification) stays at full opacity so it is usable.
 * Defined at module level so it is a stable reference for DataTable's memo.
 */
export const getMasterRowClassName = (record) =>
    isMasterDisabled(record)
        ? "!bg-[#F4F5F5] [&>td:not(:last-child)]:opacity-50 [&>td:not(:last-child)]:grayscale"
        : "";

/** `status_attachment` comes as a JSON string ("[]", "[{...}]"), array or null. */
export const parseStatusAttachments = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed.filter(Boolean);
            return parsed && typeof parsed === "object" ? [parsed] : [];
        } catch {
            return [];
        }
    }
    return typeof raw === "object" ? [raw] : [];
};

/** Absolute URL of a stored status attachment ({ url, path, ... }). */
export const getStatusAttachmentUrl = (file) => {
    if (!file) return "";
    if (file.url) return file.url;
    if (!file.path) return "";
    if (/^https?:\/\//.test(file.path)) return file.path;
    const apiBase = appConfig.apiUrl || "";
    const origin = apiBase.startsWith("http")
        ? apiBase.replace(/\/api\/?$/, "")
        : window.location.origin;
    return `${origin}/${String(file.path).replace(/^\//, "")}`;
};
