// Partial dispensing — a prescription is not "done" until every item is given, at one pharmacy or several.
// rx.dispense = { [medicineId]: baseQtyGiven }   (a substitute counts for the item it replaced: line.subFor)
// rx.dispenseLog = [{ at, by, saleId, lines: [{ medicineId, subId?, base }] }]
// Status stays 'issued' while something is left (so every existing "open Rx" filter keeps working);
// it becomes 'dispensed' only when all items are fully given. rx.partial = true marks "কিছু বাকি".
// Real build: prescription_items.dispensed_base_qty + prescription_dispenses table, same rules server-side.

const baseOf = (med, unit) => med?.pack?.find((p) => p.unit === unit)?.base ?? 1;

/** Each item with total / given / left in base units, and "left" expressed in the prescribed unit when it divides. */
export function rxRemaining(rx, medicines) {
    return (rx?.items || []).map((it) => {
        const med = medicines.find((m) => m.id === it.medicineId);
        const per = baseOf(med, it.unit);
        const totalBase = (it.qty || 0) * per;
        const doneBase = Math.min(totalBase, rx.dispense?.[it.medicineId] || 0);
        const leftBase = totalBase - doneBase;
        const exact = leftBase % per === 0;
        return { ...it, med, totalBase, doneBase, leftBase, leftQty: exact ? leftBase / per : leftBase, leftUnit: exact ? it.unit : med?.pack?.[med.pack.length - 1]?.unit || it.unit };
    });
}

export const rxLeftItems = (rx, medicines) => rxRemaining(rx, medicines).filter((x) => x.leftBase > 0);

/** Apply a sale to the prescription: returns the updated rx. lines: [{ medicineId, baseQty, subFor? }]. */
export function applyDispense(rx, lines, medicines, { saleId, by, pharmacyId }) {
    const dispense = { ...(rx.dispense || {}) };
    const logLines = [];
    for (const it of rx.items || []) {
        const med = medicines.find((m) => m.id === it.medicineId);
        const totalBase = (it.qty || 0) * baseOf(med, it.unit);
        let left = totalBase - (dispense[it.medicineId] || 0);
        for (const l of lines) {
            if (left <= 0) break;
            if (l.medicineId !== it.medicineId && l.subFor !== it.medicineId) continue;
            const give = Math.min(left, l.baseQty);
            if (give <= 0) continue;
            dispense[it.medicineId] = (dispense[it.medicineId] || 0) + give;
            left -= give;
            logLines.push({ medicineId: it.medicineId, ...(l.medicineId !== it.medicineId ? { subId: l.medicineId } : {}), base: give });
        }
    }
    const next = { ...rx, dispense, dispenseLog: [...(rx.dispenseLog || []), { at: new Date().toISOString(), by, pharmacyId, saleId, lines: logLines }] };
    const allDone = rxRemaining(next, medicines).every((x) => x.leftBase <= 0);
    return allDone
        ? { ...next, status: 'dispensed', partial: false, dispensedBy: by, dispensedAt: new Date().toISOString() }
        : { ...next, partial: logLines.length > 0 || rx.partial, lastDispensedBy: by, lastDispensedAt: new Date().toISOString() };
}
