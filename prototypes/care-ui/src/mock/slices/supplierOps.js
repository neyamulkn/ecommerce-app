// Supplier day-to-day extras that used to live on the phone or in a notebook:
//   ব্যাচ রিকল   — who got a batch (from the dispatch records), one tap to warn them all; the pharmacy's batch stops selling
//   অর্ডারের শেষ সময় — "২টার আগে অর্ডার = আজ বিকেলে" shown to pharmacies, so nobody calls "কখন আসবে?"
//   MR টার্গেট    — live progress (orders taken + cash collected this month) and the incentive it earns

import { supplierUser as ME } from '../trade';
import { OUR_OUTLET } from '../supplierSync';
import { medicines } from '../data';
import { digits, unitBase, lx } from '../../lib/format';
import { planIdsOf, planOf, planRankOf } from '../../lib/planList';
import { planPrice } from './fees';

const now = () => new Date().toISOString();
const med = (id) => medicines.find((m) => m.id === id);

/* ---------- recall ---------- */

/** Who received this batch (from POs / memos) → [{ outletId, name, base }]. */
export function recallReach(s, medicineId, batch) {
    const rows = {};
    for (const p of (s.purchaseOrders || []).filter((x) => x.supplierId === ME && ['dispatched', 'received'].includes(x.status))) {
        for (const l of p.lines.filter((x) => x.medicineId === medicineId && x.batch === batch)) {
            const outletId = p.outletId || (p.pharmacyId === 'shifa' ? OUR_OUTLET : null);
            if (!outletId) continue;
            const o = (s.supplierOutletBook || []).find((x) => x.id === outletId);
            rows[outletId] ||= { outletId, name: o?.name || p.pharmacyName || outletId, phone: o?.phone, base: 0 };
            rows[outletId].base += (l.accepted ?? l.qty) * unitBase(med(medicineId), l.unit);
        }
    }
    return Object.values(rows);
}

/** Recalls that touch our pharmacy and still have stock on hold. */
export const openRecallsForPharmacy = (s) =>
    (s.sup_recalls || []).filter((r) => r.outlets.some((o) => o.outletId === OUR_OUTLET && o.status !== 'returned') || (s.batches || []).some((b) => b.hold === r.id && b.qty > 0));

/* ---------- order cut-off ---------- */

const DAY_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];

const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Saved cut-off words stay Bangla ("বিকেল ৫টার"); English reading for screens → "5 pm".
const PART_PM = { সকাল: false, দুপুর: true, বিকেল: true, বিকাল: true, সন্ধ্যা: true, রাত: true };
const clockEn = (bnWords) => {
    const latin = String(bnWords).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
    const n = latin.match(/\d+(:\d+)?/)?.[0];
    const part = Object.keys(PART_PM).find((p) => latin.includes(p));
    return n ? `${n} ${part && !PART_PM[part] ? 'am' : 'pm'}` : latin;
};
/** "এখন অর্ডার দিলে কখন আসবে" from the supplier's cut-off rule — display only, follows the app language. */
export function etaText(c, at = new Date()) {
    if (!c) return '';
    const [h, m] = (c.time || '14:00').split(':').map(Number);
    const off = c.offDays || [];
    const before = at.getHours() * 60 + at.getMinutes() < h * 60 + m;
    const same = c.sameDay || 'বিকেল ৫টার';
    if (!off.includes(at.getDay()) && before) return lx(`আজ ${same} মধ্যে`, `today by ${clockEn(same)}`);
    const next = c.nextDay || 'সকাল ১১টার';
    const d = new Date(at);
    for (let i = 1; i <= 7; i += 1) {
        d.setDate(d.getDate() + 1);
        if (!off.includes(d.getDay())) return lx(`${i === 1 ? 'কাল' : DAY_BN[d.getDay()]} ${next} মধ্যে`, `${i === 1 ? 'tomorrow' : DAY_EN[d.getDay()]} by ${clockEn(next)}`);
    }
    return '';
}
export const cutoffLabel = (c) => (c ? `${digits(c.time)}-এর আগে অর্ডার = আজ${c.offDays?.length ? ` · ${c.offDays.map((d) => DAY_BN[d]).join(', ')} বন্ধ` : ''}` : '');

/* ---------- MR target ---------- */

const monthStart = () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
};

