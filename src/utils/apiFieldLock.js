/**
 * Grid "API field lock" helpers.
 *
 * Grid columns that are filled from the API (on load, or when an instrument /
 * equipment is picked in the row's dropdown) are read-only. But when the API
 * has no value for such a column, the user must be able to fill it in.
 *
 * To decide that we take a snapshot, at the moment the API fills the row, of
 * which fields actually got a value (`_apiFilledFields`). Only those fields
 * stay locked; the blank ones are editable. The snapshot is taken once, so the
 * cell does not lock itself again as soon as the user types into it.
 *
 * Stage gating is unchanged: when the record moves to the next stage the grid
 * is rendered with `disabled`, which locks every cell.
 *
 * `_apiFilledFields` is client-only and must never be sent to the backend;
 * payload builders skip it via `isClientOnlyRowKey`.
 */

export const API_FILLED_FIELDS_KEY = "_apiFilledFields";

export const isBlankValue = (value) => {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
};

/** Keys (of `keys`, or of the whole row) that hold a non-blank value. */
export const getFilledFields = (row = {}, keys = Object.keys(row || {})) =>
  keys.filter(
    (key) => key !== API_FILLED_FIELDS_KEY && !isBlankValue(row?.[key])
  );

/** Returns a copy of `row` carrying the snapshot of its API-filled fields. */
export const withApiFilledFields = (row = {}, keys) => ({
  ...row,
  [API_FILLED_FIELDS_KEY]: getFilledFields(row, keys),
});

/** Returns a copy of `row` without the snapshot (row no longer API-filled). */
export const withoutApiFilledFields = (row = {}) => {
  const next = { ...row };
  delete next[API_FILLED_FIELDS_KEY];
  return next;
};

/**
 * Whether an API-populated column is locked for this row.
 * - Row has a snapshot: locked only if the API supplied a value for `key`.
 * - Row has no snapshot (older data / not API-filled yet): locked, as before.
 */
export const isApiFieldLocked = (row, key) => {
  const filled = row?.[API_FILLED_FIELDS_KEY];
  if (!Array.isArray(filled)) return true;
  return filled.includes(key);
};

/** Row keys that exist only in the UI and must not be saved. */
export const isClientOnlyRowKey = (key) =>
  key === API_FILLED_FIELDS_KEY || key === "isFromApi";
