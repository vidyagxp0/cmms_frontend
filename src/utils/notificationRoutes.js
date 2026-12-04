/* ═════════════════════════════════════════════════════════════════
   NOTIFICATION → RECORD ROUTE
   Uses `process_id` / `process.name` from the notification API to
   build the `/user/...` panel route for `record_id`.
═════════════════════════════════════════════════════════════════ */

/* process_id → { route prefix, label } — Matches DB table exactly */
const PROCESS_ROUTES = {
    1: { path: "/user/calibration-planner-panel", label: "Calibration Planner" },
    2: { path: "/user/calibration-management-panel", label: "Calibration Management" },
    3: { path: "/user/field-instrument-calibration-addendum-panel", label: "Addendum Calibration" },
    4: { path: "/user/addendum-calibration-management-panel", label: "Addendum Calibration Management" },
    5: { path: "/user/unplanned-calibration-panel", label: "Unplanned Calibration Planner" },
    6: { path: "/user/unplanned-calibration-management-panel", label: "Unplanned Calibration Management" },
    7: { path: "/user/preventive-maintenance-planner-panel", label: "Preventive Planner" },
    8: { path: "/user/preventive-maintenance-panel", label: "Preventive Maintenance" },
    9: { path: "/user/addendum-preventive-planner-panel", label: "Addendum Preventive" },
    10: { path: "/user/addendum-preventive-management-panel", label: "Addendum Preventive Maintenance" },
    11: { path: "/user/unplanned-preventive-planner-panel", label: "Unplanned Preventive Planner" },
    12: { path: "/user/unplanned-preventive-maintenance-panel", label: "Unplanned Preventive Maintenance" },
    13: { path: "/user/equipment-panel", label: "Instrument Master" },
    14: { path: "/user/field-instruments-panel", label: "Field Instrument Master" },
    15: { path: "/user/spare-instrument-calibration-master-panel", label: "Spare Instrument Master" },
    16: { path: "/user/equipment-master-panel", label: "Equipment Master" },
};

/* process.name (lower-case) → process_id — used when the id is missing/unknown */
const PROCESS_NAME_TO_ID = {
    "calibration planner": 1,
    "calibration management": 2,
    "addendum calibration": 3,
    "field instrument calibration addendum": 3, // Alias
    "addendum calibration management": 4,
    "unplanned calibration planner": 5,
    "unplanned calibration management": 6,
    "preventive planner": 7,
    "preventive maintenance planner": 7, // Alias
    "preventive maintenance": 8,
    "addendum preventive": 9,
    "addendum preventive planner": 9, // Alias
    "addendum preventive maintenance": 10,
    "addendum preventive management": 10, // Alias
    "unplanned preventive planner": 11,
    "unplanned preventive maintenance": 12,
    "instrument master": 13,
    "master instrument": 13, // Alias
    "field instrument master": 14,
    "field instruments": 14, // Alias
    "field instrument": 14, // Alias
    "spare instrument master": 15,
    "spare instrument calibration master": 15, // Alias
    "equipment master": 16,
};

const resolveProcessConfig = (item) => {
    if (!item) return null;

    const byId = PROCESS_ROUTES[Number(item.process_id ?? item.process?.id)];
    if (byId) return byId;

    const name = String(item.process?.name || "").trim().toLowerCase();
    const idFromName = PROCESS_NAME_TO_ID[name];
    return idFromName ? PROCESS_ROUTES[idFromName] : null;
};

export const resolveNotificationRoute = (item) => {
    const recordId = item?.record_id;
    if (!recordId) return null;

    const config = resolveProcessConfig(item);
    return config ? `${config.path}/${recordId}` : null;
};

export const resolveNotificationModuleLabel = (item) =>
    item?.process?.name || resolveProcessConfig(item)?.label || null;