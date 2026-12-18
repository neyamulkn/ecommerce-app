import { localDay } from '../../../lib/format';
import { meter } from '../../../lib/usage';
// AI supplier-invoice scan — the ONLY place that "reads" an invoice photo.
// Making it real = replace scanInvoice() with one API call; the screen (InvoiceScanSheet) stays as it is.
//
// Future API:  POST /api/v1/pharmacy/purchases/scan   (multipart: image, supplier_id?)   add-on: ai_scan
// Response (same shape this function resolves with):
// {
//   scanId, supplierName, supplierId|null, invoiceNo, date: 'YYYY-MM-DD', invoiceTotal,
//   lines: [{
//     id, raw,                       // text exactly as printed on the invoice (shown to the user)
//     medicineId|null, conf: 0-100,  // catalog match only — AI never invents a medicine
//     candidates: [{ medicineId, p }],
//     unit, qty, free, rate, amount, // rate per `unit`; amount as printed
//     batch|'' , expiry: 'YYYY-MM-DD'|'' // '' = could not read → the user types it
//   }]
// }
// Backend: OCR (vision model) → line parser → catalog matcher (brand+strength+company, aliases, last purchases of
// this supplier) → confidence. Store the photo (private S3) + raw JSON with the purchase for audit. Queue `ocr`.
// Confidence bands (same as Rx scan): ≥95 green (ready) · 75–94 amber (one tap to confirm) · <75 red (pick manually).

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const endOfMonth = (monthsAhead) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthsAhead + 1, 0);
    return localDay(d);
};

/**
 * Demo reader: returns a realistic invoice for the chosen supplier (fixed sample, not the real photo).
 * @param {{ file?: File, supplier: object, medicines: object[], lastRateOf: Function }} p
 */
export async function scanInvoice({ supplier, medicines, lastRateOf }) {
    meter('ph:shifa', 'ai:invoice_scan'); // one AI read (lib/usage.js)
    await wait(1600);
    const med = (id) => medicines.find((m) => m.id === id);
    const line = (id, raw, { unit = 'Box', qty, free = 0, conf, candidates, batch, exp, mrpOff = 0.12 }) => {
        const m = med(id);
        if (!m) return null;
        const u = m.pack.some((p) => p.unit === unit) ? unit : m.pack[0].unit;
        const base = m.pack.find((p) => p.unit === u)?.base || 1;
        const rate = Math.round((lastRateOf(id, u)?.rate || m.mrp * base * (1 - mrpOff)) * 100) / 100;
        return { id: `L${id}`, raw, medicineId: id, conf, candidates: candidates || [], unit: u, qty, free, rate, amount: Math.round(rate * qty * 100) / 100, batch: batch || '', expiry: exp ? endOfMonth(exp) : '' };
    };
    const lines = [
        line(1, 'Napa 500mg Tab 10x10', { qty: 10, free: 1, conf: 98, batch: 'NP2610', exp: 22 }),
        line(3, 'Seclo 20 Cap 10x10', { qty: 5, conf: 97, batch: 'SC2611', exp: 18 }),
        line(15, 'Zimax 50O Tab 3x4', { qty: 3, conf: 86, batch: 'ZM2608', exp: 14, candidates: [{ medicineId: 15, p: 86 }, { medicineId: 8, p: 11 }] }),
        line(11, 'Ceevit 250 Chew 15x10', { qty: 2, conf: 93, batch: '', exp: 13 }),
        { id: 'Lx', raw: 'Tofen 1mg Tab 10x10', medicineId: null, conf: 0, candidates: [], unit: 'Box', qty: 1, free: 0, rate: 180, amount: 180, batch: 'TF2604', expiry: endOfMonth(16) },
    ].filter(Boolean);
    return {
        scanId: `SCN-${Date.now().toString().slice(-5)}`,
        // the name printed at the top of the memo (demo sample = Rahman's memo "RMD-…"); the page matches it to the shop's suppliers
        supplierName: supplier?.name || 'Rahman Medicine Distribution',
        supplierId: supplier?.id ?? null,
        invoiceNo: 'RMD-5537',
        date: localDay(),
        invoiceTotal: Math.round(lines.reduce((a, l) => a + l.amount, 0)),
        lines,
    };
}

export const confTone = (c) => (c >= 95 ? 'green' : c >= 75 ? 'amber' : 'red');
