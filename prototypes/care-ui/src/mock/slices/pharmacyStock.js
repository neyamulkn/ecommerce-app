// Slice owned by: Agent B — Pharmacy purchasing, inventory, staff, reports, settings.
// Contract: seed() returns NEW state keys (prefix them to avoid clashes);
// actions(api) returns functions. api = { setState, getState, notify, nextId, deductFefo }.
// Actions may update shared keys (e.g. batches, movements, prescriptions) with setState(s => ...).
//
// All keys here are prefixed `stk_`. Quantities are BASE units unless a field says `unit`.

//
// P2 additions (stock / purchase / suppliers / registers):
//   stk_shortExpiry      short-expiry stock-in alerts  { id, at, source:'purchase'|'grn', ref, medicineId, batch, expiry, days, reason, by }
//   stk_sellFirst        sell-first push to POS        { id, at, medicineId, batchId, batch, expiry, discPct, active }
//   stk_challans         supplier return challans      { id, at, supplierId, basis:'mrp'|'cost'|'landing', landingPct, lines:[{ medicineId, batch, expiry, baseQty, kind:'expired'|'breakage'|'near_expiry', rate, value, qrId? }], total, status:'sent'|'claimed'|'credited'|'rejected', credit }
//   stk_liquidations     dead stock on Stock Network   { id, at, medicineId, batchId, batch, expiry, baseQty, discPct, rate, validTill, status:'listed'|'sold'|'withdrawn', inquiries:[{ id, pharmacy, area, baseQty, at, status }] }
//   stk_platformSuppliers distributors on the platform { id, name, area, companies, phone, rating, sameDay }
//   stk_connectRequests  { id, at, platformId, note, status:'pending'|'connected'|'declined', supplierId?, decidedAt?, terms?, reason? } — cancel = row removed
//   stk_supplierTerms    { [supplierId]: { creditLimit, termsDays, deals:[{ id, medicineId, unit, rate, note, validTill }] } }
//   stk_extraRacks       racks with no medicine yet    ['Z-01', ...]
//   stk_destruction      destruction register          { id, at, medicineId, batch, expiry, baseQty, value, method, witness, ref }
//   stk_requestLog       unknown-request decisions     { id, at, requestId, action, detail }
//   stk_staff[].posMode  POS add mode per person: 'easy' (confirm box every add, default) | 'fast' (tap = add) — see posModeOf()
// Quarantine rows go into the shared `sales_quarantine` (pharmacySales) with status held → supplier/disposed/released.

import { outletLimitOf, seatLimit, seatUsers, seatsOf } from '../../lib/seats';
import { planListOf, planOf } from '../../lib/planList';
import { daysFromNow, daysUntil, fmtNum, unitBase } from '../../lib/format';
import { applyWac } from '../../lib/stock';
import { shopMedId } from '../../lib/master';
import { findLocation, nameOf } from '../../lib/locations';
import { myLocOf, distanceKm } from '../../lib/geo';
import { sharesBook, supCredit, supPaid } from '../supplierSync';
import { supplierUser } from '../trade';
import { pairKey } from './tradeChat';
import { workOf, setWork, outletStockOf, outletName, outletLimit } from '../../lib/outlets';

/** Supplier due may go below zero = advance paid to the supplier ("সাপ্লায়ারের কাছে পাবেন"); never clamped. */
const round2 = (n) => Math.round(n * 100) / 100;

const now = () => new Date().toISOString();
const at = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

/* ---------- shared constants for Agent B screens ---------- */

export const PAY_METHODS = ['Cash', 'bKash', 'Nagad', 'Bank', 'Card'];
// Cheque: no account moves when it is written — the bank goes down only when the cheque clears (stk_chequeStep).
// Every counter method lands in a real account (Card settles to the bank, a cheque is deposited in the bank, COD is cash).
export const METHOD_ACCOUNT = { Cash: 'cash', bKash: 'bkash', Nagad: 'nagad', Rocket: 'rocket', Bank: 'bank', Card: 'bank', Cheque: 'bank', COD: 'cash' };

// 'Owner use' = the owner took shop medicine for home / family — stock goes down at cost as the owner's drawing (not a shop loss)
export const ADJ_REASONS = ['Physical Count', 'Damage', 'Lost', 'Correction', 'Expired', 'Opening', 'Owner use'];
// মেয়াদ কাছে / শেষ → মেয়াদ ক্লেইম (one door: return challan, credit tracked, counted in the loss card)
export const RETURN_REASONS = ['ভুল ওষুধ এসেছে', 'ভাঙা / ড্যামেজ', 'অতিরিক্ত অর্ডার', 'দাম মেলেনি'];
export const EXTERNAL_REASONS = ['অন্য সাপ্লায়ার থেকে কিনেছি', 'কোম্পানি ডিপো থেকে এনেছি', 'পাশের ফার্মেসি থেকে নিয়েছি', 'আর দরকার নেই'];

// Permission-role keys. They equal session.role with a capital first letter (P1 `permRole`), e.g. sales_staff → Sales_staff.
// Display names come from `ROLE_LABEL` / `ROLE_BN` in the session slice (`permToRole`).
export const ROLES = ['Owner', 'Co_owner', 'General_manager', 'Branch_manager', 'Manager', 'Pharmacist', 'Accountant', 'Inventory_manager', 'Purchase_manager', 'Store', 'Cashier', 'Sales_staff'];
export const PERMS = [
    { key: 'price_override', label: 'Price override', sensitive: true },
    { key: 'discount_cap', label: 'Discount above cap', sensitive: true },
    { key: 'below_cost', label: 'Below-cost sale', sensitive: true },
    { key: 'void', label: 'Void invoice', sensitive: true },
    { key: 'return', label: 'Sales return', sensitive: true },
    { key: 'stock_adjust', label: 'Stock adjustment', sensitive: true },
    { key: 'view_cost', label: 'View cost / profit', sensitive: true },
    { key: 'approve_purchase', label: 'Purchase approval', sensitive: false },
    { key: 'approve_transfer', label: 'Transfer approval', sensitive: false },
    { key: 'approve_expense', label: 'Expense approval', sensitive: false },
    { key: 'close_register', label: 'Close register', sensitive: false },
    { key: 'credit_limit', label: 'Credit sale above limit', sensitive: true },
    { key: 'batch_change', label: 'Change batch at POS (not FEFO)', sensitive: true },
];

const allOn = Object.fromEntries(PERMS.map((p) => [p.key, true]));
const none = Object.fromEntries(PERMS.map((p) => [p.key, false]));

/** Default permission matrix (chat 16 roles). Also used to fill roles missing from an older saved `stk_perms`. */
export const DEFAULT_PERMS = {
    Owner: { ...allOn },
    Co_owner: { ...allOn },
    General_manager: { ...allOn, below_cost: false },
    Branch_manager: { ...allOn, below_cost: false, approve_purchase: false },
    Manager: { ...allOn, below_cost: false },
    Pharmacist: { ...none, return: true, view_cost: false, discount_cap: true, batch_change: true },
    Accountant: { ...none, view_cost: true, approve_expense: true, close_register: true },
    Inventory_manager: { ...none, stock_adjust: true, approve_transfer: true, view_cost: true },
    Purchase_manager: { ...none, approve_purchase: true, view_cost: true },
    Store: { ...none, stock_adjust: true, approve_transfer: false },
    Cashier: { ...none, close_register: true },
    Sales_staff: { ...none },
};

// Pharmacy plan features. The PRICE lives only in Admin → "ফি ও প্ল্যান" — read it with planPrice(s, `pharmacy_${id}`) (slices/fees.js).
export const PLANS = [
    { id: 'starter', name: 'Starter', features: ['১ আউটলেট, ২ ইউজার', 'POS + স্টক + পারচেজ', 'বেসিক রিপোর্ট'] },
    { id: 'pro', name: 'Pro', features: ['১ আউটলেট, ৮ ইউজার', 'Supplier network + Goods Receive', 'Stock Count, Expiry Claim', 'সব রিপোর্ট + Staff permission'] },
    { id: 'enterprise', name: 'Enterprise', features: ['একাধিক আউটলেট + Warehouse', 'Transfer + Central purchase', 'Advanced audit, API', 'Dedicated support'] },
];

export const ADDONS = [
    { key: 'ai_scan', name: 'AI Scan', desc: 'ইনভয়েস / প্রেসক্রিপশন ছবি থেকে লাইন তৈরি', price: 300 },
    { key: 'ai_care', name: 'AI Care', desc: 'কাউন্টারে Care Case সহায়তা (ফার্মাসিস্ট সিদ্ধান্ত নেবেন)', price: 500 },
    { key: 'sms', name: 'SMS credit', desc: '১০০০ SMS — রিমাইন্ডার, বাকি, রিকোয়েস্ট', price: 350 },
    { key: 'learning', name: 'Learning', desc: 'স্টাফ ট্রেনিং কোর্স ও কুইজ', price: 200 },
    { key: 'ai_business', name: 'AI Business Assistant', desc: 'মালিক প্রশ্ন করবেন — লাভ, খরচ, স্টক; সংখ্যা আসবে হিসাব থেকে, AI শুধু ব্যাখ্যা করবে', price: 400 },
    { key: 'accounting', name: 'Advanced Accounting', desc: 'Chart of accounts, P&L, Balance sheet', price: 600 },
];

export const SHORT_EXPIRY_REASONS = ['সাপ্লায়ার মেয়াদের আগে ফেরত নেবে (লিখিত)', 'দ্রুত বিক্রি হয় — সময়ের মধ্যে শেষ হবে', 'বাড়তি ডিসকাউন্ট / স্কিম দিয়েছে', 'অন্য কোথাও পাওয়া যাচ্ছে না'];
export const REQUEST_END = {
    cancelled: { label: 'Cancelled', bn: 'বাতিল', tone: 'slate' },
    unable: { label: 'Unable to source', bn: 'জোগাড় করা যায়নি', tone: 'red' },
    sourced_elsewhere: { label: 'Sourced elsewhere', bn: 'অন্য জায়গা থেকে নিয়েছে', tone: 'blue' },
    // same generic + strength given instead (pharmacist checked) — the sale happened, so it is NOT lost demand (Gemini 2026-11-21)
    substituted: { label: 'Gave an alternative', bn: 'বিকল্প দিয়েছি', tone: 'green' },
};
export const CHALLAN_BASIS = { mrp: 'MRP', cost: 'Purchase rate', landing: 'Landing cost' };
export const DESTRUCTION_METHODS = ['DGDA প্রতিনিধির উপস্থিতিতে পোড়ানো', 'কোম্পানি প্রতিনিধিকে হস্তান্তর', 'অনুমোদিত waste contractor'];

/** কম মেয়াদের limit (months) — default 6, editable from purchase screen / settings. */
export const shortExpiryMonths = (settings) => settings?.inventory?.shortExpiryMonths ?? 6;

/** Demo dispensing-register rows used only when P1's `reg_dispensing` is still empty. */
const dAt = (d, h, m = 0) => {
    const x = new Date();
    x.setDate(x.getDate() + d);
    x.setHours(h, m, 0, 0);
    return x.toISOString();
};
export const DEMO_DISPENSING = [
    { id: 'DR-P2-1', at: dAt(0, 10, 12), invoiceId: 'INV-1043', medicineId: 16, qty: 10, unit: 'Tablet', patientName: 'মোছা. সালমা খাতুন', patientPhone: '01712-908070', prescriber: 'Dr. Farhana Islam (Psychiatry)', prescriberReg: 'BMDC A-45120', rxRef: 'RX-7Q2K', rxId: null, controlled: true, pharmacist: 'Sumi' },
    { id: 'DR-P2-2', at: dAt(0, 11, 5), invoiceId: 'INV-1044', medicineId: 9, qty: 30, unit: 'Tablet', patientName: 'Rokeya Begum', patientPhone: '01822-556677', prescriber: 'Dr. Mahmudul Hasan', prescriberReg: 'BMDC A-31877', rxRef: 'Paper Rx', rxId: null, controlled: false, pharmacist: 'Sumi' },
    { id: 'DR-P2-3', at: dAt(-1, 18, 30), invoiceId: 'INV-1036', medicineId: 15, qty: 3, unit: 'Tablet', patientName: 'Abdul Karim', patientPhone: '01711-223344', prescriber: 'Dr. Nusrat Jahan', prescriberReg: 'BMDC A-52310', rxRef: 'RX-3MX9', rxId: null, controlled: false, pharmacist: 'Hasan Ali' },
    { id: 'DR-P2-4', at: dAt(-2, 12, 40), invoiceId: 'INV-1029', medicineId: 16, qty: 20, unit: 'Tablet', patientName: 'মো. রফিকুল ইসলাম', patientPhone: '01933-121212', prescriber: 'Dr. Farhana Islam (Psychiatry)', prescriberReg: 'BMDC A-45120', rxRef: 'Paper Rx #2231', rxId: null, controlled: true, pharmacist: 'Sumi' },
    { id: 'DR-P2-5', at: dAt(-3, 17, 15), invoiceId: 'INV-1018', medicineId: 10, qty: 30, unit: 'Tablet', patientName: 'Md. Selim', patientPhone: '01933-889900', prescriber: 'Dr. A. K. Azad (Cardiology)', prescriberReg: 'BMDC A-22091', rxRef: 'RX-8PL1', rxId: null, controlled: false, pharmacist: 'Hasan Ali' },
    { id: 'DR-P2-6', at: dAt(-5, 20, 5), invoiceId: 'INV-1004', medicineId: 7, qty: 10, unit: 'Tablet', patientName: 'Nasrin Akter', patientPhone: '01644-112299', prescriber: 'Dr. Mahmudul Hasan', prescriberReg: 'BMDC A-31877', rxRef: 'Paper Rx', rxId: null, controlled: false, pharmacist: 'Sumi' },
];

/** Account id used for a payment method. */
/**
 * Kinds of money account a shop can have (owner adds the ones it really uses — Admin list later).
 * method = the counter / payment word kept on sales and payments ("bKash"), kind = how it behaves.
 */
export const ACCOUNT_TYPES = [
    { type: 'mfs', bn: 'মোবাইল ব্যাংকিং' },
    { type: 'bank', bn: 'ব্যাংক' },
];
export const typeBn = (t) => (t === 'cash' ? 'ক্যাশ' : ACCOUNT_TYPES.find((x) => x.type === t)?.bn || t);

/**
 * The word a sale / payment carries for an account: old demo accounts keep their brand word ("bKash"), every account the
 * owner adds uses its own id — so any provider (Upay, Tap, mCash, a second bKash number, any bank) works without a list.
 */
