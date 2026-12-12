/**
 * Mandatory-field check used before a workflow activity is performed.
 *
 * The main Save/Update button saves whatever the user has entered (no
 * mandatory-field validation). Mandatory fields are enforced only when the
 * user forwards the record with an activity.
 *
 * Each field: { name, label, message }.
 */

const isEmpty = (value) => {
    if (value === undefined || value === null) return true;
    if (typeof value === "string") return value.trim() === "";
    if (Array.isArray(value)) return value.length === 0;
    return false;
};

/** Fields from `fields` whose current form value is empty. */
export const findMissingFields = (form, fields) =>
    fields.filter((field) => isEmpty(form.getFieldValue(field.name)));

/**
 * Show the missing fields: one toast listing them, plus the error message
 * under each field. Returns true when something is missing.
 */
export const reportMissingFields = (form, missing) => {
    if (missing.length === 0) return false;
    MISSING_FIELD_NAMES.set(form, new Set(missing.map((field) => field.name)));
    form.setFields(missing.map((field) => ({ name: field.name, errors: [field.message] })));
    return true;
};

// Fields currently highlighted by reportMissingFields, per form instance.
const MISSING_FIELD_NAMES = new WeakMap();

/**
 * Remove the "required" highlight from a field as soon as the user edits it.
 * Call from the Form's onValuesChange with the changed values.
 */
export const clearMissingFieldErrors = (form, changedValues) => {
    const highlighted = MISSING_FIELD_NAMES.get(form);
    if (!highlighted || highlighted.size === 0) return;
    const cleared = Object.keys(changedValues || {}).filter((name) => highlighted.has(name));
    if (cleared.length === 0) return;
    cleared.forEach((name) => highlighted.delete(name));
    form.setFields(cleared.map((name) => ({ name, errors: [] })));
};