/** Live month progress for one field person (+ what was done before the demo data started: `carry`). */
export function mrProgress(s, name) {
    const t = s.sup_targets?.[name];
    if (!t) return null;
    const from = monthStart();
    const sales = (s.purchaseOrders || [])
        .filter((p) => p.supplierId === ME && p.takenBy === name && p.at >= from && p.status !== 'cancelled')
        .reduce((a, p) => a + p.lines.reduce((x, l) => x + (l.accepted ?? l.qty) * (l.rate || 0), 0), 0) + (t.carry?.sales || 0);
    const collect = (s.sup_collections || []).filter((c) => c.by === name && c.at >= from && (!c.status || c.status === 'confirmed')).reduce((a, c) => a + c.amount, 0) + (t.carry?.collect || 0);
    const d = new Date();
    const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const pace = d.getDate() / days; // where they "should" be today
    const pS = t.sales ? sales / t.sales : 0;
    const pC = t.collect ? collect / t.collect : 0;
    const rule = s.sup_incentive || { salesPct: 1, collectPct: 0.5, minPct: 80 };
    const qualifies = pS * 100 >= rule.minPct && pC * 100 >= rule.minPct;
    const incentive = qualifies ? Math.round((sales * rule.salesPct) / 100 + (collect * rule.collectPct) / 100) : 0;
    const needSales = Math.max(0, (t.sales * rule.minPct) / 100 - sales);
    const needCollect = Math.max(0, (t.collect * rule.minPct) / 100 - collect);
    return { name, target: t, sales, collect, pS, pC, pace, qualifies, incentive, needSales, needCollect, daysLeft: days - d.getDate() };
}

/**
 * One supplier app; what a company gets is its PACKAGE (draft — the owner sets names, prices and contents in Admin →
 * ফি ও প্ল্যান). The only special case that is not a package is মাঠের খাতা: one person whose goods + cash belong to an
 * employer who is not on the app (free — it brings owners in). docs/supplier/field-book-solo.md §Packages
 */
export const SUPPLIER_PACKAGES = {
    field: { name: 'মাঠের খাতা', price: 0, users: 1, note: 'ফ্রি — মালিক অ্যাপে না থাকলে MR / ডেলিভারির নিজের খাতা' },
    starter: { name: 'স্টার্টার', price: 499, users: 1, note: 'একজন — ফার্মেসির সাথে অর্ডার, মেমো, বাকি, টাকা, স্টক' },
    business: { name: 'বিজনেস', price: 1499, users: 5, perUser: 150, note: 'টিম — স্টাফ ও অনুমতি, MR-ডেলিভারি, গুদাম, পুরো হিসাব, লাভ-লোকসান' },
    pro: { name: 'প্রো', price: 3499, users: 20, perUser: 120, note: 'কয়েক জেলা / শাখা, চাহিদার বিশ্লেষণ, AI, বেশি খোঁজ ও অফার' },
};
/** Extra features a plan can switch on (labels for the plan card / Admin). */
export const SUPPLIER_FEATURES = {
    offers: 'অফার / কোটেশন', 'restock-market': 'খোলা সুযোগ (অন্য দোকানের চাহিদা)', route: 'ডেলিভারি রুট',
    companies: 'কোম্পানির হিসাব', areas: 'এলাকা', team: 'টিম ও টার্গেট', staff: 'স্টাফ ও অনুমতি', insights: 'চাহিদার বিশ্লেষণ',
};
/** The company plans in order (Admin's list — lib/planList.js; may be 2, 3, 4 …). */
export const supplierPlanIds = (st) => planIdsOf(st, 'supplier');
/** A plan's live row: name, users, limits from the list + price from adm_fees. */
export const planRow = (st, k) => ({ name: k, users: 1, perUser: 0, connectPerMonth: 0, ...(planOf(st, 'supplier', k) || {}), price: planPrice(st, `supplier_${k}`) });
/** Stable key of a supplier menu item for the plan table: its planFeature, else its path ("orders?tab=new" → "orders-tab-new"),
 *  else its label. Admin ticks plans against these keys. */
