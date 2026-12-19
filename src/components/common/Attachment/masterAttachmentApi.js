import api from "../../../services/api";
import { MASTER_TYPES } from "../../../services/usersApi/dashboardAllApi";

export { MASTER_TYPES };
// Fetch updated Equipment Master details.
// export const getEquipmentMasterDetail = async (recordId) => {
//   if (!recordId) {
//     throw new Error("Equipment record ID is required.");
//   }

//   return api.get(`/user/equipment-master-detail/${recordId}`);
// };

export const MASTER_ATTACHMENT_ENDPOINT = "/user/upload-master-attachments";

// Upload attachments of a master record (Instrument / Equipment / Field Instrument / Spare Instrument).
// form-data payload: type, id (record id), field_key, files[]
export const uploadMasterAttachments = async ({
  type,
  record_id,
  attachment_field,
  file,
  files = [],
}) => {
  if (!type) {
    throw new Error("Master type is required for attachment upload.");
  }
  if (!record_id) {
    throw new Error("record_id is required for attachment upload.");
  }

  const fileList =
    Array.isArray(files) && files.length > 0 ? files : file ? [file] : [];

  if (!fileList.length) {
    throw new Error("At least one file is required.");
  }

  const formData = new FormData();
  formData.append("type", type);
  formData.append("id", record_id);
  formData.append("field_key", attachment_field || "");
  fileList.forEach((f) => formData.append("files[]", f));

  return api.post(MASTER_ATTACHMENT_ENDPOINT, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};


// Returns an uploadApi for FormAttachment bound to one master type.
// Returns an uploadApi for FormAttachment bound to one master type.
export const createMasterUploadApi = (type) => (params) =>
  uploadMasterAttachments({
    ...params,
    type,
  });

export const uploadInstrumentMasterAttachments = createMasterUploadApi(
  MASTER_TYPES.INSTRUMENT
);
export const uploadEquipmentMasterAttachments = createMasterUploadApi(
  MASTER_TYPES.EQUIPMENT
);
export const uploadFieldInstrumentMasterAttachments = createMasterUploadApi(
  MASTER_TYPES.FIELD_INSTRUMENT
);
export const uploadSpareInstrumentMasterAttachments = createMasterUploadApi(
  MASTER_TYPES.SPARE_INSTRUMENT
);

const toAttachmentArray = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

// Master records return every uploaded file in `instrument_attachment`, each tagged
// with the form field it belongs to (`field_key`). Returns the files of one field,
// plus any files still stored in that field's own column.
export const getMasterAttachmentsByField = (record, fieldKey) => {
  const own = toAttachmentArray(record?.[fieldKey]);
  const shared = toAttachmentArray(record?.instrument_attachment).filter(
    (file) => file?.field_key === fieldKey
  );
  const seen = new Set();
  return [...own, ...shared].filter((file) => {
    const key = file?.file_name || file?.path || file?.url;
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// Delete one attachment of a master record.
// TODO: DUMMY endpoint — replace with the real one once the backend provides it.
export const MASTER_DELETE_ATTACHMENT_ENDPOINT = "/user/delete-master-attachment";

// Payload: { type, id (record id from the URL), field_key, file_name }
export const deleteMasterAttachment = async ({ type, id, field_key, file_name }) => {
  if (!type) throw new Error("Master type is required to delete an attachment.");
  if (!id) throw new Error("Record id is required to delete an attachment.");
  if (!field_key) throw new Error("field_key is required to delete an attachment.");
  if (!file_name) throw new Error("file_name is required to delete an attachment.");

  return api.post(MASTER_DELETE_ATTACHMENT_ENDPOINT, { type, id, field_key, file_name });
};


// Returns a deleteApi for FormAttachment bound to one master type.
// Returns a deleteApi for FormAttachment bound to one master type.
export const createMasterDeleteApi = (type) =>
  ({ field_key, record_no, file_name }) =>
    deleteMasterAttachment({
      type,
      id: record_no,
      field_key,
      file_name,
    });


export const deleteInstrumentMasterAttachment = createMasterDeleteApi(MASTER_TYPES.INSTRUMENT);
export const deleteEquipmentMasterAttachment = createMasterDeleteApi(MASTER_TYPES.EQUIPMENT);
export const deleteFieldInstrumentMasterAttachment = createMasterDeleteApi(MASTER_TYPES.FIELD_INSTRUMENT);
export const deleteSpareInstrumentMasterAttachment = createMasterDeleteApi(MASTER_TYPES.SPARE_INSTRUMENT);
