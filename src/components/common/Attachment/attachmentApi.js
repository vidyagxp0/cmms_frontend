import api from "../../../services/api";



// const buildAttachmentFormData = ({
//   attachment_field,
//   label,
//   Type,
//   fileList,
// }) => {
//   const formData = new FormData();

//   formData.append("attachment_field", attachment_field || "");
//   formData.append("label", label || "");
//   // formData.append(
//   //   "Type",
//   //   Type || (fileList.length > 1 ? "multiple-file" : "single-file")
//   // );

//   formData.append("Type", Type || "");

//   // Key point: same "file" key repeated for each file
//   fileList.forEach((f) => {
//     formData.append("file", f);
//   });

//   return formData;
// };

const buildAttachmentFormData = ({
  attachment_field,
  label,
  Type,
  fileList,
}) => {
  const formData = new FormData();

  formData.append("attachment_field", attachment_field || "");
  formData.append("label", label || "");
  formData.append("Type", Type || "");

  if (Type === "single-file") {
    formData.append("file", fileList[0]);
  }

  if (Type === "multiple-file") {
    fileList.forEach((file) => {
      formData.append("files[]", file);
    });
  }

  return formData;
};


export const addSingleAttachment = async ({
  record_id,
  attachment_field,
  label,
  file,
  files,
}) => {
  if (!record_id) {
    throw new Error("record_id is required for attachment upload.");
  }

  const targetFile =
    file ||
    (Array.isArray(files) && files.length > 0 ? files[0] : null);

  if (!targetFile) {
    throw new Error("File is required for attachment upload.");
  }

  const formData = buildAttachmentFormData({
    attachment_field,
    label,
    Type: "single-file",
    fileList: [targetFile],
  });

  return api.post(
    `/user/upload-attachment/${record_id}`,
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
};


const postMultipleAttachments = (
  url,
  { record_id, attachment_field, label, file, files = [] }
) => {
  if (!record_id) {
    throw new Error("record_id is required for attachment upload.");
  }

  const fileListToUpload =
    Array.isArray(files) && files.length > 0
      ? files
      : file
      ? [file]
      : [];

  if (!fileListToUpload.length) {
    throw new Error("At least one file is required.");
  }

  const formData = buildAttachmentFormData({
    attachment_field,
    label,
    Type: "multiple-file",
    fileList: fileListToUpload,
  });

  return api.post(`${url}/${record_id}`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

export const addMultipleAttachments = async (params) =>
  postMultipleAttachments("/user/upload-attachment", params);

// Delete an attachment of a record's attachment field.
// TODO: DUMMY endpoint — replace with the real one once the backend provides it.
export const DELETE_ATTACHMENT_ENDPOINT = "/user/delete-attachment";

// Payload: { field_key, record_no (record id from the URL), file_name }
export const deleteAttachment = async ({ field_key, record_no, file_name }) => {
  if (!field_key) {
    throw new Error("field_key is required to delete an attachment.");
  }
  if (!record_no) {
    throw new Error("record_no is required to delete an attachment.");
  }
  if (!file_name) {
    throw new Error("file_name is required to delete an attachment.");
  }
  return api.post(DELETE_ATTACHMENT_ENDPOINT, { field_key, record_no, file_name });
};

// Instrument Master — Certificate Attachment
export const addInstrumentMasterAttachments = async (params) =>
  postMultipleAttachments("/user/instrument-master/attachments", params);