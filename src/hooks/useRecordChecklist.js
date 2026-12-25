import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "../components/common/Toast/toast";

/**
 * Checklist state for a record panel (Preventive Maintenance, Addendum
 * Preventive Child, Unplanned Preventive Maintenance).
 *
 * Guarantees:
 *  - The master checklist is fetched ONCE per equipment + frequency (when the
 *    Checklist tab is first opened), not again on every tab switch. A refetch
 *    used to re-apply the last saved answers and silently replace answers the
 *    user had entered but not saved yet.
 *  - Saved answers from the server are applied when the record is loaded or
 *    re-loaded after a save. Re-showing the checklist never overwrites unsaved
 *    edits.
 *  - buildPayload() always uses the LATEST answers (kept in a ref), so a save
 *    started from an activity e-sign or a checklist e-sign sends exactly what
 *    is on screen, even if that handler was created on an earlier render.
 *  - If the checklist structure has not been loaded (tab never opened), the
 *    saved checklist is sent back unchanged; if there is none, nothing is sent,
 *    so a save can never wipe a stored checklist with an empty one.
 */

export const SELECTION_TYPES = [
    "single_select",
    "multi_select",
    "single_select_checkbox",
    "multi_select_checkbox",
];

const getCell = (question, columnId) =>
    question?.data_cells?.[columnId] ?? question?.data_cells?.[String(columnId)] ?? null;

/** Saved answers (labels) → ChecklistInput answer shape (option ids). */
export const hydrateChecklistAnswers = (savedChecklist, masterChecklist) => {
    if (!savedChecklist?.questions?.length) return {};

    const findQuestion = (questionId) =>
        masterChecklist?.questions?.find(
            (mq) => mq.id === questionId || String(mq.id) === String(questionId)
        );

    const labelToId = (cell, labelOrLabels) => {
        const options = cell?.options || [];
        const toId = (label) => options.find((o) => o.value === label)?.id ?? label;
        return Array.isArray(labelOrLabels) ? labelOrLabels.map(toId) : toId(labelOrLabels);
    };

    const out = {};
    savedChecklist.questions.forEach((savedQ) => {
        const qId = savedQ.question_id;
        out[qId] = {};
        (savedQ.values || []).forEach(({ column_id, value }) => {
            const cell = getCell(findQuestion(qId), column_id);
            out[qId][column_id] = SELECTION_TYPES.includes(cell?.field_type)
                ? labelToId(cell, value)
                : value;
        });
    });
    return out;
};

/** Master checklist + answers → payload stored by the backend. */
export const buildChecklistPayload = (structure, answers) => {
    if (!structure) {
        return {
            checklist_name: "",
            include_serial_number: false,
            questions: [],
            notes: { heading: "", include_serial_number: true, items: [] },
        };
    }

    const {
        checklist_name = "",
        include_serial_number = false,
        question_columns = [],
        data_columns = [],
        questions = [],
        notes = null,
    } = structure;

    const getColumnName = (columnId) =>
        data_columns.find((c) => c.id === columnId || String(c.id) === String(columnId))
            ?.column_header || "";

    const idToLabel = (question, columnId, rawValue) => {
        const options = getCell(question, columnId)?.options || [];
        const toLabel = (id) => options.find((o) => o.id === id)?.value ?? id;
        return Array.isArray(rawValue) ? rawValue.map(toLabel) : toLabel(rawValue);
    };

    return {
        checklist_name,
        include_serial_number,
        questions: questions.map((question) => {
            const questionObj = {};
            question_columns.forEach((col) => {
                const v = question.values?.[col.id] ?? question.values?.[String(col.id)];
                if (v !== undefined && v !== null && v !== "") questionObj[col.id] = v;
            });

            const values = Object.entries(answers?.[question.id] || {})
                .filter(([, v]) => {
                    if (v === undefined || v === null || v === "") return false;
                    if (Array.isArray(v) && v.length === 0) return false;
                    return true;
                })
                .map(([columnId, rawValue]) => ({
                    column_id: Number(columnId),
                    column_name: getColumnName(columnId),
                    value: SELECTION_TYPES.includes(getCell(question, columnId)?.field_type)
                        ? idToLabel(question, columnId, rawValue)
                        : rawValue,
                }));

            return { question_id: question.id, question: questionObj, values };
        }),
        notes: {
            heading: notes?.heading?.trim() || "",
            include_serial_number: notes?.include_serial_number !== false,
            items: (notes?.items || [])
                .filter((it) => (it?.value || "").trim())
                .map((it, idx) => ({ id: idx + 1, value: it.value.trim() })),
        },
    };
};

