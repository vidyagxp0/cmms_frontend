import api from "../api";
import { cachedRequest } from "../requestCache";

// Workflow configuration (stage lists, stage activities, departments) is the
// same for every record, so it is cached and shared between pages.
// Record-specific data (permissions, logs, record numbers) is NEVER cached.

export const getAllActivites = (stageId) =>
    cachedRequest(`activities:${stageId}`, () =>
        api.get(`/user/activities-list/${stageId}`)
    );

// Record panels call this as soon as the record detail has told them the
// current stage, BEFORE the panel re-renders. The panel's activities effect
// runs only after the (large) form has rendered; it then asks for the same
// stage and simply joins this in-flight / cached request instead of starting
// the request late. Errors are left to the effect's own handling.
export const prefetchStageActivities = (stageId) => {
    if (!stageId) return;
    getAllActivites(stageId).catch(() => { /* reported by the panel's effect */ });
};

export const getAllActivityLogs = (recordId, processId) => {
    return api.get(`/user/user-activity-history/${recordId}/${processId}`);
};

export const getAllPermissions = (recordId) => {
    return api.get(`/user/user-record-permission/${recordId}`);
};

export const getRecordNumber = (processId) => {
    return api.get(`/user/generate-record-number/${processId}`);
};

export const getAllStages = (processId) =>
    cachedRequest(`stages:${processId}`, () =>
        api.get(`/user/stages-list/${processId}`)
    );

export const getAllDepartments = () =>
    cachedRequest("departments", () =>
        api.get("/user/user-departments-listing")
    );

// Instrument / equipment master lists feed the Calibration & Preventive grids.
// They can be large (thousands of rows), so:
//  - concurrent calls for the same list share ONE request;
//  - switching instrument type / department back and forth within a minute
//    re-uses the list instead of downloading it again;
//  - ANY successful save anywhere in the app clears these entries
//    (see services/api.js), so an edited master is never shown stale.
const MASTER_DATA_TTL_MS = 60 * 1000;

export const getAllDepartmentMasters = (departmentId, type) =>
    cachedRequest(
        `master-data:${departmentId}:${type}`,
        () => api.get(`/user/get-master-data/${departmentId}/${type}`),
        MASTER_DATA_TTL_MS
    );

export const getAllDepartmentMastersGlobal = (type) =>
    cachedRequest(
        `master-data:global:${type}`,
        () => api.get(`/user/get-master-data-global/${type}`),
        MASTER_DATA_TTL_MS
    );

export const getRecordNotifications = (params = {}) => {
    const query = new URLSearchParams(params).toString();

    return api.get(
        `/user/record-notifications${query ? `?${query}` : ""}`
    );
};

// Full instrument master list (/user/all-equipment-masters). Read-only and the
// same for every user (backend: imported or "Closed - Done" instruments,
// unpaginated, so it can be large). Opened by ~19 create/panel pages, so it
// shares the master-data cache: de-duplicated, kept 60 s, and dropped by any
// successful write (services/api.js) so an edited instrument is never stale.
export const getAllInstrumentMasters = () =>
    cachedRequest(
        "master-data:all-equipment-masters",
        () => api.get("/user/all-equipment-masters"),
        MASTER_DATA_TTL_MS
    );

//Fetch Master Deprtment APi
export const getAllMasterDepartments = () => getAllInstrumentMasters();
