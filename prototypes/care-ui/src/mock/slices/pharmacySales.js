// Slice owned by: Agent A — Pharmacy sales & catalog (held sales, returns, register, discount override, medicine setup).
// Contract: seed() returns NEW state keys (prefix them to avoid clashes);
// actions(api) returns functions. api = { setState, getState, notify, nextId, deductFefo }.
// Actions may update shared keys (e.g. batches, movements, prescriptions) with setState(s => ...).
//
// State keys (all prefixed `sales_`):
//   sales_held               held carts            { id, at, cashier, customerId, discount, lines:[{medicineId,unit,qty}], total, note }
//   sales_overrides          manager override log  { id, at, role, cashier, approver, reason, kinds[], discountPct, cap, amount, invoiceId }
//   sales_returns            sale returns          { id, at, invoiceId|null, customerId, lines:[{medicineId,baseQty,amount,batch?}], reason, condition, refund, amount, noReceipt? }
//   sales_quarantine         not-sellable stock    { id, at, medicineId, batch, baseQty, reason, ref, status:'held'|'supplier'|'disposed' }
//   sales_cashEntries        register cash in/out  { id, at, type:'in'|'out', amount, reason, by }
//   sales_closings           register history      { id, date, openedAt, closedAt, openingCash, cashSales, bkash, card, due, expenses, cashIn, cashOut, expected, counted, diff, invoices, closedBy }
//   sales_seedLines          line items for seed invoices (seed sales have no `lines`)
//   sales_masterSubmissions  for Admin review      { id, kind:'medicine'|'unit', name, generic, company, pharmacy, at, status }
//   sales_customUnits        tenant units          { id, name, bn, status:'Private'|'Pending'|'Mapped', mappedTo }
//   sales_packVersions       { [medicineId]: [{ v, at, pack, note }] }
//   sales_priceHistory       { id, at, company, scope, note, changes:[{medicineId,brand,old,new}] }
//   sales_imports            opening stock log     { id, at, source:'excel'|'manual', rows, value }
//
// Counter & sales (Agent P1):
//   reg_dispensing           DGDA dispensing register (shared contract, read by Registers/Reports)
//                            { id, at, invoiceId, medicineId, qty, unit, baseQty, patientName, patientPhone, prescriber, prescriberReg,
//                              rxRef, rxId, controlled, pharmacist, voided? }
//   sales_smsLog             { id, at, to, phone, kind:'due'|'refill'|'receipt'|'owner_summary'|'quote', text, ref? }
//   sales_refills            POS refill reminders  { id, at, invoiceId, customerId, name, phone, medicineId, daysSupply, remindOn, status:'scheduled'|'sent'|'off' }
//   sales_quotes             quotations / draft orders { id, at, customerId, name, phone, source:'phone'|'whatsapp'|'counter', lines:[{medicineId,unit,qty}],
//                              discountPct, total, validTill, note, status:'draft'|'sent'|'converted'|'expired', invoiceId? }
//   sales_barcodeLinks       barcodes linked by the shop — counter AND stock-in (one list) { code, medicineId, unit, at, by }
//   sales_customerTerms      { [customerId]: { discountPct } } default discount per customer
//   sales_offline            boolean — demo "নেট বন্ধ" switch (POS ⋯ menu). Offline = sales_offline || sales_netDown.
//   sales_netDown            boolean — browser reports no internet (navigator.onLine / online-offline events, set by POS)
//   sales_offQueue           work waiting for internet { id, at, kind:'sale'|'sms', ref, amount?, label, oversold?:[{medicineId, short}], sms? }
//   sales_offSeq             last offline invoice number on this counter (C1-OFF-0001 …)
//   sales_lastSyncAt         ISO time the queue was last emptied
//   sales_stockAlerts        owner alerts "স্টক মেলান" { id, at, invoiceId, medicineId, short, status:'open'|'done' } (synced offline sale sold more than stock)
//   sales_voids              { id, at, invoiceId, reason, by, amount }
//   sales_posPrefs           POS v2 counter settings { beep, vibrate, images } (scan feedback, picture on cards). Preferred POS unit lives on the medicine (`posUnit`).
//   sales_held[].token       short bill token shown at the counter (#102 …)

import { daysFromNow, taka, localDay } from '../../lib/format';
import { customerApp, CUSTOMER_OWN_FIELDS } from '../../lib/contact';
import { applyWac } from '../../lib/stock';
import { shopMedId } from '../../lib/master';
import { shopOf } from '../../lib/shop';
import { payerOf, metered, walletOf } from '../../lib/smsWallet';

const now = () => new Date().toISOString();
const at = (dayOffset, h, m) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

const digits = (v) => String(v || '').replace(/\D/g, '');

