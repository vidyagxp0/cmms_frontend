import api from "../api";


// Spare Instrument Master All APis
export const getSpareInstrumentMasterDetail = (id) =>
    api.get(`/user/spare-instrument-master-detail/${id}`);

export const executeSpareInstrumentActivity = (id, payload) =>
    api.post(`/user/spare-instrument-record-stage/${id}`, payload);

export const addSpareInstrumentMaster = (payload) =>
    api.post("/user/store-spare-instrument-master", payload);

export const updateSpareInstrumentMaster = (id, payload) =>
    api.put(`/user/update-master-spare-instrument/${id}`, payload);


export const getAllPermissionsSpareInstrument = (recordId) => {
    // Read-only permission check that uses POST (verified in the backend
    // service: no writes), so it must not clear the master-data cache.
    return api.post(`/user/spare-instrument-record-permission/${recordId}`, undefined, {
        skipCacheInvalidation: true,
    });
};

export const getSpareInstrumentReport = (id) => {
    return api.get(`/user/spare-instrument-singleReport/${id}`, {
        responseType: "blob",
    });
};