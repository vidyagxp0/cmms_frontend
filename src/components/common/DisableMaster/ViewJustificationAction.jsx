import { useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, FileText, MessageSquareText } from "lucide-react";
import { toast } from "../Toast/toast";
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
                       


<div className="space-y34">

    {/* Comments Section */}
    <div className="rounded-xl border border-[#DCE8E0] bg-white p-2.5 shadow-[0_2px_8px_rgba(40,70,55,0.04)]">
        <div className="mb-3 flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EAF2ED]">
                <MessageSquareText size={16} className="text-[#56766D]" />
            </div>
            <p className="m-0 text-[13px] font-semibold text-[#263B35]">
                Comments
            </p>
        </div>

        <div className="max-h-40 min-h-[65px] overflow-y-auto whitespace-pre-wrap break-words rounded-lg border-l-[3px] border-[#78998A] bg-[#F5F8F6] px-3 py-2 text-[12px] leading-5 text-[#405049]">
            {remark || (
                <span className="text-[#9AA6A1]">No comments given.</span>
            )}
        </div>
    </div>

    {/* Attachments Section */}
    <div className="rounded-xl border border-[#DCE8E0] bg-white p-2.5 shadow-[0_2px_8px_rgba(40,70,55,0.04)]">
        <div className="mb-3 flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EAF2ED]">
                <FileText size={16} className="text-[#56766D]" />
            </div>

            <p className="m-0 text-[13px] font-semibold text-[#263B35]">
                Attachments
            </p>

            {attachments.length > 0 && (
                <span className="ml-auto rounded-full bg-[#EAF2ED] px-2.5 py-1 text-[10px] font-semibold text-[#56766D]">
                    {attachments.length} Files
                </span>
            )}
        </div>

        {attachments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#D7E2DA] bg-[#F8FAF8] px-3 py-4 text-center text-[12px] text-[#89958F]">
                No attachments.
            </div>
        ) : (
            <ul className="space-y-2">
                {attachments.map((file, index) => {
                    const name =
                        file?.name ||
                        file?.file_name ||
                        `Attachment ${index + 1}`;

                    return (
                        <li key={file?.file_name || file?.path || index}>
                            <button
                                type="button"
                                onClick={() => openAttachment(file)}
                                title="Open attachment in a new tab"
                                className="group flex w-full items-center gap-3 rounded-lg border border-[#E3EBE5] bg-[#FAFCFA] px-2.5 py-2 text-left transition-all duration-200 hover:border-[#AFC8B8] hover:bg-[#F0F6F2] hover:shadow-sm"
                            >
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF2ED]">
                                    <FileText size={17} className="text-[#56766D]" />
                                </div>

                                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[#34443D]">
                                    {name}
                                </span>

                                <ExternalLink
                                    size={15}
                                    className="shrink-0 text-[#9AA6A1] transition group-hover:text-[#56766D]"
                                />
                            </button>
                        </li>
                    );
                })}
            </ul>
        )}
    </div>

    {/* Footer */}
    <div className="flex justify-end border-t border-[#E5ECE7] pt-3">
        <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex items-center justify-center rounded-lg bg-[#56766D] px-6 py-2 text-[12px] font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#456459] hover:shadow-md"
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
