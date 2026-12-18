// Stock maths shared by the store and slices (kept here to avoid circular imports).

import { daysUntil } from './format';

/**
 * Weighted Average Cost (chat decision): on every stock-in, cost per base unit becomes
 *   (current qty × current avg cost + incoming qty × incoming cost) / (current qty + incoming qty).
 * Profit everywhere uses med.cost (the running average); batches keep their own cost for traceability.
 * additions: [{ medicineId, qty (base), cost (per base) }] — call with batches BEFORE the new ones are added.
 */
export function applyWac(medicines, batches, additions) {
    const byMed = {};
    for (const a of additions) {
        if (!a.qty) continue;
        const x = (byMed[a.medicineId] ||= { qty: 0, value: 0 });
        x.qty += a.qty;
        x.value += a.qty * a.cost;
    }
    return medicines.map((m) => {
        const add = byMed[m.id];
        if (!add) return m;
        const have = batches.filter((b) => b.medicineId === m.id && b.qty > 0 && daysUntil(b.expiry) >= 0).reduce((s, b) => s + b.qty, 0);
        const cost = Math.round(((have * m.cost + add.value) / (have + add.qty)) * 10000) / 10000;
        return { ...m, cost, costHistory: [...(m.costHistory || []).slice(-9), { at: new Date().toISOString(), from: m.cost, to: cost }] };
    });
}
