// Equipment / Instrument name helpers for form data fields.
// Selects may keep the master record's DB id as their value, but the payload
// must always carry the Equipment / Instrument *name*.

const isEmpty = (v) => v === undefined || v === null || v === "";

/** Display name of an equipment / instrument master record. */
export const getEquipmentDisplayName = (item) =>
  item?.equipment_name ||
  item?.instrument_name ||
  item?.field_instrument_name ||
  item?.instrumentName ||
  item?.name ||
  "";

/** Resolve a field value (DB id or already a name) to the equipment / instrument name. */
export const resolveEquipmentName = (value, equipmentMap = {}) => {
  if (isEmpty(value)) return "";
  const item = equipmentMap?.[value] ?? equipmentMap?.[String(value)];
  if (item) return getEquipmentDisplayName(item) || String(value);
  return String(value); // already a name
};
