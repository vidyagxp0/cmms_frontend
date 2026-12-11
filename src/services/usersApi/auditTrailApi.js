import api from "../api";

//All master Audit Apis
export const getSpareInstrumentAuditRecord = (id, params = {}) => {
    return api.get(`/user/spare-instruments/audit-trail/${id}`, {params});
};

export const getEquipmentMasterAuditRecord = (id, params = {}) => {
    return api.get(`/user/equipment-master/audit-trail/${id}`, {params});
};

export const getMasterInstrumentAuditTrail = (id, params = {}) => {
  return api.get(`/user/instruments/audit-trail/${id}`, {
    params: {
      page: params.page ?? 1,
      per_page: params.per_page ?? 10,
      ...(params.search?.trim()
        ? { search: params.search.trim() }
        : {}),
      ...(params.from_date
        ? { from_date: params.from_date }
        : {}),
      ...(params.to_date
        ? { to_date: params.to_date }
        : {}),
    },
  });
};


export const getFieldInstrumentMasterAuditTrail = (id, params = {}) => {
  return api.get(
    `/user/fields-instruments/audit-trail/${id}`,
    {
      params: {
        page: params.page ?? 1,
        per_page: params.per_page ?? 10,
        ...(params.search ? { search: params.search } : {}),
        ...(params.from_date ? { from_date: params.from_date } : {}),
        ...(params.to_date ? { to_date: params.to_date } : {}),
      },
    }
  );
};



//All Planers Api
export const getCalibrationAuditRecord = (id, params = {}) => {
    return api.get(`/user/calibration-audit-listing/${id}`, {params});
};

export const getAddendumCalibrationAudit = (id, params = {}) => {
    return api.get(`/user/addendum-field-instrument-planner-audit/${id}`, {params});
};


export const getUnPlannedAudit = (id, params = {}) => {
    return api.get(`/user/unplanned-calibration-audit/${id}`, {params});
};


export const getPreventiveAuditListing = (id, params = {}) => {
    return api.get(`/user/preventive-planner-audit-listing/${id}`, {params});
};

export const getAddendumPreventiveAuditListing = (id, params = {}) => {
    return api.get(`/user/preventive-addendum/audit-trail/${id}`, {params});
};

export const getUnPlannedPreventiveAuditListing = (id, params = {}) => {
    return api.get(`/user/unplanned-preventive-planner-audit/${id}`, {params});
};

//All Management Child apis

export const getCalibrationManagementAudit = (id, params = {}) => {
    return api.get(`/user/calibration-management-audit/${id}`, {params});
};

export const getCalibrationAddednumManagementAudit = (id, params = {}) => {
    return api.get(`/user/addendum-calibration-management-audit/${id}`, {params});
};

export const getUnPlannedCalibrationManagementChildAudit = (id, params = {}) => {
    return api.get(`/user/unplanned-calibration-management-audit/${id}`, {params});
};

export const getPrevemtiveMaintenanceAuditListing = (id, params = {}) => {
    return api.get(`/user/preventive-maintenance-audit-listing/${id}`, {params});
};

export const getAddendumPreventiveAuditListingChild = (id, params = {}) => {
    return api.get(`/user/addendum-peventive-management-audit/${id}`, {params});
};

export const getUnPrevemtiveMaintenanceAuditListing = (id, params = {}) => {
    return api.get(`/user/unplanned-preventive-maintenance-audit/${id}`, {params});
};
