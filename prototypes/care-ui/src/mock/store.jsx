// The prototype's single data layer, shared by every portal.
// Core pharmacy actions live here; everything else is a "slice" in ./slices/.
// Later each action becomes an API call with the same input/output shape.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as seed from './data';
import { daysUntil, setFormatLang, taka, localDay } from '../lib/format';
import { setMonographs } from '../lib/medInfo';
import slices from './slices';
import { accountFor, methodOf } from './slices/pharmacyStock';
import { applyWac } from '../lib/stock';
import { applyDispense } from '../lib/rxDispense';
import { supBill, supPaid } from './supplierSync';
import { migrateOutlets, stampOutlet, scopeRecords, switchWork, sessionOutlet, stockOutlet } from '../lib/outlets';
import { buildMaster, linkShop, fillPacks } from './masterSeed';
import { meterSms } from '../lib/smsWallet';
import { meterCentral } from '../lib/usage';
import { bindDb } from './api/db';
import { appAccountByPhone, shopAppByPhone } from '../lib/contact';
import { serveRequests, stillShort, arrivedPatch, arrivedText } from '../lib/requestArrive';

/** One medicine master for every portal (mock/masterSeed.js); shop medicines linked to it by globalId. */
const withMaster = (st) => {
    const master = buildMaster({ ...st, adm_masterV2: false });
    return { ...st, adm_globalMedicines: master, medicines: linkShop(st.medicines, master), adm_masterV2: true };
};

export { applyWac }; // Weighted Average Cost helper (see lib/stock.js)

const KEY = 'care-ui-demo-v122'; // v122: PRT-12 (Napa Extra NX2402) belongs to PUR-1912 — the bill that has it · v121: short list demo — Monas ordered by phone (Karim), Tofen without "(not in catalog)" · v120: sup_shopWords (দোকানের নিজের শব্দ — Popular's "NE" = Napa Extra) + orders carry source · v118: cw_visits carry lines (qty + unit) for the customer page ওষুধ tab · v117: Shifa's PAY-81 also in the supplier book (COL-302, fromPharmacy) — payment fix moves both · v116: today's demo expenses in Bangla (বিদ্যুৎ বিল, চা-নাস্তা) like the expense chips · v115: Nasrin's Shifa khata = her father's 2 app orders (৳1,350) · v114: patient medicine-care demo cases (docs/patient/medicine-care-handoff.md §৬ — father's buying plan on Shifa's khata, 2 khata orders, Ayaan's off-app order to confirm, Monas finished by the count, Maxpro left out of the newer Rx, Nasrin's earlier Seclo carried) · v113: demo supplier bills — lines add up to the bill total (Rahman 3 bills = ৳18,500 দেনা) · v112: Shifa termsLog (ফার্মেসির পাতা → ইতিহাস) · v111: supplier sample bills carry medicine lines + takenBy (কেনা-বেচার হিসাব) · v110: one location tree with names[] (Bangla + other spellings, GeoNames way), lat/lng, Chattogram, Mirpur 1, Kallyanpur · v109: Admin company list 9 → 27 (one company list for medicines AND suppliers, CompanyPick) · v108: Rx private link tokens (linkToken) for the SMS page /r/:token · v107: overdue follow-up sample FU-30 (খোঁজ নেওয়া বাকি) · v106: supplier past paid bills (SI-5400…) + their bank collections · v105: supplier লাভ-খরচ (sup_expenses, sup_marginPct) + New Life past memos (অর্ডার কমেছে) · v104: d1 past job end year (career timeline) · v103: older HbA1c sample for pt5 (RP-3) — report "আগে → এখন" · v102: AI seed — doctor sees the patient's shared AI summary, not the chat (ai-agent.md §১০.৫) · v101: customer birthday / occasion SMS removed (wf_occasions, wf_greeted) · v100: standard words (GLOSSARY) in seed notes / course tags · v99: ওষুধের ইতিহাস — Napa sample history (MV-H10..14, ADJ-22, PU-12; QRN-3 reason Expired) · v97: আসা কমেছে — cw_visits sample visits (Selim stopped, Nasrin / Jamal late), cw_marks · v96: leak watch samples — cash refunds (Rahim) + বাকি to names without phone (Sumi), SH17–SH22 · v95: বিক্রির হিসাব — sb_views (saved looks) + sb_targets (company monthly targets) samples ·v94: reload the final everyday-shelf list (no Tofen / Alatrol … — kept off the shelf for demos) · v93: 18 more everyday medicines on the demo shelf (ids 19–38 except 29 / 36, batches 123–142) · v92: realistic demo profit (rest-of-catalogue margin ~19.5%, Oct ≈ 5.5% net), DBBL 2,72,300 · v91: accounts = type (cash / mobile / bank) + own name, any provider; DBBL off the counter · v90: owner-managed money accounts (stk_accounts.method / active / counter / card, second bank acc-city) · v89: demo money balances raised (cash 22,450 · bank 2,32,300 · Nagad 15,420), fin_books.otherStock · v88: month-end — 2 older day closings with cash short (CL-897, CL-896), fin_checks, fin_books.closed · v87: double-entry book — loan / fridge / school-fee sample rows (fin_transactions FT-14…17), fin_books opening assets · v86: Tridosil 500 + Azin 500 (Azithrocin has 3 alternatives — POS alternatives list) · v85: চলমান চিকিৎসা seen marks (cj_seen) · v84: doctor full profile (education, jobs, trainings on d1) · v83: চলমান চিকিৎসা (cj_journeys + their threads in cs_threads) · v82: dentist id d6 → d9 (d6 was also the dermatologist) · v81: one refill record (sales_refills, rxId for app prescriptions; pat_refillWith removed) · v80: "নিয়মিত খাওয়ার" per category (adm_categories.regular) · v79: one refill system (counter reminder for a paper Rx, pat_refillWith) · v78: sample purchases on prescriptions (dispenseLog) for the "ওষুধের হিসাব" (lib/medCourse.js) · v77: sample past prescriptions for pt5 (own + other doctor) · v76: demo dentist d6 (DentalChart on the pad) · v75: real-life audit fixes (pharmacy licence tick, partner codes, licence expiry, member phones) · v74: supplier team phones (rider shown to the shop) · v73: partner earnings = 30% first month + 10% monthly (12 mo) + target bonus (lib/partnerEarnings.js)
const round2 = (n) => Math.round(n * 100) / 100; // supplier due < 0 = advance with the supplier

