import api from "../api";

export const getAllCalibrationPlannerRecords = (params = {}) => {
    return api.get("/user/get-calibration-planner-records", {
        params,
    });
};

export const getAllCalibrationManagementRecords = (params = {}) => {
    return api.get("/user/get-calibration-management-records", {
        params,
    });
};

export const getAllPreventivePlanner = (params = {}) => {
    return api.get("/user/get-preventive-planner-records", {
        params,
    });
};


export const getAllPreventiveManagementRecords = (params = {}) => {
    return api.get("/user/get-preventive-maintenance-records", {
        params,
    });
}

export const getAllFieldInstrumentPlannerRecords = (params = {}) => {
    return api.get("/user/get-field-instrument-planner-records", {
        params,
    });
}


export const getAllSpareInstrumentRecords = (params = {}) => {
    return api.get("/user/spare-instrument-master-listing", {
        params,
    });
}

export const getAllDashboardData = () => {
    return api.get("/user/dashboard-count");
}


export const getAllEquipmentMasterRecords = (params = {}) => {
    return api.get("/user/department-equipment-master-listing", {
        params,
    });
};


export const getAllAddendumPreventiveRecords = (params = {}) => {
    return api.get("/user/preventive-addendum-listing", {
        params,
    });
};



export const getAllAddendumCalibrationChildRecords = (params = {}) => {
    return api.get("/user/addendum-calibration-management-records", {
        params,
    });
};

export const getAllAddendumPreventiveChildRecords = (params = {}) => {
    return api.get("/user/addendum-preventive-management-records", {
        params,
    });
};


export const getAllUnPlannedCalibrationRecords = (params = {}) => {
    return api.get("/user/unplanned-calibration-records", {
        params,
    });
};

export const getAllUnPlannedPreventiveRecords = (params = {}) => {
    return api.get("/user/unplanned-preventive-planner-records", {
        params,
    });
};


export const getMasterCertificateReport = (id, fileName = null) => {
    return api.get(
        `/user/view-instrument-master-attachment/${id}`,
        {
            ...(fileName
                ? {
                    params: {
                        file: fileName,
                    },
                    responseType: "blob",
                }
                : {
                    responseType: "json",
                }),
        }
    );
};

// Master type sent as `type` to /user/master-status
export const MASTER_TYPES = {
    INSTRUMENT: "instrument_masters",
    EQUIPMENT: "equipment_masters",
    FIELD_INSTRUMENT: "field_instrument_masters",
    SPARE_INSTRUMENT: "spare_instrument_masters",
};

/**
 * Enable / disable a master record (form-data).
 * @param {object} p
 * @param {string} p.type          one of MASTER_TYPES
 * @param {number|string} p.id     master record id
 * @param {boolean} p.status       false = disable, true = enable
 * @param {string} p.status_remark justification comments
 * @param {File[]} [p.files]       optional attachments
 */
export const updateMasterStatus = ({ type, id, status, status_remark, files = [] }) => {
    const formData = new FormData();
    formData.append("type", type);
    formData.append("id", id);
    // Laravel's boolean rule accepts "1"/"0" (not "true"/"false") in form-data
    formData.append("status", status ? "false" : "true");
    formData.append("status_remark", status_remark || "");
    files.forEach((file) => formData.append("files[]", file));

    return api.post("/user/master-status", formData, {
        headers: { "Content-Type": "multipart/form-data" },
    });
};
