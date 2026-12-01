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