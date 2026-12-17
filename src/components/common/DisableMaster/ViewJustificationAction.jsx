import { useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, FileText, MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import UserModal from "../UserModal/UserModal";
import { getStatusAttachmentUrl, isMasterDisabled, parseStatusAttachments } from "./masterStatus";

/**
 * "View Justification" button for a disabled master record. Opens a read-only
 * modal with the disable comments (`status_remark`) and attachments
 * (`status_attachment`). Shows "-" for records that are not disabled.
 */
const ViewJustificationAction = ({ record, label = "View Justification" }) => {
    const [open, setOpen] = useState(false);

    if (!isMasterDisabled(record)) {
        return <span className="text-[11px] text-[#9AA6A1]">-</span>;
    }

    const remark = record?.status_remark?.trim() || "";
    const attachments = parseStatusAttachments(record?.status_attachment);
    const recordName =
        record?.equipment_name || record?.instrument_name || record?.instrument_id_no || record?.equipment_id_no || "";

    const openAttachment = (file) => {
        const url = getStatusAttachmentUrl(file);
        if (!url) {
            toast.error("Attachment URL is not available.");
            return;
        }
        window.open(url, "_blank", "noopener,noreferrer");
    };

    return (
        <>
            <button
                type="button"
                onClick={(event) => {
                    event.stopPropagation();
                    setOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[9px] border border-[#C9D9D3] bg-[#EEF4F1] px-3 py-1.5 text-[10.5px] font-bold text-[#56766D] shadow-[0_1px_4px_rgba(86,118,109,0.045)] transition-all duration-200 hover:border-[#AFC5BC] hover:bg-[#E2ECE8] hover:text-[#48685F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-muted)] focus-visible:ring-offset-1"
                title={label}
            >
                <MessageSquareText size={14} strokeWidth={1.9} />
                <span>{label}</span>
            </button>

            {open && createPortal(
                // Portal: the button lives inside a table cell; keep clicks off the row.
                <div onClick={(event) => event.stopPropagation()}>
                    <UserModal
                        isOpen={open}
                        onClose={() => setOpen(false)}
                        title="Disable Justification"
                        description={recordName ? `Why "${recordName}" was disabled.` : "Why this record was disabled."}
                        width="max-w-[520px]"
                    >
                        <div className="space-y-4">
                            <div>
                                <p className="mb-1.5 text-[12px] font-semibold text-[#263B35]">Comments</p>
                                <div className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-[#E3E8E5] bg-[#F7F9F8] px-3 py-2.5 text-[12.5px] leading-6 text-[#405049]">
                                    {remark || <span className="text-[#9AA6A1]">No comments given.</span>}
                                </div>
                            </div>

                            <div>
                                <p className="mb-1.5 text-[12px] font-semibold text-[#263B35]">
                                    Attachments{attachments.length > 0 ? ` (${attachments.length})` : ""}
                                </p>
                                {attachments.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-[#D5DEDA] px-3 py-2.5 text-[12px] text-[#9AA6A1]">
                                        No attachments.
                                    </p>
                                ) : (
                                    <ul className="space-y-1.5">
                                        {attachments.map((file, index) => {
                                            const name = file?.name || file?.file_name || `Attachment ${index + 1}`;
                                            return (
                                                <li key={file?.file_name || file?.path || index}>
                                                    <button
                                                        type="button"
                                                        onClick={() => openAttachment(file)}
                                                        title="Open attachment in a new tab"
                                                        className="group flex w-full items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-primary/40 hover:bg-slate-50"
                                                    >
                                                        <FileText size={16} className="shrink-0 text-primary" />
                                                        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[#263B35] group-hover:text-primary group-hover:underline">
                                                            {name}
                                                        </span>
                                                        {file?.size > 0 && (
                                                            <span className="shrink-0 text-[11px] text-slate-400">
                                                                {(file.size / 1024).toFixed(1)} KB
                                                            </span>
                                                        )}
                                                        <ExternalLink size={13} className="shrink-0 text-slate-400 group-hover:text-primary" />
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>

                            <div className="flex justify-end border-t border-[#E8ECEA] pt-4">
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className="h-9 rounded-lg border border-[#D5DEDA] bg-white px-4 text-[12px] font-semibold text-[#596760] transition-all duration-200 hover:bg-[#F6F8F7] hover:text-[#263B35]"
                                >
                                    Close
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

export default ViewJustificationAction;
