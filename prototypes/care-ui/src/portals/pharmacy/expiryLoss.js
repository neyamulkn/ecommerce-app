// Expiry & damage loss — the whole story in one place: of the medicine that went bad in a period
// (expired, broken, returned before expiry), how much the company paid back, how much is still waiting,
// how much is still in the shop (not sent yet) and how much was really lost.
// Cohort rule: an item belongs to the period it went bad in (challan / claim / quarantine / destruction date);
// its CURRENT outcome decides the bucket. Same money as P&L "নষ্ট / মেয়াদ শেষ" (F_engine allLosses), just grouped.
// Real build: a `loss_summary` query over return_challans + quarantine + destruction, grouped the same way.

import { taka } from '../../lib/format';

const day0 = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
};
export const LOSS_RANGES = [
    { value: 'month', bn: 'এই মাস', en: 'This month' },
    { value: '3m', bn: '৩ মাস', en: '3 months' },
    { value: 'year', bn: 'এই বছর', en: 'This year' },
];
export function lossRange(key) {
    const now = new Date();
    const to = new Date(day0(now).getTime() + 864e5);
    if (key === '3m') return { from: new Date(now.getFullYear(), now.getMonth() - 2, 1), to };
    if (key === 'year') return { from: new Date(now.getFullYear(), 0, 1), to };
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to };
}

/** What went bad, item by item (same cohort as lossSummary) — for the "নষ্ট ওষুধের লিস্ট". */
export const KIND_BN = { expired: 'মেয়াদ শেষ', damaged: 'ভাঙা / নষ্ট', early: 'মেয়াদের আগে ফেরত' };
export const OUTCOME = {
    onHand: { bn: 'দোকানে — ফেরত দিন', tone: 'amber' },
    waiting: { bn: 'কোম্পানির উত্তরের অপেক্ষায়', tone: 'blue' },
    recovered: { bn: 'টাকা ফেরত পেয়েছেন', tone: 'green' },
    lost: { bn: 'লোকসান', tone: 'red' },
};
const lineKind = (k, expiry, at) => (k === 'breakage' || k === 'damaged' ? 'damaged' : k === 'near_expiry' ? 'early' : k === 'expired' ? 'expired' : expiry && new Date(expiry) < new Date(at) ? 'expired' : 'early');

