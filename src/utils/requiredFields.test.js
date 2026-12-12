import { describe, it, expect, vi } from "vitest";
import { clearMissingFieldErrors, findMissingFields, reportMissingFields } from "./requiredFields";

const FIELDS = [
    { name: "instrument_name", label: "Instrument Name", message: "Please enter instrument name" },
    { name: "department_id", label: "Department", message: "Please select a department" },
    { name: "category", label: "Category", message: "Please select category" },
];

const fakeForm = (values) => ({
    getFieldValue: (name) => values[name],
    setFields: vi.fn(),
});

describe("required fields before an activity", () => {
    it("treats undefined, null, blank text and empty lists as missing", () => {
        const form = fakeForm({ instrument_name: "   ", department_id: null, category: [] });
        expect(findMissingFields(form, FIELDS).map((f) => f.name)).toEqual(["instrument_name", "department_id", "category"]);
    });

    it("accepts filled text, numeric ids and selections", () => {
        const form = fakeForm({ instrument_name: "Gauge", department_id: 0, category: "Electrical" });
        expect(findMissingFields(form, FIELDS)).toEqual([]);
    });

    it("highlights only the missing fields with their messages", () => {
        const form = fakeForm({ instrument_name: "", department_id: 4, category: "" });
        const missing = findMissingFields(form, FIELDS);
        expect(reportMissingFields(form, missing)).toBe(true);
        expect(form.setFields).toHaveBeenCalledWith([
            { name: "instrument_name", errors: ["Please enter instrument name"] },
            { name: "category", errors: ["Please select category"] },
        ]);
    });

    it("reports nothing when every field is filled", () => {
        const form = fakeForm({});
        expect(reportMissingFields(form, [])).toBe(false);
        expect(form.setFields).not.toHaveBeenCalled();
    });

    it("clears a highlight as soon as that field is edited, and leaves the others", () => {
        const form = fakeForm({ instrument_name: "", category: "" });
        reportMissingFields(form, findMissingFields(form, [FIELDS[0], FIELDS[2]]));
        form.setFields.mockClear();

        clearMissingFieldErrors(form, { instrument_name: "G" });
        expect(form.setFields).toHaveBeenCalledWith([{ name: "instrument_name", errors: [] }]);

        form.setFields.mockClear();
        clearMissingFieldErrors(form, { make: "x" }); // not highlighted: nothing to clear
        expect(form.setFields).not.toHaveBeenCalled();
    });
});