/** Row for the shared audit log (`stk_audit`, shown on Staff page) — by the logged-in user. */
const auditRow = (s, action, detail) => ({
    id: `AU-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    at: now(),
    who: s.session?.userName || 'Hasan Ali',
    action,
    detail,
});

/* ---------------- static reference data (exported for screens) ---------------- */

// Discount caps live in ONE place: Settings → POS (stk_settings.pos.cashierCapPct / discountCapPct), read by roleCap() in P1_counter.
// Demo approval PIN; the real build checks the approver's own PIN on the server.
export const MANAGER_PIN = '1234';

export const globalUnits = ['Tablet', 'Capsule', 'Strip', 'Box', 'Bottle', 'Vial', 'Ampoule', 'Sachet', 'Tube', 'Carton', 'Pcs', 'Jar', 'Inhaler', 'Drop'];

/** Packaging templates. levels: biggest → smallest; `per` = how many of the next level it holds. */
export const packTemplates = [
    { id: 't20x10', name: '20×10 Tablet', levels: [{ unit: 'Box', per: 20 }, { unit: 'Strip', per: 10 }, { unit: 'Tablet' }] },
    { id: 't10x10', name: '10×10 Tablet', levels: [{ unit: 'Box', per: 10 }, { unit: 'Strip', per: 10 }, { unit: 'Tablet' }] },
    { id: 'c10x6', name: '10×6 Capsule', levels: [{ unit: 'Box', per: 10 }, { unit: 'Strip', per: 6 }, { unit: 'Capsule' }] },
    { id: 'c10x10', name: '10×10 Capsule', levels: [{ unit: 'Box', per: 10 }, { unit: 'Strip', per: 10 }, { unit: 'Capsule' }] },
    { id: 'bottle24', name: 'Carton → 24 Bottle', levels: [{ unit: 'Carton', per: 24 }, { unit: 'Bottle' }] },
    { id: 'vial10', name: 'Box → 10 Vial', levels: [{ unit: 'Box', per: 10 }, { unit: 'Vial' }] },
    { id: 'jar30', name: 'Bottle → 30 Tablet', levels: [{ unit: 'Bottle', per: 30 }, { unit: 'Tablet' }] },
];

/** levels [{unit, per}] → pack [{unit, base}] (base = count of smallest unit). */
/** A Global Master row → a "My medicines" row with the usual pack and a safe starting cost / reorder (edit later). */
export function medFromGlobal(g) {
    const tpl = packTemplates.find((t) => t.id === g.tpl);
    const pack = g.pack?.length ? g.pack : buildPack((tpl || packTemplates[0]).levels);
    const sell = pack.slice(-2).map((p) => p.unit);
    return {
        brand: g.brand, nameBn: g.nameBn, aliases: g.aliases, generic: g.generic, genericBn: g.genericBn, strength: g.strength, form: g.form,
        company: g.company, category: g.category, pack, sell: pack.map((p) => p.unit).filter((u) => sell.includes(u)), purchase: [pack[0].unit],
        mrp: g.mrp, cost: Math.round(g.mrp * 0.84 * 100) / 100, maxDisc: 8, rack: '—', reorder: pack[Math.max(0, pack.length - 2)].base * 5, rx: g.rx, globalId: g.id ?? g.gid,
    };
}

export function buildPack(levels) {
    const out = [];
    let base = 1;
    for (let i = levels.length - 1; i >= 0; i--) {
        if (i < levels.length - 1) base *= Math.max(1, Number(levels[i].per) || 1);
        out.unshift({ unit: levels[i].unit, base });
    }
    return out;
}

/** pack [{unit, base}] → "1 Box = 20 Strip = 200 Tablet" */
export function conversionText(pack) {
    if (!pack?.length) return '';
    return pack.map((p, i) => (i === 0 ? `1 ${p.unit}` : `${pack[0].base / p.base} ${p.unit}`)).join(' = ');
}

/** Real Bangladeshi brands that are in the Global Master but not yet in this pharmacy's catalog. */
export const globalMaster = [
    { gid: 'G-101', brand: 'Alatrol 10', nameBn: 'অ্যালাট্রল ১০', aliases: ['alatrole', 'এলাট্রল'], generic: 'Cetirizine', genericBn: 'সেটিরিজিন', strength: '10 mg', form: 'Tablet', company: 'Square', category: 'Allergy', tpl: 't10x10', mrp: 3, rx: false },
    { gid: 'G-102', brand: 'Histacin 4', nameBn: 'হিস্টাসিন ৪', aliases: ['histacin', 'হিস্টাসিন'], generic: 'Chlorpheniramine', genericBn: 'ক্লোরফেনিরামিন', strength: '4 mg', form: 'Tablet', company: 'Jayson', category: 'Allergy', tpl: 't20x10', mrp: 0.6, rx: false },
    { gid: 'G-103', brand: 'Losectil 20', nameBn: 'লোসেকটিল ২০', aliases: ['losec', 'লোসেক'], generic: 'Omeprazole', genericBn: 'ওমিপ্রাজল', strength: '20 mg', form: 'Capsule', company: 'Eskayef', category: 'Gastric', tpl: 'c10x10', mrp: 6, rx: false },
    { gid: 'G-104', brand: 'Rolac 10', nameBn: 'রোলাক ১০', aliases: ['rolac', 'রোলাক'], generic: 'Ketorolac', genericBn: 'কেটোরোলাক', strength: '10 mg', form: 'Tablet', company: 'Renata', category: 'Pain & Fever', tpl: 't10x10', mrp: 12, rx: true },
    { gid: 'G-105', brand: 'Tusca Syrup', nameBn: 'টুসকা সিরাপ', aliases: ['tusca', 'টুসকা', 'কাশির সিরাপ'], generic: 'Cough syrup (Dextromethorphan combo)', genericBn: 'কাশির সিরাপ (ডেক্সট্রোমেথরফান কম্বো)', strength: '100 ml', form: 'Syrup', company: 'Square', category: 'Respiratory', tpl: 'bottle24', mrp: 85, rx: false },
    { gid: 'G-106', brand: 'Moxacil 500', nameBn: 'মক্সাসিল ৫০০', aliases: ['moxacil', 'amoxil'], generic: 'Amoxicillin', genericBn: 'অ্যামোক্সিসিলিন', strength: '500 mg', form: 'Capsule', company: 'Square', category: 'Antibiotic', tpl: 'c10x10', mrp: 9, rx: true },
    { gid: 'G-107', brand: 'Cef-3 200', nameBn: 'সেফ-৩ ২০০', aliases: ['cef 3', 'cef3', 'সেফথ্রি'], generic: 'Cefixime', genericBn: 'সেফিক্সিম', strength: '200 mg', form: 'Capsule', company: 'Square', category: 'Antibiotic', tpl: 'c10x6', mrp: 40, rx: true },
    { gid: 'G-108', brand: 'Filwel Gold', nameBn: 'ফিলওয়েল গোল্ড', aliases: ['filwel', 'filwell'], generic: 'Multivitamin & Multimineral', genericBn: 'মাল্টিভিটামিন ও মাল্টিমিনারেল', strength: '—', form: 'Tablet', company: 'Square', category: 'Vitamin', tpl: 'jar30', mrp: 10, rx: false },
    { gid: 'G-109', brand: 'Calbo-D', nameBn: 'ক্যালবো-ডি', aliases: ['calbo', 'calbo d', 'ক্যালবো'], generic: 'Calcium + Vitamin D3', genericBn: 'ক্যালসিয়াম + ভিটামিন ডি৩', strength: '500 mg/200 IU', form: 'Tablet', company: 'Square', category: 'Vitamin', tpl: 'jar30', mrp: 11, rx: false },
    { gid: 'G-110', brand: 'Entacyd Plus', nameBn: 'এন্টাসিড প্লাস', aliases: ['entacyd', 'antacid', 'এন্টাসিড'], generic: 'Antacid (Al/Mg hydroxide + Simethicone)', genericBn: 'অ্যান্টাসিড (অ্যালুমিনিয়াম/ম্যাগনেসিয়াম হাইড্রক্সাইড + সিমেথিকন)', strength: '200 ml', form: 'Suspension', company: 'Square', category: 'Gastric', tpl: 'bottle24', mrp: 110, rx: false },
    { gid: 'G-111', brand: 'Zimax 500', nameBn: 'জিম্যাক্স ৫০০', aliases: ['zimax', 'zimex'], generic: 'Azithromycin', genericBn: 'অ্যাজিথ্রোমাইসিন', strength: '500 mg', form: 'Tablet', company: 'Square', category: 'Antibiotic', tpl: 't10x10', mrp: 40, rx: true },
    { gid: 'G-112', brand: 'Amodis 400', nameBn: 'অ্যামোডিস ৪০০', aliases: ['amodis', 'এমোডিস'], generic: 'Metronidazole', genericBn: 'মেট্রোনিডাজল', strength: '400 mg', form: 'Tablet', company: 'Square', category: 'Antibiotic', tpl: 't20x10', mrp: 2.5, rx: true },
    { gid: 'G-113', brand: 'Nexum 20', nameBn: 'নেক্সাম ২০', aliases: ['nexum', 'নেক্সিয়াম'], generic: 'Esomeprazole', genericBn: 'ইসোমিপ্রাজল', strength: '20 mg', form: 'Tablet', company: 'Square', category: 'Gastric', tpl: 't10x10', mrp: 7, rx: false },
    { gid: 'G-114', brand: 'Montene 10', nameBn: 'মন্টিন ১০', aliases: ['montene', 'montine'], generic: 'Montelukast', genericBn: 'মন্টেলুকাস্ট', strength: '10 mg', form: 'Tablet', company: 'Square', category: 'Respiratory', tpl: 't10x10', mrp: 16, rx: true },
    { gid: 'G-115', brand: 'Flexi 100', nameBn: 'ফ্লেক্সি ১০০', aliases: ['flexi', 'ফ্লেক্সি'], generic: 'Aceclofenac', genericBn: 'অ্যাসিক্লোফেনাক', strength: '100 mg', form: 'Tablet', company: 'Square', category: 'Pain & Fever', tpl: 't10x10', mrp: 6, rx: false },
];

/** While offline the counter cannot see the latest due, so known customers get this lower due limit (৳). */
/**
 * Money back for a sale return — never more than the customer actually paid.
 * The bill was rounded (e.g. ৳87.30 → ৳87), so: returning everything that is left on the bill gives back exactly what is
 * left of the paid total; a part return is rounded to whole taka and capped at what is left.
 * raw = sum of the returned lines' amounts (before rounding).
 */
export function refundAmount(sale, returns = [], raw = 0) {
    const r2 = (n) => Math.round(n * 100) / 100;
    if (!sale) return r2(raw);
    const mine = returns.filter((r) => r.invoiceId === sale.id);
    const left = Math.max(0, r2((Number(sale.total) || 0) - mine.reduce((a, r) => a + (r.amount || 0), 0)));
    const lineSum = (sale.lines || []).reduce((a, l) => a + (l.amount || 0), 0);
    const prevRaw = mine.reduce((a, r) => a + (r.lines || []).reduce((b, l) => b + (l.amount || 0), 0), 0);
    if (lineSum > 0 && raw >= lineSum - prevRaw - 0.01) return left; // the rest of the bill comes back
    return Math.min(left, Math.round(raw));
}

/** What is still unpaid on this one bill (after earlier returns already cut it). */
export function billDueOf(sale, returns = []) {
    if (!sale || sale.voided) return 0;
    const cut = returns.filter((r) => r.invoiceId === sale.id).reduce((a, r) => a + (r.dueCut || 0), 0);
    return Math.max(0, Math.round(((Number(sale.total) || 0) - (Number(sale.paid) || 0) - cut) * 100) / 100);
}

/** A return's money: first it wipes that bill's unpaid part (no cash for medicine never paid for), the rest goes back. */
export function returnMoney(sale, returns, amount) {
    const dueCut = Math.min(amount, billDueOf(sale, returns));
    return { dueCut, back: Math.round((amount - dueCut) * 100) / 100 };
}

export const OFFLINE_DUE_LIMIT = 500;
/** Counter code used in offline invoice numbers (C1-OFF-0001). Real app: one per device/register. */
export const OFFLINE_COUNTER = 'C1';
/** Offline = demo switch or the browser says there is no internet. */
export const isOffline = (s) => !!(s?.sales_offline || s?.sales_netDown);

/** Controlled drugs: max base units (tablets) per sale without a special approval. */
export const CONTROLLED_MAX_BASE = 30;

/** Every counter payment method; Settings → Payments switches them on/off. */

export const VOID_REASONS = ['ভুল কাস্টমার', 'ভুল আইটেম/পরিমাণ', 'কাস্টমার নেয়নি', 'ডুপ্লিকেট ইনভয়েস', 'দামের ভুল'];

// The shop's own name / phone for SMS (Settings → profile via lib/shop.js) — set from the live store when the slice
// starts, so every fillTemplate call (POS, Customers, Quotations, Receipt) says the right shop without passing it.
let shopForSms = () => shopOf(null);
/** {shop} = shop name · {bkash} " bKash: 01…।" · {call} " ফোন 01…।" · {callTo} " 01…" — empty parts when the shop has no phone. */
export const shopSmsVars = (shop = shopForSms()) => {
    const ph = String(shop?.phone || '').trim();
    return { shop: shop?.name || 'ফার্মেসি', shopPhone: ph, bkash: ph ? ` bKash: ${ph}।` : '', call: ph ? ` ফোন ${ph}।` : '', callTo: ph ? ` ${ph}` : '' };
};

/** Simple {name} {due} {shop} template filler for SMS previews. Shop parts come from the shop's own profile. */
export const fillTemplate = (tpl, vars) => {
    const all = { ...shopSmsVars(), ...vars };
    return tpl.replace(/\{(\w+)\}/g, (_, k) => (all[k] != null ? String(all[k]) : ''));
};

export const SMS_TEMPLATES = {
    due: 'প্রিয় {name}, {shop}-তে আপনার বাকি {due}। সুবিধামতো সময়ে টাকা দিয়ে দিন।{bkash} ধন্যবাদ।',
    // Reply 1 = hold: the inbound-SMS webhook reserves the medicine for 24 h and tells the counter (backend, see jobs-scheduler.md).
    refill: 'প্রিয় {name}, আপনার {medicine} {date} নাগাদ শেষ হবে। রেখে দিতে 1 লিখে উত্তর দিন — {shop} আপনার জন্য আলাদা করে রাখবে।{call}',
    // {dueTotal} = the customer's running total due after this bill ("। এখন মোট বাকি ৳Y") — empty for walk-in / no due
    receipt: '{shop} রসিদ {invoice}: মোট {total}, দেওয়া {paid}{due}{dueTotal}। রসিদ দেখুন: care.app/bill/{invoice}',
    quote: '{shop} কোটেশন {quote}: {items}। মোট {total} ({valid} পর্যন্ত বৈধ)। কনফার্ম করতে রিপ্লাই/কল করুন{callTo}।',
};

export const RETURN_REASONS = [
    { value: 'wrong', bn: 'ভুল আইটেম', en: 'Wrong item' },
    { value: 'changed', bn: 'কাস্টমার মত বদলেছে', en: 'Customer changed mind' },
    { value: 'damaged', bn: 'ক্ষতিগ্রস্ত', en: 'Damaged' },
    { value: 'expired', bn: 'মেয়াদ শেষ', en: 'Expired' },
];

/* ---------------- helpers used by several screens ---------------- */

/**
 * Lines of a sale, whatever its origin. POS sales carry `lines` ({medicineId, baseQty, unit?, qty?, amount?});
 * seed invoices don't, so we fall back to sales_seedLines. Amount is pro-rated from the invoice total when missing.
 */
export function saleLines(sale, seedLines, medicineById) {
    const raw = sale?.lines?.length ? sale.lines : seedLines?.[sale?.id] || [];
    const withMed = raw.map((l) => ({ ...l, med: medicineById(l.medicineId) })).filter((l) => l.med);
    const grossOf = (l) => l.baseQty * l.med.mrp;
    const known = withMed.filter((l) => l.amount != null).reduce((a, l) => a + l.amount, 0);
    const unknownGross = withMed.filter((l) => l.amount == null).reduce((a, l) => a + grossOf(l), 0);
    const factor = unknownGross ? Math.max(0, (sale.total || 0) - known) / unknownGross : 0;
    return withMed.map((l) => ({ ...l, amount: l.amount != null ? l.amount : Math.round(grossOf(l) * factor * 100) / 100 }));
}

/** Money of one sale received by a method (handles split payments and exchange credit). */
export function paidBy(sale, method) {
    if (sale.split?.length) return sale.split.filter((p) => p.method === method).reduce((a, p) => a + p.amount, 0);
    if (sale.method !== method) return 0;
    // Exchange credit and customer advance were counted when they came in — not drawer money again.
    return Math.max(0, (sale.paid || 0) - (sale.credit || 0) - (sale.advanceUsed || 0));
}

const SEED_LINES = {
    'INV-1041': [
        { medicineId: 3, unit: 'Strip', qty: 1, baseQty: 10 },
        { medicineId: 6, unit: 'Strip', qty: 1, baseQty: 10 },
        { medicineId: 1, unit: 'Strip', qty: 3, baseQty: 30 },
    ],
    'INV-1042': [
        { medicineId: 7, unit: 'Strip', qty: 2, baseQty: 20 },
        { medicineId: 2, unit: 'Strip', qty: 4, baseQty: 40 },
    ],
    'INV-1043': [
        { medicineId: 4, unit: 'Strip', qty: 2, baseQty: 20 },
        { medicineId: 9, unit: 'Box', qty: 1, baseQty: 100 },
        { medicineId: 6, unit: 'Strip', qty: 2, baseQty: 20 },
        { medicineId: 12, unit: 'Bottle', qty: 4, baseQty: 4 },
        { medicineId: 13, unit: 'Sachet', qty: 10, baseQty: 10 },
    ],
    'INV-1044': [{ medicineId: 3, unit: 'Capsule', qty: 16, baseQty: 16 }],
    'INV-1045': [
        { medicineId: 5, unit: 'Strip', qty: 2, baseQty: 20 },
        { medicineId: 14, unit: 'Bottle', qty: 2, baseQty: 2 },
        { medicineId: 11, unit: 'Box', qty: 1, baseQty: 150 },
        { medicineId: 2, unit: 'Strip', qty: 4, baseQty: 40 },
    ],
};

/* ---------------- slice ---------------- */

export default {
    seed: () => ({
        sales_held: [
            {
                id: 'HLD-501',
                token: 101,
                at: at(0, 11, 40),
                cashier: 'Rahim',
                customerId: 2,
                discount: { mode: 'pct', value: 0 },
                lines: [
                    { medicineId: 2, unit: 'Strip', qty: 2 },
                    { medicineId: 3, unit: 'Strip', qty: 1 },
                ],
                total: 110,
                note: 'কাস্টমার টাকা আনতে গেছে',
            },
        ],
        sales_overrides: [
            { id: 'OVR-301', at: at(-1, 18, 12), role: 'Cashier', cashier: 'Rahim', approver: 'Sumi (Manager)', reason: 'পুরোনো নিয়মিত কাস্টমার', kinds: ['discount'], discountPct: 14, cap: 5, amount: 84, invoiceId: 'INV-1038' },
        ],
        sales_returns: [
            { id: 'RT-201', at: at(-1, 16, 20), invoiceId: 'INV-1036', customerId: 0, lines: [{ medicineId: 6, baseQty: 10, amount: 90 }], reason: 'changed', condition: 'good', refund: 'cash', amount: 90, by: 'Rahim' },
        ],
        sales_quarantine: [
            { id: 'QR-101', at: at(-2, 13, 5), medicineId: 12, batch: 'NS2312', baseQty: 2, reason: 'damaged', ref: 'RT-198', status: 'held' },
        ],
        sales_cashEntries: [],
        // নমুনা: day 8 short ৳500 (reason unknown), day 12 short ৳1,200 (owner took cash, not written) — the month-end গরমিল check
        sales_closings: [1, 2, 3, 8, 12].map((d, i) => {
            const cash = [9840, 11260, 8720, 10150, 9480][i];
            const exp = [480, 1350, 220, 300, 650][i];
            const opening = 2000;
            const cashIn = [0, 1000, 0, 0, 0][i];
            const cashOut = [500, 0, 300, 0, 0][i];
            const expected = opening + cash + cashIn - cashOut - exp;
            const diff = [0, -40, 20, -500, -1200][i];
            return {
                id: `CL-${900 - i}`,
                date: at(-d, 22, 10).slice(0, 10),
                openedAt: at(-d, 8, 50),
                closedAt: at(-d, 22, 10),
                openingCash: opening,
                cashSales: cash,
                bkash: [6420, 7110, 5390, 6010, 5870][i],
                card: [1200, 0, 850, 400, 0][i],
                due: [1180, 2760, 640, 920, 1310][i],
                expenses: exp,
                cashIn,
                cashOut,
                expected,
                counted: expected + diff,
                diff,
                invoices: [61, 72, 54, 63, 58][i],
                ...(d === 12 ? { diffReason: 'মালিক ক্যাশ থেকে নিয়েছেন — লেখা হয়নি' } : {}),
                closedBy: 'Hasan Ali',
            };
        }),
        sales_seedLines: SEED_LINES,
        sales_masterSubmissions: [
            { id: 'MS-41', kind: 'medicine', name: 'Tofen 1 mg', generic: 'Ketotifen', company: 'Beximco', pharmacy: 'Shifa Pharmacy', at: at(-3, 15, 0), status: 'pending' },
        ],
        sales_customUnits: [
            { id: 'CU-1', name: 'Pouch', bn: 'পাউচ', status: 'Pending', mappedTo: null },
            { id: 'CU-2', name: 'Jar', bn: 'জার', status: 'Mapped', mappedTo: 'Jar' },
            { id: 'CU-3', name: 'Packet', bn: 'প্যাকেট', status: 'Private', mappedTo: null },
        ],
        sales_packVersions: {},
        sales_priceHistory: [
            // নমুনা — Napa's price change in its ইতিহাস tab
            { id: 'PU-12', at: at(-12, 10, 30), company: 'Beximco', scope: 'new_batches', note: 'Beximco দামের লিস্ট', by: 'Hasan Ali', changes: [{ medicineId: 1, brand: 'Napa 500', old: 1, new: 1.2 }] },
            {
                id: 'PU-11',
                at: at(-20, 11, 0),
                company: 'Square',
                scope: 'new_batches',
                note: 'Square দামের লিস্ট (জুলাই)',
                changes: [
                    { medicineId: 3, brand: 'Seclo 20', old: 5.5, new: 6 },
                    { medicineId: 6, brand: 'Fexo 120', old: 8, new: 9 },
                ],
            },
        ],
        sales_imports: [],

        /* ---------- Counter & sales (P1) ---------- */
        reg_dispensing: [
            { id: 'DSP-61', at: at(-1, 19, 40), invoiceId: 'INV-1037', medicineId: 9, qty: 6, unit: 'Strip', baseQty: 60, patientName: 'Abul Kashem', patientPhone: '01644-112299', prescriber: 'Dr. Mahmudul Hasan', prescriberReg: 'A-45210', rxRef: '3QW9D1', rxId: 'RX-26-3QW9D1', controlled: false, pharmacist: 'Sumi' },
            { id: 'DSP-62', at: at(-1, 19, 40), invoiceId: 'INV-1037', medicineId: 10, qty: 3, unit: 'Strip', baseQty: 30, patientName: 'Abul Kashem', patientPhone: '01644-112299', prescriber: 'Dr. Mahmudul Hasan', prescriberReg: 'A-45210', rxRef: '3QW9D1', rxId: 'RX-26-3QW9D1', controlled: false, pharmacist: 'Sumi' },
            { id: 'DSP-63', at: at(-1, 20, 5), invoiceId: 'INV-1038', medicineId: 16, qty: 1, unit: 'Strip', baseQty: 10, patientName: 'Shahana Parvin', patientPhone: '01912-447788', prescriber: 'Dr. Kamrul Islam (Psychiatry)', prescriberReg: 'A-29934', rxRef: 'Paper Rx', rxId: null, controlled: true, pharmacist: 'Sumi' },
            { id: 'DSP-64', at: at(0, 9, 48), invoiceId: 'INV-1042', medicineId: 7, qty: 2, unit: 'Strip', baseQty: 20, patientName: 'Abdul Karim', patientPhone: '01711-223344', prescriber: 'Dr. Mahmudul Hasan', prescriberReg: 'A-45210', rxRef: 'Paper Rx', rxId: null, controlled: false, pharmacist: 'Sumi' },
            { id: 'DSP-65', at: at(0, 10, 30), invoiceId: 'INV-1043', medicineId: 9, qty: 1, unit: 'Box', baseQty: 100, patientName: 'Md. Selim', patientPhone: '01933-889900', prescriber: 'Dr. Tanvir Ahmed', prescriberReg: 'A-60233', rxRef: 'Paper Rx', rxId: null, controlled: false, pharmacist: 'Sumi' },
            { id: 'DSP-66', at: at(-2, 17, 15), invoiceId: 'INV-1031', medicineId: 15, qty: 1, unit: 'Strip', baseQty: 3, patientName: 'Jamal Uddin', patientPhone: '01755-334455', prescriber: 'Dr. Tanvir Ahmed', prescriberReg: 'A-60233', rxRef: 'Paper Rx', rxId: null, controlled: false, pharmacist: 'Farhana' },
        ],
        sales_smsLog: [
            { id: 'SMS-71', at: at(-1, 22, 10), to: 'Hasan Ali (Owner)', phone: '01811-000111', kind: 'owner_summary', text: 'Shifa Pharmacy: গতকাল বিক্রি ৳18,630, Cash ৳9,840, bKash ৳6,420, বাকি ৳1,180।' },
            { id: 'SMS-70', at: at(-3, 11, 0), to: 'Md. Selim', phone: '01933-889900', kind: 'due', text: 'প্রিয় Md. Selim, Shifa Pharmacy-তে আপনার বাকি ৳3,150। সুবিধামতো সময়ে টাকা দিয়ে দিন।' },
        ],
        sales_refills: [
            { id: 'RF-11', at: at(-25, 18, 0), invoiceId: 'INV-1012', customerId: 5, name: 'Jamal Uddin', phone: '01755-334455', medicineId: 7, daysSupply: 30, remindOn: daysFromNow(3), status: 'scheduled' },
            { id: 'RF-12', at: at(-28, 12, 0), invoiceId: 'INV-1009', customerId: 1, name: 'Abdul Karim', phone: '01711-223344', medicineId: 9, daysSupply: 30, remindOn: daysFromNow(0), status: 'scheduled' },
            // নমুনা: paper prescription from an outside doctor, no app Rx — the phone is the daughter's app phone (app extra)
            { id: 'RF-13', at: at(-28, 20, 0), invoiceId: 'INV-1005', customerId: null, name: 'Abul Kashem', phone: '01644-112299', medicineId: 4, daysSupply: 30, remindOn: daysFromNow(1), status: 'scheduled', qty: 30 },
            // নমুনা: "হ্যাঁ" for an app prescription's lines — same record, linked to the line (run-out from what was bought)
            { id: 'RF-14', at: at(-6, 22, 6), to: 'shifa', by: 'counter', rxId: 'RX-26-3QW9D1', idx: 0, patientId: 'pt5', name: 'Abul Kashem', phone: '01644-112299', medicineId: 10, invoiceId: 'INV-S-2188', status: 'scheduled' },
            { id: 'RF-15', at: at(-6, 22, 6), to: 'shifa', by: 'counter', rxId: 'RX-26-3QW9D1', idx: 1, patientId: 'pt5', name: 'Abul Kashem', phone: '01644-112299', medicineId: 9, invoiceId: 'INV-S-2188', status: 'scheduled' },
        ],
        sales_quotes: [
            { id: 'QT-31', at: at(0, 10, 15), customerId: 2, name: 'Rokeya Begum', phone: '01822-556677', source: 'whatsapp', lines: [{ medicineId: 4, unit: 'Strip', qty: 3 }, { medicineId: 6, unit: 'Strip', qty: 2 }], discountPct: 0, total: 390, validTill: daysFromNow(2), note: 'WhatsApp-এ প্রেসক্রিপশনের ছবি পাঠিয়েছেন', status: 'sent' },
            { id: 'QT-30', at: at(-1, 17, 0), customerId: 0, name: 'Dr. Mahmudul Hasan (চেম্বার)', phone: '01711-000001', source: 'phone', lines: [{ medicineId: 1, unit: 'Box', qty: 2 }, { medicineId: 13, unit: 'Box', qty: 1 }], discountPct: 5, total: 342, validTill: daysFromNow(1), note: 'চেম্বারের মাসিক অর্ডার', status: 'draft' },
            { id: 'QT-27', at: at(-6, 12, 0), customerId: 3, name: 'Md. Selim', phone: '01933-889900', source: 'phone', lines: [{ medicineId: 9, unit: 'Box', qty: 1 }], discountPct: 0, total: 400, validTill: daysFromNow(-3), note: '', status: 'sent' },
        ],
        sales_barcodeLinks: [],
        sales_customerTerms: { 1: { discountPct: 5 }, 4: { discountPct: 7 }, 5: { discountPct: 5 } },
        sales_offline: false,
        sales_netDown: false,
        sales_offQueue: [],
        sales_offSeq: 0,
        sales_lastSyncAt: null,
        sales_stockAlerts: [],
        sales_voids: [],
        sales_posPrefs: { beep: true, vibrate: true, images: true },
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        shopForSms = () => shopOf(getState()); // SMS templates read the live shop profile from now on
        const addCashRow = (s, type, amount, reason, by = 'Hasan Ali') => {
            const reg = s.register || {};
            return {
                sales_cashEntries: [{ id: nextId('CSH'), at: now(), type, amount, reason, by }, ...(s.sales_cashEntries || [])],
                register: { ...reg, cashIn: (reg.cashIn || 0) + (type === 'in' ? amount : 0), cashOut: (reg.cashOut || 0) + (type === 'out' ? amount : 0) },
            };
        };

        const pushSubmission = (s, row) => [{ id: nextId('MS'), pharmacy: 'Shifa Pharmacy', at: now(), status: 'pending', generic: '', company: '', ...row }, ...(s.sales_masterSubmissions || [])];

        return {
            /* ---------- POS: hold / resume ---------- */

            holdSale: ({ customerId, discount, lines, total, note, cashier, rxId, customerName }) => {
                const held = getState().sales_held || [];
                // সেটিং → বিক্রি → "একসাথে কয়টা বিল থামিয়ে রাখা যাবে": forgotten held bills pile up and block stock otherwise.
                const limit = Number(getState().stk_settings?.pos?.holdLimit) || 0;
                if (limit && held.length >= limit) {
                    notify(`আগে থেকেই ${limit}টা বিল থামানো আছে — একটা শেষ বা বাতিল করে তারপর নতুন করে থামান`, 'error');
                    return null;
                }
                const id = nextId('HLD');
                const token = Math.max(100, ...held.map((h) => h.token || 0)) + 1;
                setState((s) => ({ ...s, sales_held: [{ id, token, at: now(), cashier: cashier || 'Rahim', customerId, discount, lines, total, note: note || '', rxId, customerName }, ...s.sales_held] }));
                notify(`হোল্ড করা হয়েছে — টোকেন #${token}`);
                return id;
            },

            /** POS v2 counter settings (scan beep / vibrate). */
            sales_setPosPrefs: (patch) => setState((s) => ({ ...s, sales_posPrefs: { ...(s.sales_posPrefs || {}), ...patch } })),

            deleteHeldSale: (id) => {
                setState((s) => ({ ...s, sales_held: s.sales_held.filter((h) => h.id !== id) }));
                notify('হোল্ড করা বিল মুছে ফেলা হয়েছে', 'info');
            },

            /** Moves a held cart to the POS draft (POS loads it on mount) and removes it from the held list. */
            resumeHeldSale: (id) => {
                const h = getState().sales_held.find((x) => x.id === id);
                if (!h) return null;
                setState((s) => ({
                    ...s,
                    sales_held: s.sales_held.filter((x) => x.id !== id),
                    posDraft: { lines: h.lines, source: 'held', heldId: h.id, customerId: h.customerId, discount: h.discount, rxId: h.rxId, customerName: h.customerName },
                }));
                return h;
            },

            /* ---------- POS: override + sale details ---------- */

            recordDiscountOverride: (row) => {
                const id = nextId('OVR');
                setState((s) => ({ ...s, sales_overrides: [{ id, at: now(), invoiceId: null, ...row }, ...s.sales_overrides] }));
                notify('ম্যানেজার অনুমতি দিয়েছেন — অডিটে রাখা হলো');
                return id;
            },

            /** Adds POS-only details (split, change, discount, cashier, override) to a sale created by completeSale. */
            annotateSale: (invoiceId, extra) => {
                setState((s) => ({
                    ...s,
                    sales: s.sales.map((x) => (x.id === invoiceId ? { ...x, ...extra } : x)),
                    sales_overrides: extra.overrideId ? s.sales_overrides.map((o) => (o.id === extra.overrideId ? { ...o, invoiceId } : o)) : s.sales_overrides,
                }));
            },

            /* ---------- Returns ---------- */

            /**
             * lines: [{ medicineId, baseQty, amount }]. condition 'good' → back to sellable batch (+movement 'Sales Return');
             * 'damaged' | 'expired' → quarantine. refund: 'cash' | 'due' | 'exchange'.
             */
            // noReceipt: "রসিদ ছাড়া ফেরত" — invoiceId null; a good item goes back to stock only into the batch the counter
            // picked (line.batch), otherwise the stock is left alone (nobody knows which batch it was).
            saveSaleReturn: ({ invoiceId, customerId, lines, reason, condition, refund, note, noReceipt = false }) => {
                const id = nextId('RT');
                const st0 = getState();
                const sale0 = invoiceId ? (st0.sales || []).find((x) => x.id === invoiceId) : null;
                const amount = refundAmount(sale0, st0.sales_returns || [], lines.reduce((a, l) => a + l.amount, 0));
                const { dueCut, back } = returnMoney(sale0, st0.sales_returns || [], amount);
                if (!back && refund !== 'due') refund = 'due'; // nothing was paid → nothing to hand back
                setState((s) => {
                    let batches = s.batches.map((b) => ({ ...b }));
                    const moves = [];
                    const quarantine = [];
                    let bid = Math.max(0, ...batches.map((b) => b.id)) + 1;
                    for (const l of lines) {
                        const sold = invoiceId ? s.movements.find((m) => m.ref === invoiceId && m.medicineId === l.medicineId) : null;
                        const live = batches.filter((b) => b.medicineId === l.medicineId && new Date(b.expiry) >= new Date());
                        let target = (l.batch && batches.find((b) => b.medicineId === l.medicineId && b.batch === l.batch)) || (sold && live.find((b) => b.batch === sold.batch)) || live.sort((a, b) => b.expiry.localeCompare(a.expiry))[0];
                        if (noReceipt && condition === 'good' && !l.batch) continue; // money back, stock untouched
                        if (condition === 'good') {
                            if (!target) {
                                const med = s.medicines.find((m) => m.id === l.medicineId);
                                target = { id: bid++, medicineId: l.medicineId, batch: `RET${bid}`, expiry: daysFromNow(180), qty: 0, cost: med?.cost || 0 };
                                batches = [...batches, target];
                            }
                            target.qty += l.baseQty;
                            moves.push({ id: nextId('MV'), at: now(), medicineId: l.medicineId, batch: target.batch, qty: l.baseQty, type: 'Sales Return', ref: id });
                        } else {
                            quarantine.push({ id: nextId('QR'), at: now(), medicineId: l.medicineId, batch: sold?.batch || target?.batch || '—', baseQty: l.baseQty, reason: condition, ref: id, status: 'held' });
                        }
                    }
                    let next = {
                        ...s,
                        batches,
                        movements: [...moves, ...s.movements],
                        sales_quarantine: [...quarantine, ...s.sales_quarantine],
                        sales_returns: [{ id, at: now(), invoiceId, customerId, lines, reason, condition, refund, amount, dueCut, back, note, ...(noReceipt ? { noReceipt: true } : {}), by: s.session?.userName || 'Hasan Ali', byId: s.session?.staffId }, ...s.sales_returns],
                        sales: s.sales.map((x) => {
                            if (x.id !== invoiceId) return x;
                            const returned = { ...(x.returned || {}) };
                            lines.forEach((l) => (returned[l.medicineId] = (returned[l.medicineId] || 0) + l.baseQty));
                            return { ...x, returned };
                        }),
                    };
                    // the bill's own unpaid part always comes off the customer's due; the paid part goes back the chosen way
                    const offDue = dueCut + (refund === 'due' ? back : 0);
                    if (offDue > 0) next.customers = s.customers.map((c) => (c.id === customerId ? { ...c, due: Math.max(0, c.due - offDue) } : c));
                    if (refund === 'cash' && back > 0) next = { ...next, ...addCashRow(next, 'out', back, `Return refund ${id}`) };
                    return next;
                });
                const where = condition !== 'good' ? 'বিক্রি বন্ধ রাখা হলো' : noReceipt && !lines.some((l) => l.batch) ? 'টাকা ফেরত — স্টক বদলায়নি' : 'স্টকে ফিরেছে';
                notify(`ফেরত ${id} — ${where}`);
                return { id, amount, dueCut, back, refund };
            },

            setQuarantineStatus: (id, status) => {
                setState((s) => ({ ...s, sales_quarantine: s.sales_quarantine.map((q) => (q.id === id ? { ...q, status } : q)) }));
                notify(status === 'supplier' ? 'সাপ্লায়ার ফেরতের লিস্টে যোগ হলো' : 'নষ্ট করার হিসাব রাখা হলো (কারণসহ)');
            },

            /* ---------- Register ---------- */

            /** auto: opened by the day-close automation (carried cash from the auto-closed day); silent: no toast. */
            registerOpen: (openingCash, by = 'Hasan Ali', { auto, silent, at, note } = {}) => {
                setState((s) => ({ ...s, register: { openedAt: at || now(), openingCash, cashIn: 0, cashOut: 0, status: 'open', openedBy: by, ...(auto ? { auto: true } : {}), ...(note ? { openNote: note } : {}) } }));
                if (!silent) notify(`ক্যাশ খোলা হয়েছে — শুরুর টাকা ${'৳' + openingCash}`);
            },

            registerCash: (type, amount, reason, by) => {
                setState((s) => ({ ...s, ...addCashRow(s, type, amount, reason, by) }));
                notify(type === 'in' ? `ড্রয়ারে ৳${amount} ঢোকানো লেখা হলো` : `ড্রয়ার থেকে ৳${amount} তোলা লেখা হলো`);
            },

            /** at: when the day ended (auto close of an earlier day uses that day's closing time); silent: no toast. */
            registerClose: (summary, { at, silent } = {}) => {
                const id = nextId('CL');
                const when = at || now();
                setState((s) => ({
                    ...s,
                    register: { ...s.register, status: 'closed', closedAt: when },
                    sales_closings: [{ id, date: when.slice(0, 10), closedAt: when, openedAt: s.register.openedAt, closedBy: s.session?.userName || 'Hasan Ali', closedById: s.session?.staffId, ...summary }, ...s.sales_closings],
                }));
                // the owner closing himself gets no SMS (DayClose.jsx) — the toast says only what really happened
                if (!silent) notify(summary.uncounted ? 'দিনশেষ হয়েছে — টাকা গোনা হয়নি, পরে গুনে মেলানো যায়' : ['owner', 'co_owner'].includes(getState().session?.role) ? 'দিনশেষ হয়েছে — হিসাব মিলিয়ে রাখা হলো' : 'দিনশেষ হয়েছে — মালিক অ্যাপে হিসাব দেখবেন');
                return id;
            },

            /** Count an auto-closed ("গোনা হয়নি") day later: the real difference becomes known. */
            registerRecount: (closingId, counted, reason) => {
                setState((s) => ({
                    ...s,
                    sales_closings: s.sales_closings.map((c) => (c.id === closingId ? { ...c, counted, diff: Math.round((counted - (c.expected || 0)) * 100) / 100, diffReason: reason || c.diffReason, uncounted: false, recountedAt: now(), recountedBy: s.session?.userName || 'Hasan Ali' } : c)),
                }));
                notify('দিনের হিসাব গুনে মেলানো হলো');
            },

            /** The owner's night summary went for this day (YYYY-MM-DD) — never twice. */
            sales_markOwnerSummary: (dayKey) => setState((s) => ({ ...s, sales_ownerSummaryOn: dayKey })),

            /* ---------- Catalog ---------- */

            /** med: full medicine object without id. submit → also queued for Admin review. */
            addCatalogMedicine: (med, { submit = false } = {}) => {
                const s0 = getState();
                const id = shopMedId(s0.medicines, submit ? null : med.globalId); // from the master → the master's id; own medicine → 10000+
                setState((s) => ({
                    ...s,
                    medicines: [...s.medicines, { ...med, id, submitted: submit || undefined }],
                    sales_masterSubmissions: submit ? pushSubmission(s, { kind: 'medicine', medicineId: id, name: med.brand, generic: med.generic, strength: med.strength, form: med.form, company: med.company, mrp: med.mrp }) : s.sales_masterSubmissions,
                }));
                notify(submit ? `${med.brand} যোগ হয়েছে — Admin অনুমোদনের অপেক্ষায়` : `${med.brand} আপনার ওষুধের লিস্টে যোগ হলো (স্টক ০)`);
                return id;
            },

            updateCatalogMedicine: (id, patch) => {
                setState((s) => {
                    const m0 = s.medicines.find((m) => m.id === id);
                    // An MRP change from the medicine page is a price change too: history + audit, old batches keep their price.
                    const mrpChanged = patch.mrp != null && m0 && Number(patch.mrp) !== Number(m0.mrp);
                    return {
                        ...s,
                        medicines: s.medicines.map((m) => (m.id === id ? { ...m, ...patch } : m)),
                        ...(mrpChanged
                            ? {
                                  batches: s.batches.map((b) => (b.medicineId === id && b.mrp == null ? { ...b, mrp: m0.mrp } : b)),
                                  sales_priceHistory: [{ id: nextId('PU'), at: now(), company: m0.company, scope: 'new_batches', note: 'ওষুধের পাতা থেকে', changes: [{ medicineId: id, brand: m0.brand, old: m0.mrp, new: Number(patch.mrp) }], by: s.session?.userName }, ...(s.sales_priceHistory || [])],
                                  stk_audit: [auditRow(s, 'Price update', `${m0.brand} ${m0.mrp}→${patch.mrp} (ওষুধের পাতা)`), ...(s.stk_audit || [])],
                              }
                            : {}),
                    };
                });
                notify('ওষুধের তথ্য আপডেট হয়েছে');
            },

            addCustomUnit: (name, bn, submit) => {
                const id = nextId('CU');
                setState((s) => ({
                    ...s,
                    sales_customUnits: [...s.sales_customUnits, { id, name, bn: bn || name, status: submit ? 'Pending' : 'Private', mappedTo: null }],
                    sales_masterSubmissions: submit ? pushSubmission(s, { kind: 'unit', name }) : s.sales_masterSubmissions,
                }));
                notify(submit ? `"${name}" ইউনিট Admin-এ পাঠানো হয়েছে` : `"${name}" শুধু আপনার দোকানে ব্যবহারযোগ্য`);
            },

            submitCustomUnit: (id) => {
                setState((s) => {
                    const u = s.sales_customUnits.find((x) => x.id === id);
                    return {
                        ...s,
                        sales_customUnits: s.sales_customUnits.map((x) => (x.id === id ? { ...x, status: 'Pending' } : x)),
                        sales_masterSubmissions: pushSubmission(s, { kind: 'unit', name: u?.name || '' }),
                    };
                });
                notify('Admin-এ অনুমোদনের জন্য পাঠানো হয়েছে');
            },

            /** New packaging version. Stock stays in base units; past sales keep their own baseQty. */
            addPackVersion: (medicineId, pack, note) => {
                setState((s) => {
                    const med = s.medicines.find((m) => m.id === medicineId);
                    const list = s.sales_packVersions[medicineId] || [{ v: 1, at: null, pack: med.pack, note: 'প্রথম ভার্সন' }];
                    const sell = med.sell.filter((u) => pack.some((p) => p.unit === u));
                    return {
                        ...s,
                        medicines: s.medicines.map((m) => (m.id === medicineId ? { ...m, pack, sell: sell.length ? sell : [pack[pack.length - 1].unit] } : m)),
                        sales_packVersions: { ...s.sales_packVersions, [medicineId]: [...list, { v: list.length + 1, at: now(), pack, note }] },
                    };
                });
                notify('নতুন প্যাকেট ভার্সন সেভ — পুরোনো হিসাব বদলায়নি');
            },

            /** changes: [{ medicineId, brand, old, new }] (MRP per base unit) */
            // scope 'new_batches': batches already in the shop keep the MRP printed on them (stamped now if missing);
            //   the catalog MRP becomes the new one → used for batches bought from now on.
            // scope 'all': every batch in stock is re-priced now (never above what is printed — the owner's call).
            applyPriceUpdate: ({ company, changes, scope, note }) => {
                const id = nextId('PU');
                const map = Object.fromEntries(changes.map((c) => [c.medicineId, c.new]));
                setState((s) => ({
                    ...s,
                    batches: s.batches.map((b) => {
                        if (map[b.medicineId] == null) return b;
                        if (scope === 'all') return { ...b, mrp: map[b.medicineId] };
                        return b.mrp != null ? b : { ...b, mrp: s.medicines.find((m) => m.id === b.medicineId)?.mrp };
                    }),
                    medicines: s.medicines.map((m) => (map[m.id] != null ? { ...m, mrp: map[m.id] } : m)),
                    sales_priceHistory: [{ id, at: now(), company, scope, note, changes, by: s.session?.userName }, ...s.sales_priceHistory],
                    stk_audit: [auditRow(s, 'Price update', `${company} · ${changes.length}টি · ${scope === 'all' ? 'সব স্টক' : 'নতুন ব্যাচ'} · ${changes.map((c) => `${c.brand} ${c.old}→${c.new}`).join(', ')}`), ...(s.stk_audit || [])],
                }));
                notify(scope === 'all' ? `${changes.length}টি ওষুধের MRP বদলেছে — দোকানের সব স্টকে নতুন দাম` : `${changes.length}টি ওষুধের MRP বদলেছে — পুরোনো ব্যাচ পুরোনো দামে, নতুন কেনা ব্যাচ নতুন দামে`);
                return id;
            },

            /** rows: [{ medicineId, batch, expiry, baseQty, costPerBase }] → new batches + 'Opening' movements. */
            // rows: { medicineId | newMed (+ submit), batch, expiry, baseQty, costPerBase }. newMed = a medicine the shop
            // did not have yet (from the Global Master, or written by the shop → submit = Admin review); the same newMed
            // object on several rows is created once. Cost feeds the weighted average (applyWac) like a purchase.
            importOpeningStock: (rows, source = 'excel', { file } = {}) => {
                const id = nextId('OPN');
                const created = new Set(rows.filter((r) => !r.medicineId).map((r) => r.newMed)).size; // outside the updater (StrictMode runs it twice)
                setState((s) => {
                    let medicines = [...s.medicines];
                    let subs = s.sales_masterSubmissions;
                    const made = new Map();
                    const medIdOf = (r) => {
                        if (r.medicineId) return r.medicineId;
                        if (!made.has(r.newMed)) {
                            const med = { ...r.newMed, id: shopMedId(medicines, r.submit ? null : r.newMed.globalId), submitted: r.submit || undefined };
                            medicines.push(med);
                            made.set(r.newMed, med.id);
                            if (r.submit) subs = pushSubmission({ ...s, sales_masterSubmissions: subs }, { kind: 'medicine', medicineId: med.id, name: med.brand, generic: med.generic, strength: med.strength, form: med.form, company: med.company, mrp: med.mrp, note: 'শুরুর স্টকের ফাইল থেকে' });
                        }
                        return made.get(r.newMed);
                    };
                    let bid = Math.max(0, ...s.batches.map((b) => b.id)) + 1;
                    const newBatches = rows.map((r) => ({ id: bid++, medicineId: medIdOf(r), batch: r.batch, expiry: r.expiry, qty: r.baseQty, cost: r.costPerBase }));
                    medicines = applyWac(medicines, s.batches, newBatches.map((b) => ({ medicineId: b.medicineId, qty: b.qty, cost: b.cost })));
                    const moves = newBatches.map((b) => ({ id: nextId('MV'), at: now(), medicineId: b.medicineId, batch: b.batch, qty: b.qty, type: 'Opening', ref: id }));
                    const value = newBatches.reduce((a, b) => a + b.qty * b.cost, 0);
                    return {
                        ...s,
                        medicines,
                        sales_masterSubmissions: subs,
                        batches: [...s.batches, ...newBatches],
                        movements: [...moves, ...s.movements],
                        sales_imports: [{ id, at: now(), source, file, rows: rows.length, newMeds: created, value: Math.round(value) }, ...(s.sales_imports || [])],
                    };
                });
                notify(`${rows.length}টি ব্যাচ শুরুর স্টক হিসেবে যোগ হয়েছে${created ? ` — ${created}টা নতুন ওষুধ লিস্টে উঠেছে` : ''}`);
                return id;
            },

            /* ---------- Counter & sales (P1) ---------- */

            /** Audit row into the Staff/Settings audit log, by the logged-in user. */
            sales_audit: (action, detail) => {
                setState((s) => ({ ...s, stk_audit: [auditRow(s, action, detail), ...(s.stk_audit || [])] }));
            },

            /**
             * Quick add at the counter / Customers. Returns the new numeric id.
             * openingDue = বাকি carried over from the paper khata (same shape as aw_importKhata: due + openingDue + since,
             * so the customer's বাকির খাতা shows one "আগের বাকি" line). address / photo optional (photo = small data URL;
             * real build: POST /media → photoUrl).
             */
            sales_addCustomer: ({ name, phone, limit = 0, discountPct = 0, openingDue = 0, address = '', photo = '' }) => {
                const s0 = getState();
                const clean = digits(phone);
                const dup = clean && s0.customers.find((c) => digits(c.phone) === clean);
                if (dup) {
                    notify(`${dup.name} আগে থেকেই আছেন — বাছাই করা হলো`, 'info');
                    return dup.id;
                }
                const id = Math.max(0, ...s0.customers.map((c) => c.id)) + 1;
                const old = Math.max(0, Math.round((Number(openingDue) || 0) * 100) / 100);
                // phone saved the same way as the rest of the list: 01799-123456
                const row = { id, name: name.trim(), phone: clean.length === 11 ? `${clean.slice(0, 5)}-${clean.slice(5)}` : phone.trim(), due: old, limit: Number(limit) || 0, createdAt: now() };
                if (old) Object.assign(row, { openingDue: old, since: localDay(), source: 'manual' }); // a calendar day, like the seed (a late-day timestamp read as "-১ দিন")
                if (address.trim()) row.address = address.trim();
                if (photo) row.photo = photo;
                setState((s) => ({
                    ...s,
                    customers: [...s.customers, row],
                    sales_customerTerms: { ...s.sales_customerTerms, [id]: { discountPct: Number(discountPct) || 0 } },
                }));
                notify(`নতুন কাস্টমার ${name} যোগ হয়েছে${old ? ` — আগের বাকি ${taka(old)}` : ''}`);
                return id;
            },

            /**
             * patch: { name?, phone?, address?, photo?, limit?, discountPct?, openingDue? }
             * openingDue = the corrected old-khata due: the difference moves the due (never below 0) and is written to the
             * audit — the khata's "আগের বাকি" line follows by itself. Returns false when the phone belongs to someone else.
             */
            /** The app account on this phone is a different person (shared / recycled number): the shop's customer is
             *  kept apart — its fields are the shop's again. relink = undo. POST /pharmacy/customers/{id}/app-link { linked } */
            sales_setAppLink: (id, linked) => {
                setState((s) => ({ ...s, customers: s.customers.map((c) => (c.id === id ? { ...c, appUnlinked: !linked } : c)) }));
                notify(linked ? 'আবার অ্যাপের সাথে জোড়া হলো — নাম, ফোন কাস্টমার নিজে বদলাবেন' : 'অ্যাপের সাথে জোড়া খোলা হলো — এখন এই কাস্টমারের তথ্য দোকান বদলাতে পারবে');
            },

            sales_updateCustomer: (id, patch) => {
                const { discountPct, openingDue, ...rest } = patch;
                const s0 = getState();
                // the customer's own fields are not the shop's to change once they are on the app (any screen, any key) —
                // the server refuses them the same way (PATCH /pharmacy/customers/{id} → 403 for those fields)
                if (customerApp(s0, s0.customers.find((c) => c.id === id))) for (const k of CUSTOMER_OWN_FIELDS) delete rest[k];
                if (rest.nickname != null) rest.nickname = rest.nickname.trim();
                const clean = digits(rest.phone);
                const dup = clean && s0.customers.find((c) => c.id !== id && digits(c.phone) === clean);
                if (dup) {
                    notify(`এই নম্বর ${dup.name}-এর — অন্য নম্বর দিন`, 'error');
                    return false;
                }
                if (rest.name != null) rest.name = rest.name.trim();
                if (rest.phone != null) rest.phone = rest.phone.trim();
                if (rest.address != null) rest.address = rest.address.trim();
                const bump = (c) => {
                    if (openingDue == null) return {};
                    const next = Math.max(0, Math.round((Number(openingDue) || 0) * 100) / 100);
                    const diff = Math.round((next - (c.openingDue || 0)) * 100) / 100;
                    if (!diff) return {};
                    const due = Math.max(0, Math.round((c.due + diff) * 100) / 100);
                    return { openingDue: next, due, since: due > 0.009 ? c.since || localDay() : c.since };
                };
                setState((s) => ({
                    ...s,
                    customers: s.customers.map((c) => (c.id === id ? { ...c, ...rest, ...bump(c) } : c)),
                    sales_customerTerms: discountPct != null ? { ...s.sales_customerTerms, [id]: { ...(s.sales_customerTerms[id] || {}), discountPct: Number(discountPct) || 0 } } : s.sales_customerTerms,
                    // only what changed; the photo is logged as "changed", never its data
                    stk_audit: (() => {
                        const c = s.customers.find((x) => x.id === id);
                        const was = { ...c, discountPct: s.sales_customerTerms[id]?.discountPct || 0, openingDue: c?.openingDue || 0 };
                        const changed = Object.entries(patch).filter(([k, v]) => String(v ?? '') !== String(was[k] ?? '') && !(k === 'openingDue' && Number(v) === Number(was[k])));
                        if (!changed.length) return s.stk_audit;
                        const text = changed.map(([k, v]) => (k === 'photo' ? `photo ${v ? 'changed' : 'removed'}` : `${k}: ${was[k] ?? ''} → ${v}`)).join(', ');
                        return [auditRow(s, 'Customer edit', `${c?.name}: ${text}`), ...(s.stk_audit || [])];
                    })(),
                }));
                notify('কাস্টমারের তথ্য আপডেট হয়েছে');
                return true;
            },

            /** rows: dispensing register rows without id/at. Written right after completeSale. */
            sales_recordDispensing: (rows) => {
                if (!rows?.length) return;
                setState((s) => ({ ...s, reg_dispensing: [...rows.map((r) => ({ id: nextId('DSP'), at: now(), ...r })), ...(s.reg_dispensing || [])] }));
            },

            /** COD online order: the rider / patient paid on delivery → the sale becomes paid (cash in today's drawer). */
            sales_codCollected: (invoiceId, method = 'Cash') => {
                const sale = getState().sales.find((x) => x.id === invoiceId);
                if (!sale || sale.cod?.status !== 'pending') return;
                setState((s) => ({
                    ...s,
                    sales: s.sales.map((x) => (x.id === invoiceId ? { ...x, paid: x.total, method, cod: { ...x.cod, status: 'collected', at: now() } } : x)),
                    stk_audit: [auditRow(s, 'COD collected', `${invoiceId} ৳${sale.total} (${method})`), ...(s.stk_audit || [])],
                }));
            },

            /** Void a whole invoice: stock back to the batches it came from (+movement 'Void'), due reversed, audit. */
            // refund (bill from an EARLIER day whose money already went into that day's closing):
            //   'cash' → paid back from today's drawer (Cash out row, day close expects less) ·
            //   'advance' → kept as the customer's advance, comes off their next bill · 'none' → settled outside the app.
            // A bill from today needs nothing: day close already ignores voided bills, so the drawer expects less.
            sales_voidSale: (invoiceId, reason, { refund = 'cash' } = {}) => {
                const s0 = getState();
                const sale = s0.sales.find((x) => x.id === invoiceId);
                if (!sale || sale.voided) return;
                const by = s0.session?.userName || 'Hasan Ali';
                const earlier = new Date(sale.at).toDateString() !== new Date().toDateString();
                const back = earlier ? Math.max(0, Number(sale.paid) || 0) : 0;
                setState((s) => {
                    let batches = s.batches.map((b) => ({ ...b }));
                    let bid = Math.max(0, ...batches.map((b) => b.id)) + 1;
                    const sold = s.movements.filter((m) => m.ref === invoiceId && m.type === 'Sale');
                    const back = sold.length
                        ? sold.map((m) => ({ medicineId: m.medicineId, batch: m.batch, qty: -m.qty }))
                        : (sale.lines?.length ? sale.lines : s.sales_seedLines?.[invoiceId] || []).map((l) => ({ medicineId: l.medicineId, batch: null, qty: l.baseQty }));
                    const moves = [];
                    for (const r of back) {
                        let target = r.batch ? batches.find((b) => b.medicineId === r.medicineId && b.batch === r.batch) : null;
                        if (!target) target = batches.filter((b) => b.medicineId === r.medicineId && new Date(b.expiry) >= new Date()).sort((a, b) => b.expiry.localeCompare(a.expiry))[0];
                        if (!target) {
                            const med = s.medicines.find((m) => m.id === r.medicineId);
                            target = { id: bid++, medicineId: r.medicineId, batch: `VOID${bid}`, expiry: daysFromNow(180), qty: 0, cost: med?.cost || 0 };
                            batches = [...batches, target];
                        }
                        target.qty += r.qty;
                        moves.push({ id: nextId('MV'), at: now(), medicineId: r.medicineId, batch: target.batch, qty: r.qty, type: 'Void', ref: invoiceId, reason });
                    }
                    const due = sale.cod?.status === 'pending' ? 0 : Math.max(0, sale.total - sale.paid); // COD was never the customer's বাকি
                    const toAdvance = back > 0 && refund === 'advance' && sale.customerId;
                    const next = {
                        ...s,
                        batches,
                        movements: [...moves, ...s.movements],
                        customers: s.customers.map((c) => (c.id === sale.customerId ? { ...c, ...(due > 0 ? { due: Math.max(0, c.due - due) } : {}), ...(toAdvance ? { advance: (c.advance || 0) + back } : {}) } : c)),
                        sales: s.sales.map((x) => (x.id === invoiceId ? { ...x, voided: { at: now(), by, reason, ...(back ? { refund, refundAmount: back } : {}) } } : x)),
                        reg_dispensing: (s.reg_dispensing || []).map((r) => (r.invoiceId === invoiceId ? { ...r, voided: true } : r)),
                        sales_voids: [{ id: nextId('VD'), at: now(), invoiceId, reason, by, amount: sale.total, ...(back ? { refund, refundAmount: back } : {}) }, ...(s.sales_voids || [])],
                        stk_staff: (s.stk_staff || []).map((u) => (u.name === by ? { ...u, voids: (u.voids || 0) + 1 } : u)),
                        stk_audit: [auditRow(s, 'Void', `${invoiceId} ${reason} — ৳${sale.total}${back ? ` · ফেরত ৳${back} (${refund})` : ''}`), ...(s.stk_audit || [])],
                    };
                    return back > 0 && refund === 'cash' ? { ...next, ...addCashRow(next, 'out', back, `বাতিল বিলের টাকা ফেরত — ${invoiceId}`, by) } : next;
                });
                notify(
                    back > 0
                        ? refund === 'cash'
                            ? `${invoiceId} বাতিল — ৳${back} ড্রয়ার থেকে ফেরত দিন (আজকের হিসাবে "তোলা টাকা / ফেরত"-এ যোগ হলো)`
                            : refund === 'advance'
                              ? `${invoiceId} বাতিল — ৳${back} কাস্টমারের অগ্রিমে জমা, পরের বিলে নিজে থেকে কাটবে`
                              : `${invoiceId} বাতিল — টাকা অ্যাপের বাইরে মেটানো হয়েছে বলে লেখা হলো`
                        : `${invoiceId} বাতিল — স্টক ব্যাচে ফিরেছে, অডিটে রাখা হলো`,
                );
            },

            /** Records an SMS in the log (real app: SMS gateway). */
            sales_sendSms: ({ to, phone, kind, text, ref }, { silent = false } = {}) => {
                // No internet: keep it in the offline queue — sent when the counter syncs.
                if (isOffline(getState())) {
                    setState((s) => ({ ...s, sales_offQueue: [...(s.sales_offQueue || []), { id: nextId('OQ'), at: now(), kind: 'sms', ref, label: `SMS ${to}`, sms: { to, phone, kind, text, ref } }] }));
                    if (!silent) notify(`নেট নেই — SMS (${to}) নেট এলে পাঠানো হবে`, 'info');
                    return null;
                }
                const id = nextId('SMS');
                // the wallet decides (lib/smsWallet.js, metered in the store) — say the truth when nothing is left
                const s0 = getState();
                const payer = payerOf(s0, { kind, ref });
                const empty = kind !== 'otp' && metered(s0, payer) && walletOf(s0, payer).empty;
                setState((s) => ({ ...s, sales_smsLog: [{ id, at: now(), to, phone, kind, text, ref }, ...(s.sales_smsLog || [])] }));
                if (empty) notify('SMS শেষ — এটা যায়নি। সেটিং → মেসেজ ও জানানো থেকে SMS প্যাক কিনুন', 'error');
                else if (!silent) notify(`SMS পাঠানো হয়েছে — ${to}${phone ? ` (${phone})` : ''}`);
                return id;
            },

            /** rows: [{ to, phone, kind, text, ref }] */
            sales_sendBulkSms: (rows) => {
                // metering is central (store.jsx → meterSms); here we only say the truth about what went
                const s0 = getState();
                const payer = rows[0] ? payerOf(s0, rows[0]) : null;
                const blocked = payer && metered(s0, payer) ? Math.max(0, rows.length - walletOf(s0, payer).left) : 0;
                setState((s) => ({ ...s, sales_smsLog: [...rows.map((r) => ({ id: nextId('SMS'), at: now(), ...r })), ...(s.sales_smsLog || [])] }));
                const bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
                if (blocked) notify(`${bn(rows.length - blocked)} জনকে গেছে, ${bn(blocked)} জনকে যায়নি — SMS শেষ। সেটিং → মেসেজ ও জানানো থেকে প্যাক কিনুন`, blocked === rows.length ? 'error' : 'info');
                else notify(`${bn(rows.length)} জনকে SMS পাঠানো হয়েছে`);
            },

            /** rows: [{ invoiceId, customerId, name, phone, medicineId, daysSupply, remindOn }] */
            sales_addRefills: (rows) => {
                setState((s) => ({ ...s, sales_refills: [...rows.map((r) => ({ id: nextId('RF'), at: now(), status: 'scheduled', ...r })), ...(s.sales_refills || [])] }));
                notify(`${rows.length}টি রিফিল চালু — শেষ হওয়ার আগে জানানো হবে (অ্যাপে থাকলে অ্যাপে, নইলে SMS)`);
            },

            /** Refill told (the daily job or the shop's "জানান"): the record gets sentAt; app notices (free) are listed for the day page. items: [{ key, refillId, to, via: 'app'|'sms', text }] */
            sales_refillNotified: (items) => {
                if (!items.length) return;
                const at = now();
                setState((s) => ({
                    ...s,
                    sales_refills: (s.sales_refills || []).map((r) => (items.some((x) => x.refillId === r.id) ? { ...r, status: 'sent', sentAt: at } : r)),
                    sales_appNotices: [...items.filter((x) => x.via === 'app').map((x) => ({ id: nextId('AN'), at, kind: 'refill', to: x.to, text: x.text, ref: x.key })), ...(s.sales_appNotices || [])].slice(0, 300),
                }));
            },

            sales_setRefillStatus: (id, status) => {
                setState((s) => ({ ...s, sales_refills: s.sales_refills.map((r) => (r.id === id ? { ...r, status, sentAt: status === 'sent' ? now() : r.sentAt } : r)) }));
            },

            /** Demo "নেট বন্ধ / চালু" switch. Going online starts the sync on the POS screen. */
            sales_setOffline: (offline) => {
                setState((s) => ({ ...s, sales_offline: offline }));
                notify(offline ? 'নেট বন্ধ (ডেমো) — বিক্রি চলবে, নেট এলে সব মিলবে' : 'নেট চালু — অফলাইনের কাজ মিলছে…', offline ? 'info' : 'success');
            },

            /** Browser connection state (navigator.onLine + online/offline events). Silent. */
            sales_setNetDown: (down) => {
                if (!!getState().sales_netDown === !!down) return;
                setState((s) => ({ ...s, sales_netDown: !!down }));
            },

            /** Next offline invoice number for this counter: C1-OFF-0001, C1-OFF-0002 … */
            sales_nextOfflineId: () => {
                const n = (getState().sales_offSeq || 0) + 1;
                setState((s) => ({ ...s, sales_offSeq: n }));
                return `${OFFLINE_COUNTER}-OFF-${String(n).padStart(4, '0')}`;
            },

            /** A sale finished without internet → queue it. oversold = lines sold beyond the stock this device knew. */
            sales_queueSale: ({ invoiceId, amount, oversold = [] }) => {
                setState((s) => ({ ...s, sales_offQueue: [...(s.sales_offQueue || []), { id: nextId('OQ'), at: now(), kind: 'sale', ref: invoiceId, amount, label: invoiceId, oversold }] }));
            },

            /**
             * Uploads queue items (demo: instant). Sale → pendingSync cleared; SMS → sent (into the SMS log);
             * a sale that sold more than stock → owner alert "স্টক মেলান". Returns { sales, sms, alerts } counts.
             */
            sales_syncBatch: (ids) => {
                const s0 = getState();
                const items = (s0.sales_offQueue || []).filter((q) => ids.includes(q.id));
                if (!items.length) return { sales: 0, sms: 0, alerts: 0 };
                const saleIds = new Set(items.filter((q) => q.kind === 'sale').map((q) => q.ref));
                const sms = items.filter((q) => q.kind === 'sms' && q.sms).map((q) => ({ id: nextId('SMS'), at: now(), ...q.sms, queuedAt: q.at }));
                const alerts = items.flatMap((q) => (q.oversold || []).map((o) => ({ id: nextId('SA'), at: now(), invoiceId: q.ref, medicineId: o.medicineId, short: o.short, status: 'open' })));
                setState((s) => {
                    const left = (s.sales_offQueue || []).filter((q) => !ids.includes(q.id));
                    return {
                        ...s,
                        sales: s.sales.map((x) => (saleIds.has(x.id) ? { ...x, pendingSync: false, syncedAt: now() } : x)),
                        sales_smsLog: [...sms, ...(s.sales_smsLog || [])],
                        sales_stockAlerts: [...alerts, ...(s.sales_stockAlerts || [])],
                        sales_offQueue: left,
                        sales_lastSyncAt: left.length ? s.sales_lastSyncAt : now(),
                        stk_audit: alerts.length ? [auditRow(s, 'Offline oversell', alerts.map((a) => `${a.invoiceId}: ${s.medicines.find((m) => m.id === a.medicineId)?.brand} +${a.short}`).join(', ')), ...(s.stk_audit || [])] : s.stk_audit,
                    };
                });
                if (alerts.length) notify(`স্টক মেলান — অফলাইনে ${alerts.length}টি ওষুধ স্টকের বেশি বিক্রি হয়েছে, মালিককে জানানো হলো`, 'error');
                return { sales: saleIds.size, sms: sms.length, alerts: alerts.length };
            },

            /** Owner fixed the count for a "স্টক মেলান" alert. */
            sales_resolveStockAlert: (id) => {
                setState((s) => ({ ...s, sales_stockAlerts: (s.sales_stockAlerts || []).map((a) => (a.id === id ? { ...a, status: 'done', doneAt: now() } : a)) }));
            },

            /** Clears pendingSync flags (real app: uploads queued invoices). */
            sales_syncPending: () => {
                const n = getState().sales.filter((x) => x.pendingSync).length;
                setState((s) => ({ ...s, sales: s.sales.map((x) => (x.pendingSync ? { ...x, pendingSync: false, syncedAt: now() } : x)) }));
                notify(n ? `${n}টি অফলাইন বিক্রি সার্ভারে পাঠানো হয়েছে` : 'পাঠানোর কিছু নেই', n ? 'success' : 'info');
            },

            sales_linkBarcode: (code, medicineId, unit) => {
                const by = getState().session?.userName || 'Hasan Ali';
                setState((s) => ({ ...s, sales_barcodeLinks: [{ code, medicineId, unit, at: now(), by }, ...(s.sales_barcodeLinks || []).filter((b) => b.code !== code)] }));
                notify(`বারকোড ${code} লিংক হয়েছে`);
            },

            /** Insert or update a quotation. */
            sales_saveQuote: (q) => {
                const id = q.id || nextId('QT');
                setState((s) => {
                    const exists = s.sales_quotes.some((x) => x.id === id);
                    const row = { status: 'draft', at: now(), ...q, id };
                    return { ...s, sales_quotes: exists ? s.sales_quotes.map((x) => (x.id === id ? { ...x, ...row } : x)) : [row, ...s.sales_quotes] };
                });
                notify(q.id ? 'কোটেশন আপডেট হয়েছে' : `কোটেশন ${id} তৈরি হয়েছে`);
                return id;
            },

            sales_setQuoteStatus: (id, status, patch = {}) => {
                setState((s) => ({ ...s, sales_quotes: s.sales_quotes.map((x) => (x.id === id ? { ...x, ...patch, status } : x)) }));
            },
        };
    },
};
