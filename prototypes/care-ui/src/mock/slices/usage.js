// Usage meter slice (lib/usage.js): counts + unit costs + the accounts shown on Admin → ফি ও প্ল্যান → ব্যবহার ও খরচ.
// Demo seed: realistic monthly usage for every portal (small / medium / large accounts, 3 months, this month so far) —
// marked demo: true ("নমুনা"). The live accounts (Shifa, Rahman, Dr. d1, Rubel) also count what you really do in the demo.

import { METERS, bump, monthBack, setUsageSink } from '../../lib/usage';
import { FREE_DEFAULTS, bumpDay } from '../../lib/allowance';
import { DEFAULT_PLAN_LIST, PLAN_PORTALS, feeKey, planListOf } from '../../lib/planList';
import { feesOf } from './fees';

// monthly usage of a typical account of each kind (before the month-to-month wobble)
const PROFILE = {
    ph_small: { sms: 90, 'ai:med_info': 15, auto: 300 },
    ph_pro: { sms: 320, 'ai:rx_scan': 140, 'ai:invoice_scan': 40, 'ai:khata_scan': 10, 'ai:care': 60, 'ai:assistant': 25, 'ai:market_chat': 30, 'ai:med_info': 50, auto: 900 },
    ph_big: { sms: 1100, 'ai:rx_scan': 420, 'ai:invoice_scan': 150, 'ai:khata_scan': 30, 'ai:care': 200, 'ai:assistant': 90, 'ai:market_chat': 80, 'ai:med_info': 120, auto: 2800 },
    doc_free: { sms: 18, 'ai:doctor_rx': 40, 'ai:med_info': 10, auto: 60 },
    doc_pro: { sms: 260, 'ai:doctor_rx': 380, 'ai:med_info': 40, auto: 400 },
    sup_small: { sms: 40, 'ai:trade_chat': 15, auto: 120 },
    sup_mid: { sms: 350, 'ai:trade_chat': 90, auto: 700 },
    sup_big: { sms: 900, 'ai:trade_chat': 260, auto: 1600 },
    field: { sms: 60, 'ai:trade_chat': 5, auto: 30 },
    prov_free: { sms: 15, 'ai:med_info': 20 },
    prov_plus: { sms: 45, 'ai:med_info': 60 },
    patients: { 'ai:med_info': 2400 },
};

// the accounts on the cost page (live ones read their plan from the store on the page)
export const USE_ACCOUNTS = [
    { id: 'ph:shifa', name: 'Shifa Pharmacy', portal: 'pharmacy', plan: 'pro', profile: 'ph_pro', live: true },
    { id: 'ph:lakeside', name: 'Lakeside Pharma', portal: 'pharmacy', plan: 'starter', profile: 'ph_small', demo: true },
    { id: 'ph:maa', name: 'Maa Pharmacy', portal: 'pharmacy', plan: 'starter', profile: 'ph_small', demo: true },
    { id: 'ph:newlife', name: 'New Life Pharmacy', portal: 'pharmacy', plan: 'pro', profile: 'ph_pro', demo: true },
    { id: 'ph:citycare', name: 'City Care (৩ আউটলেট)', portal: 'pharmacy', plan: 'enterprise', profile: 'ph_big', demo: true },
    { id: 'doc:d1', name: 'আপনার ডেমো ডাক্তার (d1)', portal: 'doctor', plan: 'pro', profile: 'doc_pro', live: true },
    { id: 'doc:farzana', name: 'Dr. Farzana Akter', portal: 'doctor', plan: 'pro', profile: 'doc_pro', demo: true },
    { id: 'doc:kamal', name: 'Dr. Kamal Hossain', portal: 'doctor', plan: 'free', profile: 'doc_free', demo: true },
    { id: 'sup:rahman', name: 'Rahman Medicine', portal: 'supplier', plan: 'business', profile: 'sup_mid', live: true },
    { id: 'sup:medilink', name: 'Medi Link Traders', portal: 'supplier', plan: 'pro', profile: 'sup_big', demo: true },
    { id: 'sup:tasnim', name: 'Tasnim Pharma Distribution', portal: 'supplier', plan: 'starter', profile: 'sup_small', demo: true },
    { id: 'field:fw1', name: 'Rubel Hossain (মাঠের খাতা)', portal: 'field', plan: 'free', profile: 'field', live: true },
    { id: 'prov:abul', name: 'Abul Kalam (পল্লী চিকিৎসক)', portal: 'provider', plan: 'free', profile: 'prov_free', demo: true },
    { id: 'prov:nazrul', name: 'Nazrul Islam (পল্লী চিকিৎসক)', portal: 'provider', plan: 'plus', profile: 'prov_plus', demo: true },
    { id: 'pt:all', name: 'সব রোগী (একসাথে)', portal: 'patient', plan: 'free', profile: 'patients', demo: true },
];

