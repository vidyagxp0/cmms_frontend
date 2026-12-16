import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useRecordChecklist } from "./useRecordChecklist";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const MASTER = {
    checklist_name: "PM Checklist",
    include_serial_number: true,
    question_columns: [{ id: 1, column_header: "Question" }],
    data_columns: [
        { id: 10, column_header: "Observation" },
        { id: 11, column_header: "Status" },
    ],
    questions: [
        {
            id: 100,
            values: { 1: "Check belt" },
            data_cells: {
                10: { field_type: "text" },
                11: { field_type: "single_select", options: [{ id: 7, value: "OK" }, { id: 8, value: "Not OK" }] },
            },
        },
    ],
    notes: null,
};

const SAVED = {
    checklist_name: "PM Checklist",
    include_serial_number: true,
    questions: [
        {
            question_id: 100,
            question: "Check belt",
            values: [
                { column_id: 10, column_name: "Observation", value: "old text" },
                { column_id: 11, column_name: "Status", value: "OK" },
            ],
        },
    ],
};

const setup = (initial = {}) => {
    const fetchChecklist = vi.fn().mockResolvedValue({ data: { data: MASTER } });
    const hook = renderHook((props) => useRecordChecklist({ fetchChecklist, ...props }), {
        initialProps: { equipmentId: 5, frequency: "monthly", enabled: false, ...initial },
    });
    return { ...hook, fetchChecklist };
};

const valueOf = (payload, columnId) =>
    payload.questions[0].values.find((v) => v.column_id === columnId)?.value;

describe("useRecordChecklist", () => {
    it("shows saved answers once the checklist tab is opened", async () => {
        const { result, rerender } = setup();
        act(() => result.current.setSavedChecklist(SAVED));
        rerender({ equipmentId: 5, frequency: "monthly", enabled: true });

        await waitFor(() => expect(result.current.checklistData).toBe(MASTER));
        expect(result.current.checklistAnswers).toEqual({ 100: { 10: "old text", 11: 7 } });
    });

    it("parses a saved checklist that arrives as a JSON string", async () => {
        const { result, rerender } = setup();
        act(() => result.current.setSavedChecklist(JSON.stringify(SAVED)));
        rerender({ equipmentId: 5, frequency: "monthly", enabled: true });
        await waitFor(() => expect(result.current.checklistAnswers[100]?.[10]).toBe("old text"));
    });

    it("keeps unsaved answers when the user leaves and re-opens the checklist tab", async () => {
        const { result, rerender, fetchChecklist } = setup();
        act(() => result.current.setSavedChecklist(SAVED));
        rerender({ equipmentId: 5, frequency: "monthly", enabled: true });
        await waitFor(() => expect(result.current.checklistData).toBe(MASTER));

        act(() => result.current.setChecklistAnswers({ 100: { 10: "new text", 11: 8 } }));
        rerender({ equipmentId: 5, frequency: "monthly", enabled: false }); // other tab
        rerender({ equipmentId: 5, frequency: "monthly", enabled: true }); // back

        expect(fetchChecklist).toHaveBeenCalledTimes(1);
        expect(result.current.checklistAnswers).toEqual({ 100: { 10: "new text", 11: 8 } });
    });

    it("builds the save payload from the latest unsaved answers (activity without Update)", async () => {
        const { result, rerender } = setup();
        act(() => result.current.setSavedChecklist(SAVED));
        rerender({ equipmentId: 5, frequency: "monthly", enabled: true });
        await waitFor(() => expect(result.current.checklistData).toBe(MASTER));

        // A save handler created before the edit (stale closure) must still see it.
        const staleBuild = result.current.buildPayload;
        act(() => result.current.setChecklistAnswers({ 100: { 10: "new text", 11: 8 } }));

        const payload = staleBuild();
        expect(valueOf(payload, 10)).toBe("new text");
        expect(valueOf(payload, 11)).toBe("Not OK");
    });

    it("uses answers passed by a checklist e-sign over state", async () => {
        const { result, rerender } = setup();
        rerender({ equipmentId: 5, frequency: "monthly", enabled: true });
        await waitFor(() => expect(result.current.checklistData).toBe(MASTER));

        const signed = { checked: true, signed_by: "A", signed_at: "01-Jan-2026 10:00" };
        const payload = result.current.buildPayload({ 100: { 10: signed } });
        expect(valueOf(payload, 10)).toEqual(signed);
    });

    it("never sends an empty checklist over a saved one when the tab was never opened", () => {
        const { result } = setup();
        act(() => result.current.setSavedChecklist(SAVED));
        expect(result.current.buildPayload()).toBe(SAVED);
    });

    it("sends nothing when there is no checklist loaded and nothing saved", () => {
        const { result } = setup();
        expect(result.current.buildPayload()).toBeUndefined();
    });

    it("replaces answers with the server copy after a save", async () => {
        const { result, rerender } = setup();
        rerender({ equipmentId: 5, frequency: "monthly", enabled: true });
        await waitFor(() => expect(result.current.checklistData).toBe(MASTER));

        act(() => result.current.setChecklistAnswers({ 100: { 10: "typed" } }));
        act(() => result.current.setSavedChecklist(SAVED)); // detail re-fetched after save
        expect(result.current.checklistAnswers).toEqual({ 100: { 10: "old text", 11: 7 } });
    });

    it("does not fetch without equipment or frequency", () => {
        const { fetchChecklist } = setup({ equipmentId: "", enabled: true });
        expect(fetchChecklist).not.toHaveBeenCalled();
    });
});
