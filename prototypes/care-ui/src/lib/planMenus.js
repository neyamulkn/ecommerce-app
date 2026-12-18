// Plans by menu, for every portal (owner 2026-11-17: "plan portal wise vinno, admin thake, menu / features dhore").
// Each portal has its own plans; Admin → ফি ও প্ল্যান → "প্ল্যান ও মেনু" says from which plan each EXTRA menu item opens.
// Fixed, never movable: daily work + anything another party relies on (a doctor's Rx reaching the pharmacy, a
// supplier's claims / returns, a patient's follow-ups …) — so whoever pays for Pro never loses because the other side
// is on a smaller plan. AI add-ons stay add-ons (bought separately, with a small free daily taste — lib/allowance.js).
//
//   plan_menus  { [portal]: { [menuKey]: planKey } }  — only what Admin moved; else the item's own default
// The shell turns a "needs plan X" into the existing lock (AppShell `tier`): the item leaves the work menu and a direct
// link shows "… প্ল্যানে আছে — প্ল্যান দেখুন". Data is never touched; changing plan only opens / closes doors.
// Plans themselves (how many, names, order) are Admin's list: lib/planList.js.
// The supplier portal keeps its own table (sup_planFeatures, mock/slices/supplierOps.js) — same idea.

import { planListOf } from './planList';

export const PORTAL_PLANS = {
    pharmacy: {
        bn: 'ফার্মেসি',
        base: '/pharmacy',
        plans: ['starter', 'pro', 'enterprise'],
        names: { starter: 'স্টার্টার', pro: 'প্রো', enterprise: 'এন্টারপ্রাইজ' },
        tier: { starter: 'starter', pro: 'pro', enterprise: 'enterprise' },
        // the extras Admin may move (everything else = every plan)
        extras: ['quotations', 'stock-tab-speed', 'packets', 'vitals', 'lab', 'network-orders', 'stock-network', 'doctors', 'profit-loss', 'care-report', 'reports', 'planner', 'attendance', 'handover', 'labels', 'find-suppliers'],
        // owner 2026-11-17: Starter = the whole daily shop; Pro = profit & staff (+ patient services, networks); Enterprise = planning + outlets.
        // Code default only — Admin's choice (plan_menus) wins. Not listed = the first plan.
        defaults: { 'profit-loss': 'pro', attendance: 'pro', quotations: 'pro', 'stock-tab-speed': 'pro', packets: 'pro', vitals: 'pro', lab: 'pro', 'care-report': 'pro', 'network-orders': 'pro', 'stock-network': 'pro', doctors: 'pro', planner: 'enterprise' },
        // other parties use these → fixed on every plan even if an item once had a lock
        crossSide: ['prescriptions', 'expiry-claims', 'purchase-returns', 'purchase-orders', 'buy-list', 'messages', 'requests', 'chamber', 'doctor-booking', 'online-orders'], // + a doctor sits here / books here, a patient orders here
    },
    doctor: {
        bn: 'ডাক্তার',
        base: '/doctor',
        plans: ['free', 'pro'],
        names: { free: 'ফ্রি', pro: 'প্রো' },
        tier: { free: 'starter', pro: 'pro' },
        extras: ['consult', 'partners', 'staff'],
        // owner 2026-11-17: Free = the whole practice (an assistant runs the serial in most chambers); Pro = partners & credit, no AI limit, more SMS, no platform cut
        defaults: { partners: 'pro' },
        crossSide: ['queue', 'patients', 'followups', 'rx', 'rx-new', 'pharmacy', 'schedule', 'specialists'], // + other doctors refer here
    },
    provider: {
        bn: 'পল্লী চিকিৎসক',
        base: '/doctor',
        plans: ['free', 'plus'],
        names: { free: 'ফ্রি', plus: 'প্লাস' },
        tier: { free: 'starter', plus: 'pro' },
        extras: ['consult', 'partners', 'staff'],
        // owner 2026-11-17: most work alone — doctor accounts + assistants on Plus (plus no referral fee, no AI limit)
        defaults: { partners: 'plus', staff: 'plus' },
        crossSide: ['queue', 'patients', 'followups', 'rx', 'rx-new', 'pharmacy', 'schedule', 'visit', 'specialists'],
    },
};