const fresh = () => {
    const base = {
        medicines: seed.medicines,
        batches: seed.batches,
        suppliers: seed.suppliers,
        customers: seed.customers,
        sales: seed.sales,
        requests: seed.requests,
        expenses: seed.expenses,
        purchases: [],
        movements: [],
        dueCollections: [], // { id, at, customerId, amount, method, by } — due money taken at the counter
        register: seed.register,
        posDraft: null, // lines handed to POS by another screen (e.g. a prescription)
        lang: 'bn',
    };
    for (const s of slices) Object.assign(base, s.seed());
    return migrateOutlets(withMaster(base));
};

function load() {
    try {
        const raw = localStorage.getItem(KEY);
        if (raw) {
            const saved = JSON.parse(raw);
            let merged = { ...fresh(), ...saved };
            if (!saved.adm_masterV2) merged = withMaster(merged); // saved before the single master: merge the old lists once
            else merged.adm_globalMedicines = fillPacks(merged.adm_globalMedicines || []);
            // Saved before multi-outlet: its rows are the main outlet's; build the other outlets from scratch.
            if (!saved.stk_outletsReady) Object.assign(merged, { stk_outletsReady: false, stk_outletWork: {}, stk_activeStock: 'main' });
            // Old demo seed had two chamber bookings sharing AP-905/AP-906 with video ones — give them their own ids.
            if (Array.isArray(merged.appointments)) merged.appointments = merged.appointments.map((a) => (a.mode === 'chamber' && a.chamberId === 'c1' && (a.id === 'AP-905' || a.id === 'AP-906') ? { ...a, id: a.id === 'AP-905' ? 'AP-915' : 'AP-916' } : a));
            const m = migrateOutlets(merged);
            const want = sessionOutlet(m);
            return want !== 'all' && want !== stockOutlet(m) ? switchWork(m, want) : m;
        }
    } catch {
        /* private mode or blocked storage: fall back to seed */
    }
    return fresh();
}

const StoreContext = createContext(null);

// Time-based start so ids created after a reload never repeat ids already saved in localStorage.
let seq = Number(String(Date.now()).slice(-7, -1));
// Numbers people read and say aloud (বিল, অর্ডার, কেনা, ফেরত, চাওয়া) run in sequence per kind — INV-1041, INV-1042 …
// (walkthrough 2026-11-25: they jumped INV-1041 → INV-245937). The next one = the biggest small number already in the
// data + 1, worked out once per kind; old jumpy ids (6+ digits) are ignored. Everything else keeps the quick counter.
// Real build: a per-shop sequence in the database.
const DOC_PREFIX = new Set(['INV', 'PO', 'PUR', 'ORD', 'RET', 'RQ', 'SRQ', 'SI', 'DL']); // DL: order cards show in the order list (was "DL-993067")
const docSeq = {};
let docState = null;
export const bindDocIds = (getState) => {
    docState = getState;
};
export const nextId = (prefix) => {
    if (DOC_PREFIX.has(prefix) && docState) {
        if (docSeq[prefix] == null) {
            let max = 0;
            for (const m of JSON.stringify(docState() || {}).matchAll(new RegExp(`"${prefix}-(\\d{1,5})"`, 'g'))) max = Math.max(max, Number(m[1]));
            docSeq[prefix] = max;
        }
        return `${prefix}-${++docSeq[prefix]}`;
    }
    return `${prefix}-${++seq}`;
};

