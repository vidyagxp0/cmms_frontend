// Equipment / instrument dropdown labels: "Name (Code)".
//
// Grids receive `equipmentOptions` as [{ value: <db id>, label: <name> }] and
// `equipmentMap` keyed by the same db id. This adds the equipment / instrument
// code to each label so same-named items can be told apart, and so typing a
// code in the searchable dropdown finds the item.

export const getEquipmentCode = (equipment) =>
  equipment?.equipment_id_no ||
  equipment?.instrument_id_no ||
  equipment?.equipment_id ||
  equipment?.instrument_id ||
  "";

export const withEquipmentCodeLabels = (options = [], equipmentMap = {}) =>
  (Array.isArray(options) ? options : []).map((option) => {
    const code = getEquipmentCode(equipmentMap?.[String(option?.value)]);
    const name = option?.label ?? "";
    if (!code || String(name).includes(`(${code})`)) return option;
    return { ...option, label: name ? `${name} (${code})` : String(code) };
  });
