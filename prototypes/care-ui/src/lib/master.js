// ONE medicine master for the whole platform (Admin → Medicine Master owns it; ~35k rows in the real build).
// Pharmacy catalog, purchase, opening stock, doctor Rx, patient search and "which shop has it" all read the same rows,
// so a medicine is the same id everywhere. A pharmacy's own row links to it with `globalId`; a medicine the shop
// wrote itself has no link until Admin approves / merges it (then it gets one), or stays the shop's own ("private").
// Real build: medicine_master + pharmacy_medicines.master_medicine_id (docs/pharmacy/medicines-catalog.md).

import { packFor } from './stockImport';

export const masterOf = (st) => st?.adm_globalMedicines || [];
export const masterById = (st, id) => masterOf(st).find((g) => String(g.id) === String(id));
/** The box / strip / piece chain the master knows (falls back to the usual 10×10 by form). */
export const packOfMaster = (g) => (g?.pack?.length ? g.pack : packFor(g?.form));

/** A doctor's / supplier's own medicines not (yet) linked to the master — only the owner searches them. */
export const customsOf = (st, kind, ownerId) => (st?.adm_customMeds || []).filter((c) => c.owner?.kind === kind && String(c.owner.id) === String(ownerId) && c.globalId == null);

/** Is this master row already in the shop's catalog (linked, or same brand)? */
export const inShop = (medicines, g) => (medicines || []).some((m) => (m.globalId != null && String(m.globalId) === String(g.id)) || m.brand.toLowerCase() === g.brand.toLowerCase());

/** The shop's own row for a master medicine (null when the shop does not keep it). */
export const shopMedOf = (st, masterId) => (st?.medicines || []).find((m) => String(m.globalId) === String(masterId)) || null;

/**
 * Id for a NEW shop medicine. Prototype shortcut so every portal can look a medicine up by one id: a row taken from the
 * master keeps the master's numeric id when the shop has no row with it; a shop's own medicine gets 10000+.
 * (Real build: separate tables, joined by master_medicine_id — no shortcut needed.)
 */
export function shopMedId(medicines, globalId, taken = []) {
    const used = new Set([...(medicines || []).map((m) => Number(m.id)), ...taken]);
    const g = Number(globalId);
    if (globalId != null && Number.isInteger(g) && g > 0 && !used.has(g)) return g;
    return Math.max(9999, ...used) + 1;
}