/** [{ id, at, med, batch, expiry, qty, value, kind, outcome, note, tab }] newest first. */
export function lossItems(st, range) {
    const inR = (iso) => iso && new Date(iso) >= range.from && new Date(iso) < range.to;
    const med = (id) => (st.medicines || []).find((m) => m.id === id);
    const supName = (id) => (st.suppliers || []).find((s) => s.id === id)?.name || '';
    const out = [];
    for (const c of st.stk_challans || []) {
        if (!inR(c.at)) continue;
        const outcome = c.status === 'credited' ? (c.credit >= c.total ? 'recovered' : 'recovered') : c.status === 'rejected' ? 'lost' : 'waiting';
        for (const [i, l] of (c.lines || []).entries())
            out.push({ id: `${c.id}-${i}`, at: c.at, med: med(l.medicineId), batch: l.batch, expiry: l.expiry, qty: l.baseQty, value: l.value || 0, kind: lineKind(l.kind, l.expiry, c.at), outcome, note: `${c.id} → ${supName(c.supplierId)}${c.status === 'credited' && c.credit < c.total ? ` · কম দিয়েছে ${taka(Math.round(c.total - c.credit))}` : ''}`, tab: outcome === 'waiting' ? 'challan' : 'done' });
    }
    for (const c of st.stk_claims || []) {
        if (!inR(c.at)) continue;
        const outcome = c.status === 'accepted' ? 'recovered' : c.status === 'rejected' ? 'lost' : 'waiting';
        out.push({ id: c.id, at: c.at, med: med(c.medicineId), batch: c.batch, expiry: c.expiry, qty: c.baseQty, value: c.value || 0, kind: lineKind(null, c.expiry, c.at), outcome, note: `${c.id} → ${supName(c.supplierId)}`, tab: outcome === 'waiting' ? 'challan' : 'done' });
    }
    const destroyedRefs = new Set((st.stk_destruction || []).map((d) => d.ref).filter(Boolean));
    for (const q of st.sales_quarantine || []) {
        if (!inR(q.at) || q.status === 'supplier' || (q.status === 'disposed' && destroyedRefs.has(q.id))) continue;
        if (q.status !== 'held' && q.status !== 'disposed') continue;
        out.push({ id: q.id, at: q.at, med: med(q.medicineId), batch: q.batch, expiry: q.expiry, qty: q.baseQty, value: q.baseQty * (q.cost ?? med(q.medicineId)?.cost ?? 0), kind: /expir/i.test(q.reason) ? 'expired' : 'damaged', outcome: q.status === 'held' ? 'onHand' : 'lost', note: q.status === 'held' ? 'বিক্রি বন্ধ রাখা' : 'ফেলে দেওয়া', tab: 'eligible' });
    }
    for (const d of st.stk_destruction || []) {
        if (!inR(d.at)) continue;
        out.push({ id: d.id, at: d.at, med: med(d.medicineId), batch: d.batch, expiry: d.expiry, qty: d.baseQty, value: d.value || 0, kind: d.expiry && new Date(d.expiry) < new Date(d.at) ? 'expired' : 'damaged', outcome: 'lost', note: `ধ্বংস — ${d.method || ''}${d.witness ? ` · সাক্ষী ${d.witness}` : ''}`, tab: 'done' });
    }
    return out.filter((x) => x.med).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * { total, recovered, waiting, onHand, lost, lostBy: {rejected, partial, destroyed, thrown}, recoveryPct,
 *   suppliers: [{ id, name, sent, credit, rejected, decided, pct }], repeat: [{ med, times, value }] }
 */
export function lossSummary(st, range) {
    const inR = (iso) => iso && new Date(iso) >= range.from && new Date(iso) < range.to;
    const med = (id) => (st.medicines || []).find((m) => m.id === id);
    const out = { total: 0, recovered: 0, waiting: 0, onHand: 0, lost: 0, lostBy: { rejected: 0, partial: 0, destroyed: 0, thrown: 0 } };
    const sup = {};
    const meds = {};
    const touch = (id, v) => {
        if (!id) return;
        (meds[id] ||= { times: 0, value: 0 }).times++;
        meds[id].value += v;
    };
    const supRow = (id) => (sup[id] ||= { id, sent: 0, credit: 0, rejected: 0, decided: 0, decidedValue: 0 });

    // return challans (the one flow) — value = what was sent
    for (const c of st.stk_challans || []) {
        if (!inR(c.at)) continue;
        const v = c.total || 0;
        out.total += v;
        const s = supRow(c.supplierId);
        s.sent += v;
        for (const l of c.lines || []) touch(l.medicineId, l.value || 0);
        if (c.status === 'credited') {
            const cr = Math.min(v, c.credit || 0);
            out.recovered += cr;
            out.lost += v - cr;
            out.lostBy.partial += v - cr;
            s.credit += cr;
            s.decided++;
            s.decidedValue += v;
        } else if (c.status === 'rejected') {
            out.lost += v;
            out.lostBy.rejected += v;
            s.rejected++;
            s.decided++;
            s.decidedValue += v;
        } else out.waiting += v;
    }
    // older one-batch claims
    for (const c of st.stk_claims || []) {
        if (!inR(c.at)) continue;
        const v = c.value || 0;
        out.total += v;
        const s = supRow(c.supplierId);
        s.sent += v;
        touch(c.medicineId, v);
        if (c.status === 'accepted') {
            const cr = Math.min(v, c.credit || 0);
            out.recovered += cr;
            out.lost += v - cr;
            out.lostBy.partial += v - cr;
            s.credit += cr;
            s.decided++;
            s.decidedValue += v;
        } else if (c.status === 'rejected') {
            out.lost += v;
            out.lostBy.rejected += v;
            s.rejected++;
            s.decided++;
            s.decidedValue += v;
        } else out.waiting += v;
    }
    // not-sellable stock still in the shop, or thrown away (sent ones are counted in their challan)
    const destroyedRefs = new Set((st.stk_destruction || []).map((d) => d.ref).filter(Boolean));
    for (const q of st.sales_quarantine || []) {
        if (!inR(q.at) || q.status === 'supplier') continue;
        const v = q.baseQty * (q.cost ?? med(q.medicineId)?.cost ?? 0);
        if (q.status === 'held') {
            out.total += v;
            out.onHand += v;
            touch(q.medicineId, v);
        } else if (q.status === 'disposed' && !destroyedRefs.has(q.id)) {
            out.total += v;
            out.lost += v;
            out.lostBy.thrown += v;
            touch(q.medicineId, v);
        }
    }
    // written off at a stock count as Expired / Damage — the same money P&L counts (F_engine.allLosses)
    for (const a of st.stk_adjustments || []) {
        if (!inR(a.at) || !['Expired', 'Damage'].includes(a.reason) || !a.baseQty) continue;
        const v = Math.abs(a.baseQty) * (med(a.medicineId)?.cost || 0);
        out.total += v;
        out.lost += v;
        out.lostBy.thrown += v;
        touch(a.medicineId, v);
    }
    // destroyed with the destruction register (witness / DGDA)
    for (const d of st.stk_destruction || []) {
        if (!inR(d.at)) continue;
        const v = d.value || 0;
        out.total += v;
        out.lost += v;
        out.lostBy.destroyed += v;
        touch(d.medicineId, v);
    }
    const decided = out.recovered + out.lost;
    out.recoveryPct = decided ? (out.recovered / decided) * 100 : 0;
    out.suppliers = Object.values(sup)
        .map((s) => ({ ...s, name: (st.suppliers || []).find((x) => x.id === s.id)?.name || '—', pct: s.decidedValue ? (s.credit / s.decidedValue) * 100 : null }))
        .sort((a, b) => b.sent - a.sent);
    out.repeat = Object.entries(meds)
        .map(([id, v]) => ({ med: med(Number(id)), ...v }))
        .filter((x) => x.med && x.times >= 2)
        .sort((a, b) => b.times - a.times || b.value - a.value)
        .slice(0, 5);
    return out;
}
