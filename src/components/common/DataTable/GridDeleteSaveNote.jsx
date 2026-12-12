import { Info } from "lucide-react";

/**
 * Shown in grid "Delete row" confirmations. Deleting a row only removes it
 * from the screen; it is removed from the record when the user saves the
 * form (Update) or performs an activity (which saves first).
 */
const GridDeleteSaveNote = ({ count = 1 }) => (
    <div className="flex items-start gap-2 rounded-lg border border-[#F1DDB0] bg-[#FFF9EC] px-3 py-2.5">
        <Info size={14} strokeWidth={2} className="mt-[3px] shrink-0 text-[#B7791F]" />
        <p className="text-[12px] leading-5 text-[#7A5414]">
            {count > 1 ? "The selected rows are" : "The row is"} removed from the grid only.
            After deleting, click <span className="font-semibold">Update</span> (or perform an
            activity) to save this change permanently. If you leave without saving,
            {count > 1 ? " the rows" : " the row"} will not be deleted.
        </p>
    </div>
);

export default GridDeleteSaveNote;