/** FEFO deduction on a batches array (mutates the copies passed in). Returns movement rows. */
// opts.batch = the batch the cashier picked on the cart line (taken first); opts.fefo=false (Settings → FEFO off) →
// oldest-received first instead of nearest-expiry first. Expired and recalled (hold) batches never sell either way.
// `moves.short` = what could not be taken (callers warn instead of silently selling short).
export function deductFefo(batches, medicineId, baseQty, ref, { batch, fefo = true } = {}) {
    let need = baseQty;
    const moves = [];
    const pool = batches
        .filter((b) => b.medicineId === medicineId && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold) // recalled batches never sell
        .sort((a, b) => (batch ? (b.batch === batch) - (a.batch === batch) : 0) || (fefo ? a.expiry.localeCompare(b.expiry) : 0));
    for (const b of pool) {
        if (need <= 0) break;
        const take = Math.min(b.qty, need);
        b.qty -= take;
        need -= take;
        moves.push({ id: nextId('MV'), at: new Date().toISOString(), medicineId, batch: b.batch, qty: -take, type: ref.type, ref: ref.id, unitCost: b.cost }); // the buying price of THIS batch (profit of the sale)
    }
    moves.short = Math.max(0, need);
    return moves;
}

/** Sellable stock in a state snapshot (not expired, not recalled) — the one rule for every "is there enough?" check. */
export const sellableIn = (s, medicineId) => (s.batches || []).filter((b) => b.medicineId === medicineId && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).reduce((a, b) => a + b.qty, 0);

/**
 * Stock promised to someone but still on the shelf: "২৪ ঘণ্টা তুলে রাখুন" requests (until reservedUntil) and online
 * orders already accepted but not handed over. POS warns before selling it to someone else; auto-accept skips it.
 */
export function reservedIn(s, medicineId, now = Date.now()) {
    const med = (s.medicines || []).find((m) => m.id === medicineId);
    const base = (unit, qty) => (Number(qty) || 0) * (med?.pack?.find((p) => p.unit === unit)?.base ?? 1);
    const rows = [];
    (s.requests || []).forEach((r) => {
        if (r.medicineId === medicineId && r.reservedUntil && new Date(r.reservedUntil).getTime() > now && !['done', 'closed', 'sold', 'cancelled', 'picked'].includes(r.status))
            // the person's name sits on the asks (events); the row's own `customer` is often the first walk-in
            rows.push({ who: [...(r.events || []).map((e) => e.customer), r.customer].find((n) => n && !['Walk-in', '—', 'কাস্টমার'].includes(n)) || 'কাস্টমার', qty: base(r.unit, r.qty), kind: 'request', id: r.id });
    });
    (s.orders || []).forEach((o) => {
        if (o.invoiceId || !['accepted', 'preparing', 'dispatch'].includes(o.status)) return; // handed over → already out of stock
        (o.lines || []).forEach((l) => l.medicineId === medicineId && rows.push({ who: `অনলাইন অর্ডার ${o.id}`, qty: base(l.unit, l.qty), kind: 'order', id: o.id }));
    });
    return { qty: rows.reduce((a, r) => a + r.qty, 0), rows };
}