const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

function seedMeter() {
    let um = {};
    const dayShare = Math.min(1, new Date().getDate() / 30); // this month is only partly done
    for (const a of USE_ACCOUNTS) {
        const p = PROFILE[a.profile] || {};
        [2, 1, 0].forEach((back) => {
            const mon = monthBack(back);
            for (const [k, base] of Object.entries(p)) {
                const wobble = 0.85 + ((hash(`${a.id}${k}${mon}`) % 30) / 100); // 0.85 … 1.14
                const n = Math.round(base * wobble * (back === 0 ? dayShare : 1));
                if (n > 0) um = bump(um, a.id, k, n, mon);
            }
        });
    }
    return um;
}

export default {
    seed: () => ({
        use_meter: seedMeter(),
        use_day: {}, // { [account]: { 'YYYY-MM-DD': { [meter]: n } } } — for the free daily / weekly allowance (lib/allowance.js)
        use_free: FREE_DEFAULTS,
        plan_list: DEFAULT_PLAN_LIST, // every portal's plans, smallest first (lib/planList.js) — Admin adds / edits / removes
        plan_menus: { pharmacy: {}, doctor: {}, provider: {} }, // Admin's plan per extra menu item (lib/planMenus.js); empty = defaults // free allowance per plan — নমুনা, Admin edits
        use_costs: Object.fromEntries(Object.entries(METERS).map(([k, m]) => [k, m.cost])), // ৳ per unit — নমুনা, Admin edits
    }),
    actions: ({ setState, getState, notify, nextId }) => {
        // let lib/usage meter() write here from anywhere (scan helpers, chats)
        setUsageSink((account, key, n) => setState((s) => ({ ...s, use_meter: bump(s.use_meter, account, key, n), use_day: bumpDay(s.use_day, account, key, n) })));
        return {
            /** Add or edit one plan. price / sms go to adm_fees (one log row). A NEW plan goes in after `after` (default:
             *  last) and starts with the free AI of `copyFrom` (default: the plan before it). */
            plan_upsert: (portal, plan, { price, priceYear, sms, after, copyFrom } = {}) => {
                const s0 = getState();
                const list = planListOf(s0, portal);
                const isNew = !plan.id;
                const id = plan.id || `p${Date.now() % 1000000}`;
                const prev = list.find((p) => p.id === id);
                let next;
                if (isNew) {
                    const at = after ? list.findIndex((p) => p.id === after) + 1 : list.length;
                    next = [...list.slice(0, at || list.length), { auto: true, lines: [], ...plan, id }, ...list.slice(at || list.length)];
                } else next = list.map((p) => (p.id === id ? { ...p, ...plan } : p));
                if (plan.popular) next = next.map((p) => (p.id === id ? p : { ...p, popular: false })); // one "সবচেয়ে জনপ্রিয়"
                const f = feesOf(s0);
                const k = feeKey(portal, id);
                const changes = [];
                if (isNew) changes.push({ label: `${PLAN_PORTALS[portal].bn} — নতুন প্ল্যান`, from: '—', to: plan.name });
                else if (prev && prev.name !== plan.name) changes.push({ label: `${PLAN_PORTALS[portal].bn} প্ল্যানের নাম`, from: prev.name, to: plan.name });
                if (price != null && (f.prices[k] ?? 0) !== price) changes.push({ label: `${plan.name} — দাম/মাস`, from: `৳${f.prices[k] ?? 0}`, to: `৳${price}` });
                if (sms != null && (f.smsIncluded[k] ?? 0) !== sms) changes.push({ label: `${plan.name} — মাসে SMS`, from: f.smsIncluded[k] ?? 0, to: sms });
                const below = list.find((p) => p.id === copyFrom) || list[(after ? list.findIndex((p) => p.id === after) : list.length - 1)] || list[list.length - 1];
                setState((s) => ({
                    ...s,
                    plan_list: { ...(s.plan_list || DEFAULT_PLAN_LIST), [portal]: next },
                    adm_fees: { ...f, prices: { ...f.prices, ...(price != null ? { [k]: price } : {}), ...(priceYear != null ? { [`${k}_year`]: priceYear } : {}) }, smsIncluded: { ...f.smsIncluded, ...(sms != null ? { [k]: sms } : {}) } },
                    // a new plan gets the free AI of the plan below it (Admin can change it)
                    use_free: isNew && below && s.use_free?.[feeKey(portal, below.id)] ? { ...s.use_free, [k]: { ...s.use_free[feeKey(portal, below.id)] } } : s.use_free,
                    adm_feeLog: changes.length ? [{ id: nextId('FL'), at: new Date().toISOString(), actor: 'Admin', changes }, ...(s.adm_feeLog || [])].slice(0, 200) : s.adm_feeLog,
                }));
                notify(isNew ? `নতুন প্ল্যান যোগ হলো — ${plan.name}` : `${plan.name} সেভ হলো`);
                return id;
            },
            /** Move a plan one place smaller (-1) or bigger (+1). */
            plan_move: (portal, id, dir) =>
                setState((s) => {
                    const list = [...planListOf(s, portal)];
                    const i = list.findIndex((p) => p.id === id);
                    const j = i + dir;
                    if (i < 0 || j < 0 || j >= list.length) return s;
                    [list[i], list[j]] = [list[j], list[i]];
                    return { ...s, plan_list: { ...(s.plan_list || DEFAULT_PLAN_LIST), [portal]: list } };
                }),
            /** Remove a plan: its users, menus and features move to `moveTo`; nobody's data is touched. The first plan stays. */
            plan_remove: (portal, id, moveTo) => {
                const s0 = getState();
                const list = planListOf(s0, portal);
                if (list.length < 2 || list[0].id === id || !list.some((p) => p.id === moveTo) || moveTo === id) return;
                const remap = (obj) => Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => [k, v === id ? moveTo : v]));
                const name = list.find((p) => p.id === id)?.name;
                setState((s) => ({
                    ...s,
                    plan_list: { ...(s.plan_list || DEFAULT_PLAN_LIST), [portal]: list.filter((p) => p.id !== id) },
                    plan_menus: { ...(s.plan_menus || {}), [portal]: remap(s.plan_menus?.[portal]) },
                    ...(portal === 'supplier' ? { sup_planFeatures: remap(s.sup_planFeatures), sup_package: s.sup_package === id ? moveTo : s.sup_package } : {}),
                    ...(portal === 'pharmacy' && s.stk_plan?.current === id ? { stk_plan: { ...s.stk_plan, current: moveTo } } : {}),
                    ...(portal === 'patient' && s.pat_membership === id ? { pat_membership: moveTo } : {}),
                    ...(portal === 'doctor' || portal === 'provider' ? { doc_plans: remap(s.doc_plans) } : {}),
                    adm_feeLog: [{ id: nextId('FL'), at: new Date().toISOString(), actor: 'Admin', changes: [{ label: `${PLAN_PORTALS[portal].bn} — প্ল্যান বাদ`, from: name, to: `সবাই ${list.find((p) => p.id === moveTo)?.name}-এ` }] }, ...(s.adm_feeLog || [])].slice(0, 200),
                }));
                notify(`${name} বাদ — সবাই ${list.find((p) => p.id === moveTo)?.name}-এ গেলেন, কারো হিসাব মোছেনি`);
            },
            plan_setMenu: (portal, key, plan) => setState((s) => ({ ...s, plan_menus: { ...(s.plan_menus || {}), [portal]: { ...(s.plan_menus?.[portal] || {}), [key]: plan } } })),
            use_clearFree: (plan, key) =>
                setState((s) => {
                    const rules = { ...(s.use_free?.[plan] || {}) };
                    delete rules[key];
                    return { ...s, use_free: { ...s.use_free, [plan]: rules } };
                }),
            use_setFree: (plan, key, patch) => setState((s) => ({ ...s, use_free: { ...s.use_free, [plan]: { ...(s.use_free?.[plan] || {}), [key]: { ...(s.use_free?.[plan]?.[key] || { n: 3, per: 'day' }), ...patch } } } })),
            use_setCost: (key, cost) => setState((s) => ({ ...s, use_costs: { ...s.use_costs, [key]: cost } })),
            use_resetCosts: () => {
                setState((s) => ({ ...s, use_costs: Object.fromEntries(Object.entries(METERS).map(([k, m]) => [k, m.cost])) }));
                notify('খরচ নমুনার মানে ফিরেছে');
            },
        };
    },
};