export const payKey = (a) => a.method || a.id;
const WORD_BN = { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Upay: 'উপায়', Bank: 'ব্যাংক', Card: 'কার্ড', Due: 'বাকি', Split: 'ভাগে', Cheque: 'চেক', COD: 'ক্যাশ অন ডেলিভারি' };
/** Counter buttons: cash + every account turned on and marked "কাউন্টারে" (its own name) + card when a bank has the machine. */
export function counterMethods(accounts = []) {
    const on = accounts.filter((a) => a.active !== false);
    const keys = ['Cash', ...on.filter((a) => a.id !== 'cash' && a.counter).map(payKey)];
    if (on.some((a) => a.card)) keys.push('Card');
    return [...new Set(keys)];
}
/** Label of a payment word / account id — the owner's account name (Cash, Card, বাকি, ভাগে stay short words). */
export const methodLabel = (m, accounts = []) => {
    if (m === 'Cash' || WORD_BN[m] && !accounts.some((a) => payKey(a) === m && a.id !== 'cash')) return WORD_BN[m] || m;
    const a = accounts.find((x) => payKey(x) === m && x.counter) || accounts.find((x) => payKey(x) === m || x.id === m);
    return a?.name || WORD_BN[m] || m;
};
/** Mobile money (TrxID box at the counter, "TrxID নেই" check at day close). */
export const isMobileMethod = (m, accounts = []) => ['bKash', 'Nagad', 'Rocket', 'Upay'].includes(m) || accounts.some((a) => payKey(a) === m && a.type === 'mfs');
/** Every non-cash word a sale might carry (all accounts ever added + the old words + Card). */
export const nonCashKeys = (accounts = []) => [...new Set(['bKash', 'Nagad', 'Rocket', 'Card', 'Bank', ...accounts.map(payKey)])].filter((k) => k !== 'Cash');
/** Charge % for money received by this method: Settings → charges first, else the account's own %. */
export const chargePctOf = (m, accounts = [], charges = {}) => charges[m] ?? (m === 'Card' ? accounts.find((a) => a.card) : accounts.find((a) => payKey(a) === m))?.chargePct ?? 0;
const legacyMethod = (a) => a.method || ({ cash: 'Cash', bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', bank: 'Bank' }[a.id]) || 'Bank';
/** The payment word of an account id (or the word itself) — for labels, MFS charge %, the supplier's book. */
export const methodOf = (idOrMethod, accounts = []) => {
    const a = accounts.find((x) => x.id === idOrMethod);
    return a ? legacyMethod(a) : idOrMethod;
};
/**
 * Which money account a payment lands in. method may be an account id (a picker that lists the shop's own accounts)
 * or a payment word: then the account of that kind marked "কাউন্টারে" (counter), else the first one turned on.
 * Card → the bank account that has the card machine. Unknown → cash. accounts = state.stk_accounts.
 */
export const accountFor = (method, accounts) => {
    if (!accounts?.length) return METHOD_ACCOUNT[method] || 'cash';
    if (accounts.some((a) => a.id === method)) return method;
    const on = accounts.filter((a) => a.active !== false);
    if (method === 'Card' || method === 'Cheque') return (on.find((a) => a.card) || on.find((a) => legacyMethod(a) === 'Bank'))?.id || 'cash';
    if (method === 'COD') return 'cash';
    const same = on.filter((a) => legacyMethod(a) === method);
    return (same.find((a) => a.counter) || same[0])?.id || METHOD_ACCOUNT[method] || 'cash';
};

/* ---------- seed ---------- */

const seed = () => ({
    stk_schemes: [
        { id: 'SCH-1', supplierId: 1, medicineId: 1, unit: 'Box', buyQty: 10, freeQty: 1, note: '১০ Box কিনলে ১ Box ফ্রি (Beximco trade offer)', validTill: daysFromNow(25) },
        { id: 'SCH-2', supplierId: 1, medicineId: 3, unit: 'Box', buyQty: 5, freeQty: 1, note: '৫ Box Seclo-তে ১ Box বোনাস', validTill: daysFromNow(40) },
        { id: 'SCH-3', supplierId: 2, medicineId: 4, unit: 'Box', buyQty: 6, freeQty: 1, note: 'Sergel ৬+১', validTill: daysFromNow(18) },
        { id: 'SCH-4', supplierId: 5, medicineId: 13, unit: 'Box', buyQty: 10, freeQty: 2, note: 'Orsaline ১০ Box এ ২ Box ফ্রি', validTill: daysFromNow(60) },
    ],
    stk_payments: [
        { id: 'PAY-79', at: at(-4, 12, 0), dir: 'out', partyType: 'supplier', partyId: 4, amount: 12000, method: 'Cheque', ref: 'চেক 0045521', note: 'পরের তারিখের চেক' },
        { id: 'PAY-78', at: at(-9, 12, 0), dir: 'out', partyType: 'supplier', partyId: 2, amount: 4000, method: 'Cheque', ref: 'চেক 0045519', note: '' },
        { id: 'PAY-81', at: at(-1, 18, 20), dir: 'out', partyType: 'supplier', partyId: 1, amount: 15000, method: 'Bank', ref: 'RMD-5311', note: 'পুরোনো বিল শোধ' },
        { id: 'PAY-82', at: at(-2, 11, 0), dir: 'out', partyType: 'supplier', partyId: 2, amount: 5000, method: 'bKash', ref: '', note: '' },
        { id: 'PAY-83', at: at(0, 10, 15), dir: 'in', partyType: 'customer', partyId: 3, amount: 500, method: 'Cash', ref: '', note: 'বাকি থেকে জমা' },
        { id: 'PAY-84', at: at(-1, 19, 40), dir: 'in', partyType: 'customer', partyId: 1, amount: 800, method: 'bKash', ref: '', note: '' },
    ],
    stk_pastPurchases: [
        // Older purchases (before this demo session) so ledgers/returns have history.
        { id: 'PUR-1931', supplierId: 1, invoice: 'RMD-5490', total: 3020, paid: 0, at: at(-3, 16, 0), lines: [{ medicineId: 1, unit: 'Box', qty: 20, rate: 102, batch: 'NP2408' }, { medicineId: 3, unit: 'Box', qty: 2, rate: 490, batch: 'SC2405' }] },
        { id: 'PUR-1912', supplierId: 1, invoice: 'RMD-5402', total: 15585, paid: 0, at: at(-12, 14, 30), lines: [{ medicineId: 6, unit: 'Box', qty: 3, rate: 365, batch: 'FX2406' }, { medicineId: 2, unit: 'Box', qty: 5, rate: 210, batch: 'NX2402' }, { medicineId: 9, unit: 'Box', qty: 8, rate: 320, batch: 'CM2404' }, { medicineId: 15, unit: 'Box', qty: 10, rate: 396, batch: 'ZX2503' }, { medicineId: 24, unit: 'Box', qty: 10, rate: 320, batch: 'NB2504' }, { medicineId: 27, unit: 'Box', qty: 10, rate: 192, batch: 'BX2504' }, { medicineId: 32, unit: 'Box', qty: 8, rate: 120, batch: 'AD2503' }, { medicineId: 11, unit: 'Box', qty: 5, rate: 168, batch: 'CV2402' }] },
        { id: 'PUR-1868', supplierId: 1, invoice: 'RMD-5311', total: 15000, paid: 15000, at: at(-24, 15, 0), lines: [{ medicineId: 2, unit: 'Box', qty: 3, rate: 210, batch: 'NX2402' }, { medicineId: 6, unit: 'Box', qty: 10, rate: 365, batch: 'FX2406' }, { medicineId: 9, unit: 'Box', qty: 8, rate: 320, batch: 'CM2404' }, { medicineId: 8, unit: 'Box', qty: 10, rate: 444, batch: 'AZ2404' }, { medicineId: 27, unit: 'Box', qty: 10, rate: 192, batch: 'BX2504' }, { medicineId: 32, unit: 'Box', qty: 8, rate: 120, batch: 'AD2503' }, { medicineId: 11, unit: 'Box', qty: 5, rate: 168, batch: 'CV2402' }] },
        { id: 'PUR-1902', supplierId: 2, invoice: 'ABC-2231', total: 11200, paid: 5000, at: at(-9, 13, 0), lines: [{ medicineId: 5, unit: 'Box', qty: 8, rate: 285, batch: 'MX2401' }, { medicineId: 4, unit: 'Box', qty: 15, rate: 336, batch: 'SG2403' }, { medicineId: 22, unit: 'Box', qty: 20, rate: 194, batch: 'FN2505' }] },
        { id: 'PUR-1877', supplierId: 4, invoice: 'KE-118', total: 28000, paid: 0, at: at(-28, 12, 0), lines: [{ medicineId: 7, unit: 'Box', qty: 12, rate: 384, batch: 'MN2310' }, { medicineId: 10, unit: 'Box', qty: 12, rate: 192, batch: 'BS2312' }, { medicineId: 17, unit: 'Box', qty: 12, rate: 414, batch: 'TD2504' }, { medicineId: 18, unit: 'Box', qty: 12, rate: 432, batch: 'AZ2502' }, { medicineId: 23, unit: 'Box', qty: 12, rate: 243, batch: 'EM2501' }, { medicineId: 25, unit: 'Box', qty: 8, rate: 410, batch: 'PN2503' }, { medicineId: 26, unit: 'Box', qty: 12, rate: 200, batch: 'OD2502' }, { medicineId: 31, unit: 'Box', qty: 12, rate: 195, batch: 'OS2502' }] },
        { id: 'PUR-1850', supplierId: 5, invoice: 'SMC-77', total: 1450, paid: 0, at: at(-40, 11, 0), lines: [{ medicineId: 13, unit: 'Box', qty: 10, rate: 100, batch: 'OR2405' }, { medicineId: 21, unit: 'Box', qty: 2, rate: 95, batch: 'IN2502' }, { medicineId: 34, unit: 'Box', qty: 4, rate: 65, batch: 'EC2505' }] },
    ],
    stk_purchaseReturns: [
        { id: 'PRT-12', at: at(-5, 15, 0), supplierId: 1, purchaseId: 'PUR-1912', medicineId: 2, batch: 'NX2402', baseQty: 50, value: 105, reason: 'ভাঙা / ড্যামেজ' },
    ],
    stk_claims: [
        { id: 'CLM-7', at: at(-12, 12, 0), supplierId: 4, medicineId: 10, batch: 'BS2210', baseQty: 30, value: 192, status: 'accepted', credit: 192, note: 'Incepta expiry claim', decidedAt: at(-6, 12, 0) },
        { id: 'CLM-8', at: at(-4, 12, 0), supplierId: 1, medicineId: 2, batch: 'NX2301', baseQty: 40, value: 84, status: 'submitted', note: '' },
    ],
    stk_statementResults: {},
    stk_adjustments: [
        { id: 'ADJ-22', at: at(-2, 21, 0), medicineId: 1, batch: 'NP2311', baseQty: -10, reason: 'Damage', note: 'এক স্ট্রিপ ছিঁড়ে গেছে', by: 'Sumi' },
        { id: 'ADJ-21', at: at(-2, 20, 10), medicineId: 11, batch: 'CV2402', baseQty: -15, reason: 'Damage', note: 'স্ট্রিপ ভিজে গেছে', by: 'Sumi' },
        { id: 'ADJ-20', at: at(-6, 21, 0), medicineId: 13, batch: 'OR2405', baseQty: 10, reason: 'Physical Count', note: 'মাসিক গণনা', by: 'Hasan Ali' },
    ],
    stk_counts: [],
    // Movement history from before this demo session (live rows go to shared `movements`).
    stk_movementHistory: [
        { id: 'MV-H1', at: at(-3, 16, 5), medicineId: 1, batch: 'NP2408', qty: 2000, type: 'Purchase', ref: 'PUR-1931' },
        { id: 'MV-H2', at: at(-3, 16, 5), medicineId: 3, batch: 'SC2405', qty: 200, type: 'Purchase', ref: 'PUR-1931' },
        { id: 'MV-H3', at: at(-2, 10, 0), medicineId: 1, batch: 'NP2408', qty: 500, type: 'Transfer In', ref: 'TRF-31' },
        { id: 'MV-H4', at: at(-2, 20, 10), medicineId: 11, batch: 'CV2402', qty: -15, type: 'Adjustment', ref: 'ADJ-21', reason: 'Damage' },
        { id: 'MV-H5', at: at(-5, 15, 0), medicineId: 2, batch: 'NX2402', qty: -50, type: 'Purchase Return', ref: 'PRT-12' },
        { id: 'MV-H6', at: at(-1, 18, 30), medicineId: 3, batch: 'SC2405', qty: -20, type: 'Sale', ref: 'INV-1036' },
        { id: 'MV-H7', at: at(-1, 19, 10), medicineId: 1, batch: 'NP2311', qty: -30, type: 'Sale', ref: 'INV-1037' },
        { id: 'MV-H8', at: at(-4, 12, 0), medicineId: 2, batch: 'NX2301', qty: -40, type: 'Expiry Claim', ref: 'CLM-8' },
        { id: 'MV-H9', at: at(-6, 21, 0), medicineId: 13, batch: 'OR2405', qty: 10, type: 'Adjustment', ref: 'ADJ-20', reason: 'Physical Count' },
        // নমুনা — Napa 500's ইতিহাস tab shows every kind of event (docs/pharmacy/medicine-timeline.md)
        { id: 'MV-H10', at: at(-1, 11, 20), medicineId: 1, batch: 'NP2311', qty: -20, type: 'Sale', ref: 'INV-1031' },
        { id: 'MV-H11', at: at(-1, 12, 5), medicineId: 1, batch: 'NP2311', qty: 10, type: 'Sales Return', ref: 'RET-7' },
        { id: 'MV-H12', at: at(-2, 21, 0), medicineId: 1, batch: 'NP2311', qty: -10, type: 'Adjustment', ref: 'ADJ-22', reason: 'Damage' },
        { id: 'MV-H13', at: at(-4, 9, 30), medicineId: 1, batch: 'NP2307', qty: -100, type: 'Quarantine', ref: 'QRN-3', reason: 'Expired' },
        { id: 'MV-H14', at: at(-8, 17, 40), medicineId: 1, batch: 'NP2311', qty: -50, type: 'Sale', ref: 'INV-1012' },
    ],
    stk_outlets: [
        { id: 'main', name: 'Main Outlet — Mirpur 10', type: 'outlet', address: 'Mirpur 10, Dhaka', manager: 'Hasan Ali' },
        { id: 'mirpur1', name: 'Mirpur 1 Branch', type: 'outlet', address: 'Mirpur 1, Dhaka', manager: 'Rafiq' },
        { id: 'warehouse', name: 'Central Warehouse', type: 'warehouse', address: 'Pallabi, Dhaka', manager: 'Jahid' },
    ],
    stk_outletStock: {
        mirpur1: { 1: 900, 3: 200, 6: 60, 9: 300, 11: 450, 12: 10 },
        warehouse: { 1: 6000, 2: 1200, 3: 2400, 4: 600, 5: 400, 6: 500, 9: 2000, 11: 3000, 12: 96, 13: 800 },
    },
    stk_transfers: [
        { id: 'TRF-31', at: at(-2, 10, 0), from: 'warehouse', to: 'main', status: 'received', lines: [{ medicineId: 1, unit: 'Box', qty: 5 }], log: [{ at: at(-2, 10, 0), text: 'খসড়া' }, { at: at(-2, 11, 0), text: 'বুঝে পেয়েছে' }] },
        { id: 'TRF-33', at: at(0, 9, 30), from: 'main', to: 'mirpur1', status: 'draft', lines: [{ medicineId: 6, unit: 'Strip', qty: 10 }, { medicineId: 3, unit: 'Strip', qty: 20 }], log: [{ at: at(0, 9, 30), text: 'খসড়া' }] },
    ],
    // Cheques written to suppliers (post-dated common): issued → cleared (bank −) | bounced (due comes back).
    stk_cheques: [
        { id: 'CHQ-7', at: at(-4, 12, 0), supplierId: 4, amount: 12000, no: '0045521', bank: 'DBBL', date: daysFromNow(1), status: 'issued' },
        { id: 'CHQ-6', at: at(-9, 12, 0), supplierId: 2, amount: 4000, no: '0045519', bank: 'DBBL', date: daysFromNow(-1), status: 'issued' },
    ],
    stk_accounts: [
        // The shop's own money accounts — the ONE list (Settings → টাকার অ্যাকাউন্ট): POS chips, every "কোথা থেকে / কোথায়"
        // picker, balances and the books read it. method = payment word; counter = the one of its kind the counter uses;
        // card = this bank has the card machine; active false = turned off (only at ৳0). Cash is always on.
        // v88: cash / bank / Nagad raised so the demo's month-start balances never dip below 0.
        { id: 'cash', name: 'ক্যাশ (দোকানের ড্রয়ার)', type: 'cash', method: 'Cash', active: true, counter: true, system: true, balance: 22450 },
        { id: 'bank', name: 'DBBL কারেন্ট', type: 'bank', method: 'Bank', number: '1051', active: true, counter: false, card: false, balance: 272300 },
        { id: 'bkash', name: 'বিকাশ মার্চেন্ট', type: 'mfs', method: 'bKash', number: '01811-000111', active: true, counter: true, balance: 23780 },
        { id: 'nagad', name: 'নগদ মার্চেন্ট', type: 'mfs', method: 'Nagad', number: '01811-000111', active: true, counter: true, balance: 15420 },
        { id: 'rocket', name: 'রকেট', type: 'mfs', method: 'Rocket', active: false, counter: true, balance: 0 },
        // নমুনা: a second bank used only for supplier payments (not at the counter)
        { id: 'acc-city', name: 'সিটি ব্যাংক সঞ্চয়ী', type: 'bank', method: 'Bank', number: '7720', active: true, counter: false, card: false, balance: 35000, demo: true },
    ],
    stk_doctorCredit: [
        { id: 'DC-1', name: 'Dr. Mahmudul Hasan (চেম্বার)', amount: 2350, since: daysFromNow(-10) },
        { id: 'DC-2', name: 'Abdur Rob (পল্লী চিকিৎসক)', amount: 980, since: daysFromNow(-5) },
    ],
    // Days since last sale (pre-demo history). A Sale movement in this session resets it to 0.
    stk_lastSold: { 1: 0, 2: 1, 3: 0, 4: 2, 5: 3, 6: 5, 7: 1, 8: 9, 9: 2, 10: 4, 11: 72, 12: 3, 13: 15, 14: 96 },
    stk_staff: [
        { id: 'U1', name: 'Hasan Ali', phone: '01811-000111', role: 'Owner', outlets: ['main', 'mirpur1', 'warehouse'], status: 'active', sales: 0, discounts: 0, voids: 0, returns: 0, posMode: 'fast' },
        { id: 'U2', name: 'Rahim', phone: '01722-334455', role: 'Cashier', outlets: ['main'], status: 'active', sales: 0, discounts: 640, voids: 2, returns: 1, posMode: 'easy' },
        { id: 'U3', name: 'Sumi', phone: '01933-556677', role: 'Pharmacist', outlets: ['main', 'mirpur1'], status: 'active', sales: 0, discounts: 310, voids: 0, returns: 2 },
        { id: 'U4', name: 'Rafiq', phone: '01644-778899', role: 'Manager', outlets: ['mirpur1'], status: 'active', sales: 0, discounts: 120, voids: 1, returns: 0 },
        { id: 'U5', name: 'Jahid', phone: '01555-990011', role: 'Store', outlets: ['warehouse'], status: 'active', sales: 0, discounts: 0, voids: 0, returns: 0 },
    ],
    stk_perms: Object.fromEntries(Object.entries(DEFAULT_PERMS).map(([k, v]) => [k, { ...v }])),
    stk_audit: [
        { id: 'AU-1', at: at(0, 9, 5), who: 'Rahim', action: 'Register open', detail: 'Opening cash ৳2,000' },
        { id: 'AU-2', at: at(0, 10, 40), who: 'Sumi', action: 'Discount above cap', detail: 'INV-1043 — 12% (cap 10%), Owner OTP' },
        { id: 'AU-3', at: at(-1, 20, 30), who: 'Rahim', action: 'Void', detail: 'INV-1038 ভুল কাস্টমার — ৳210' },
        { id: 'AU-4', at: at(-2, 20, 10), who: 'Sumi', action: 'Stock adjustment', detail: 'Ceevit 250 −15 Tablet (Damage)' },
    ],
    stk_settings: {
        profile: { name: 'Shifa Pharmacy', owner: 'Hasan Ali', phone: '01811-000111', address: 'House 12, Road 3, Mirpur 10, Dhaka', license: 'DL-DHK-2019-04512', licenseExpiry: daysFromNow(210), tin: '5521-8890-1123', bin: '000123456-0101' },
        pos: { negativeStock: false, discountCapPct: 10, cashierCapPct: 5, defaultCustomer: 'Walk-in Customer', roundTo: 1, shortcuts: true, holdLimit: 5, rxSkip: true, rxAsk: 'pay' },
        invoice: { printer: '80mm', header: 'Shifa Pharmacy — Mirpur 10', footer: 'ধন্যবাদ, আবার আসবেন। ওষুধ ফেরত ৭ দিনের মধ্যে, রসিদসহ।', showGeneric: true, qr: true },
        tax: { vatEnabled: true, vatPct: 5, inclusive: true, showOnInvoice: true },
        // batchMandatory left unset → follows the shop size (lib/shopSize.js batchRequiredOf); expiry is always required
        inventory: { fefo: true, blockExpiredSale: true, reorderAuto: true }, // "মেয়াদ কাছে" = expiryStages (lib/expiry.js)
        payments: { Cash: true, bKash: true, Nagad: true, Card: false, Bank: true, Due: true },
        notify: { sms: true, whatsapp: false, ownerDaily: true, ownerTime: '22:00', lowStock: true },
        backup: { auto: true, lastAt: at(0, 3, 0) },
    },
    stk_shortExpiry: [
        { id: 'SXA-1', at: at(-3, 16, 2), source: 'purchase', ref: 'PUR-1931', medicineId: 1, batch: 'NP2311', expiry: daysFromNow(48), days: 51, reason: 'সাপ্লায়ার মেয়াদের আগে ফেরত নেবে (লিখিত)', by: 'Hasan Ali' },
    ],
    stk_sellFirst: [],
    // Medicine given to a shop NOT on the app (Stock Network → "অ্যাপের বাইরের দোকান"):
    // { id, at, shopId, mode: 'borrow'|'credit'|'cash', lines: [{ medicineId, qty, unit, baseQty, takes: [{ batch, expiry, qty, cost }] }], amount, status: 'out'|'returned'|'done', by }
    stk_shopLends: [],
    stk_challans: [
        {
            id: 'CHL-5', at: at(-8, 13, 0), supplierId: 4, basis: 'cost', landingPct: 0, status: 'credited', credit: 120,
            lines: [{ medicineId: 7, batch: 'MN2208', expiry: daysFromNow(-20), baseQty: 10, kind: 'expired', rate: 12.8, value: 128 }],
            total: 128, decidedAt: at(-2, 12, 0),
        },
    ],
    stk_liquidations: [],
    stk_platformSuppliers: [
        { id: 'PS-1', name: 'Tasnim Pharma Distribution', area: 'Mirpur 10', companies: ['Square', 'Beximco', 'Radiant'], phone: '01713-202020', rating: 4.7, sameDay: true },
        { id: 'PS-2', name: 'Medi Link Traders', area: 'Pallabi', companies: ['Incepta', 'ACME', 'Opsonin'], phone: '01819-303030', rating: 4.4, sameDay: true },
        { id: 'PS-3', name: 'Renata Depot — Mirpur', area: 'Mirpur 1', companies: ['Renata'], phone: '01700-404040', rating: 4.8, sameDay: false },
        { id: 'PS-4', name: 'Eskayef Area Distributor', area: 'Kazipara', companies: ['SK+F', 'Eskayef'], phone: '01911-505050', rating: 4.2, sameDay: true },
        { id: 'PS-5', name: 'Popular Pharma Agency', area: 'Uttara', companies: ['Popular', 'Healthcare', 'Aristopharma'], phone: '01555-606060', rating: 4.1, sameDay: false },
        { id: 'PS-6', name: 'Radiant Distribution Point', area: 'Mirpur 11', companies: ['Radiant', 'Drug International'], phone: '01644-707070', rating: 4.5, sameDay: true },
    ],
    stk_connectRequests: [],
    // Supplier marketplace messages (pharmacy ↔ platform supplier, also before connecting): { [platformId]: [{ id, from: 'me'|'them', text, at, medicineId? }] }
    stk_supplierTerms: {
        1: {
            creditLimit: 50000, termsDays: 15,
            deals: [
                { id: 'HD-1', medicineId: 1, unit: 'Box', rate: 98, note: 'Hot deal: Napa 500 Box ৳৯৮ (সাধারণ ৳১০২)', validTill: daysFromNow(5) },
                { id: 'HD-2', medicineId: 6, unit: 'Box', rate: 350, note: 'Fexo 120 — ৩ Box নিলে ৫% ছাড়', validTill: daysFromNow(12) },
            ],
        },
        2: { creditLimit: 20000, termsDays: 7, deals: [{ id: 'HD-3', medicineId: 5, unit: 'Box', rate: 280, note: 'Maxpro 20 নতুন ব্যাচ — Exp ২০২৮', validTill: daysFromNow(9) }] },
        4: { creditLimit: 30000, termsDays: 30, deals: [] },
        5: { creditLimit: 5000, termsDays: 7, deals: [] },
    },
    stk_extraRacks: ['Z-01 (Fridge)'],
    stk_destruction: [
        { id: 'DST-3', at: at(-15, 11, 0), medicineId: 12, batch: 'NS2209', expiry: daysFromNow(-60), baseQty: 4, value: 132, method: 'কোম্পানি প্রতিনিধিকে হস্তান্তর', witness: 'MR Sohel Rana (Beximco)', ref: 'QR-090' },
    ],
    stk_requestLog: [],
    stk_plan: { current: 'enterprise', trial: true, trialDaysLeft: 9 }, // demo shop: 3 outlets + warehouse, ~15 staff = Enterprise (seats: lib/seats.js)
    stk_addons: { ai_scan: true, ai_care: true, sms: true, learning: false, accounting: false, ai_business: true },
});

/* ---------- helpers ---------- */

const pushAudit = (s, action, detail, who = 'Hasan Ali') => [{ id: `AU-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, at: now(), who, action, detail }, ...(s.stk_audit || [])];

const nextBatchId = (batches) => Math.max(0, ...batches.map((b) => b.id)) + 1;

/** Move money in or out of an account (by payment method). */
const moveAccount = (accounts, method, delta) => accounts.map((a) => (a.id === accountFor(method, accounts) ? { ...a, balance: Math.round((a.balance + delta) * 100) / 100 } : a));

/** Take qty from a specific batch (or FEFO from all batches incl. expired if batchId null). */
function takeFrom(batches, medicineId, baseQty, batchId, ref, nextId) {
    const moves = [];
    let need = baseQty;
    const pool = batchId ? batches.filter((b) => b.id === batchId) : batches.filter((b) => b.medicineId === medicineId && b.qty > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
    for (const b of pool) {
        if (need <= 0) break;
        const take = Math.min(b.qty, need);
        if (take <= 0) continue;
        b.qty -= take;
        need -= take;
        moves.push({ id: nextId('MV'), at: now(), medicineId: b.medicineId, batch: b.batch, qty: -take, type: ref.type, ref: ref.id, reason: ref.reason });
    }
    return { moves, short: need };
}

/** Add qty to a batch (existing id) or to the latest batch / a new batch. */
function addTo(batches, med, baseQty, batchId, ref, nextId, newBatch) {
    let b = batchId ? batches.find((x) => x.id === batchId) : null;
    if (!b && !newBatch) b = batches.filter((x) => x.medicineId === med.id).sort((a, c) => c.expiry.localeCompare(a.expiry))[0];
    if (!b) {
        b = { id: nextBatchId(batches), medicineId: med.id, batch: newBatch?.batch || `ADJ${Date.now() % 10000}`, expiry: newBatch?.expiry || daysFromNow(365), qty: 0, cost: med.cost };
        batches.push(b);
    }
    b.qty += baseQty;
    return { id: nextId('MV'), at: now(), medicineId: med.id, batch: b.batch, qty: baseQty, type: ref.type, ref: ref.id, reason: ref.reason };
}

/* ---------- actions ---------- */

/* ---------- transfer rules (shared by the action and the Transfers screen) ---------- */

const permKey = (role) => (role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Owner'); // 'co_owner' → 'Co_owner'
const canDo = (s, perm) => {
    const role = s.session?.role || 'owner';
    if (role === 'owner') return true;
    const key = permKey(role);
    return !!{ ...(DEFAULT_PERMS[key] || {}), ...(s.stk_perms?.[key] || {}) }[perm];
};
const BOSS = ['owner', 'co_owner'];

/** Cost value of a transfer and whether it carries a controlled medicine. */
export function transferValue(s, lines) {
    let value = 0;
    let controlled = false;
    for (const l of lines || []) {
        const m = (s.medicines || []).find((x) => x.id === l.medicineId);
        if (!m) continue;
        value += l.qty * (m.pack?.find((p) => p.unit === l.unit)?.base ?? 1) * (m.cost || 0);
        if (m.controlled) controlled = true;
    }
    return { value, controlled };
}

/** Settings → আউটলেট ও গুদাম: small, non-controlled transfers can skip approval (0 = always ask). */
const autoApproves = (s, value, controlled) => {
    const lim = Number(s.stk_settings?.transfer?.autoApproveBelow) || 0;
    return !controlled && lim > 0 && value <= lim;
};

/** Who may do the next step — and, if not, a plain-Bangla reason. */
export function transferRights(s, t) {
    const role = s.session?.role || 'owner';
    const me = s.session?.userName || 'Hasan Ali';
    const here = s.session?.outletId || 'main';
    const boss = BOSS.includes(role);
    const selfOk = boss && s.stk_settings?.transfer?.ownerSelfApprove !== false;
    const name = (id) => (s.stk_outlets || []).find((o) => o.id === id)?.name || id;
    const approveWhy = !canDo(s, 'approve_transfer')
        ? 'ট্রান্সফার অনুমোদনের অনুমতি আপনার নেই — ম্যানেজার বা মালিক অনুমোদন দেবেন'
        : t.createdBy && t.createdBy === me && !selfOk
          ? 'নিজের বানানো ট্রান্সফার নিজে অনুমোদন দেওয়া যায় না — অন্য ম্যানেজার বা মালিক দেবেন'
          : null;
    const dispatchWhy = boss || here === t.from || here === 'all' ? null : `${name(t.from)}-এর কর্মী মাল গুছিয়ে পাঠাবেন`;
    const receiveWhy = boss || here === t.to || here === 'all' ? null : `${name(t.to)}-এর কর্মী মাল গুনে "বুঝে পেয়েছি" দেবেন`;
    const cancelWhy = t.status === 'draft' || t.status === 'approved'
        ? t.createdBy === me || canDo(s, 'approve_transfer') ? null : 'যিনি বানিয়েছেন বা ম্যানেজার বাতিল করতে পারবেন'
        : boss ? null : 'পাঠানোর পরে শুধু মালিক বাতিল করতে পারবেন';
    return { approve: !approveWhy, approveWhy, dispatch: !dispatchWhy, dispatchWhy, receive: !receiveWhy, receiveWhy, cancel: !cancelWhy, cancelWhy };
}

const actions = ({ setState, getState, notify, nextId, deductFefo }) => ({
    /**
     * Record money in/out. partyType: customer | supplier | expense | other.
     * adjustDue=false only logs (e.g. the paid part of a purchase is already netted by savePurchase).
     */
    // billId: paid "for this bill" (কেনার খাতা) — billDues.js puts it on that bill first (real build: payment_allocations)
    stk_recordPayment: ({ dir, partyType, partyId, amount, method = 'Cash', ref = '', note = '', adjustDue = true, silent = false, pocket = false, billId = null }) => {
        const id = nextId('PAY');
        const colId = nextId('COL');
        setState((s) => ({
            ...s,
            stk_payments: [{ id, at: now(), dir, partyType, partyId, amount, method, ref, note, ...(pocket ? { pocket: true } : {}), ...(billId ? { billId } : {}) }, ...s.stk_payments],
            stk_accounts: moveAccount(s.stk_accounts, method, dir === 'in' ? amount : -amount),
            suppliers: adjustDue && partyType === 'supplier' ? s.suppliers.map((sp) => (sp.id === partyId ? { ...sp, due: round2(sp.due - amount) } : sp)) : s.suppliers,
            customers: adjustDue && partyType === 'customer' ? s.customers.map((c) => (c.id === partyId ? { ...c, due: Math.max(0, c.due - amount) } : c)) : s.customers,
            // Paying a connected supplier = a collection in its portal (purchase-time payments are written by savePurchase).
            ...(adjustDue && partyType === 'supplier' && dir === 'out' ? supPaid(s, { supplierId: partyId, amount, method: methodOf(method, s.stk_accounts), ref: ref || id, id: colId }) : {}),
        }));
        const via = (getState().stk_accounts?.find((a) => a.id === method)?.name || { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Bank: 'ব্যাংক', Card: 'কার্ড', Cheque: 'চেক' }[method] || method).replace(/\s*\(.*\)$/, ''); // "ক্যাশ (দোকানের ড্রয়ার)" → "ক্যাশ" inside the toast's own brackets
        if (!silent) notify(dir === 'in' ? `৳${amount} জমা (${via})` : `৳${amount} দেওয়া হলো (${via})${adjustDue && partyType === 'supplier' && sharesBook(partyId) ? ' — সাপ্লায়ারের খাতাতেও উঠেছে' : ''}`);
        return id;
    },

    /**
     * Pay a supplier by cheque (often post-dated). The supplier's due falls now (they accepted it), the bank
     * only when it clears; the app reminds before the date and asks "ক্লিয়ার হয়েছে?" after it.
     */
    stk_issueCheque: ({ supplierId, amount, no, bank = 'DBBL', date, billId = null }) => {
        const id = nextId('CHQ');
        const payId = nextId('PAY');
        const colId = nextId('COL');
        setState((s) => ({
            ...s,
            stk_cheques: [{ id, at: now(), supplierId, amount, no, bank, date, status: 'issued' }, ...(s.stk_cheques || [])],
            stk_payments: [{ id: payId, at: now(), dir: 'out', partyType: 'supplier', partyId: supplierId, amount, method: 'Cheque', ref: `চেক ${no}`, note: `তারিখ ${date}`, ...(billId ? { billId } : {}) }, ...s.stk_payments],
            suppliers: s.suppliers.map((sp) => (sp.id === supplierId ? { ...sp, due: round2(sp.due - amount) } : sp)),
            ...supPaid(s, { supplierId, amount, method: 'Cheque', ref: `চেক ${no} · ${date}`, id: colId }),
        }));
        notify(`চেক ${no} — ৳${amount}, তারিখ ${date}। আগের দিন মনে করিয়ে দেবে।`);
        return id;
    },

    /** Cheque result: cleared → bank −amount · bounced → the supplier's due comes back (both books). */
    stk_chequeStep: (chequeId, status) => {
        const c = (getState().stk_cheques || []).find((x) => x.id === chequeId);
        if (!c || c.status !== 'issued') return;
        setState((s) => ({
            ...s,
            stk_cheques: s.stk_cheques.map((x) => (x.id === chequeId ? { ...x, status, doneAt: now() } : x)),
            ...(status === 'cleared'
                ? { stk_accounts: moveAccount(s.stk_accounts, 'Bank', -c.amount) }
                : {
                      suppliers: s.suppliers.map((sp) => (sp.id === c.supplierId ? { ...sp, due: round2(sp.due + c.amount) } : sp)),
                      ...(c.supplierId === supplierUser
                          ? {
                                supplierOutletBook: (s.supplierOutletBook || []).map((o) => (o.id === 'o1' ? { ...o, outstanding: round2((o.outstanding || 0) + c.amount) } : o)),
                                sup_collections: (s.sup_collections || []).map((x) => (x.method === 'Cheque' && String(x.ref || '').includes(c.no) ? { ...x, status: 'bounced' } : x)),
                            }
                          : {}),
                  }),
        }));
        notify(status === 'cleared' ? `চেক ${c.no} ক্লিয়ার — ব্যাংক থেকে ৳${c.amount} গেছে` : `চেক ${c.no} ফেরত এসেছে — সাপ্লায়ারের দেনা আবার ৳${c.amount} বেড়েছে`, status === 'cleared' ? 'success' : 'error');
    },

    /**
     * A connected supplier wrote "Shifa paid ৳X" (e.g. the MR took cash). Nothing moves until we answer:
     * ঠিক আছে → our payment row + cash/bank out + both dues fall · মেলেনি → disputed, both books unchanged.
     */
    stk_answerSupplierCollection: (colId, ok) => {
        const c = (getState().sup_collections || []).find((x) => x.id === colId);
        if (!c || c.status !== 'pending') return;
        const payId = nextId('PAY');
        setState((s) => ({
            ...s,
            sup_collections: s.sup_collections.map((x) => (x.id === colId ? { ...x, status: ok ? 'confirmed' : 'disputed', answeredAt: now() } : x)),
            ...(ok
                ? {
                      stk_payments: [{ id: payId, at: now(), dir: 'out', partyType: 'supplier', partyId: supplierUser, amount: c.amount, method: c.method, ref: colId, note: `${c.by} নিয়েছে — নিশ্চিত` }, ...s.stk_payments],
                      stk_accounts: moveAccount(s.stk_accounts, c.method, -c.amount),
                      suppliers: s.suppliers.map((sp) => (sp.id === supplierUser ? { ...sp, due: round2(sp.due - c.amount) } : sp)),
                      supplierOutletBook: (s.supplierOutletBook || []).map((o) => (o.id === c.outletId ? { ...o, outstanding: Math.max(0, o.outstanding - c.amount) } : o)),
                  }
                : {}),
        }));
        notify(ok ? `৳${c.amount} মিলেছে — দুই খাতাতেই বাকি কমেছে` : 'মেলেনি জানানো হয়েছে — সাপ্লায়ার দেখবে, বাকি আগের মতো', ok ? 'success' : 'error');
    },

    /** Local supplier record (name + phone is enough). Opening balance becomes due. */
    /** opening: signed — > 0 we owe them, < 0 they owe us (advance). kind 'shop' = another pharmacy / market shop. */
    stk_addSupplier: ({ name, phone, opening = 0, companies = [], address = '', kind, silent }) => {
        const s0 = getState();
        const match = phone && s0.suppliers.find((s) => s.phone && s.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''));
        if (match) {
            notify(`এই নম্বর আগেই আছে: ${match.name}`, 'error');
            return match.id;
        }
        const id = Math.max(0, ...s0.suppliers.map((s) => s.id)) + 1;
        setState((s) => ({
            ...s,
            suppliers: [...s.suppliers, { id, name, phone, companies, status: 'local', preferred: false, due: opening, opening, ...(address.trim() ? { address: address.trim() } : {}), ...(kind ? { kind } : {}), lastPurchase: daysFromNow(0) }],
            stk_audit: pushAudit(s, 'Supplier added', `${name} (${phone})`),
        }));
        if (!silent) notify(kind === 'shop' ? `${name} যোগ হয়েছে` : 'সাপ্লায়ার সেভ হয়েছে — চাইলে অ্যাপে যুক্ত হওয়ার আমন্ত্রণ পাঠান');
        return id;
    },

    /**
     * Edit a supplier (owner 2026-11-25, same as customers). patch: { name?, phone?, address?, companies?, opening? }.
     * App-connected → name / phone belong to their account and are ignored here. opening = the corrected "আগের হিসাব"
     * (signed, + we owe): the difference moves the due — a typo fix, never a payment. Returns false when the phone is
     * someone else's. Only changed fields go to the audit.
     */
    stk_updateSupplier: (id, patch) => {
        const s0 = getState();
        const sp = s0.suppliers.find((x) => x.id === id);
        if (!sp) return false;
        const p = { ...patch };
        if (sp.status === 'connected') {
            delete p.name;
            delete p.phone;
        }
        const clean = String(p.phone || '').replace(/\D/g, '');
        const dup = clean && s0.suppliers.find((x) => x.id !== id && String(x.phone || '').replace(/\D/g, '') === clean);
        if (dup) {
            notify(`এই নম্বর ${dup.name}-এর — অন্য নম্বর দিন`, 'error');
            return false;
        }
        if (p.name != null) p.name = p.name.trim();
        if (p.phone != null) p.phone = p.phone.trim();
        if (p.address != null) p.address = p.address.trim();
        const next = { ...sp, ...p };
        if (p.opening != null) {
            const diff = Math.round(((Number(p.opening) || 0) - (sp.opening || 0)) * 100) / 100;
            next.opening = Number(p.opening) || 0;
            next.due = Math.round(((sp.due || 0) + diff) * 100) / 100;
        }
        const changed = Object.keys(p).filter((k) => JSON.stringify(sp[k] ?? '') !== JSON.stringify(next[k] ?? ''));
        if (!changed.length) return true;
        setState((s) => ({
            ...s,
            suppliers: s.suppliers.map((x) => (x.id === id ? next : x)),
            stk_audit: pushAudit(s, 'Supplier edit', `${sp.name}: ${changed.map((k) => `${k}: ${JSON.stringify(sp[k] ?? '')} → ${JSON.stringify(next[k])}`).join(', ')}`),
        }));
        notify('সাপ্লায়ারের তথ্য আপডেট হয়েছে');
        return true;
    },

    /**
     * "বাজার / অন্য দোকান থেকে কেনা": find the shop by name or phone, else create a local record on the fly
     * (kind 'shop', phone optional). No name → one shared "বাজার (নগদ কেনা)" record. Returns the supplier id.
     */
    stk_quickSource: ({ name = '', phone = '' }) => {
        const s0 = getState();
        const nm = name.trim() || 'বাজার (নগদ কেনা)';
        const ph = phone.replace(/\D/g, '');
        const hit = s0.suppliers.find((s) => s.name.toLowerCase() === nm.toLowerCase() || (ph && s.phone.replace(/\D/g, '') === ph));
        if (hit) return hit.id;
        const id = Math.max(0, ...s0.suppliers.map((s) => s.id)) + 1;
        setState((s) => ({
            ...s,
            suppliers: [...s.suppliers, { id, name: nm, phone: phone.trim(), companies: [], status: 'local', kind: 'shop', preferred: false, due: 0, lastPurchase: daysFromNow(0) }],
            stk_audit: pushAudit(s, 'Shop added from purchase', nm),
        }));
        return id;
    },

    /**
     * Give medicine to a shop that is not on the app. One net ledger per shop (its supplier row, kind 'shop'):
     *   credit → they owe us (due goes down, can go below 0) · cash → paid now (money in) · borrow → returned later in kind.
     * Stock leaves FEFO (expired / recalled never), batches remembered so a borrow comes back to the same batches.
     */
    stk_giveToShop: ({ shopId, mode, lines, amount = 0, method = 'Cash' }) => {
        const id = nextId('LND');
        const s0 = getState();
        const shop = s0.suppliers.find((x) => x.id === shopId);
        const batches = s0.batches.map((b) => ({ ...b }));
        const out = [];
        const moves = [];
        for (const l of lines) {
            let need = l.baseQty;
            const takes = [];
            const pool = batches.filter((b) => b.medicineId === l.medicineId && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).sort((a, b) => a.expiry.localeCompare(b.expiry));
            for (const b of pool) {
                if (need <= 0) break;
                const take = Math.min(need, b.qty);
                b.qty -= take;
                need -= take;
                takes.push({ batch: b.batch, expiry: b.expiry, qty: take, cost: b.cost });
                moves.push({ id: nextId('MV'), at: now(), medicineId: l.medicineId, batch: b.batch, qty: -take, type: mode === 'borrow' ? 'Lent (borrow)' : 'Given to shop', ref: id });
            }
            out.push({ ...l, baseQty: l.baseQty - need, takes });
        }
        const sum = round2(Number(amount) || 0);
        setState((s) => ({
            ...s,
            batches,
            movements: [...moves, ...s.movements],
            stk_shopLends: [{ id, at: now(), shopId, mode, lines: out, amount: mode === 'borrow' ? 0 : sum, status: mode === 'borrow' ? 'out' : 'done', by: s.session?.userName }, ...(s.stk_shopLends || [])],
            // credit → they owe us: the shop's net balance goes down (below 0 = they owe us)
            suppliers: mode === 'credit' ? s.suppliers.map((x) => (x.id === shopId ? { ...x, due: round2((x.due || 0) - sum) } : x)) : s.suppliers,
            ...(mode === 'cash' && sum > 0 ? { stk_payments: [{ id: nextId('PAY'), at: now(), dir: 'in', partyType: 'supplier', partyId: shopId, amount: sum, method, ref: id, note: 'দোকানকে ওষুধ দিয়ে নগদ' }, ...s.stk_payments], stk_accounts: moveAccount(s.stk_accounts, method, sum) } : {}),
        }));
        const short = out.filter((l, i) => l.baseQty < lines[i].baseQty).length;
        notify(`${shop?.name || 'দোকান'}-কে দেওয়া হলো — ${mode === 'borrow' ? 'ধার, ফেরত এলে স্টকে উঠবে' : mode === 'credit' ? `৳${sum} পাওনা খাতায় উঠল` : `৳${sum} নগদ পাওয়া গেল`}${short ? ` · ${short}টা ওষুধ স্টকে কম ছিল` : ''}`);
        return id;
    },

    /** A borrowed (ধার) give came back in kind → the same batches back into stock. */
    stk_shopReturn: (lendId) => {
        const s0 = getState();
        const lend = (s0.stk_shopLends || []).find((x) => x.id === lendId);
        if (!lend || lend.status !== 'out') return;
        setState((s) => {
            let batches = s.batches.map((b) => ({ ...b }));
            let bid = Math.max(0, ...batches.map((b) => b.id)) + 1;
            const moves = [];
            for (const l of lend.lines) for (const t of l.takes) {
                const hit = batches.find((b) => b.medicineId === l.medicineId && b.batch === t.batch);
                if (hit) hit.qty += t.qty;
                else batches.push({ id: bid++, medicineId: l.medicineId, batch: t.batch, expiry: t.expiry, qty: t.qty, cost: t.cost });
                moves.push({ id: nextId('MV'), at: now(), medicineId: l.medicineId, batch: t.batch, qty: t.qty, type: 'Borrow returned', ref: lend.id });
            }
            return { ...s, batches, movements: [...moves, ...s.movements], stk_shopLends: s.stk_shopLends.map((x) => (x.id === lendId ? { ...x, status: 'returned', returnedAt: now() } : x)) };
        });
        notify('ধারের ওষুধ ফেরত এসেছে — স্টকে উঠেছে');
    },

    /**
     * The other way (owner 2026-11-24): we TOOK medicine from a shop not on the app — a customer was waiting.
     * Same ledger row (stk_shopLends, dir 'in'): borrow → we give the same medicine back later (status 'owe') ·
     * credit → we owe money (shop due goes up) · cash → paid now. Stock comes in at once so the POS can sell it;
     * the strip's expiry is rarely typed for 1–2 strips, so it takes this medicine's latest known expiry (or +12 months).
     */
    stk_takeFromShop: ({ shopId, mode, lines, amount = 0, method = 'Cash' }) => {
        const id = nextId('BRW');
        const s0 = getState();
        const shop = s0.suppliers.find((x) => x.id === shopId);
        const sum = round2(Number(amount) || 0);
        setState((s) => {
            let bid = Math.max(0, ...s.batches.map((b) => b.id)) + 1;
            const fresh = [];
            const moves = [];
            const rows = lines.map((l) => {
                const m = s.medicines.find((x) => x.id === l.medicineId);
                const known = s.batches.filter((b) => b.medicineId === l.medicineId && b.expiry).map((b) => b.expiry).sort();
                const expiry = known[known.length - 1] || daysFromNow(365);
                const batch = `${mode === 'borrow' ? 'ধার' : 'দোকান'}-${id}`;
                fresh.push({ id: bid++, medicineId: l.medicineId, batch, expiry, qty: l.baseQty, cost: m?.cost || 0 });
                moves.push({ id: nextId('MV'), at: now(), medicineId: l.medicineId, batch, qty: l.baseQty, type: mode === 'borrow' ? 'Borrowed from shop' : 'Bought from shop', ref: id });
                return { ...l, batch };
            });
            return {
                ...s,
                batches: [...s.batches, ...fresh],
                movements: [...moves, ...s.movements],
                stk_shopLends: [{ id, at: now(), shopId, dir: 'in', mode, lines: rows, amount: mode === 'borrow' ? 0 : sum, status: mode === 'borrow' ? 'owe' : 'done', by: s.session?.userName }, ...(s.stk_shopLends || [])],
                // credit → we owe them: the shop's net balance goes up (above 0 = we owe)
                suppliers: mode === 'credit' ? s.suppliers.map((x) => (x.id === shopId ? { ...x, due: round2((x.due || 0) + sum) } : x)) : s.suppliers,
                ...(mode === 'cash' && sum > 0
                    ? { stk_payments: [{ id: nextId('PAY'), at: now(), dir: 'out', partyType: 'supplier', partyId: shopId, amount: sum, method, ref: id, note: 'দোকান থেকে নিলাম — নগদ' }, ...(s.stk_payments || [])], stk_accounts: moveAccount(s.stk_accounts, method, -sum) }
                    : {}),
            };
        });
        notify(`${shop?.name || 'দোকান'} থেকে নেওয়া হলো — স্টকে উঠেছে${mode === 'borrow' ? ', ফেরত দিতে হবে' : ''}`);
        return id;
    },

    /** We gave the borrowed medicine back in kind → the same quantity leaves stock (FEFO, never expired). */
    stk_shopGiveBack: (lendId) => {
        const s0 = getState();
        const lend = (s0.stk_shopLends || []).find((x) => x.id === lendId);
        if (!lend || lend.status !== 'owe') return;
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            const moves = [];
            for (const l of lend.lines) {
                let need = l.baseQty;
                const pool = batches.filter((b) => b.medicineId === l.medicineId && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).sort((a, b) => a.expiry.localeCompare(b.expiry));
                for (const b of pool) {
                    if (need <= 0) break;
                    const take = Math.min(need, b.qty);
                    b.qty -= take;
                    need -= take;
                    moves.push({ id: nextId('MV'), at: now(), medicineId: l.medicineId, batch: b.batch, qty: -take, type: 'Borrow given back', ref: lend.id });
                }
            }
            return { ...s, batches, movements: [...moves, ...s.movements], stk_shopLends: s.stk_shopLends.map((x) => (x.id === lendId ? { ...x, status: 'returned', returnedAt: now() } : x)) };
        });
        notify('ধারের ওষুধ ফেরত দেওয়া হলো — স্টক থেকে বাদ গেছে');
    },

    /** Money between us and a shop: dir 'in' = they paid us, 'out' = we paid them. One net balance. */
    stk_shopSettle: ({ shopId, amount, dir = 'in', method = 'Cash' }) => {
        const sum = round2(Number(amount) || 0);
        if (!(sum > 0)) return;
        setState((s) => ({
            ...s,
            stk_payments: [{ id: nextId('PAY'), at: now(), dir, partyType: 'supplier', partyId: shopId, amount: sum, method, note: dir === 'in' ? 'দোকান টাকা দিল' : 'দোকানকে টাকা দিলাম' }, ...s.stk_payments],
            stk_accounts: moveAccount(s.stk_accounts, method, dir === 'in' ? sum : -sum),
            suppliers: s.suppliers.map((x) => (x.id === shopId ? { ...x, due: round2((x.due || 0) + (dir === 'in' ? sum : -sum)) } : x)),
        }));
        notify(dir === 'in' ? `৳${sum} পাওয়া গেল` : `৳${sum} দেওয়া হলো`);
    },

    stk_addScheme: (scheme) => {
        setState((s) => ({ ...s, stk_schemes: [{ id: nextId('SCH'), ...scheme }, ...s.stk_schemes] }));
        notify('স্কিম সেভ হয়েছে — পারচেজে নিজে থেকে সাজেস্ট করবে');
    },

    /** Return goods to supplier from one batch. Reduces batch, logs movement, lowers supplier due by cost value. */
    stk_purchaseReturn: ({ batchId, baseQty, reason, supplierId, purchaseId }) => {
        const id = nextId('PRT');
        const cnId = nextId('CN-S');
        const s0 = getState();
        const b0 = s0.batches.find((b) => b.id === batchId);
        if (!b0 || baseQty <= 0) return;
        const qty = Math.min(baseQty, b0.qty);
        const value = Math.round(qty * b0.cost * 100) / 100;
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            const { moves } = takeFrom(batches, b0.medicineId, qty, batchId, { type: 'Purchase Return', id, reason }, nextId);
            const sp = s.suppliers.find((x) => x.id === supplierId);
            return {
                ...s,
                batches,
                movements: [...moves, ...s.movements],
                suppliers: s.suppliers.map((x) => (x.id === supplierId ? { ...x, due: round2(x.due - value) } : x)),
                stk_purchaseReturns: [{ id, at: now(), supplierId, purchaseId, medicineId: b0.medicineId, batch: b0.batch, baseQty: qty, value, reason }, ...s.stk_purchaseReturns],
                stk_audit: pushAudit(s, 'Purchase return', `${id} → ${sp?.name} ৳${value}`),
                ...supCredit(s, { supplierId, amount: value, ref: id, kind: 'return', id: cnId, medicineId: b0.medicineId }),
            };
        });
        notify(`${id}: ফেরত গেছে, সাপ্লায়ারের দেনা ৳${value} কমেছে`);
        return id;
    },

    /** Expiry / near-expiry claim: stock leaves the shelf now (sent to company). */
    stk_createClaim: ({ batchId, baseQty, supplierId, note }) => {
        const id = nextId('CLM');
        const b0 = getState().batches.find((b) => b.id === batchId);
        if (!b0) return;
        const qty = Math.min(baseQty, b0.qty);
        const value = Math.round(qty * b0.cost * 100) / 100;
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            const { moves } = takeFrom(batches, b0.medicineId, qty, batchId, { type: 'Expiry Claim', id, reason: 'Expired' }, nextId);
            return {
                ...s,
                batches,
                movements: [...moves, ...s.movements],
                stk_claims: [{ id, at: now(), supplierId, medicineId: b0.medicineId, batch: b0.batch, baseQty: qty, value, status: 'submitted', note, expiry: b0.expiry }, ...s.stk_claims],
                stk_audit: pushAudit(s, 'Expiry claim', `${id} ৳${value}`),
            };
        });
        notify(`${id} দাবি জমা হয়েছে — স্টক থেকে সরানো হয়েছে`);
        return id;
    },

    stk_decideClaim: (claimId, status, credit) => {
        const cnId = nextId('CN-S');
        setState((s) => {
            const c = s.stk_claims.find((x) => x.id === claimId);
            const amt = status === 'accepted' ? (credit ?? c.value) : 0;
            return {
                ...s,
                stk_claims: s.stk_claims.map((x) => (x.id === claimId ? { ...x, status, credit: amt, decidedAt: now() } : x)),
                suppliers: amt ? s.suppliers.map((sp) => (sp.id === c.supplierId ? { ...sp, due: round2(sp.due - amt) } : sp)) : s.suppliers,
                ...supCredit(s, { supplierId: c.supplierId, amount: amt, ref: claimId, kind: 'expiry', id: cnId, medicineId: c.medicineId }),
            };
        });
        notify(status === 'accepted' ? 'ক্রেডিট নোট এসেছে — সাপ্লায়ারের দেনা কমেছে' : 'ক্লেইম বাতিল — মেয়াদ শেষের ক্ষতি হিসেবে লেখা হলো', status === 'accepted' ? 'success' : 'error');
    },

    /** Pharmacy's answer to a shared monthly statement. */
    stk_answerStatement: (stId, status, note = '') => {
        setState((s) => ({ ...s, stk_statementResults: { ...s.stk_statementResults, [stId]: { status, note, at: now() } } }));
        notify(status === 'confirmed' ? 'হিসাব মিলিয়ে কনফার্ম হয়েছে — সাপ্লায়ার দেখতে পাবে' : 'আপত্তি পাঠানো হয়েছে — সাপ্লায়ার জবাব দেবে');
    },

    /**
     * Manual stock adjustment. baseQty signed (+ adds, − removes). Reason required.
     * newBatch {batch, expiry} only for Opening stock of a fresh batch.
     */
    stk_adjust: ({ medicineId, batchId, baseQty, reason, note, newBatch, by = 'Hasan Ali', silent }) => {
        if (!reason || !baseQty) return;
        const id = nextId('ADJ');
        setState((s) => {
            const med = s.medicines.find((m) => m.id === medicineId);
            const batches = s.batches.map((b) => ({ ...b }));
            const ref = { type: 'Adjustment', id, reason };
            let moves;
            if (baseQty < 0) moves = takeFrom(batches, medicineId, -baseQty, batchId, ref, nextId).moves;
            else moves = [addTo(batches, med, baseQty, batchId, ref, nextId, newBatch)];
            const applied = moves.reduce((a, m) => a + m.qty, 0);
            // কেনা দাম of what left (per unit) — the books value a loss / the owner's take at what it really cost
            const costOf = (m) => s.batches.find((b) => b.medicineId === medicineId && b.batch === m.batch)?.cost ?? med.cost ?? 0;
            const cost = applied ? Math.round((moves.reduce((a, m) => a + Math.abs(m.qty) * costOf(m), 0) / Math.abs(applied)) * 100) / 100 : med.cost;
            return {
                ...s,
                batches,
                movements: [...moves, ...s.movements],
                stk_adjustments: [{ id, at: now(), medicineId, batch: moves.map((m) => m.batch).join(', '), baseQty: applied, cost, reason, note, by }, ...s.stk_adjustments],
                stk_audit: pushAudit(s, 'Stock adjustment', `${med.brand} ${applied > 0 ? '+' : ''}${applied} (${reason})`, by),
            };
        });
        if (!silent) notify(reason === 'Owner use' ? 'মালিকের নেওয়া লেখা হলো — কেনা দামে মালিকের নেওয়ায় যোগ হলো' : `Adjustment ${id} সেভ হয়েছে`);
        return id;
    },

    stk_startCount: ({ rack }) => {
        const id = nextId('CNT');
        const s = getState();
        const meds = s.medicines.filter((m) => !rack || rack === 'all' || m.rack === rack);
        // Snapshot of what should be ON THE SHELF now: sellable batches only (expired → quarantine, recalled → held).
        const shelf = (id) => s.batches.filter((b) => b.medicineId === id && b.qty > 0 && !b.hold && daysUntil(b.expiry) >= 0).reduce((a, b) => a + b.qty, 0);
        const lines = meds.map((m) => ({ medicineId: m.id, system: shelf(m.id), counted: null }));
        setState((st) => ({ ...st, stk_counts: [{ id, at: now(), rack: rack || 'all', status: 'open', lines }, ...st.stk_counts] }));
        notify(`Count ${id} শুরু — ${lines.length}টি ওষুধ`);
        return id;
    },

    stk_setCountLine: (countId, medicineId, counted) =>
        setState((s) => ({
            ...s,
            stk_counts: s.stk_counts.map((c) => (c.id === countId ? { ...c, lines: c.lines.map((l) => (l.medicineId === medicineId ? { ...l, counted } : l)) } : c)),
        })),

    stk_cancelCount: (countId) => {
        setState((s) => ({ ...s, stk_counts: s.stk_counts.map((c) => (c.id === countId ? { ...c, status: 'cancelled' } : c)) }));
        notify('স্টক গোনা বাতিল', 'error');
    },

    /** Post: every counted line with variance becomes a Physical Count adjustment. */
    stk_postCount: (countId) => {
        const s0 = getState();
        const c = s0.stk_counts.find((x) => x.id === countId);
        if (!c) return;
        let n = 0;
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            let movements = s.movements;
            const adjs = [];
            for (const l of c.lines) {
                if (l.counted == null) continue;
                // Variance = counted − the snapshot taken when the count STARTED. Sales made while counting already left
                // the shelf and the books together, so they are not a loss (comparing with live stock counted them twice).
                const diff = l.counted - l.system;
                if (!diff) continue;
                const med = s.medicines.find((m) => m.id === l.medicineId);
                const id = nextId('ADJ');
                const ref = { type: 'Adjustment', id, reason: 'Physical Count' };
                const moves = diff < 0 ? takeFrom(batches, l.medicineId, -diff, null, ref, nextId).moves : [addTo(batches, med, diff, null, ref, nextId)];
                movements = [...moves, ...movements];
                adjs.push({ id, at: now(), medicineId: l.medicineId, batch: moves.map((m) => m.batch).join(', '), baseQty: diff, reason: 'Physical Count', note: `গণনা ${countId}`, by: s0.session?.userName || 'Hasan Ali' });
                n++;
            }
            return {
                ...s,
                batches,
                movements,
                stk_adjustments: [...adjs, ...s.stk_adjustments],
                stk_counts: s.stk_counts.map((x) => (x.id === countId ? { ...x, status: 'posted', postedAt: now(), adjusted: adjs.length } : x)),
                stk_audit: pushAudit(s, 'Stock count posted', `${countId}: ${adjs.length} adjustment`),
            };
        });
        notify(`গোনা শেষ — কম-বেশি স্টকে ঠিক করা হয়েছে`);
        return n;
    },

    stk_createTransfer: ({ from, to, lines, note }) => {
        const id = nextId('TRF');
        const s0 = getState();
        const who = s0.session?.userName || 'Hasan Ali';
        const { value, controlled } = transferValue(s0, lines);
        const auto = autoApproves(s0, value, controlled);
        const log = [{ at: now(), text: 'খসড়া তৈরি', by: who }, ...(auto ? [{ at: now(), text: `অটো অনুমোদন (৳${Math.round(value)} — সীমার নিচে)`, by: 'নিয়ম' }] : [])];
        setState((s) => ({ ...s, stk_transfers: [{ id, at: now(), from, to, status: auto ? 'approved' : 'draft', lines, note, createdBy: who, value: Math.round(value), controlled, log }, ...s.stk_transfers] }));
        notify(auto ? `${id} তৈরি ও অটো অনুমোদিত — এবার পাঠান` : `${id} তৈরি — ম্যানেজার বা মালিকের অনুমোদনের অপেক্ষায়`);
        return id;
    },

    /**
     * draft → approved → dispatched → received (or cancelled). Real batches move between outlets (lib/outlets):
     * dispatch takes the source outlet's stock by FEFO and records the exact batches (number, expiry, cost);
     * receive puts those same batches into the destination outlet. Cancelling after dispatch puts them back.
     */
    stk_transferStep: (trfId, status, { got, reason } = {}) => {
        const s0 = getState();
        const t = s0.stk_transfers.find((x) => x.id === trfId);
        if (!t) return;
        // Two-hands rule: the one who made it cannot approve it (owner may, if Settings allows); the source outlet
        // sends, the destination outlet counts and receives (owner / co-owner may act for either).
        const r = transferRights(s0, t);
        const deny = status === 'approved' ? r.approveWhy : status === 'dispatched' ? r.dispatchWhy : status === 'received' ? r.receiveWhy : status === 'cancelled' ? r.cancelWhy : null;
        if (deny) return notify(deny, 'error');
        const unitBase = (med, unit) => med.pack.find((p) => p.unit === unit)?.base ?? 1;
        const medOf = (id) => s0.medicines.find((m) => m.id === id);
        if (status === 'dispatched') {
            const short = t.lines.find((l) => outletStockOf(s0, t.from, l.medicineId) < l.qty * unitBase(medOf(l.medicineId), l.unit));
            if (short) return notify(`${medOf(short.medicineId)?.brand}: ${outletName(s0, t.from)}-এ এত স্টক নেই — পরিমাণ কমিয়ে নতুন ট্রান্সফার করুন`, 'error');
        }
        /** Add picked batches into an outlet (same batch number + expiry = same batch row). */
        const putInto = (st, outletId, picks, type) => {
            const w = workOf(st, outletId);
            const batches = (w.batches || []).map((b) => ({ ...b }));
            let bid = nextBatchId(batches);
            const moves = [];
            for (const p of picks) {
                const same = batches.find((b) => b.medicineId === p.medicineId && b.batch === p.batch && b.expiry === p.expiry);
                if (same) same.qty += p.qty;
                else batches.push({ id: bid++, medicineId: p.medicineId, batch: p.batch, expiry: p.expiry, qty: p.qty, cost: p.cost });
                moves.push({ id: nextId('MV'), at: now(), medicineId: p.medicineId, batch: p.batch, qty: p.qty, type, ref: trfId });
            }
            return setWork(st, outletId, { batches, movements: [...moves, ...(w.movements || [])] });
        };
        setState((s) => {
            let next = s;
            let picked = t.picked;
            if (status === 'dispatched') {
                const w = workOf(s, t.from);
                const batches = (w.batches || []).map((b) => ({ ...b }));
                picked = [];
                let moves = [];
                for (const l of t.lines) {
                    const m = deductFefo(batches, l.medicineId, l.qty * unitBase(medOf(l.medicineId), l.unit), { type: 'Transfer Out', id: trfId });
                    moves = [...moves, ...m];
                    for (const mv of m) {
                        const b = batches.find((x) => x.medicineId === mv.medicineId && x.batch === mv.batch);
                        picked.push({ medicineId: mv.medicineId, batch: mv.batch, qty: -mv.qty, expiry: b?.expiry || daysFromNow(365), cost: b?.cost ?? medOf(mv.medicineId)?.cost ?? 0 });
                    }
                }
                next = setWork(next, t.from, { batches, movements: [...moves, ...(w.movements || [])] });
            }
            let short = t.short;
            if (status === 'received') {
                // Old transfers (dispatched before batches were tracked) arrive as one new batch per line.
                const sent = t.picked?.length && t.picked.every((p) => p.expiry)
                    ? t.picked
                    : t.lines.map((l) => ({ medicineId: l.medicineId, batch: `TR${trfId.slice(-4)}`, expiry: daysFromNow(400), qty: l.qty * unitBase(medOf(l.medicineId), l.unit), cost: medOf(l.medicineId)?.cost || 0 }));
                // What actually arrived (counted at the destination). Missing quantity comes off the latest-expiry batches.
                const picks = sent.map((p) => ({ ...p }));
                short = [];
                for (const mid of [...new Set(picks.map((p) => p.medicineId))]) {
                    const mine = picks.filter((p) => p.medicineId === mid);
                    const total = mine.reduce((a, p) => a + p.qty, 0);
                    const arrived = got?.[mid] == null ? total : Math.max(0, Math.min(total, Number(got[mid]) || 0));
                    let gap = total - arrived;
                    if (gap <= 0) continue;
                    short.push({ medicineId: mid, baseQty: gap, value: Math.round(gap * (medOf(mid)?.cost || 0) * 100) / 100, reason: reason || 'কম এসেছে' });
                    for (const p of [...mine].sort((a, b) => b.expiry.localeCompare(a.expiry))) {
                        const take = Math.min(p.qty, gap);
                        p.qty -= take;
                        gap -= take;
                        if (gap <= 0) break;
                    }
                }
                next = putInto(next, t.to, picks.filter((p) => p.qty > 0), 'Transfer In');
                // A shortage is a real loss: it shows in P&L losses and in the owner's leak watch (by the sender).
                if (short.length) {
                    const sender = [...t.log].reverse().find((x) => x.text === 'পাঠানো হয়েছে')?.by || 'Unknown';
                    next = { ...next, stk_adjustments: [...short.map((x) => ({ id: nextId('ADJ'), at: now(), medicineId: x.medicineId, batch: '', baseQty: -x.baseQty, reason: 'Lost', note: `ট্রান্সফার ${trfId}-এ কম এসেছে — ${x.reason}`, by: sender, outletId: t.to })), ...(next.stk_adjustments || [])] };
                }
            }
            if (status === 'cancelled' && t.status === 'dispatched' && t.picked?.length) next = putInto(next, t.from, t.picked, 'Transfer Cancel');
            const label = { approved: 'অনুমোদিত', dispatched: 'পাঠানো হয়েছে', received: 'বুঝে পেয়েছে', cancelled: 'বাতিল' }[status];
            return {
                ...next,
                stk_transfers: next.stk_transfers.map((x) => (x.id === trfId ? { ...x, status, picked, ...(short?.length ? { short } : {}), log: [...x.log, { at: now(), text: label, by: s.session?.userName }] } : x)),
                stk_audit: pushAudit(next, 'Transfer', `${trfId} ${label}`),
            };
        });
        notify(
            status === 'dispatched'
                ? `${trfId} পাঠানো হলো — ${outletName(s0, t.from)}-এর স্টক থেকে আগে-মেয়াদ-আগে অনুযায়ী কমেছে`
                : status === 'received'
                  ? got && Object.entries(got).some(([mid, q]) => q != null && q < (t.picked || []).filter((p) => p.medicineId === Number(mid)).reduce((a, p) => a + p.qty, 0))
                      ? `${trfId} বুঝে পেয়েছে — কম এসেছে, মালিককে জানানো হলো; যা এসেছে তা ${outletName(s0, t.to)}-এর স্টকে যোগ হলো`
                      : `${trfId} বুঝে পেয়েছে — ${outletName(s0, t.to)}-এর স্টকে একই ব্যাচ ও মেয়াদে যোগ হলো`
                  : `${trfId}: ${{ approved: 'অনুমোদিত', cancelled: 'বাতিল' }[status] || status}`,
        );
    },

    /**
     * Add a shop or warehouse. The plan decides how many (lib/outlets OUTLET_LIMIT). The new outlet starts with no
     * stock and a closed drawer; the owner (and co-owner) get access at once. With 2+ outlets the app shows the
     * outlet switcher, transfers and "সব আউটলেট" by itself.
     */
    stk_addOutlet: ({ name, type = 'outlet', address = '', manager = '' }) => {
        const s0 = getState();
        const plan = s0.stk_plan?.current || s0.session?.plan || 'starter';
        if ((s0.stk_outlets || []).length >= outletLimit(plan, s0)) return notify(plan === 'enterprise' ? 'আউটলেটের সীমা পূর্ণ' : 'আরেকটা আউটলেট যোগ করতে এন্টারপ্রাইজ প্ল্যান লাগবে', 'error');
        const clean = String(name || '').trim();
        if (!clean) return notify('আউটলেটের নাম লিখুন', 'error');
        const id = `o${Date.now().toString(36).slice(-5)}`;
        setState((s) => ({
            ...s,
            stk_outlets: [...(s.stk_outlets || []), { id, name: clean, type, address, manager }],
            stk_outletWork: { ...(s.stk_outletWork || {}), [id]: { batches: [], movements: [], stk_movementHistory: [], register: { openedAt: null, openingCash: 0, cashIn: 0, cashOut: 0, status: 'closed' }, sales_held: [], sales_quarantine: [], posDraft: null } },
            session: ['owner', 'co_owner'].includes(s.session?.role) ? { ...s.session, outlets: [...new Set([...(s.session.outlets || ['main']), id])] } : s.session,
            stk_audit: pushAudit(s, 'Outlet', `${clean} যোগ হলো (${type === 'warehouse' ? 'গুদাম' : 'দোকান'})`),
        }));
        notify(`${clean} যোগ হলো — উপরের আউটলেট বাটন থেকে বদলাতে পারবেন`);
        return id;
    },

    /** Close a pharmacy → supplier request without a PO (bought elsewhere etc.). */
    stk_fulfillExternally: (reqId, reason) => {
        setState((s) => ({
            ...s,
            supplierRequests: s.supplierRequests.map((r) => (r.id === reqId ? { ...r, status: 'closed', closedReason: reason, offers: r.offers.map((o) => ({ ...o, status: o.status === 'open' ? 'closed' : o.status })) } : r)),
        }));
        notify('রিকোয়েস্ট বন্ধ — “অন্য জায়গা থেকে দেওয়া হয়েছে”');
    },

    /** Trial over → the first plan. Nobody and no outlet is cut yet: the owner decides within the grace days
     *  (TrialEndCard). Demo: Settings → প্ল্যান → "ট্রায়াল শেষ করে দেখুন". */
    stk_endTrial: () => {
        setState((s) => {
            const first = planListOf(s, 'pharmacy')[0]?.id || 'starter';
            return { ...s, stk_plan: { ...s.stk_plan, trialFrom: s.stk_plan?.current, current: first, trial: false, trialDaysLeft: 0, trialEndedAt: new Date().toISOString() } };
        });
        notify('ট্রায়াল শেষ — হোমে মালিকের জন্য বাছাইয়ের কার্ড এসেছে', 'info');
    },

    stk_inviteStaff: ({ name, phone, role, outlets }) => {
        const seats = seatsOf(getState());
        if (seats.full) {
            notify(`${seats.planName} প্ল্যানে ${seats.limit} জন (মালিকসহ) — আর কাউকে যোগ করতে ${seats.next ? `${seats.next.name} নিন` : 'বড় প্ল্যান নিন'} বা কাউকে বন্ধ করুন`, 'error');
            return false;
        }
        const id = nextId('U');
        setState((s) => ({
            ...s,
            stk_staff: [...s.stk_staff, { id, name, phone, role, outlets, status: 'invited', sales: 0, discounts: 0, voids: 0, returns: 0, posMode: 'easy' }],
            stk_audit: pushAudit(s, 'Staff invited', `${name} (${role})`),
        }));
        notify(`${phone}-এ আমন্ত্রণ SMS গেছে — OTP দিয়ে যোগ দেবে`);
    },

    stk_updateStaff: (id, patch) => {
        setState((s) => ({ ...s, stk_staff: s.stk_staff.map((u) => (u.id === id ? { ...u, ...patch } : u)), stk_audit: pushAudit(s, 'Staff updated', `${s.stk_staff.find((u) => u.id === id)?.name}: ${Object.keys(patch).join(', ')}`) }));
        notify('স্টাফ আপডেট হয়েছে');
    },

    /** Save every switch of a built-in role at once (Staff → রোল ও অনুমতি editor). Owner is always all-on. */
    stk_setRolePerms: (role, perms) =>
        setState((s) => {
            if (role === 'Owner') return s;
            const before = { ...(DEFAULT_PERMS[role] || {}), ...(s.stk_perms?.[role] || {}) };
            const changed = Object.keys(perms).filter((k) => !!before[k] !== !!perms[k]);
            return { ...s, stk_perms: { ...s.stk_perms, [role]: { ...before, ...perms } }, stk_audit: changed.length ? pushAudit(s, 'Permission changed', `${role}: ${changed.map((k) => `${k} → ${perms[k] ? 'ON' : 'OFF'}`).join(', ')}`) : s.stk_audit };
        }),

    stk_togglePerm: (role, perm) =>
        setState((s) => {
            const cur = { ...(DEFAULT_PERMS[role] || {}), ...(s.stk_perms?.[role] || {}) };
            return {
                ...s,
                stk_perms: { ...s.stk_perms, [role]: { ...cur, [perm]: !cur[perm] } },
                stk_audit: pushAudit(s, 'Permission changed', `${role}: ${perm} → ${!cur[perm] ? 'ON' : 'OFF'}`),
            };
        }),

    /**
     * The shop's place (Settings → দোকান ও লাইসেন্স, ui/AddressFields): the profile AND the shop's own row in the public
     * list (`networkPharmacies`, live: true) — so the public page, "কাছের দোকান", the patient app and medicine search
     * show the new area / address / point at once. approx = only the area's centre (distance shows "প্রায়").
     * Real build: one `addresses` row read by every list — no copy.
     */
    stk_setShopPlace: (a, text) =>
        setState((s) => {
            const node = a.locationId ? findLocation(s.adm_locations, a.locationId)?.node : null;
            const pinFrom = a.pinFrom || 'area';
            const point = a.lat != null ? { lat: a.lat, lng: a.lng } : null;
            const profile = { ...s.stk_settings.profile, locationId: a.locationId || null, addressLine: a.line || '', address: text, ...(point ? { ...point, pinFrom } : {}) };
            const networkPharmacies = (s.networkPharmacies || []).map((p) =>
                !p.live ? p : { ...p, address: text || p.address, ...(node ? { area: node.name, areaBn: nameOf(node, 'bn') } : {}), ...(point ? { ...point, approx: pinFrom === 'area', distanceKm: distanceKm(myLocOf(s), point) } : {}) },
            );
            return { ...s, stk_settings: { ...s.stk_settings, profile }, networkPharmacies };
        }),

    /**
     * The shop's opening hours (Settings → খোলার সময়, dashboard "আজ বন্ধ"; lib/hours.js shape). Saved on the profile AND on
     * the shop's own public row, so "এখন খোলা / বন্ধ" changes at once for patients (lists, shop page, medicine search).
     */
    stk_setShopHours: (schedule) =>
        setState((s) => ({
            ...s,
            stk_settings: { ...s.stk_settings, profile: { ...s.stk_settings.profile, schedule } },
            networkPharmacies: (s.networkPharmacies || []).map((p) => (p.live ? { ...p, schedule, open24: !!schedule.open24 } : p)),
        })),

    stk_setSetting: (section, key, value) =>
        setState((s) => ({ ...s, stk_settings: { ...s.stk_settings, [section]: { ...s.stk_settings[section], [key]: value } } })),

    stk_toggleAddon: (key) => {
        const on = !getState().stk_addons[key];
        setState((s) => ({ ...s, stk_addons: { ...s.stk_addons, [key]: on } }));
        notify(on ? 'অ্যাড-অন চালু — পরের বিলে যোগ হবে' : 'অ্যাড-অন বন্ধ');
    },

    /** Change plan. keep: staff ids that stay signed in (downgrade over the seat limit); without it, a bigger plan
     *  brings back people paused by a smaller one while there is room. Nobody's data is touched. */
    stk_setPlan: (plan, { keep, keepOutlets } = {}) => {
        let back = 0;
        setState((s) => {
            let staff = s.stk_staff || [];
            if (keep) staff = staff.map((u) => ((u.status === 'active' || u.status === 'invited') && !keep.includes(u.id) ? { ...u, status: 'paused', pausedByPlan: true, wasStatus: u.status } : u));
            else {
                const lim = seatLimit(s, plan);
                let room = lim ? lim - seatUsers({ stk_staff: staff }).length : Infinity;
                staff = staff.map((u) => {
                    if (!u.pausedByPlan || room <= 0) return u;
                    room -= 1;
                    back += 1;
                    const { pausedByPlan, wasStatus, ...rest } = u; // eslint-disable-line no-unused-vars
                    return { ...rest, status: wasStatus || 'active' };
                });
            }
            // outlets: a smaller plan pauses the ones not kept; a bigger plan brings paused ones back while there is room
            let outlets = s.stk_outlets || [];
            if (keepOutlets) outlets = outlets.map((o) => (keepOutlets.includes(o.id) ? o : { ...o, paused: true }));
            else {
                const ol = outletLimitOf(s, plan);
                let room = ol ? ol - outlets.filter((o) => !o.paused).length : Infinity;
                outlets = outlets.map((o) => {
                    if (!o.paused || room <= 0) return o;
                    room -= 1;
                    const { paused, ...rest } = o; // eslint-disable-line no-unused-vars
                    return rest;
                });
            }
            const { trialEndedAt, trialFrom, ...planRest } = s.stk_plan || {}; // eslint-disable-line no-unused-vars
            return { ...s, stk_plan: { ...planRest, current: plan, trial: false }, stk_staff: staff, stk_outlets: outlets };
        });
        const name = planOf(getState(), 'pharmacy', plan)?.name || plan;
        notify(`${name} প্ল্যান চালু${back ? ` — ${fmtNum(back)} জন স্টাফ আবার ঢুকতে পারবেন` : ''}${keep ? ' — বাকিদের লগইন আপাতত বন্ধ, হিসাব সব আছে' : ''} (আসল অ্যাপে bKash / কার্ডে পেমেন্ট)`);
    },

    stk_log: (action, detail) => setState((s) => ({ ...s, stk_audit: pushAudit(s, action, detail) })),

    /* ================= P2: stock, purchase, suppliers, registers ================= */

    /** Record accepted short-expiry stock-in lines (owner alert + audit). rows: [{ medicineId, batch, expiry, reason }] */
    stk_logShortExpiry: ({ source, ref, rows }) => {
        if (!rows?.length) return;
        setState((s) => ({
            ...s,
            stk_shortExpiry: [
                ...rows.map((r) => ({ id: nextId('SXA'), at: now(), source, ref, medicineId: r.medicineId, batch: r.batch || '—', expiry: r.expiry, days: daysUntil(r.expiry), reason: r.reason, by: 'Hasan Ali' })),
                ...(s.stk_shortExpiry || []),
            ],
            stk_audit: pushAudit(s, 'কম মেয়াদের মাল তোলা', `${ref}: ${rows.length} লাইন — মালিককে জানানো হয়েছে`),
        }));
        notify(`কম মেয়াদের ${rows.length} লাইন — মালিককে SMS / অ্যাপে জানানো হয়েছে`, 'info');
    },

    /** Push a near-expiry batch to POS as "আগে বিক্রি করুন" with an allowed discount. */
    stk_setSellFirst: ({ medicineId, batchId, discPct }) => {
        const s0 = getState();
        const b = s0.batches.find((x) => x.id === batchId);
        const m = s0.medicines.find((x) => x.id === medicineId);
        const pctOk = Math.max(0, Math.min(Number(discPct) || 0, m?.maxDisc ?? 0));
        setState((s) => ({
            ...s,
            stk_sellFirst: [{ id: nextId('SF'), at: now(), medicineId, batchId, batch: b?.batch, expiry: b?.expiry, discPct: pctOk, active: true }, ...(s.stk_sellFirst || []).filter((x) => x.batchId !== batchId)],
            stk_audit: pushAudit(s, 'Sell-first', `${m?.brand} ${b?.batch} — ${pctOk}% ছাড়`),
        }));
        notify(`${m?.brand}: বিক্রির পাতায় "আগে বিক্রি করুন" ব্যানার — ${pctOk}% ছাড়`);
    },
    stk_stopSellFirst: (id) => setState((s) => ({ ...s, stk_sellFirst: (s.stk_sellFirst || []).map((x) => (x.id === id ? { ...x, active: false } : x)) })),

    /** Move batch qty out of sellable stock into quarantine. */
    stk_quarantine: ({ batchId, baseQty, reason, note }) => {
        const b0 = getState().batches.find((b) => b.id === batchId);
        if (!b0 || baseQty <= 0) return;
        const qty = Math.min(baseQty, b0.qty);
        const id = nextId('QR');
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            const { moves } = takeFrom(batches, b0.medicineId, qty, batchId, { type: 'Quarantine', id, reason }, nextId);
            return {
                ...s,
                batches,
                movements: [...moves, ...s.movements],
                sales_quarantine: [{ id, at: now(), medicineId: b0.medicineId, batch: b0.batch, expiry: b0.expiry, cost: b0.cost, baseQty: qty, reason, note, ref: `B${batchId}`, status: 'held' }, ...(s.sales_quarantine || [])],
                stk_sellFirst: (s.stk_sellFirst || []).map((x) => (x.batchId === batchId && qty >= b0.qty ? { ...x, active: false } : x)),
                stk_audit: pushAudit(s, 'Quarantine', `${b0.batch} −${qty} (${reason})`),
            };
        });
        notify(`${id}: আলাদা করে রাখা হলো (কোয়ারেন্টাইন) — আর বিক্রি হবে না`);
        return id;
    },

    /**
     * Expiry day (AutoRunner, daily): every expired batch still on the shelf goes to quarantine by itself — reason
     * "Expired" — so it can never be sold or counted as stock, and it waits there for the supplier claim / disposal.
     * Returns how many batches moved (0 = nothing to do, no toast).
     */
    // silent: the job runs everywhere (it is a backend job), but its toast belongs to the pharmacy app only — not on a
    // patient's / partner's / public screen. The quarantine list + audit always record it.
    stk_autoQuarantineExpired: ({ silent = false } = {}) => {
        const list = (getState().batches || []).filter((b) => b.qty > 0 && b.expiry && daysUntil(b.expiry) < 0);
        if (!list.length) return 0;
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            const rows = [];
            const moves = [];
            list.forEach((b0) => {
                const id = nextId('QR');
                const r = takeFrom(batches, b0.medicineId, b0.qty, b0.id, { type: 'Quarantine', id, reason: 'Expired' }, nextId);
                moves.push(...r.moves);
                rows.push({ id, at: now(), medicineId: b0.medicineId, batch: b0.batch, expiry: b0.expiry, cost: b0.cost, baseQty: b0.qty, reason: 'Expired', note: 'মেয়াদ শেষ — নিজে থেকে আলাদা করা', ref: `B${b0.id}`, status: 'held', auto: true });
            });
            return {
                ...s,
                batches,
                movements: [...moves, ...s.movements],
                sales_quarantine: [...rows, ...(s.sales_quarantine || [])],
                stk_audit: pushAudit(s, 'Quarantine', `মেয়াদ শেষ — ${list.length}টা ব্যাচ নিজে থেকে আলাদা`),
            };
        });
        if (!silent) notify(`মেয়াদ শেষ ${fmtNum(list.length)}টা ব্যাচ নিজে থেকে আলাদা করা হয়েছে — স্টক → কোয়ারেন্টাইন। কোম্পানি ক্লেইম বা নষ্ট করুন।`, 'info');
        return list.length;
    },

    /** Quarantine → back to sellable (only if not expired). Stock-in, so WAC is applied. */
    stk_releaseQuarantine: (qrId) => {
        const q = (getState().sales_quarantine || []).find((x) => x.id === qrId);
        if (!q) return;
        if (q.expiry && daysUntil(q.expiry) < 0) return notify('মেয়াদ শেষ — আবার বিক্রিতে দেওয়া যাবে না', 'error');
        setState((s) => {
            const med = s.medicines.find((m) => m.id === q.medicineId);
            const batches = s.batches.map((b) => ({ ...b }));
            const existing = batches.find((b) => b.medicineId === q.medicineId && b.batch === q.batch);
            const cost = q.cost ?? existing?.cost ?? med.cost;
            const medicines = applyWac(s.medicines, s.batches, [{ medicineId: q.medicineId, qty: q.baseQty, cost }]);
            const mv = addTo(batches, med, q.baseQty, existing?.id, { type: 'Quarantine Release', id: qrId }, nextId, existing ? null : { batch: q.batch, expiry: q.expiry || daysFromNow(180) });
            return {
                ...s,
                medicines,
                batches,
                movements: [mv, ...s.movements],
                sales_quarantine: s.sales_quarantine.map((x) => (x.id === qrId ? { ...x, status: 'released', decidedAt: now() } : x)),
                stk_audit: pushAudit(s, 'Quarantine release', `${qrId} → আবার বিক্রি চালু`),
            };
        });
        notify('আবার বিক্রির স্টকে ফিরেছে');
    },

    /** Destroy quarantined stock → Destruction register. */
    stk_destroy: ({ qrId, method, witness }) => {
        const q = (getState().sales_quarantine || []).find((x) => x.id === qrId);
        if (!q) return;
        const id = nextId('DST');
        setState((s) => {
            const med = s.medicines.find((m) => m.id === q.medicineId);
            return {
                ...s,
                sales_quarantine: s.sales_quarantine.map((x) => (x.id === qrId ? { ...x, status: 'disposed', decidedAt: now() } : x)),
                stk_destruction: [{ id, at: now(), medicineId: q.medicineId, batch: q.batch, expiry: q.expiry, baseQty: q.baseQty, value: Math.round(q.baseQty * (q.cost ?? med?.cost ?? 0) * 100) / 100, method, witness, ref: qrId }, ...(s.stk_destruction || [])],
                stk_audit: pushAudit(s, 'Destruction', `${qrId} — ${method}`),
            };
        });
        notify(`${id}: ধ্বংস রেজিস্টারে উঠেছে`);
    },

    /**
     * Breakage / expiry return challan for ONE supplier.
     * lines: [{ batchId? | qrId?, medicineId, batch, expiry, baseQty, kind, rate }] — rate per base on chosen basis.
     */
    stk_createChallan: ({ supplierId, basis, landingPct = 0, lines, note }) => {
        if (!lines?.length) return;
        const id = nextId('CHL');
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            let movements = s.movements;
            const qrIds = new Set();
            const rows = lines.map((l) => {
                if (l.qrId) qrIds.add(l.qrId);
                else if (l.batchId) {
                    const { moves } = takeFrom(batches, l.medicineId, l.baseQty, l.batchId, { type: 'Return Challan', id, reason: l.kind }, nextId);
                    movements = [...moves, ...movements];
                }
                const { batchId, ...rest } = l;
                return { ...rest, value: Math.round(l.baseQty * l.rate * 100) / 100 };
            });
            const total = Math.round(rows.reduce((a, r) => a + r.value, 0) * 100) / 100;
            const sp = s.suppliers.find((x) => x.id === supplierId);
            return {
                ...s,
                batches,
                movements,
                sales_quarantine: (s.sales_quarantine || []).map((q) => (qrIds.has(q.id) ? { ...q, status: 'supplier', challanId: id } : q)),
                stk_challans: [{ id, at: now(), supplierId, basis, landingPct, lines: rows, total, status: 'sent', note }, ...(s.stk_challans || [])],
                stk_audit: pushAudit(s, 'Return challan', `${id} → ${sp?.name} ${rows.length} লাইন ৳${total}`),
            };
        });
        notify(`${id} তৈরি — মাল তাক থেকে সরেছে, প্রিন্ট করে সাপ্লায়ারকে দিন`);
        return id;
    },

    /** Challan lifecycle: sent → claimed → credited (credit note lowers supplier due) | rejected. */
    stk_challanStep: (challanId, status, credit) => {
        const c = (getState().stk_challans || []).find((x) => x.id === challanId);
        if (!c) return;
        const amt = status === 'credited' ? Math.max(0, Number(credit ?? c.total) || 0) : 0;
        const cnId = nextId('CN-S');
        setState((s) => ({
            ...s,
            stk_challans: s.stk_challans.map((x) => (x.id === challanId ? { ...x, status, credit: amt || x.credit, ...(status === 'claimed' ? { claimedAt: now() } : { decidedAt: now() }) } : x)),
            suppliers: amt ? s.suppliers.map((sp) => (sp.id === c.supplierId ? { ...sp, due: round2(sp.due - amt) } : sp)) : s.suppliers,
            ...supCredit(s, { supplierId: c.supplierId, amount: amt, ref: challanId, kind: 'challan', id: cnId, medicineId: c.lines?.[0]?.medicineId }),
            stk_audit: pushAudit(s, 'Return challan', `${challanId} → ${status}${amt ? ` ৳${amt}` : ''}`),
        }));
        notify(
            status === 'claimed' ? 'ক্লেইম পাঠানো হয়েছে — সাপ্লায়ার ক্রেডিট নোট দেবে' : status === 'credited' ? `ক্রেডিট নোট ৳${amt} — সাপ্লায়ারের দেনা কমেছে` : 'ক্লেইম বাতিল — মেয়াদ শেষের ক্ষতি হিসেবে লেখা হলো',
            status === 'rejected' ? 'error' : 'success',
        );
    },

    /** Dead stock → liquidation listing on the Stock Network (nearby pharmacies see it). */
    stk_listLiquidation: ({ medicineId, batchId, baseQty, discPct, validDays = 15 }) => {
        const s0 = getState();
        const b = s0.batches.find((x) => x.id === batchId);
        const m = s0.medicines.find((x) => x.id === medicineId);
        if (!b || !m) return;
        const id = nextId('LIQ');
        const rate = Math.round(m.mrp * (1 - discPct / 100) * 100) / 100;
        setState((s) => ({
            ...s,
            stk_liquidations: [{ id, at: now(), medicineId, batchId, batch: b.batch, expiry: b.expiry, baseQty: Math.min(baseQty, b.qty), discPct, rate, validTill: daysFromNow(validDays), status: 'listed', inquiries: [] }, ...(s.stk_liquidations || [])],
            stk_audit: pushAudit(s, 'Network listing', `${m.brand} ${baseQty} @ ${discPct}% off MRP`),
        }));
        notify(`${m.brand}: স্টক নেটওয়ার্কে ৫ কিমির ফার্মেসিগুলো দেখতে পাচ্ছে`);
        return id;
    },
    stk_simulateLiquidationInquiry: (liqId) => {
        const l = (getState().stk_liquidations || []).find((x) => x.id === liqId);
        if (!l) return;
        const who = [
            { pharmacy: 'Lakeside Pharma', area: 'Mirpur 2' },
            { pharmacy: 'Popular Medicine Corner', area: 'Mirpur 11' },
            { pharmacy: 'Al-Madina Pharmacy', area: 'Senpara' },
        ][l.inquiries.length % 3];
        const inq = { id: nextId('LQI'), at: now(), ...who, baseQty: Math.max(1, Math.round(l.baseQty / 2)), status: 'open' };
        setState((s) => ({ ...s, stk_liquidations: s.stk_liquidations.map((x) => (x.id === liqId ? { ...x, inquiries: [...x.inquiries, inq] } : x)) }));
        notify(`${who.pharmacy} কিনতে চায় — রাজি হলে মেনে নিন`, 'info');
    },
    /** Accept an inquiry: stock leaves (movement 'Network Sale'), listing qty reduces. */
    stk_acceptLiquidation: (liqId, inqId) => {
        const s0 = getState();
        const l = (s0.stk_liquidations || []).find((x) => x.id === liqId);
        const inq = l?.inquiries.find((i) => i.id === inqId);
        if (!l || !inq) return;
        const qty = Math.min(inq.baseQty, l.baseQty);
        setState((s) => {
            const batches = s.batches.map((b) => ({ ...b }));
            const { moves } = takeFrom(batches, l.medicineId, qty, l.batchId, { type: 'Network Sale', id: liqId, reason: inq.pharmacy }, nextId);
            const left = l.baseQty - qty;
            return {
                ...s,
                batches,
                movements: [...moves, ...s.movements],
                stk_liquidations: s.stk_liquidations.map((x) =>
                    x.id === liqId ? { ...x, baseQty: left, status: left <= 0 ? 'sold' : x.status, inquiries: x.inquiries.map((i) => (i.id === inqId ? { ...i, status: 'accepted' } : i)) } : x,
                ),
                stk_audit: pushAudit(s, 'Network sale', `${liqId} → ${inq.pharmacy} ${qty}`),
            };
        });
        notify(`${inq.pharmacy}-কে বিক্রি — ৳${Math.round(qty * l.rate)} পাবেন (P2P খাতায়)`);
    },
    stk_withdrawLiquidation: (liqId) => {
        setState((s) => ({ ...s, stk_liquidations: s.stk_liquidations.map((x) => (x.id === liqId ? { ...x, status: 'withdrawn' } : x)) }));
        notify('বিজ্ঞাপন তুলে নেওয়া হয়েছে', 'info');
    },

    stk_requestConnect: (platformId, note = '') => {
        const p = (getState().stk_platformSuppliers || []).find((x) => x.id === platformId);
        if (!p) return;
        if ((getState().stk_connectRequests || []).some((r) => r.platformId === platformId && r.status === 'pending')) return notify('অনুরোধ আগেই পাঠানো আছে', 'info');
        setState((s) => ({ ...s, stk_connectRequests: [{ id: nextId('CR'), at: now(), platformId, note: String(note || '').trim(), status: 'pending' }, ...(s.stk_connectRequests || [])] }));
        notify(`${p.name}-কে যুক্ত হওয়ার অনুরোধ গেছে — রাজি হলে খবর পাবেন`);
    },
    /**
     * Demo: the distributor says no, with its reason (real build: the supplier portal's "যুক্ত হতে চায়" → না).
     * The shop sees the reason on the card + in the bell, with similar suppliers, and may ask again.
     */
    stk_declineConnect: (crId, reason = '') => {
        setState((s) => ({ ...s, stk_connectRequests: (s.stk_connectRequests || []).map((x) => (x.id === crId && x.status === 'pending' ? { ...x, status: 'declined', reason, decidedAt: now() } : x)) }));
        notify('সাপ্লায়ার রাজি হয়নি — কারণ আর একই রকম অন্য সাপ্লায়ার কার্ডে দেখুন', 'info');
    },
    /** Take back a request the supplier has not answered yet. */
    stk_cancelConnect: (crId) => {
        setState((s) => ({ ...s, stk_connectRequests: (s.stk_connectRequests || []).filter((x) => !(x.id === crId && x.status === 'pending')) }));
        notify('অনুরোধ ফিরিয়ে নেওয়া হয়েছে', 'info');
    },
    /**
     * Demo: the distributor accepts (real build: the supplier portal's "যুক্ত হতে চায়" → রাজি, with ITS credit terms).
     * Same phone already in my supplier list (kept by hand) → that row becomes connected; due and history stay.
     */
    stk_acceptConnect: (crId, terms = {}) => {
        const s0 = getState();
        const cr = (s0.stk_connectRequests || []).find((x) => x.id === crId);
        const p = s0.stk_platformSuppliers.find((x) => x.id === cr?.platformId);
        if (!cr || !p) return;
        const ph = String(p.phone || '').replace(/\D/g, '');
        const old = s0.suppliers.find((x) => ph && String(x.phone || '').replace(/\D/g, '') === ph);
        const sid = old ? old.id : Math.max(0, ...s0.suppliers.map((x) => x.id)) + 1;
        const t = { creditLimit: terms.creditLimit ?? 15000, termsDays: terms.creditDays ?? 7 };
        setState((s) => ({
            ...s,
            suppliers: old
                ? s.suppliers.map((x) => (x.id === sid ? { ...x, status: 'connected', platformId: p.id, companies: [...new Set([...(x.companies || []), ...p.companies])], sameDay: p.sameDay } : x))
                : [...s.suppliers, { id: sid, name: p.name, phone: p.phone, companies: p.companies, status: 'connected', platformId: p.id, preferred: false, due: 0, lastPurchase: daysFromNow(0), eta: p.sameDay ? 'আজই' : 'আগামীকাল', sameDay: p.sameDay }],
            stk_connectRequests: s.stk_connectRequests.map((x) => (x.id === crId ? { ...x, status: 'connected', supplierId: sid, decidedAt: now(), terms: t } : x)),
            // one conversation for life: what was said before connecting moves into the pair's thread (docs/cross/messaging-inbox.md)
            ...(s.ib_msgs?.['mk:' + p.id]?.length
                ? {
                      tc_threads: { ...s.tc_threads, [pairKey(sid)]: [...(s.ib_msgs['mk:' + p.id] || []).map((m) => ({ ...m, from: m.from === 'us' ? 'pharmacy' : 'supplier', kind: m.img ? 'photo' : 'text' })), ...(s.tc_threads?.[pairKey(sid)] || [])].sort((x, y) => x.at.localeCompare(y.at)) },
                      ib_msgs: Object.fromEntries(Object.entries(s.ib_msgs).filter(([k]) => k !== 'mk:' + p.id)),
                  }
                : {}),
            stk_supplierTerms: { ...s.stk_supplierTerms, [sid]: { ...(s.stk_supplierTerms?.[sid] || { deals: [] }), ...t } },
        }));
        notify(old ? `${p.name} রাজি — আপনার খাতার সাপ্লায়ারের সাথে জুড়ে গেছে, আগের বাকি ঠিক আছে` : `${p.name} রাজি — এখন সরাসরি চাহিদা আর অর্ডার দিতে পারবেন`);
    },

    /** Escalate a "preferred first" supplier request to zone-public now. */
    stk_escalateRequest: (reqId) => {
        setState((s) => ({
            ...s,
            supplierRequests: s.supplierRequests.map((r) => (r.id === reqId ? { ...r, visibility: 'zone', escalatedAt: now(), escalate: { ...(r.escalate || {}), done: true } } : r)),
        }));
        notify('পছন্দের সাপ্লায়ার সাড়া দেয়নি — এখন এলাকার সবাই দেখছে (Public)');
    },

    /** Racks: move a medicine to another rack / add an empty rack. */
    stk_moveRack: (medicineId, rack) => {
        const m = getState().medicines.find((x) => x.id === medicineId);
        setState((s) => ({
            ...s,
            medicines: s.medicines.map((x) => (x.id === medicineId ? { ...x, rack } : x)),
            // keep the old rack listed (empty) so it can be refilled
            stk_extraRacks: [...new Set([...(s.stk_extraRacks || []).filter((r) => r !== rack), ...(s.medicines.some((x) => x.id !== medicineId && x.rack === m?.rack) ? [] : [m?.rack].filter(Boolean))])],
            stk_audit: pushAudit(s, 'Rack change', `${m?.brand}: ${m?.rack} → ${rack}`),
        }));
        notify(`${m?.brand} → তাক ${rack} (শেলফ লেবেল প্রিন্ট করুন)`);
    },
    stk_addRack: (rack) => {
        setState((s) => ({ ...s, stk_extraRacks: [...new Set([...(s.stk_extraRacks || []), rack])] }));
        notify(`তাক ${rack} যোগ হয়েছে`);
    },

    /* ---- unknown medicine requests ---- */
    stk_matchRequest: (reqId, medicineId) => {
        const m = getState().medicines.find((x) => x.id === medicineId);
        setState((s) => ({
            ...s,
            requests: s.requests.map((r) => (r.id === reqId ? { ...r, medicineId, name: m.brand, reason: 'customer', matchedFrom: r.name, ...(r.status === 'sold' ? { status: 'fulfilled' } : {}) } : r)),
            stk_requestLog: [{ id: nextId('RL'), at: now(), requestId: reqId, action: 'matched', detail: m.brand }, ...(s.stk_requestLog || [])],
        }));
        notify(`ক্যাটালগের ${m.brand}-এর সাথে মিলানো হলো`);
    },
    /** Create a local medicine from an unknown request (also submitted to Admin master). */
    stk_createMedicineFromRequest: (reqId, f) => {
        const s0 = getState();
        const id = shopMedId(s0.medicines, null); // the shop's own medicine (10000+) until Admin links it to the master
        const unit = f.form === 'Capsule' ? 'Capsule' : 'Tablet';
        const med = {
            id, brand: f.brand, generic: f.generic || '—', strength: f.strength || '—', form: f.form || 'Tablet', company: f.company || '—', category: f.category || 'General',
            pack: [{ unit: 'Box', base: (f.perStrip || 10) * (f.strips || 10) }, { unit: 'Strip', base: f.perStrip || 10 }, { unit, base: 1 }], sell: ['Box', 'Strip', unit],
            mrp: Number(f.mrp) || 0, cost: Math.round((Number(f.mrp) || 0) * 0.85 * 100) / 100, maxDisc: 5, rack: f.rack || 'Z-01', reorder: f.perStrip || 10, rx: !!f.rx, local: true, submitted: true, ...(f.photo ? { photo: f.photo } : {}),
        };
        setState((s) => ({
            ...s,
            medicines: [...s.medicines, med],
            requests: s.requests.map((r) => (r.id === reqId ? { ...r, medicineId: id, name: med.brand, reason: 'customer', matchedFrom: r.name, ...(r.status === 'sold' ? { status: 'fulfilled' } : {}) } : r)),
            sales_masterSubmissions: s.sales_masterSubmissions ? [{ id: nextId('MS'), kind: 'medicine', medicineId: id, name: med.brand, generic: med.generic, company: med.company, pharmacy: 'Shifa Pharmacy', at: now(), status: 'Pending' }, ...s.sales_masterSubmissions] : s.sales_masterSubmissions,
            stk_requestLog: [{ id: nextId('RL'), at: now(), requestId: reqId, action: 'created', detail: med.brand }, ...(s.stk_requestLog || [])],
        }));
        notify(`${med.brand} ক্যাটালগে যোগ হলো — Admin-এর মূল লিস্টে যাচাইয়ের জন্য গেছে`);
        return id;
    },
    /** End a request: cancelled | unable | sourced_elsewhere. */
    stk_closeRequest: (reqId, status, note = '') => {
        setState((s) => ({
            ...s,
            requests: s.requests.map((r) => (r.id === reqId ? { ...r, status, closedNote: note, closedAt: now() } : r)),
            stk_requestLog: [{ id: nextId('RL'), at: now(), requestId: reqId, action: status, detail: note }, ...(s.stk_requestLog || [])],
        }));
        notify(`রিকোয়েস্ট বন্ধ — ${REQUEST_END[status]?.bn || status}`, 'info');
    },
});

/** base qty for a {medicineId, unit, qty} line (helper for screens). */
export const lineBase = (med, unit, qty) => (med ? unitBase(med, unit) * qty : qty);

export default { seed, actions };
