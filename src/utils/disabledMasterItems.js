/**
 * Instruments / equipment that were permanently disabled in their master.
 *
 * Planner detail APIs return them as
 *   disabled_instruments: [{ id, instrument_id_no }]   (calibration planners)
 *   disabled_equipments:  [{ id, equipment_id_no }]    (preventive planners)
 * A grid row whose instrument / equipment is in that list must not get a child.
 */

const clean = (value) => String(value ?? "").trim().toLowerCase();

/** Collects every disabled item of a planner detail response into one list. */
export const getDisabledMasterItems = (data) => {
  if (!data || typeof data !== "object") return [];
  return [
    data.disabled_instruments,
    data.disabled_equipments,
    data.disabled_field_instruments,
  ].flatMap((list) => (Array.isArray(list) ? list : []));
};

/** Builds a fast lookup ({ ids, idNos }) from a list of disabled items. */
export const buildDisabledLookup = (items) => {
  const ids = new Set();
  const idNos = new Set();
  (Array.isArray(items) ? items : []).forEach((item) => {
    if (!item || typeof item !== "object") return;
    if (item.id !== undefined && item.id !== null && item.id !== "") ids.add(String(item.id));
    [item.instrument_id_no, item.equipment_id_no, item.id_no].forEach((no) => {
      const key = clean(no);
      if (key) idNos.add(key);
    });
  });
  return { ids, idNos, size: ids.size + idNos.size };
};

/**
 * True when the row's instrument / equipment is disabled.
 * Matched by ID number (e.g. "SMLJ/WHD/113") and, when the row keeps it, by DB id.
 */
export const isRowMasterDisabled = (
  row,
  lookup,
  { idNoKeys = ["equipmentInstrumentId", "instrumentId"], dbIdKeys = ["equipmentDbId"] } = {}
) => {
  if (!row || !lookup || !lookup.size) return false;
  if (idNoKeys.some((key) => lookup.idNos.has(clean(row[key])) && clean(row[key]))) return true;
  return dbIdKeys.some((key) => {
    const id = row[key];
    return id !== undefined && id !== null && id !== "" && lookup.ids.has(String(id));
  });
};

export const DISABLED_MASTER_CHILD_TITLE =
  "This instrument / equipment is permanently disabled. Child creation is not allowed.";
