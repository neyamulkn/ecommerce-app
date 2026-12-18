// Shared by the counter (MedCard, table, out-of-stock popup), the buy list and auto/ShelfCount — plain module, no UI.

/**
 * Never entered in the app: no batch, no stock movement, no purchase, no sale — so its stock is UNKNOWN (paper-khata
 * shop), not finished. A medicine that sold out keeps its batch rows (qty 0) and is a real "স্টকে নেই".
 */
export function neverEntered(st, medicineId) {
    if (!st.aw_softStart) return false;
    const has = (list) => (list || []).some((x) => x.medicineId === medicineId);
    const inLines = (list) => (list || []).some((p) => (p.lines || []).some((l) => l.medicineId === medicineId));
    return !has(st.batches) && !has(st.movements) && !inLines(st.purchases) && !inLines(st.sales);
}