export function StoreProvider({ children }) {
    const [state, setRaw] = useState(load);
    // Every write goes through the outlet stamp: new bills / purchases / returns … get the outlet they happened in,
    // and a login or outlet switch swaps in that outlet's stock and cash drawer (lib/outlets.js).
    // …and every new SMS row is metered here (lib/smsWallet.js): plan SMS first, then bought, else "যায়নি — SMS শেষ".
    // SMS wallet decides what goes, then the usage meter counts what went (lib/usage.js)
    const setState = useCallback((fn) => setRaw((prev) => meterCentral(prev, meterSms(prev, stampOutlet(prev, typeof fn === 'function' ? fn(prev) : fn)))), []);
    // Pharmacy pages see only the current outlet's records; other portals keep the full lists.
    const [onPharmacy, setOnPharmacy] = useState(() => typeof window !== 'undefined' && window.location.hash.startsWith('#/pharmacy'));
    useEffect(() => {
        const on = () => setOnPharmacy(window.location.hash.startsWith('#/pharmacy'));
        // The router moves with history.pushState / replaceState, which fire no event — wrap them so in-app
        // navigation (login → POS) is seen too, not only typed URLs / back-forward.
        const wrap = (k) => {
            const orig = window.history[k];
            window.history[k] = function (...args) {
                const r = orig.apply(this, args);
                on();
                return r;
            };
            return () => (window.history[k] = orig);
        };
        const undo = [wrap('pushState'), wrap('replaceState')];
        window.addEventListener('hashchange', on);
        window.addEventListener('popstate', on);
        return () => {
            undo.forEach((f) => f());
            window.removeEventListener('hashchange', on);
            window.removeEventListener('popstate', on);
        };
    }, []);
    const [toast, setToast] = useState(null);
    const stateRef = useRef(state);
    stateRef.current = state;
    bindDb(() => stateRef.current); // the demo API (mock/api) reads this state like a database
    // Shared formatters (taka, fmtMoney, fmtDate …) follow the app language without a hook.
    setFormatLang(state.lang);
    setMonographs(state.adm_monographs); // Admin's medicine facts → every portal (lib/medInfo.js)

    useEffect(() => {
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
        } catch {
            /* ignore */
        }
    }, [state]);

    // notify(message, tone?, { action?: { label, onClick }, duration? }) — also notify(message, { action }).
    // A toast with an action (e.g. "ফিরিয়ে নিন" undo) stays 5 s; a newer toast replaces the old one and its timer.
    const toastTimer = useRef(null);
    const notify = useCallback((message, tone = 'success', opts) => {
        if (tone && typeof tone === 'object') {
            opts = tone;
            tone = opts.tone || 'success';
        }
        const id = Date.now() + Math.random();
        const ms = opts?.duration ?? (opts?.action ? 5000 : 2600);
        clearTimeout(toastTimer.current);
        // money in a toast always reads like money: "৳9250" → "৳৯,২৫০" (many messages build "৳${n}" by hand)
        const text = typeof message === 'string' ? message.replace(/৳(-?\d+(?:\.\d+)?)/g, (_, n) => taka(Number(n))) : message;
        setToast({ message: text, tone, id, action: opts?.action, ms });
        toastTimer.current = setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
    }, []);
    const dismissToast = useCallback(() => {
        clearTimeout(toastTimer.current);
        setToast(null);
    }, []);

    /* ---------- derived ---------- */

    const stockOf = useCallback(
        (medicineId, { sellableOnly = true } = {}) =>
            state.batches
                .filter((b) => b.medicineId === medicineId && b.qty > 0)
                .filter((b) => !sellableOnly || (daysUntil(b.expiry) >= 0 && !b.hold))
                .reduce((s, b) => s + b.qty, 0),
        [state.batches],
    );

    // the shop's own row first; else the master row (doctor / patient / network look medicines up by the same id)
    // shop's own row → master row → a doctor's / supplier's own medicine (Rx / supplier items written before Admin decided)
    const medicineById = useCallback(
        (id) => state.medicines.find((m) => m.id === id) || (state.adm_globalMedicines || []).find((g) => g.id === id) || (state.adm_customMeds || []).find((c) => c.id === id),
        [state.medicines, state.adm_globalMedicines, state.adm_customMeds],
    );

    /* ---------- core actions ---------- */

    /**
     * lines: [{ medicineId, baseQty }]. `id` optional (offline counter numbers, e.g. C1-OFF-0001).
     * caseId: Care Case this sale belongs to. services: non-stock lines [{ label, amount, apptId? }] (e.g. doctor visit fee).
     */
    /**
     * A customer's due / payment waits for the day's ONE SMS (owner 2026-11-27: "দিনে একবার যোগ করে" — before, every
     * বাকি bill and every জমা sent its own SMS: 3 in one night). Sent at day close (aw_sendDueDigest), or the next morning
     * if nobody closed the day. Only when বাকির SMS is on, the customer has a mobile and is NOT on the app (there it
     * shows free). Returns the new aw_duePending. Real build: due_events + one scheduled sms_outbox row per customer.
     */
    const dueQueue = (s, customerId, kind, amount, ref) => {
        const c = (s.customers || []).find((x) => x.id === customerId);
        const pend = s.aw_duePending || [];
        if (!c || !(amount > 0) || s.aw_dueAuto?.on === false || String(c.phone || '').replace(/\D/g, '').length < 11) return pend;
        if (shopAppByPhone(s, c.phone)) return pend; // on the app → the receipt shows there, free (SMS cost rule)
        return [...pend, { id: nextId('DQ'), day: localDay(), at: new Date().toISOString(), customerId, kind, amount, ref }];
    };

    const completeSale = useCallback(
        // codPending: online order handed to the rider / kept for pickup, cash not yet received → paid 0, NOT the customer's
        // বাকি (the rider/patient brings it) — `sales_codCollected` marks it paid on delivery.
        ({ id: givenId, lines, customerId, method, paid, total, profit, rxId, note, caseId, services, advanceUsed = 0, codPending = false, quiet = false }) => {
            const id = givenId || nextId('INV');
            setState((s) => {
                const batches = s.batches.map((b) => ({ ...b }));
                const fefo = s.stk_settings?.inventory?.fefo !== false;
                // কেনা দাম on each line, from the batches it really left (FEFO) — the sale's profit never changes when prices change later
                const moves = [];
                const costed = lines.map((l) => {
                    const mv = deductFefo(batches, l.medicineId, l.baseQty, { type: 'Sale', id }, { batch: l.batch, fefo });
                    moves.push(...mv);
                    const medCost = s.medicines.find((m) => m.id === l.medicineId)?.cost || 0;
                    const costAmount = mv.reduce((a, m) => a - m.qty * (m.unitCost ?? medCost), 0) + mv.short * medCost;
                    return { ...l, costAmount: Math.round(costAmount * 100) / 100 };
                });
                const due0 = codPending ? 0 : Math.max(0, total - paid);
                return {
                    ...s,
                    batches,
                    movements: [...moves, ...s.movements],
                    // Advance: the part used on the bill, then any remaining advance nets a new due (no one has to remember it).
                    customers: s.customers.map((c) => {
                        if (c.id !== customerId) return c;
                        let adv = Math.max(0, (c.advance || 0) - advanceUsed);
                        const net = Math.min(adv, due0);
                        adv -= net;
                        const due = due0 - net;
                        return { ...c, advance: adv, ...(due > 0 ? { due: c.due + due, since: c.since || localDay() } : {}) };
                    }),
                    // the customer's proof: a due written in their name goes in tonight's one SMS (বাকির SMS on)
                    aw_duePending: dueQueue(s, customerId, 'sale', due0, id),
                    sales: [
                        {
                            id, at: new Date().toISOString(), customerId, cashier: s.session?.userName || 'Hasan Ali', cashierId: s.session?.staffId, role: s.session?.role, outletId: stockOutlet(s), // the shop whose stock just left
                            items: lines.length, total, paid, method, profit, lines: costed, rxId, note,
                            ...(caseId ? { caseId } : {}),
                            ...(advanceUsed ? { advanceUsed } : {}),
                            ...(services?.length ? { services } : {}),
                            ...(codPending ? { cod: { status: 'pending', amount: total - paid } } : {}),
                        },
                        ...s.sales,
                    ],
                    // Partial dispensing: only what was actually given is marked; the rest stays open for any pharmacy.
                    prescriptions: rxId
                        ? (s.prescriptions || []).map((r) => (r.id === rxId ? applyDispense(r, lines, s.medicines, { saleId: id, by: 'Shifa Pharmacy', pharmacyId: 'shifa' }) : r))
                        : s.prescriptions,
                };
            });
            if (!quiet) notify(`বিক্রি হয়ে গেছে — ${id}`); // quiet: the POS shows its own big "বিক্রি হয়ে গেছে" panel (the toast covered its refill box)
            return id;
        },
        [notify],
    );

    /** lines: [{ medicineId, baseQty, freeBaseQty, batch, expiry, costPerBase }] */
    const savePurchase = useCallback(
        ({ supplierId, invoice, invoiceDate, lines, total, paid, poId, method, gross, discount, dueDate, pocket }) => {
            // Same rule for every way in (form, invoice scan): expired goods are never stocked.
            const bad = lines.filter((l) => l.expiry && daysUntil(l.expiry) < 0);
            if (bad.length) {
                notify(`মেয়াদ শেষ মাল কেনা যাবে না — ${bad.length}টা লাইন সরান`, 'error');
                return null;
            }
            const id = nextId('PUR');
            const ids = { inv: nextId('SI'), col: nextId('COL') }; // supplier-side rows (same event, other book)
            let told = null;
            setState((s) => {
                let bid = Math.max(0, ...s.batches.map((b) => b.id)) + 1;
                const newBatches = lines.map((l) => ({
                    id: bid++,
                    medicineId: l.medicineId,
                    batch: l.batch || `B${bid}`,
                    expiry: l.expiry,
                    qty: l.baseQty + (l.freeBaseQty || 0),
                    cost: l.costPerBase,
                    // MRP printed on THIS batch (per base unit) — after a price change old and new batches can differ.
                    mrp: l.mrpPerBase ?? s.medicines.find((m) => m.id === l.medicineId)?.mrp,
                }));
                const moves = newBatches.map((b) => ({ id: nextId('MV'), at: new Date().toISOString(), medicineId: b.medicineId, batch: b.batch, qty: b.qty, type: 'Purchase', ref: id }));
                const received = new Set(lines.map((l) => l.medicineId));
                const got = {};
                newBatches.forEach((b) => (got[b.medicineId] = (got[b.medicineId] || 0) + b.qty));
                const served = serveRequests(s, got);
                // asks this memo did not cover and nothing else is bringing → back to "কিনতে হবে" (same rule as মাল বুঝে নিন)
                told = arrivedPatch(s, served, stillShort(s, got, served, { poId: poId || null, supplierId }));
                // Same medicine + same printed batch + same expiry month already on the shelf → one batch row, qty added and
                // cost averaged (ux 2026-11-19: the stock list never shows one batch twice). Different batch / expiry =
                // its own row (FEFO). The app's own placeholder batch ("B12") never merges.
                let merged = s.batches;
                const fresh = [];
                for (const b of newBatches) {
                    const realBatch = b.batch && !/^B\d+$/.test(b.batch);
                    const i = realBatch ? merged.findIndex((x) => x.medicineId === b.medicineId && x.batch === b.batch && String(x.expiry || '').slice(0, 7) === String(b.expiry || '').slice(0, 7)) : -1; // memos print expiry as MM/YY → same month = same expiry
                    if (i < 0) fresh.push(b);
                    else {
                        const x = merged[i];
                        const qty = x.qty + b.qty;
                        merged = merged.map((y, j) => (j === i ? { ...y, qty, cost: qty ? ((y.cost || 0) * Math.max(0, y.qty) + (b.cost || 0) * b.qty) / qty : b.cost, mrp: b.mrp ?? y.mrp } : y));
                    }
                }
                return {
                    ...s,
                    medicines: applyWac(s.medicines, s.batches, newBatches.map((b) => ({ medicineId: b.medicineId, qty: b.qty, cost: b.cost }))),
                    batches: [...merged, ...fresh],
                    movements: [...moves, ...s.movements],
                    purchases: [{ id, supplierId, invoice, ...(invoiceDate ? { invoiceDate } : {}), ...(discount ? { gross, discount } : {}), ...(dueDate ? { dueDate } : {}), total, paid, ...(paid > 0 ? { method: method || 'Cash', ...(pocket ? { pocket: true } : {}) } : {}), poId, at: new Date().toISOString(), lines }, ...s.purchases],
                    suppliers: s.suppliers.map((sp) =>
                        sp.id === supplierId ? { ...sp, due: sp.due + Math.max(0, total - paid), lastPurchase: localDay() } : sp,
                    ),
                    // waiting customers: first come first served by the qty that came, told + medicine kept for them
                    // (lib/requestArrive — same rule as মাল বুঝে নিন). Before: 1 strip bought marked all 5 asks এসেছে.
                    ...told.patch(s),
                    // bought on this memo → no longer "to buy": leaves কেনার লিস্ট too (owner 2026-11-23, no double order).
                    // Cards already sent / orders on the app stay — that supplier is told separately.
                    bl_items: (s.bl_items || []).filter((x) => !received.has(x.medicineId)),
                    ...supBill(s, { supplierId, total, paid, ref: invoice || id, poId, method: methodOf(method, s.stk_accounts), ids }),
                };
            });
            notify(`মাল কেনা সেভ হয়েছে — ${id}, স্টক বেড়েছে${arrivedText(told || {})}`);
            return id;
        },
        [notify],
    );

    const addRequest = useCallback(
        (req0) => {
            // What the server will do too (owner 2026-11-28, "pore sudu backend"): the screen sends what was typed; the
            // known customer is found by phone (name + id), and "নেই / কম" comes from the real stock, not a guess.
            const s0 = stateRef.current;
            const ph = String(req0.phone || '').replace(/\D/g, '').slice(-11);
            const cust = ph.length === 11 ? (s0.customers || []).find((c) => String(c.phone || '').replace(/\D/g, '').slice(-11) === ph) : null;
            const typed = req0.customer && !['Walk-in', '—', 'কাস্টমার'].includes(req0.customer) ? req0.customer : '';
            // live state (this callback is memoised once) — sellable stock, same rule as stockOf
            const stockNow = req0.medicineId != null ? (s0.batches || []).filter((b) => b.medicineId === req0.medicineId && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).reduce((a, b) => a + b.qty, 0) : null;
            const req = {
                ...req0,
                // a name typed as-is stays as the shop wrote it — "not in the list" is known from medicineId, not a suffix
                name: String(req0.name || '').replace(/\s*\((not in catalog|লিস্টে নেই)\)\s*$/i, ''),
                ...(ph ? { customer: typed || cust?.name || 'কাস্টমার', ...(cust ? { customerId: cust.id } : {}) } : {}),
                ...(['out_of_stock', 'low_stock', 'auto'].includes(req0.reason || 'auto') && stockNow != null ? { reason: stockNow > 0 ? 'low_stock' : 'out_of_stock' } : {}),
            };
            // Same medicine already asked and not ordered yet → this ask joins that one request (one khata line per
            // medicine, every customer listed under it). Unknown names match by name. Real build: medicine_request_events.
            const at = new Date().toISOString();
            const key = (r) => (r.medicineId != null ? `m${r.medicineId}` : `n${String(r.name).trim().toLowerCase()}`);
            // sold anyway ("তবু বিক্রি করুন") = the customer already has it → only "put it in the list" for the owner; never a
            // customer's ask (no join, no phone → no "এসেছে" SMS, not lost demand). Owner 2026-11-28.
            if (req0.adHoc) {
                const id = nextId('RQ');
                const { phone, ...rest } = req;
                setState((s) => ({ ...s, requests: [{ id, ...rest, status: 'sold', at, customer: rest.customer || 'Walk-in', events: [{ at, qty: req.qty || null, unit: req.unit || null, customer: 'Walk-in', phone: '', needType: 'normal', src: 'shop', by: stateRef.current.session?.userName || '' }] }, ...s.requests] }));
                return id;
            }
            const ex = stateRef.current.requests.find((r) => key(r) === key(req) && ['requested', 'planned'].includes(r.status));
            // src: who the ask is for — customer (a named person) · shop (staff / owner, no customer) · auto (app: stock running out)
            const named = req.customer && !['Walk-in', '—'].includes(req.customer);
            const event = { at, qty: req.qty || null, unit: req.unit || null, customer: req.customer || 'Walk-in', phone: req.phone || '', needType: req.urgent ? 'today' : 'normal', src: req.src || (named ? 'customer' : 'shop'), by: stateRef.current.session?.userName || '' };
            if (ex) {
                setState((s) => ({
                    ...s,
                    requests: s.requests.map((r) =>
                        r.id === ex.id ? { ...r, urgent: r.urgent || !!req.urgent, events: [...(r.events || [{ at: r.at, qty: r.qty, unit: r.unit, customer: r.customer, phone: r.phone }]), event] } : r,
                    ),
                }));
                notify(`${req.name} আগের চাহিদার সাথে যোগ হলো — এখন ${(ex.events?.length || 1) + 1} বার চাওয়া`);
                return ex.id;
            }
            const id = nextId('RQ');
            setState((s) => ({ ...s, requests: [{ id, status: 'requested', at, events: [event], ...req }, ...s.requests] }));
            notify('শর্ট লিস্টে রাখা হলো');
            return id;
        },
        [notify],
    );

    const setRequestStatus = useCallback((id, status) => {
        // arrival / told times are kept so the list can say "২ দিন হলো নেননি" (owner 2026-11-21)
        const stamp = status === 'received' ? { receivedAt: new Date().toISOString() } : status === 'notified' ? { notifiedAt: new Date().toISOString() } : {};
        setState((s) => ({ ...s, requests: s.requests.map((r) => (r.id === id ? { ...r, status, ...stamp } : r)) }));
    }, []);

    /** "ফোনে / WhatsApp-এ অর্ডার দিয়েছি" — ordered outside the app; kept as ordered (no PO) so nothing orders it twice. */
    const markRequestsPhoneOrdered = useCallback(
        (ids, supplierId) => {
            const at = new Date().toISOString();
            setState((s) => ({
                ...s,
                requests: s.requests.map((r) => (ids.includes(r.id) ? { ...r, status: 'ordered', orderedVia: 'phone', orderedAt: at, ...(typeof supplierId === 'number' ? { supplierId } : {}) } : r)),
            }));
            notify('লেখা হলো — ফোনে অর্ডার দেওয়া। মাল এলে কেনা সেভ করলেই "মাল এসেছে" হবে।');
        },
        [notify],
    );

    /** Due collected from a customer. Counter collections are cash unless a method is given; logged so day close counts them. */
    /**
     * Money from a customer at the counter. Pays the due first; anything above the due is kept as ADVANCE
     * (deposit for a medicine to be brought, or simply overpaid) and comes off the next bill by itself.
     */
    const receiveCustomerPayment = useCallback(
        (customerId, amount, method = 'Cash', note = '', asAdvance = false) => {
            const c0 = stateRef.current.customers.find((c) => c.id === customerId);
            // A deposit for a medicine to be brought stays a deposit — it does not quietly pay an old due.
            const toDue = asAdvance ? 0 : Math.min(c0?.due || 0, amount);
            const extra = Math.round((amount - toDue) * 100) / 100;
            // ONE path for customer money (counter, Customers page, Finance → টাকা পেলাম): the due/advance, the counter
            // log (dueCollections → day close), and the account it landed in (stk_payments + stk_accounts → Finance).
            const at = new Date().toISOString();
            const dcId = nextId('DC');
            const acc = accountFor(method, stateRef.current.stk_accounts);
            setState((s) => ({
                ...s,
                customers: s.customers.map((c) => (c.id === customerId ? { ...c, due: Math.max(0, c.due - toDue), advance: (c.advance || 0) + extra } : c)),
                dueCollections: [{ id: dcId, at, customerId, amount, method, by: s.session?.userName || '', ...(extra > 0 ? { advance: extra, note } : note ? { note } : {}) }, ...(s.dueCollections || [])],
                stk_payments: [{ id: nextId('PAY'), at, dir: 'in', partyType: 'customer', partyId: customerId, amount, method, ref: dcId, note: note || (extra > 0 ? 'অগ্রিম জমা' : 'বাকি আদায়') }, ...(s.stk_payments || [])],
                stk_accounts: (s.stk_accounts || []).map((a) => (a.id === acc ? { ...a, balance: Math.round((a.balance + amount) * 100) / 100 } : a)),
                // receipt to the customer's phone (বাকির SMS on): in tonight's one SMS with what is left
                aw_duePending: dueQueue(s, customerId, 'pay', amount, dcId),
            }));
            // same rule as dueQueue (state is not re-read synchronously after setState)
            const onApp = !!shopAppByPhone(stateRef.current, c0?.phone);
            const smsSent = stateRef.current.aw_dueAuto?.on !== false && String(c0?.phone || '').replace(/\D/g, '').length >= 11;
            notify((extra > 0 ? (toDue > 0 ? `৳${toDue} বাকিতে, ৳${extra} অগ্রিম হিসেবে জমা — পরের বিলে নিজে থেকে কাটবে` : `৳${extra} অগ্রিম জমা — পরের বিলে নিজে থেকে কাটবে`) : `৳${amount} জমা নেওয়া হয়েছে`) + (smsSent ? (onApp ? ' · রসিদ অ্যাপে গেছে' : ' · রাতে দিনের হিসাব এক SMS-এ যাবে') : ''));
        },
        [notify],
    );

    const paySupplier = useCallback(
        (supplierId, amount, method = 'Cash') => {
            const colId = nextId('COL');
            setState((s) => ({ ...s, suppliers: s.suppliers.map((sp) => (sp.id === supplierId ? { ...sp, due: round2(sp.due - amount) } : sp)), ...supPaid(s, { supplierId, amount, method, id: colId }) }));
            notify(`সাপ্লায়ারকে ৳${amount} দেওয়া হলো`);
        },
        [notify],
    );

    const inviteSupplier = useCallback(
        (supplierId) => {
            setState((s) => ({ ...s, suppliers: s.suppliers.map((sp) => (sp.id === supplierId ? { ...sp, status: 'invited' } : sp)) }));
            notify('Invite SMS/WhatsApp পাঠানো হয়েছে');
        },
        [notify],
    );

    // Legacy (no screen uses it any more): expenses are written by `fin_addExpense` (Finance and Day close) so the
    // account balance and the expense list always move together.
    const addExpense = useCallback(
        (head, amount) => {
            setState((s) => ({ ...s, expenses: [{ id: Date.now(), at: new Date().toISOString(), head, amount }, ...s.expenses] }));
            notify('খরচ যোগ হয়েছে');
        },
        [notify],
    );

    /** Hand lines to the POS screen: [{ medicineId, unit, qty }] */
    const sendToPos = useCallback((lines, meta = {}) => setState((s) => ({ ...s, posDraft: { lines, ...meta } })), []);
    const clearPosDraft = useCallback(() => setState((s) => ({ ...s, posDraft: null })), []);

    const setLang = useCallback((lang) => setState((s) => ({ ...s, lang })), []);

    const reset = useCallback((quiet = false) => {
        setState(fresh());
        if (quiet !== true) notify('ডেমো ডেটা আগের অবস্থায় ফিরেছে'); // practice shop: fresh sample data without a toast
    }, [notify]);

    /* ---------- slices ---------- */

    const sliceActions = useMemo(() => {
        const api = { setState, getState: () => stateRef.current, notify, nextId, deductFefo };
        bindDocIds(() => stateRef.current);
        return Object.assign({}, ...slices.map((s) => s.actions(api)));
    }, [notify, setState]);

    const value = useMemo(
        () => ({
            ...state,
            ...(onPharmacy ? scopeRecords(state) : {}),
            __all: state,
            stockOf,
            medicineById,
            completeSale,
            savePurchase,
            addRequest,
            setRequestStatus,
            markRequestsPhoneOrdered,
            receiveCustomerPayment,
            paySupplier,
            inviteSupplier,
            addExpense,
            sendToPos,
            clearPosDraft,
            setLang,
            reset,
            notify,
            dismissToast,
            toast,
            L: (bn, en) => (state.lang === 'en' && en ? en : bn),
            ...sliceActions,
        }),
        [state, onPharmacy, stockOf, medicineById, completeSale, savePurchase, addRequest, setRequestStatus, markRequestsPhoneOrdered, receiveCustomerPayment, paySupplier, inviteSupplier, addExpense, sendToPos, clearPosDraft, setLang, reset, notify, dismissToast, toast, sliceActions],
    );

    return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);

/** Stock status derived, never stored (chat decision). */
export function stockStatus(med, qty, limit = med.reorder) {
    if (qty <= 0) return 'out';
    if (qty <= limit) return 'low';
    return 'ok';
}
