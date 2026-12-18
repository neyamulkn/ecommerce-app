// Builds the single demo medicine master (state key adm_globalMedicines) from the lists the prototype used to keep
// apart: the demo shop's 16 medicines, the pharmacy "Global Master" picker rows, the doctor's extra catalog and
// Admin's own rows. Ids already used by prescriptions, orders and network stock (1–16, 201–203) are kept; the old
// string ids (G-101, g1 …) get numbers and keep the old one as `code`. Same brand twice → one row.
// Then every shop medicine is linked (`globalId`) to its master row.

import { globalMaster, packTemplates, buildPack } from './slices/pharmacySales';
import { packFor } from '../lib/stockImport';

const key = (b) => String(b || '').toLowerCase().replace(/\s+/g, '');
const pick = (m) => ({
    brand: m.brand, nameBn: m.nameBn, aliases: m.aliases || [], generic: m.generic, genericBn: m.genericBn, drugClass: m.drugClass, strength: m.strength, form: m.form,
    company: m.company, category: m.category, mrp: m.mrp, rx: !!m.rx, controlled: !!m.controlled, dgda: m.dgda !== false, status: 'approved',
});

/** s: state with medicines, doc_catalog, adm_globalMedicines (Admin's rows so far). */
export function buildMaster(s) {
    const out = [];
    const seen = new Set();
    const add = (row) => {
        if (!row.brand || seen.has(key(row.brand))) return;
        seen.add(key(row.brand));
        out.push({ ...row, pack: row.pack?.length ? row.pack : packFor(row.form) }); // every row knows its box / strip / piece chain
    };
    // Already merged once → Admin's list is the master as it is (keeps every admin edit / approval).
    // Otherwise, in this order: demo shop medicines → doctor extras → old pharmacy picker → Admin's rows.
    const prev = s.adm_globalMedicines || [];
    if (s.adm_masterV2) return prev;
    for (const m of s.medicines || []) if (!m.local && !m.submitted && Number(m.id) < 10000) add({ id: m.id, ...pick(m), pack: m.pack });
    for (const m of s.doc_catalog || []) add({ id: m.id, ...pick(m), pack: m.pack });
    for (const g of globalMaster) {
        const tpl = packTemplates.find((t) => t.id === g.tpl);
        add({ id: 1000 + Number(String(g.gid).replace(/\D/g, '')), code: g.gid, ...pick(g), pack: tpl ? buildPack(tpl.levels) : g.pack });
    }
    prev.forEach((g, i) => add({ ...g, id: typeof g.id === 'number' ? g.id : 2001 + i, code: typeof g.id === 'number' ? g.code : g.id, status: g.status || 'approved' }));
    return out;
}

/** Link each shop medicine to its master row (by existing link, old code, or brand). */
export function linkShop(medicines, master) {
    return (medicines || []).map((m) => {
        if (m.globalId != null && master.some((g) => String(g.id) === String(m.globalId))) return m;
        const g = master.find((x) => (m.globalId != null && x.code === m.globalId) || key(x.brand) === key(m.brand));
        return g ? { ...m, globalId: g.id } : m;
    });
}

/** A master row without a pack (added by Admin, or saved before packs existed) gets the usual one for its form. */
export const fillPacks = (master) => (master.some((g) => !g.pack?.length) ? master.map((g) => (g.pack?.length ? g : { ...g, pack: packFor(g.form) })) : master);
