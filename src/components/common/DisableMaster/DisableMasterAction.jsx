import { useState } from "react";
import { createPortal } from "react-dom";
import { Input, Upload } from "antd";
import {  AlertTriangle, Ban, Loader2, Paperclip, UploadCloud, X } from "lucide-react";
import { toast } from "../Toast/toast";
import UserModal from "../UserModal/UserModal";
import { updateMasterStatus } from "../../../services/usersApi/dashboardAllApi";
import { isMasterDisabled } from "./masterStatus";
import ViewJustificationAction from "./ViewJustificationAction";

const { TextArea } = Input;
const { Dragger } = Upload;

// Must match the backend validation of /user/master-status
const ALLOWED_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "doc", "docx", "xls", "xlsx"];
const MAX_FILE_MB = 20;
const MAX_REMARK_LENGTH = 2000;


/**
 * "Disable Equipment" button for a master dashboard row. Opens a modal that
 * asks for a justification (comments + optional attachments) and posts it to
 * /user/master-status with status = false.
 */
const DisableMasterAction = ({ record, type, label = "Disable Equipment", onSuccess }) => {
    const [open, setOpen] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [remark, setRemark] = useState("");
    const [files, setFiles] = useState([]);
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const disabled = isMasterDisabled(record);
    const recordName =
        record?.equipment_name || record?.instrument_name || record?.instrument_id_no || record?.equipment_id_no || "";

    const reset = () => {
        setRemark("");
        setFiles([]);
        setError("");
    };

    const handleClose = () => {
        if (submitting) return;
        setOpen(false);
        reset();
    };

    const handleAddFile = (file) => {
        const ext = String(file.name).split(".").pop().toLowerCase();
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
            toast.error(`"${file.name}" is not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`);
            return Upload.LIST_IGNORE;
        }
        if (file.size > MAX_FILE_MB * 1024 * 1024) {
            toast.error(`"${file.name}" is larger than ${MAX_FILE_MB} MB.`);
            return Upload.LIST_IGNORE;
        }
        setFiles((prev) =>
            prev.some((f) => f.name === file.name && f.size === file.size) ? prev : [...prev, file]
        );
        return false; // upload on submit, not immediately
    };

    const handleSubmit = async () => {
        const trimmed = remark.trim();
        if (!trimmed) {
            setError("Comments are required.");
            return;
        }
        if (!record?.id) {
            toast.error("Record ID is missing.");
            return;
        }

        try {
            setSubmitting(true);
            const response = await updateMasterStatus({
                type,
                id: record.id,
                status: false,
                status_remark: trimmed,
                files,
            });
            toast.success(response?.data?.message || "Disabled successfully.");
            onSuccess?.(record.id, response?.data?.data);
            setOpen(false);
            reset();
        } catch (err) {
            console.error("Failed to disable master:", err);
            toast.error(err?.response?.data?.message || err?.message || "Failed to update status.");
        } finally {
            setSubmitting(false);
        }
    };

    // Disabled record: badge + "View Justification" (the only action left enabled).
    if (disabled) {
        return (
            <div className="flex items-center gap-2 whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5C2C7] bg-[#FFF1F2] px-2.5 py-1 text-[10px] font-bold text-[#C0262D]">
                    <Ban size={12} strokeWidth={2} />
                    Disabled
                </span>
                <ViewJustificationAction record={record} />
            </div>
        );
    }

    return (
        <>
            <button
                type="button"
                onClick={(event) => {
                     event.stopPropagation();
                     setConfirmOpen(true);
                 }}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[9px] border border-[#F5C2C7] bg-[#FFF5F5] px-3 py-1.5 text-[10.5px] font-bold text-[#C0262D] shadow-[0_1px_4px_rgba(192,38,45,0.05)] transition-all duration-200 hover:border-[#EFA3A9] hover:bg-[#FFE9EA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C2C7] focus-visible:ring-offset-1"
                title={label}
            >
                <Ban size={14} strokeWidth={1.9} />
                <span>{label}</span>
            </button>

            {confirmOpen && createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 px-4"
        onClick={(event) => event.stopPropagation()}
    >
        

<div className="w-full max-w-[410px] overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[0_24px_70px_rgba(29,48,39,0.20)]">

    <div className="px-6 pt-6 pb-5">

        {/* Header */}
        <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-red-100 bg-gradient-to-br from-[#FFF1F1] to-[#FFE5E5] shadow-sm">
                <Ban size={22} strokeWidth={1.9} className="text-[#D94343]" />
            </div>

            <div className="min-w-0">
                <h3 className="m-0 text-[16px] font-bold tracking-[-0.3px] text-[#24372F]">
                    Disable Equipment
                </h3>
                <p className="mt-1 text-[11px] font-medium text-[#89958F]">
                    Equipment status confirmation
                </p>
            </div>
        </div>

        {/* Divider */}
        <div className="my-5 h-px bg-gradient-to-r from-[#D9E1DC] via-[#E8ECE9] to-transparent" />

        {/* Confirmation Message */}
        <p className="text-[13px] font-semibold leading-6 text-[#34443D]">
            Are you sure you want to disable this equipment?
        </p>

        {/* Permanent Warning */}
        <div className="mt-4 flex gap-3 rounded-xl border border-[#F2DADA] bg-[#FFF8F7] p-3.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF4D6]">
    <AlertTriangle size={17} strokeWidth={2.2} className="text-[#D69E16]" />
</div>

            <div>
                <p className="mt-1 text-[11px] leading-[18px] text-[#805B5B]">
                    Once this equipment is disabled, it cannot be re-enabled. Please confirm only if you are certain.
                </p>
            </div>
        </div>
    </div>

    {/* Footer */}
    <div className="flex items-center justify-end gap-2.5 border-t border-[#E9EEEB] bg-[#F8FAF9] px-6 py-4">

        <button
            type="button"
            onClick={() => setConfirmOpen(false)}
            className="h-10 rounded-xl border border-[#D9E1DC] bg-white px-5 text-[12px] font-semibold text-[#53635B] shadow-sm transition-all duration-200 hover:border-[#BAC9C0] hover:bg-[#F1F5F2]"
        >
            Cancel
        </button>

        <button
            type="button"
            onClick={() => {
                setConfirmOpen(false);
                setOpen(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#D94A4A] to-[#C93636] px-5 text-[12px] font-bold text-white shadow-[0_4px_12px_rgba(201,54,54,0.20)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(201,54,54,0.27)]"
        >
            <Ban size={13} />
            Yes, Disable
        </button>
    </div>
</div>


    </div>,
    document.body
)}

            {open && createPortal(
            // Portal: the button lives inside a table cell; keep clicks off the row.
            <div onClick={(event) => event.stopPropagation()}>
            <UserModal
                isOpen={open}
                onClose={handleClose}
                title={label}
                description={recordName ? `Give the justification for disabling "${recordName}".` : "Give the justification for disabling this record."}
                width="max-w-[520px]"
            >
                <div className="space-y-4" onClick={(event) => event.stopPropagation()}>
                    <div>
                        <label className="mb-1.5 block text-[12px] font-semibold text-[#263B35]">
                            Comments <span className="text-[#F52F3E]">*</span>
                        </label>
                        <TextArea
                            value={remark}
                            onChange={(event) => {
                                setRemark(event.target.value);
                                if (error) setError("");
                            }}
                            placeholder="Why is this being disabled?"
                            rows={4}
                            maxLength={MAX_REMARK_LENGTH}
                            showCount
                            disabled={submitting}
                            status={error ? "error" : undefined}
                        />
                        {error && <p className="mt-1 text-[11px] text-[#F52F3E]">{error}</p>}
                    </div>

                    <div>
                        <label className="mb-1.5 block text-[12px] font-semibold text-[#263B35]">Attachment</label>
                        <Dragger
                            multiple
                            beforeUpload={handleAddFile}
                            showUploadList={false}
                            fileList={[]}
                            disabled={submitting}
                            accept={ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
                        >
                            <div className="flex flex-col items-center justify-center py-2 text-center">
                                <UploadCloud size={20} className="mb-1.5 text-primary" />
                                <p className="m-0 text-[12px] font-semibold text-[#263B35]">Click or drag files to upload</p>
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                    {ALLOWED_EXTENSIONS.join(", ").toUpperCase()} · max {MAX_FILE_MB} MB each
                                </p>
                            </div>
                        </Dragger>

                        {files.length > 0 && (
                            <ul className="mt-2 space-y-1.5">
                                {files.map((file, index) => (
                                    <li
                                        key={`${file.name}-${file.size}`}
                                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                                    >
                                        <Paperclip size={14} className="shrink-0 text-slate-400" />
                                        <span className="min-w-0 flex-1 truncate text-[12px] text-[#263B35]">{file.name}</span>
                                        <span className="shrink-0 text-[11px] text-slate-400">{(file.size / 1024).toFixed(1)} KB</span>
                                        <button
                                            type="button"
                                            disabled={submitting}
                                            onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-50"
                                            title="Remove file"
                                        >
                                            <X size={13} />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="flex justify-end gap-3 border-t border-[#E8ECEA] pt-4">
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={submitting}
                            className="h-9 rounded-lg border border-[#D5DEDA] bg-white px-4 text-[12px] font-semibold text-[#596760] transition-all duration-200 hover:bg-[#F6F8F7] hover:text-[#263B35] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={submitting}
                            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#F52F3E] px-4 text-[12px] font-semibold text-white shadow-[0_4px_12px_rgba(245,47,62,0.20)] transition-all duration-200 hover:bg-[#E52635] disabled:cursor-not-allowed disabled:opacity-70"
                        >
                            {submitting && <Loader2 size={14} className="animate-spin" />}
                            {submitting ? "Submitting..." : "Submit"}
                        </button>
                    </div>
                </div>
            </UserModal>
            </div>,
            document.body
            )}
        </>
    );
};

export default DisableMasterAction;