/** checklist_records[0].checklist_data may arrive as an object or a JSON string. */
export const parseSavedChecklist = (raw) => {
    if (!raw) return null;
    if (typeof raw !== "string") return raw;
    try {
        return JSON.parse(raw);
    } catch (error) {
        console.error("Failed to parse saved checklist", error);
        return null;
    }
};

export const useRecordChecklist = ({ equipmentId, frequency, enabled, fetchChecklist }) => {
    const [checklistData, setChecklistDataState] = useState(null);
    const [checklistAnswers, setChecklistAnswersState] = useState({});
    const [checklistLoading, setChecklistLoading] = useState(false);

    // Latest values for save handlers created on earlier renders.
    const dataRef = useRef(null);
    const answersRef = useRef({});
    const savedRef = useRef(null);
    // True while the answers on screen contain edits that are not saved yet.
    const editedRef = useRef(false);
    // equipment|frequency the loaded (or loading) checklist belongs to.
    const loadedKeyRef = useRef(null);

    const applyAnswers = useCallback((answers) => {
        answersRef.current = answers;
        setChecklistAnswersState(answers);
    }, []);

    /** User edit from ChecklistInput. */
    const setChecklistAnswers = useCallback((answers) => {
        editedRef.current = true;
        applyAnswers(answers || {});
    }, [applyAnswers]);

    /**
     * Saved checklist from the record detail (initial load and after every
     * save). It is what the server now holds, so it replaces the answers.
     */
    const setSavedChecklist = useCallback((raw) => {
        const saved = parseSavedChecklist(raw);
        savedRef.current = saved;
        editedRef.current = false;
        if (dataRef.current) applyAnswers(hydrateChecklistAnswers(saved, dataRef.current));
    }, [applyAnswers]);

    const key = equipmentId && frequency ? `${equipmentId}|${frequency}` : null;

    // A different equipment / frequency: the loaded structure no longer applies.
    useEffect(() => {
        if (loadedKeyRef.current === null || loadedKeyRef.current === key) return;
        loadedKeyRef.current = null;
        dataRef.current = null;
        setChecklistDataState(null);
    }, [key]);

    // Fetch the master checklist the first time it is needed for this key.
    useEffect(() => {
        if (!enabled || !key || loadedKeyRef.current === key) return undefined;
        loadedKeyRef.current = key;
        let cancelled = false;

        (async () => {
            try {
                setChecklistLoading(true);
                const response = await fetchChecklist(equipmentId, frequency);
                if (cancelled) return;
                const data = response?.data?.data || null;
                dataRef.current = data;
                setChecklistDataState(data);
                // Keep anything the user already entered; otherwise show saved answers.
                if (data && !editedRef.current) {
                    applyAnswers(hydrateChecklistAnswers(savedRef.current, data));
                }
            } catch (error) {
                if (cancelled) return;
                loadedKeyRef.current = null; // allow a retry on the next open
                console.error("Failed to fetch equipment checklist:", error);
                toast.error(error?.response?.data?.message || "Failed to load checklist.");
            } finally {
                if (!cancelled) setChecklistLoading(false);
            }
        })();

        return () => {
            cancelled = true;
            // Unmounted / key changed before the answer arrived: fetch again next time.
            if (loadedKeyRef.current === key && !dataRef.current) loadedKeyRef.current = null;
        };
    }, [enabled, key, equipmentId, frequency, fetchChecklist, applyAnswers]);

    /**
     * checklistData for the record update payload, or undefined to leave the
     * stored checklist untouched. `overrideAnswers`: answers that are newer
     * than state (a checklist e-sign that has just been applied).
     */
    const buildPayload = useCallback((overrideAnswers) => {
        if (dataRef.current) {
            return buildChecklistPayload(dataRef.current, overrideAnswers ?? answersRef.current);
        }
        return savedRef.current || undefined;
    }, []);

    return {
        checklistData,
        checklistAnswers,
        checklistLoading,
        setChecklistAnswers,
        setSavedChecklist,
        buildPayload,
    };
};