/** Stable key of a menu item: its path inside the portal ("care-desk?tab=fu" → "care-desk-tab-fu"), else its label. */
export const menuKeyOf = (m, base) =>
    m.planFeature ||
    (m.to
        ? m.to
              .replace(new RegExp(`^${base}/?`), '')
              .replace(/^\//, '')
              .replace(/[?=&/]+/g, '-') || 'home'
        : String(m.label || '')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-'));

/**
 * The portal's rules + its CURRENT plan list (Admin can add / remove plans — lib/planList.js):
 * { base, extras, crossSide, plans: [ids smallest first], names: { id: name } }
 */
export function planCfg(st, portal) {
    const base = PORTAL_PLANS[portal];
    if (!base) return null;
    const list = planListOf(st, portal);
    return { ...base, plans: list.map((p) => p.id), names: Object.fromEntries(list.map((p) => [p.id, p.name])) };
}

// an item's old built-in lock ('pro' / 'enterprise') → that plan if it still exists, else the first plan
const planFromTier = (cfg, tier) => (cfg.plans.includes(tier) ? tier : cfg.plans[0]);

/** The plan an item opens from now: Admin's choice (if that plan still exists), else its own default lock, else the first. */
export function planOfItem(cfg, map, m) {
    const key = menuKeyOf(m, cfg.base);
    if (cfg.crossSide.includes(key) || !cfg.extras.includes(key)) return cfg.plans[0];
    const chosen = map?.[key];
    if (chosen && cfg.plans.includes(chosen)) return chosen;
    if (cfg.defaults?.[key]) return planFromTier(cfg, cfg.defaults[key]);
    return m.tier ? planFromTier(cfg, m.tier) : cfg.plans[0];
}

/** The portal menu with Admin's plan choices applied as the shell's lock: tierRank (position) + tierName. */
export function applyPlanMenu(menu, portal, map, st) {
    const cfg = planCfg(st, portal);
    if (!cfg) return menu;
    const walk = (items) =>
        (items || []).map((m) => {
            const plan = planOfItem(cfg, map, m);
            const { tier: _drop, tierName: _n, tierRank: _r, ...rest } = m; // eslint-disable-line no-unused-vars
            const rank = cfg.plans.indexOf(plan);
            const out = rank <= 0 ? rest : { ...rest, tierRank: rank, tierName: cfg.names[plan] };
            return m.children ? { ...out, children: walk(m.children) } : out;
        });
    return walk(menu);
}

/** Every item once (children too) with its key and whether Admin may move it. */
export function planRows(menu, portal) {
    const cfg = PORTAL_PLANS[portal];
    const seen = new Set();
    return (menu || [])
        .filter((m) => !m.section) // menu labels ({ section }) are not doors
        .flatMap((m) => [{ m, parent: null }, ...(m.children || []).map((c) => ({ m: c, parent: m.bn }))])
        .map(({ m, parent }) => ({ m, parent, key: menuKeyOf(m, cfg.base) }))
        .filter((r) => !seen.has(r.key) && seen.add(r.key))
        .map((r) => ({ ...r, movable: cfg.extras.includes(r.key) && !cfg.crossSide.includes(r.key), addon: !!r.m.addon || r.m.plan === 'Add-on' }));
}

/**
 * What changes when an account moves from plan `fromId` to `toId` (for the confirm before a plan change):
 * { up, opens: [Bangla names] (going up), closes: [Bangla names] (going down) }. Daily / cross-side work never appears.
 */
export function planDiff(st, portal, menu, fromId, toId) {
    const cfg = planCfg(st, portal);
    if (!cfg) return { up: true, opens: [], closes: [] };
    const map = st.plan_menus?.[portal] || {};
    const rank = (id) => cfg.plans.indexOf(id);
    const [a, b] = [rank(fromId), rank(toId)];
    const up = b > a;
    const names = planRows(menu, portal)
        .filter((r) => r.movable && !r.addon)
        .map((r) => ({ bn: r.m.bn, at: rank(planOfItem(cfg, map, r.m)) }));
    const between = (lo, hi) => names.filter((n) => n.at > lo && n.at <= hi).map((n) => n.bn);
    return { up, opens: up ? between(a, b) : [], closes: up ? [] : between(b, a) };
}