export const menuKey = (m) =>
    m.planFeature || (m.to ? m.to.replace(/^\/(supplier\/?)?/, '').replace(/[?=&]+/g, '-') || 'home' : String(m.label || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
/** Every supplier menu item (children too) with its key — for the plan table and labels. */
export const flatMenu = (menu) => (menu || []).flatMap((m) => [{ ...m, key: menuKey(m) }, ...(m.children || []).map((c) => ({ ...c, key: menuKey(c), parent: m.bn }))]);
const SUPPLIER_FEATURES_EN = {
    offers: 'Offers / quotations', 'restock-market': 'Open chances (other shops\' demand)', route: 'Delivery route',
    companies: 'Company accounts', areas: 'Areas', team: 'Team & targets', staff: 'Staff & permissions', insights: 'Demand insights',
};
/** Shown name of a plan feature key (app language): the extras list first, then the menu item's own name. */
export const featureLabel = (key, menu) => {
    if (SUPPLIER_FEATURES[key]) return lx(SUPPLIER_FEATURES[key], SUPPLIER_FEATURES_EN[key] || SUPPLIER_FEATURES[key]);
    const m = flatMenu(menu).find((x) => x.key === key);
    return m ? lx(m.bn, m.en || m.label || m.bn) : key;
};
/** Daily work + everything a pharmacy relies on — fixed to EVERY plan; Admin cannot move these (sup_planFeatures RULE). */
export const SUPPLIER_DAILY = [
    'home', 'demand', 'restock', 'visits', 'messages', 'orders-deliveries', 'order-talk', 'orders-tab-new', 'orders-tab-dispatched', 'orders-tab-delivered',
    'orders-tab-claims', 'orders-tab-returns', 'pharmacies', 'stock', 'catalog', 'sales-finance', 'finance-tab-invoices', 'finance-tab-collections',
    'finance-tab-receivables', 'finance-tab-ledger', 'finance-tab-statements', 'settings', 'learn', 'community-as-sup', 'today',
    // pharmacies rely on these (hot deals, MRP news) / limited by the plan's monthly request count, not locked
    'deals', 'deals-tab-deals', 'deals-tab-mrp', 'find-pharmacies',
    // menu groups + tab doors of the 2026-11-23 menu (headings and tabs of daily pages — never a plan lock)
    'sales', 'pharmacies-field', 'stock-catalog', 'setup', 'stock-tab-low', 'stock-tab-soon', 'finance-tab-profit',
];

/** Is this extra feature open on the company's plan? (unknown feature = daily work = always open) */
export function supplierHas(st, feature) {
    const need = (st.sup_planFeatures || {})[feature];
    if (!need) return true;
    const ids = supplierPlanIds(st);
    if (!ids.includes(need)) return true; // its plan was removed → open
    return planRankOf(st, 'supplier', st.sup_package || 'business') >= ids.indexOf(need);
}

/** 'field' = মাঠের খাতা workspace; otherwise the company's package (demo: Rahman = business). */
export const supplierPackage = (st) => (st.sup_ws === 'field' ? 'field' : st.sup_package || 'business');

export default {
    seed: () => ({
        sup_recalls: [], // { id, at, medicineId, batch, reason, outlets:[{ outletId, name, base, status:'notified'|'returned' }] }
        sup_cutoff: { time: '14:00', offDays: [5], sameDay: 'বিকেল ৫টার', nextDay: 'সকাল ১১টার' },
        sup_targets: {
            'Sohel Rana': { sales: 500000, collect: 400000, carry: { sales: 318000, collect: 251000 } },
            'Kamrul Islam': { sales: 350000, collect: 300000, carry: { sales: 141000, collect: 120000 } },
        },
        sup_incentive: { salesPct: 1, collectPct: 0.5, minPct: 80 },
        // "আমি একা চালাই" — a one-person supplier gets a short menu; adding staff turns the full menu back on.
        sup_solo: false,
        // Which workspace this supplier-app login is using. 'team' = Rahman Medicine (company); 'field' = Rubel's
        // মাঠের খাতা (one person, goods + cash belong to an employer who is not on the app). Real life: one login has one
        // workspace; the demo switches between the two (PortalHome cards). docs/supplier/field-book-solo.md
        sup_ws: 'team',
        // Which plan opens which extra feature (draft — the owner sets it later in Admin → ফি ও প্ল্যান). Daily work
        // (orders, shops, dues, cash, messages, demand, stock, today) is never here: it works on every plan, so a
        // downgrade never stops the day — only these extras switch off; the data stays.
        // RULE: nothing a PHARMACY uses may sit here — its restock signals, claims / returns, price requests, chat and
        // the supplier's catalog (what pharmacies see) work on every supplier plan, so a pharmacy on Pro never loses
        // a benefit because its supplier is on Starter. Extras are only the supplier's own growth / office tools.
        sup_planFeatures: {
            // owner 2026-11-17: a one-person supplier also quotes and keeps company accounts (Starter); team tools on বিজনেস
            'restock-market': 'business', route: 'business', areas: 'business', team: 'business', staff: 'business', insights: 'pro',
        },
        sup_package: 'business', // স্টার্টার = one person (short menu) · বিজনেস = team · প্রো = several districts (SUPPLIER_PACKAGES)
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /**
         * Recall a batch: godown batch blocked, every shop that got it warned (app → alert + its batch stops selling,
         * not on app → SMS). Returns come back through the normal purchase return (credit note on both books).
         */
        sup_recall: ({ medicineId, batch, reason }) => {
            const s0 = getState();
            const reach = recallReach(s0, medicineId, batch);
            const id = nextId('RCL');
            const smsIds = reach.filter((r) => r.outletId !== OUR_OUTLET).map(() => nextId('SMS'));
            const m = med(medicineId);
            setState((s) => ({
                ...s,
                sup_recalls: [{ id, at: now(), medicineId, batch, reason, outlets: reach.map((r) => ({ ...r, status: 'notified' })) }, ...(s.sup_recalls || [])],
                sup_stock: (s.sup_stock || []).map((b) => (b.medicineId === medicineId && b.batch === batch ? { ...b, recalled: id } : b)),
                // Our pharmacy (on the app): the batch stops selling at once — POS / stock simply don't count it.
                batches: s.batches.map((b) => (b.medicineId === medicineId && b.batch === batch ? { ...b, hold: id } : b)),
                sup_smsOut: [
                    ...reach.filter((r) => r.outletId !== OUR_OUTLET).map((r, i) => ({ id: smsIds[i], at: now(), to: r.name, phone: r.phone, text: `জরুরি রিকল: ${m?.brand} ব্যাচ ${batch} বিক্রি বন্ধ করুন (${reason})। আমাদের লোক এসে ফেরত নেবে — ${s.sup_profile?.name}` })),
                    ...(s.sup_smsOut || []),
                ],
            }));
            notify(`রিকল ${id}: ${reach.length}টা দোকানে খবর গেছে — গুদামের এই ব্যাচও আটকানো হলো`);
            return id;
        },

        /** Mark one shop's recalled stock as back (off-app shops: the MR ticks it on collection). */
        sup_recallReturned: (recallId, outletId) => {
            setState((s) => ({ ...s, sup_recalls: s.sup_recalls.map((r) => (r.id === recallId ? { ...r, outlets: r.outlets.map((o) => (o.outletId === outletId ? { ...o, status: 'returned', at: now() } : o)) } : r)) }));
        },

        sup_setCutoff: (patch) => {
            setState((s) => ({ ...s, sup_cutoff: { ...s.sup_cutoff, ...patch } }));
            notify('অর্ডারের শেষ সময় সেভ হয়েছে — ফার্মেসিগুলো এটা দেখবে');
        },

        sup_setTarget: (name, patch) => setState((s) => ({ ...s, sup_targets: { ...s.sup_targets, [name]: { ...(s.sup_targets?.[name] || { carry: {} }), ...patch } } })),
        sup_setPlanFeature: (feature, plan) => setState((s) => ({ ...s, sup_planFeatures: { ...s.sup_planFeatures, [feature]: plan } })),
        sup_setPackage: (key) => {
            setState((s) => ({ ...s, sup_package: key, sup_solo: planOf(s, 'supplier', key)?.users === 1 }));
            notify(`প্ল্যান: ${planOf(getState(), 'supplier', key)?.name || key}${planOf(getState(), 'supplier', key)?.users === 1 ? ' — সহজ মেনু, এক জনের কাজ' : ''}`);
        },
        sup_switchWs: (ws) => setState((s) => (s.sup_ws === ws ? s : { ...s, sup_ws: ws })),
        sup_setSolo: (on) => {
            setState((s) => ({ ...s, sup_solo: on }));
            notify(on ? 'সহজ মেনু চালু — শুধু রোজকার কাজ দেখাবে' : 'পুরো মেনু চালু');
        },
        sup_setIncentive: (patch) => setState((s) => ({ ...s, sup_incentive: { ...s.sup_incentive, ...patch } })),
    }),
};
