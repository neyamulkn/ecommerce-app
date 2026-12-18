// The distributor's papers, from the books — so nobody writes a slip, a challan or a notepad list by hand:
//   চালান / মেমো  (one shop)   — goes with the goods; the shop signs "মাল বুঝে নিলাম". An off-app shop's only paper bill.
//   গুদামের লিস্ট (many orders) — what to take out of the godown for all of them together, batch that goes first.
//   রুটের কাগজ   (one carrier) — shops in area order: what to hand over, the bill, the old due, blank "নিলাম ৳" + সই.
// Same print engine as every report (ui/ReportPrint.jsx). Real build: GET /api/v1/supplier/print/{challan|pick|route}
// returns the same rows (or a PDF); thermal 80 mm later if suppliers ask.

import { printReport } from '../../ui/ReportPrint';
import { taka, fmtQty, digits, lx } from '../../lib/format';
import { pickFromStock, supStockOf } from '../../mock/slices/supplierTrade';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { poTotal } from './util'; // route sheet / pick list totals; the challan works out its own (lines that really go)

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const my = (iso) => (iso ? `${digits(iso.slice(5, 7))}/${digits(iso.slice(2, 4))}` : '—');
const today = () => new Date().toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' });
const node = (html) => {
    const d = document.createElement('div');
    d.innerHTML = html;
    return d;
};
const table = (head, rows, right = Infinity) =>
    `<table><thead><tr>${head.map((h, i) => `<th${i >= right ? ' style="text-align:right"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((v, i) => `<td${i >= right ? ' style="text-align:right"' : ''}>${v}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`;
const sign = (left, right) =>
    `<div style="display:flex;justify-content:space-between;gap:24px;margin-top:36px;font-size:9pt"><div style="border-top:1px solid #0f172a;padding-top:3px;min-width:40%">${esc(left)}</div><div style="border-top:1px solid #0f172a;padding-top:3px;min-width:40%;text-align:right">${esc(right)}</div></div>`;

/** The shop's row in the supplier's book for an order (app shop "shifa" = o1 in the demo). */
export const outletOfPo = (s, p) => (s.supplierOutletBook || []).find((o) => o.id === (p.outletId || (p.pharmacyId === 'shifa' ? OUR_OUTLET : null)));

/**
 * Batch + expiry a line will carry: what the order already has (sent), else what the godown gives first (FEFO).
 * Nothing in the godown → '' (never a made-up batch).
 */
const lotOf = (s, l) => {
    if (l.batch) return { batch: l.batch, expiry: l.expiry };
    const m = s.medicineById(l.medicineId);
    const p = m && pickFromStock(s.sup_stock || [], l.medicineId, 1).picks[0];
    return p ? { batch: p.batch, expiry: p.expiry } : { batch: '', expiry: '' };
};

/** চালান / মেমো for one order. */
export function printChallan(s, p) {
    const o = outletOfPo(s, p);
    // the bill is already inside the shop's due once a memo is given (off-app) or the app shop has received it
    const sent = !!p.memo || p.status === 'received';
    // printed before it leaves: a line the godown does not have will not go — and is not billed (same as dispatch)
    const notSent = (l) => !l.batch && ['ordered', 'proposed'].includes(p.status) && !supStockOf(s.sup_stock || [], l.medicineId);
    const total = Math.round(p.lines.filter((l) => !notSent(l)).reduce((a, l) => a + l.qty * (l.rate || 0), 0));
    const before = Math.max(0, Math.round((o?.outstanding || 0) - (sent ? total : 0)));
    const rows = p.lines.map((l, i) => {
        const m = s.medicineById(l.medicineId);
        const lot = lotOf(s, l);
        const no = notSent(l);
        return [digits(i + 1), esc(m?.brand || 'ওষুধ'), esc(lot.batch || '—'), my(lot.expiry), no ? `<s>${esc(fmtQty(l.qty, l.unit))}</s> <small>গুদামে নেই — যাবে না</small>` : esc(fmtQty(l.qty, l.unit)) + (l.free ? ` <small>(${esc(fmtQty(l.free, l.unit))} ফ্রি)</small>` : ''), esc(taka(l.rate)), no ? '—' : esc(taka(Math.round(l.qty * (l.rate || 0))))];
    });
    const html =
        `<p style="margin:0 0 8px"><b>${esc(o?.name || p.pharmacyName || 'দোকান')}</b> · ${esc(o?.area || '')}${o?.phone ? ` · ${esc(o.phone)}` : ''}<br/>অর্ডার ${esc(p.id)}${p.takenBy ? ` · অর্ডার নিয়েছেন ${esc(p.takenBy)}` : ''}${p.deliveryBy ? ` · নিয়ে যাচ্ছেন ${esc(p.deliveryBy)}` : ''}</p>` +
        table(['#', 'ওষুধ', 'ব্যাচ', 'মেয়াদ', 'পরিমাণ', 'দর', 'টাকা'], rows, 5) +
        `<table style="margin-top:8px;width:auto;margin-left:auto"><tr><th>এই চালান</th><td style="text-align:right">${esc(taka(total))}</td></tr><tr><th>আগের বাকি</th><td style="text-align:right">${esc(taka(before))}</td></tr><tr><th>মোট বাকি</th><td style="text-align:right"><b>${esc(taka(before + total))}</b></td></tr><tr><th>আজ নিলাম</th><td style="min-width:90px"></td></tr></table>` +
        sign('মাল বুঝে নিলাম — দোকানের সই', `${s.sup_profile?.name || 'সাপ্লায়ার'} — দিলেন`);
    return printReport({ title: `চালান / মেমো — ${o?.name || p.pharmacyName || ''}`, period: today(), node: node(html), shop: s.sup_profile?.name || '' });
}

/** All medicines to take out of the godown for these orders together (screen + print). → [{ m, base, unit, shops, lot, have }] */
export function pickRows(s, pos) {
    const map = new Map();
    for (const p of pos) {
        const o = outletOfPo(s, p);
        for (const l of p.lines) {
            const m = s.medicineById(l.medicineId);
            if (!m) continue;
            const per = m.pack.find((x) => x.unit === l.unit)?.base || 1;
            const r = map.get(m.id) || { m, base: 0, shops: [] };
            r.base += l.qty * per;
            r.shops.push(`${o?.name || p.pharmacyName || p.id} ${fmtQty(l.qty, l.unit)}`);
            map.set(m.id, r);
        }
    }
    return [...map.values()]
        .map((r) => ({ ...r, have: supStockOf(s.sup_stock || [], r.m.id), lots: pickFromStock(s.sup_stock || [], r.m.id, r.base).picks }))
        .sort((a, b) => a.m.company.localeCompare(b.m.company) || a.m.brand.localeCompare(b.m.brand));
}

export function printPickList(s, pos) {
    const rows = pickRows(s, pos).map((r) => [
        esc(r.m.brand),
        esc(r.m.company),
        `<b>${esc(fmtQty(r.base, r.m.pack))}</b>${r.have < r.base ? ` <small>(${lx('গুদামে', 'in godown')} ${esc(r.have ? fmtQty(r.have, r.m.pack) : lx('নেই', 'none'))})</small>` : ''}`,
        esc(r.lots.map((x) => `${x.batch} (${my(x.expiry)})`).join(', ') || '—'),
        esc(r.shops.join(' · ')),
        '☐',
    ]);
    const html = `<p style="margin:0 0 6px">${esc(lx(`${digits(pos.length)}টা অর্ডার`, `${digits(pos.length)} orders`))}: ${esc(pos.map((p) => p.id).join(', '))}</p>` + table([lx('ওষুধ', 'Medicine'), lx('কোম্পানি', 'Company'), lx('মোট বের করুন', 'Total to take out'), lx('কোন ব্যাচ আগে', 'Batch first'), lx('কোন দোকানে কত', 'Per shop'), '✓'], rows) + sign(lx('গুদাম থেকে বের করলেন', 'Taken out by'), lx('মিলিয়ে নিলেন', 'Checked by'));
    return printReport({ title: lx('গুদামের লিস্ট — কী বের করবেন', 'Godown pick list'), period: today(), node: node(html), shop: s.sup_profile?.name || '' });
}

/** One carrier's day: stops in area order. stops = routeStops(s) rows { p, o }. */
export function printRouteSheet(s, stops, who) {
    const rows = stops.map((x, i) => [
        digits(i + 1),
        `<b>${esc(x.o?.name || x.p.pharmacyName || 'দোকান')}</b><br/><small>${esc(x.o?.area || '')}${x.o?.phone ? ` · ${esc(x.o.phone)}` : ''}</small>`,
        esc(x.p.lines.map((l) => `${s.medicineById(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ')),
        esc(taka(poTotal(x.p))),
        esc(taka(Math.round(x.o?.outstanding || 0))),
        '',
        '',
    ]);
    const goods = stops.reduce((a, x) => a + poTotal(x.p), 0);
    const html =
        `<p style="margin:0 0 6px">নিয়ে যাচ্ছেন: <b>${esc(who || '—')}</b> · ${esc(digits(stops.length))}টা দোকান · মাল ${esc(taka(goods))}</p>` +
        table(['#', 'দোকান', 'যা দেবেন', 'এই বিল', 'মোট বাকি', 'নিলাম ৳', 'দোকানের সই'], rows, 3) +
        sign(`দিনশেষে টাকা জমা দিলেন — ${who || ''}`, 'বুঝে নিলেন (অফিস)');
    return printReport({ title: 'ডেলিভারি রুট — আজকের কাগজ', period: today(), node: node(html), shop: s.sup_profile?.name || '' });
}
