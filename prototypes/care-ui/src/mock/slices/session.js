// Session slice (owner: Agent X) — who is logged in, which role, which outlet, which plan.
// Read by: AppShell/menus (role + plan gating), POS (discount caps, permissions), Dashboard.
// Shape: session = { loggedIn, phone, userName, role: 'owner'|'manager'|'pharmacist'|'cashier'|'store',
//                    outletId ('all' = owner's All outlets view), outlets: string[], plan: 'starter'|'pro'|'enterprise',
//                    addons: string[], setupDone }
// Own keys (prefix ses_): ses_notifRead (ids), ses_summaryLog, ses_setup (wizard draft), ses_outletToday (demo KPIs of
// branches that have no live sales in this prototype).
//
// Plan / add-ons: Settings (Agent B) keeps `stk_plan` / `stk_addons`. `accessOf(state)` resolves the effective values
// (stk_* first, session as fallback) and the actions below keep both in sync, so the menu and Settings never disagree.

import { daysUntil } from '../../lib/format';
import { applyWac } from '../../lib/stock';
import { DEFAULT_PERMS } from './pharmacyStock';
import { shopMedId } from '../../lib/master';
import { menuFeatures, presetOf } from '../../lib/shopSize';

// Roles (chat 16): owner, co_owner, general_manager, branch_manager, manager, pharmacist, accountant, inventory_manager,
// purchase_manager, store, cashier, sales_staff. Permission = Role + Outlet + Action + Data scope (ROLE_SCOPE).
export const ROLE_LABEL = {
    owner: 'Owner', co_owner: 'Co-owner', general_manager: 'General Manager', branch_manager: 'Branch Manager', manager: 'Manager',
    pharmacist: 'Pharmacist', accountant: 'Accountant', inventory_manager: 'Inventory Manager', purchase_manager: 'Purchase Manager',
    store: 'Store / Purchase', cashier: 'Cashier', sales_staff: 'Sales Staff',
};
export const ROLE_BN = {
    owner: 'মালিক', co_owner: 'সহ-মালিক', general_manager: 'জেনারেল ম্যানেজার', branch_manager: 'ব্রাঞ্চ ম্যানেজার', manager: 'ম্যানেজার',
    pharmacist: 'ফার্মাসিস্ট', accountant: 'হিসাবরক্ষক', inventory_manager: 'ইনভেন্টরি ম্যানেজার', purchase_manager: 'পারচেজ ম্যানেজার',
    store: 'স্টোর / পারচেজ', cashier: 'ক্যাশিয়ার', sales_staff: 'সেলস স্টাফ',
};
/** session.role → key used by Staff permissions (`stk_perms`) in pharmacyStock (= capitalised role, same as P1 `permRole`). */
export const PERM_ROLE = Object.fromEntries(Object.keys(ROLE_LABEL).map((r) => [r, r[0].toUpperCase() + r.slice(1)]));
/** stk_perms / stk_staff role key ('Sales_staff') → session role ('sales_staff'). */
export const permToRole = (key) => Object.keys(PERM_ROLE).find((r) => PERM_ROLE[r] === key) || String(key || '').toLowerCase();

/**
 * Any staff role key (built-in 'Cashier' or custom 'c_…') → { role: session role of its base, bn, en, custom, perms }.
 * Use it wherever a staff member's role is shown, so custom roles never appear as raw keys.
 */
export function staffRole(s, key) {
    const custom = String(key || '').startsWith('c_') ? (s.rl_custom?.pharmacy || []).find((r) => r.key === key) : null;
    const base = custom ? custom.base : key;
    const role = permToRole(base);
    return { role, bn: custom?.bn || ROLE_BN[role] || key, en: custom?.bn || ROLE_LABEL[role] || key, custom, perms: custom ? { ...custom.perms } : { ...(DEFAULT_PERMS[base] || {}), ...(s.stk_perms?.[base] || {}) } };
}

/** What each role does (chat 16 table) — shown on the Staff → Roles tab. */
export const ROLE_DUTY = {
    owner: 'সব আউটলেট ও সম্পূর্ণ ব্যবসা',
    co_owner: 'অনুমোদিত ব্যবসায়িক কার্যক্রম, সব আউটলেট দেখতে পারেন',
    general_manager: 'একাধিক আউটলেট ম্যানেজ',
    branch_manager: 'নির্দিষ্ট আউটলেট ম্যানেজ — স্টাফ, শিফট, দিনশেষ',
    manager: 'আউটলেটের দৈনন্দিন কাজ ও অনুমোদন',
    pharmacist: 'ওষুধ, প্রেসক্রিপশন, ডিসপেন্সিং',
    accountant: 'হিসাব, খরচ, পাওনা-দেনা ও রিপোর্ট',
    inventory_manager: 'স্টক, ব্যাচ, মেয়াদ, অ্যাডজাস্টমেন্ট',
    purchase_manager: 'পারচেজ, সাপ্লায়ার, অর্ডার',
    store: 'গুদাম, মাল বুঝে নেওয়া ও পারচেজ',
    cashier: 'POS, ক্যাশ, নিজের শিফট',
    sales_staff: 'POS ও কাস্টমার সার্ভিস',
};

/** Data scope: all outlets · assigned outlets · own (first) outlet · own shift only. */
export const ROLE_SCOPE = {
    owner: 'all', co_owner: 'all', general_manager: 'assigned', branch_manager: 'own_outlet', manager: 'assigned',
    pharmacist: 'assigned', accountant: 'assigned', inventory_manager: 'assigned', purchase_manager: 'assigned',
    store: 'assigned', cashier: 'own_shift', sales_staff: 'own_shift',
};
export const SCOPE_LABEL = {
    all: { bn: 'সব আউটলেট', en: 'All outlets' },
    assigned: { bn: 'অ্যাসাইন করা আউটলেট', en: 'Assigned outlets' },
    own_outlet: { bn: 'নিজের আউটলেট', en: 'Own outlet' },
    own_shift: { bn: 'শুধু নিজের শিফট', en: 'Own shift only' },
};

export const PLAN_RANK = { starter: 0, pro: 1, enterprise: 2 };
export const DEMO_OTP = '123456';

// Demo staff the login screen offers (one phone = one person; role + outlets per assignment).
// `staffId` links the login to the Staff list (`stk_staff`) — attendance, salary and performance use it.
export const DEMO_USERS = [
    { phone: '01711-000001', userName: 'Hasan Ali', role: 'owner', outlets: ['main', 'mirpur1', 'warehouse'], staffId: 'U1' },
    { phone: '01711-000006', userName: 'Nusrat Jahan', role: 'co_owner', outlets: ['main', 'mirpur1', 'warehouse'], staffId: 'U10' },
    { phone: '01711-000007', userName: 'Kamrul Hasan', role: 'general_manager', outlets: ['main', 'mirpur1', 'warehouse'], staffId: 'U11' },
    { phone: '01711-000008', userName: 'Shahidul Islam', role: 'branch_manager', outlets: ['main'], staffId: 'U12' },
    { phone: '01711-000002', userName: 'Shirin Akter', role: 'manager', outlets: ['main', 'mirpur1'], staffId: 'U7' }, // was 'Sumi Akter' — looked like a second Sumi (pharmacist U3)
    { phone: '01711-000003', userName: 'Farhana (Pharmacist)', role: 'pharmacist', outlets: ['main'], staffId: 'U8' },
    { phone: '01711-000009', userName: 'Nasima Khatun', role: 'accountant', outlets: ['main', 'mirpur1', 'warehouse'], staffId: 'U13' },
    { phone: '01711-000010', userName: 'Mizanur Rahman', role: 'inventory_manager', outlets: ['warehouse', 'main'], staffId: 'U14' },
    { phone: '01711-000011', userName: 'Tanvir Ahmed', role: 'purchase_manager', outlets: ['main', 'warehouse'], staffId: 'U15' },
    { phone: '01711-000004', userName: 'Rahim', role: 'cashier', outlets: ['main'], staffId: 'U2' },
    { phone: '01711-000012', userName: 'Mitu Akter', role: 'sales_staff', outlets: ['main'], staffId: 'U16' },
    { phone: '01711-000005', userName: 'Jewel', role: 'store', outlets: ['warehouse', 'main'], staffId: 'U9' },
];

export const digits = (p) => String(p || '').replace(/\D/g, '');
export const findDemoUser = (phone) => DEMO_USERS.find((u) => digits(u.phone) === digits(phone));

/**
 * Who is this phone in the pharmacy? The Staff page (stk_staff) is the source of truth: role and outlets set there
 * are what the person gets at login. An invited person logs in with OTP and becomes active; a suspended one cannot.
 * Falls back to the demo list (owner and seed staff).
 */
export function findStaffUser(s, phone) {
    const demo = findDemoUser(phone);
    const row = (s.stk_staff || []).find((u) => digits(u.phone) === digits(phone) || (demo && (u.id === demo.staffId || u.name === demo.userName)));
    if (!row) return demo || null;
    if (row.status === 'inactive') return { blocked: true, userName: row.name };
    if (demo?.role === 'owner') return demo; // the owner is always owner of every outlet
    // custom role ("নিজের বানানো", slices/roles.js): menus & data scope follow its base role, permissions its own switches
    const custom = String(row.role || '').startsWith('c_') ? (s.rl_custom?.pharmacy || []).find((r) => r.key === row.role) : null;
    return { phone: row.phone, userName: row.name, role: permToRole(custom ? custom.base : row.role), customRole: custom?.key, outlets: row.outlets?.length ? row.outlets : ['main'], staffId: row.id, invited: row.status === 'invited' };
}

/** Outlet ids a role may see data for (Role + Outlet + Data scope). */
export function scopeOutlets(s) {
    const session = s.session || {};
    const scope = ROLE_SCOPE[session.role] || 'assigned';
    if (scope === 'all') return (s.stk_outlets || []).map((o) => o.id);
    if (scope === 'own_outlet' || scope === 'own_shift') return [session.outletId && session.outletId !== 'all' ? session.outletId : (session.outlets || ['main'])[0]];
    return session.outlets || ['main'];
}

/** Effective role / plan / add-ons / permissions for the current state. */
export function accessOf(s) {
    const session = s.session || {};
    const role = session.role || 'owner';
    const plan = s.stk_plan?.current || session.plan || 'starter';
    const addons = s.stk_addons ? Object.keys(s.stk_addons).filter((k) => s.stk_addons[k]) : session.addons || [];
    const key = PERM_ROLE[role];
    const custom = session.customRole ? (s.rl_custom?.pharmacy || []).find((r) => r.key === session.customRole) : null;
    const perms = custom ? { ...custom.perms } : { ...(DEFAULT_PERMS[key] || {}), ...(s.stk_perms?.[key] || {}) };
    const scope = ROLE_SCOPE[role] || 'assigned';
    // multi: 2+ outlets — menu items marked `multi: true` (transfers …) only exist then (one shop never sees them).
    // features: switches the shop turned on itself (menu items marked `feature: 'chamber'` only exist then — hidden, not locked).
    // + menuFeatures: shop-size menu switches (packets, quotations …) and team (first staff member → attendance & salary)
    const features = { chamber: !!s.pc_careSettings?.chamberOn, ...menuFeatures(s) };
    // hideLocked: the pharmacy work menu leaves out plan / add-on items not owned (they live in Settings → Plan)
    // roleBn / roleEn: what badges show — a custom role's own name ("সিনিয়র ক্যাশিয়ার"), else the built-in label
    return { role, roleBn: custom?.bn || ROLE_BN[role] || role, roleEn: custom?.bn || ROLE_LABEL[role] || role, plan, addons, perms, scope, features, hideLocked: true, outlets: scopeOutlets(s), multi: (s.stk_outlets || []).length > 1, can: (perm) => role === 'owner' || !!perms[perm] };
}

/** The stk_staff row of the logged-in user (by demo staffId, phone or name). */
export function staffOfSession(s) {
    const session = s.session || {};
    const demo = findDemoUser(session.phone);
    const staff = s.stk_staff || [];
    return staff.find((u) => demo?.staffId && u.id === demo.staffId) || staff.find((u) => digits(u.phone) === digits(session.phone)) || staff.find((u) => u.name === session.userName) || null;
}

/** POS add mode of the logged-in user: their Staff setting, else owner 'fast' / everyone else 'easy'. */
export function posModeOf(s) {
    const mode = staffOfSession(s)?.posMode;
    if (mode === 'easy' || mode === 'fast') return mode;
    return s.session?.role === 'owner' ? 'fast' : 'easy';
}

/**
 * Older saved demo data may miss the new roles / demo staff. Returns state with every DEMO_USER present in
 * `stk_staff` and every role present in `stk_perms` (nothing existing is changed). Same object when nothing is missing.
 */
export function ensureDemoStaff(s) {
    // old saved demo: the manager U7 was 'Sumi Akter' next to pharmacist 'Sumi' (U3) — rename so staff lists are not confusing
    const renamed = (s.stk_staff || []).some((u) => u.id === 'U7' && u.name === 'Sumi Akter');
    if (renamed) s = { ...s, stk_staff: s.stk_staff.map((u) => (u.id === 'U7' && u.name === 'Sumi Akter' ? { ...u, name: 'Shirin Akter' } : u)) };
    const staff = s.stk_staff || [];
    const missing = s.ses_emptyShop ? [] : DEMO_USERS.filter((d) => !staff.some((u) => u.id === d.staffId || digits(u.phone) === digits(d.phone) || u.name === d.userName));
    const perms = s.stk_perms || {};
    const missingRoles = Object.keys(DEFAULT_PERMS).filter((k) => !perms[k]);
    if (!missing.length && !missingRoles.length) return s;
    return {
        ...s,
        stk_staff: [
            ...staff,
            ...missing.map((d) => ({ id: d.staffId, name: d.userName, phone: d.phone, role: PERM_ROLE[d.role], outlets: d.outlets, status: 'active', sales: 0, discounts: 0, voids: 0, returns: 0 })),
        ],
        stk_perms: { ...perms, ...Object.fromEntries(missingRoles.map((k) => [k, { ...DEFAULT_PERMS[k] }])) },
    };
}

const at = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

const packFor = (form) =>
    /syrup|suspension|drop|bottle/i.test(form || '')
        ? [{ unit: 'Bottle', base: 1 }]
        : [
              { unit: 'Box', base: 100 },
              { unit: 'Strip', base: 10 },
              { unit: /cap/i.test(form || '') ? 'Capsule' : 'Tablet', base: 1 },
          ];

export default {
    seed: () => ({
        session: {
            loggedIn: true,
            phone: '01711-000001',
            userName: 'Hasan Ali',
            role: 'owner',
            outletId: 'main',
            outlets: ['main', 'mirpur1', 'warehouse'],
            plan: 'pro',
            addons: ['ai_scan', 'sms'],
            setupDone: true,
        },
        ses_notifRead: [],
        ses_summaryLog: [{ id: 'SUM-1', at: at(-1, 22, 0), channel: 'sms', to: '01711-000001', text: 'Shifa Pharmacy — গতকাল: বিক্রি ৳18,420 · জমা ৳16,900 · বাকি ৳1,520 · লাভ ৳3,060' }],
        ses_setup: null,
        ses_outletToday: {
            mirpur1: { sales: 9640, invoices: 31, collected: 8920, profit: 1510, expense: 350, byMethod: { Cash: 6100, bKash: 2420, Nagad: 400 } },
            warehouse: { sales: 0, invoices: 0, collected: 0, profit: 0, expense: 1200, byMethod: {} },
        },
    }),
    actions: ({ setState, getState, notify, nextId }) => ({
        sessionLogin: (user0) => {
            let label = ROLE_LABEL[user0.role] || user0.role; // worked out inside the update — getState() may still hold the previous login
            setState((s0) => {
                const s = ensureDemoStaff(s0);
                // What the owner set on the Staff page wins over the demo list (role, outlets).
                const fromStaff = user0.phone && user0.role !== 'owner' ? findStaffUser(s, user0.phone) : null;
                const user = fromStaff && !fromStaff.blocked ? { ...user0, ...fromStaff } : user0;
                const known = (s.stk_outlets || []).map((o) => o.id);
                const mine = (user.outlets || ['main']).filter((id) => known.includes(id));
                const outlets = mine.length ? mine : ['main'];
                label = user.customRole ? staffRole(s, user.customRole).bn : ROLE_LABEL[user.role] || user.role;
                const want = user.outletId && (user.role === 'owner' || outlets.includes(user.outletId)) ? user.outletId : null;
                return {
                    ...s,
                    // Every login is logged (who, where, which role) — read by the staff profile activity log.
                    stk_audit: [{ id: `AU-${Date.now()}-L`, at: new Date().toISOString(), who: user.userName, action: 'Login', detail: `${(s.stk_outlets || []).find((o) => o.id === (want || outlets[0]))?.name || ''} · ${ROLE_LABEL[user.role] || user.role}` }, ...(s.stk_audit || [])].slice(0, 500),
                    stk_staff: user.staffId ? (s.stk_staff || []).map((u) => (u.id === user.staffId && u.status === 'invited' ? { ...u, status: 'active', joinedAt: new Date().toISOString() } : u)) : s.stk_staff,
                    session: {
                        ...s.session,
                        ...user,
                        customRole: user.customRole, // never carry a previous login's custom role
                        outlets,
                        outletId: want || (user.role === 'owner' ? s.session.outletId || 'main' : outlets[0]),
                        loggedIn: true,
                    },
                    ses_notifRead: [],
                };
            });
            notify(`স্বাগতম, ${user0.userName} (${label})`);
        },
        sessionLogout: () => {
            setState((s) => ({ ...s, session: { ...s.session, loggedIn: false } }));
            notify('লগআউট হয়েছে');
        },
        sessionSet: (patch) => setState((s) => ({ ...s, session: { ...s.session, ...patch } })),

        /** Working outlet; 'all' only for owner. */
        sessionSetOutlet: (outletId) => {
            const s = getState();
            if (outletId === 'all' && ROLE_SCOPE[s.session.role] !== 'all') return notify('শুধু মালিক / সহ-মালিক সব আউটলেট দেখতে পারেন', 'error');
            // Any outlet the person is assigned to (Staff page); data inside is then scoped by role as usual.
            const assigned = ROLE_SCOPE[s.session.role] === 'all' ? (s.stk_outlets || []).map((o) => o.id) : s.session.outlets || ['main'];
            if (outletId !== 'all' && !assigned.includes(outletId)) return notify('এই আউটলেটে আপনাকে অ্যাসাইন করা হয়নি — মালিক কর্মী পাতা থেকে দিতে পারবেন', 'error');
            setState((x) => ({ ...x, session: { ...x.session, outletId } }));
            const name = outletId === 'all' ? 'সব আউটলেট' : (s.stk_outlets || []).find((o) => o.id === outletId)?.name || outletId;
            notify(`এখন কাজ করছেন: ${name}`);
        },

        /** Change plan (demo: real app opens bKash / card checkout). Syncs Settings' stk_plan. */
        sessionUpgrade: (plan) => {
            setState((s) => ({
                ...s,
                session: { ...s.session, plan },
                stk_plan: s.stk_plan ? { ...s.stk_plan, current: plan, trial: false } : s.stk_plan,
            }));
            notify(`Plan → ${plan.toUpperCase()} চালু (আসল অ্যাপে bKash / Card checkout)`);
        },
        /** Turn an add-on on/off. Syncs Settings' stk_addons. */
        sessionToggleAddon: (key, on) => {
            const s0 = getState();
            const next = on ?? !accessOf(s0).addons.includes(key);
            setState((s) => {
                const list = new Set(s.session.addons || []);
                next ? list.add(key) : list.delete(key);
                return {
                    ...s,
                    session: { ...s.session, addons: [...list] },
                    stk_addons: s.stk_addons ? { ...s.stk_addons, [key]: next } : s.stk_addons,
                };
            });
            notify(next ? 'অ্যাড-অন চালু — পরের বিলে যোগ হবে' : 'অ্যাড-অন বন্ধ');
        },

        sessionMarkRead: (ids) => setState((s) => ({ ...s, ses_notifRead: [...new Set([...(s.ses_notifRead || []), ...ids])] })),

        /** Owner daily summary → SMS/WhatsApp. Also lands in the shared SMS log (`sales_smsLog`). */
        sessionSendSummary: ({ channel, to, text }) => {
            const row = { id: nextId('SUM'), at: new Date().toISOString(), channel, to, text };
            setState((s) => ({
                ...s,
                ses_summaryLog: [row, ...(s.ses_summaryLog || [])],
                sales_smsLog: [{ id: nextId('SMS'), at: row.at, to: s.session.userName, phone: to, kind: 'owner_summary', text }, ...(s.sales_smsLog || [])],
            }));
            notify(channel === 'whatsapp' ? `WhatsApp-এ সারাংশ পাঠানো হয়েছে — ${to}` : `SMS-এ সারাংশ পাঠানো হয়েছে — ${to}`);
        },

        /** Save wizard draft (so a half-done setup survives a reload). */
        /**
         * "খালি দোকান দিয়ে শুরু" (Login → new pharmacy): the first-day test. Empties this shop's own records — catalog,
         * stock, sales, customers, suppliers, staff, money, history — and leaves one outlet, so setup, import and the
         * first sale are tried the way a real new shop meets them. Platform data (master list, doctors, suppliers'
         * portal) stays. Settings → ডেমো রিসেট brings the demo shop back.
         */
        sessionStartEmptyShop: ({ name, owner, phone }) =>
            setState((s) => ({
                ...s,
                ses_emptyShop: true,
                medicines: [], batches: [], suppliers: [], customers: [], sales: [], requests: [], expenses: [], purchases: [], movements: [], dueCollections: [], posDraft: null,
                register: { openedAt: null, openingCash: 0, cashIn: 0, cashOut: 0, status: 'closed' },
                sales_held: [], sales_overrides: [], sales_returns: [], sales_quarantine: [], sales_cashEntries: [], sales_closings: [], sales_seedLines: {}, sales_masterSubmissions: [],
                sales_priceHistory: [], sales_imports: [], sales_smsLog: [], sales_refills: [], sales_quotes: [], sales_barcodeLinks: [], sales_customerTerms: {}, sales_offQueue: [],
                sales_stockAlerts: [], sales_voids: [], sales_ownerSummaryOn: null,
                stk_schemes: [], stk_payments: [], stk_pastPurchases: [], stk_purchaseReturns: [], stk_claims: [], stk_adjustments: [], stk_counts: [], stk_movementHistory: [],
                stk_outlets: [{ id: 'main', name: name || 'Main', type: 'outlet', address: '', manager: owner || '' }],
                // only cash to start — the owner adds bKash / Nagad / banks the shop really has (Settings → টাকার অ্যাকাউন্ট)
                stk_accounts: [{ id: 'cash', name: 'ক্যাশ (দোকানের ড্রয়ার)', type: 'cash', method: 'Cash', active: true, counter: true, system: true, balance: 0 }],
                stk_outletStock: {}, stk_outletWork: {}, stk_activeStock: 'main', stk_outletsReady: true, stk_transfers: [], stk_cheques: [], stk_doctorCredit: [], stk_lastSold: {},
                stk_staff: [], stk_audit: [], stk_shortExpiry: [], stk_sellFirst: [], stk_challans: [], stk_liquidations: [], stk_supplierTerms: {}, stk_extraRacks: [], stk_destruction: [], stk_requestLog: [],
                pc_scans: [], pc_doctorOrders: [], pc_doctorCredit: [], pc_consultBills: [], pk_packets: [],
                ses_outletToday: {}, ses_summaryLog: [], ses_notifRead: [],
                rl_custom: { ...(s.rl_custom || {}), pharmacy: [] },
                // this shop's records kept by other slices (the demo shop is 'shifa' everywhere): online orders, POs,
                // supplier requests, patients' Rx access, staff/attendance/salary, loyalty, money book, automation memory
                orders: (s.orders || []).filter((o) => o.pharmacyId !== 'shifa'),
                purchaseOrders: (s.purchaseOrders || []).filter((o) => o.pharmacyId !== 'shifa'),
                supplierRequests: (s.supplierRequests || []).filter((o) => o.pharmacyId !== 'shifa'),
                prescriptions: (s.prescriptions || []).map((r) => (Array.isArray(r.access) ? { ...r, access: r.access.filter((a) => a.grantee !== 'shifa') } : r)),
                careCases: (s.careCases || []).filter((c) => c.openedBy !== 'shifa' && c.bookedBy !== 'shifa').map((c) => (c.sharedWith ? { ...c, sharedWith: c.sharedWith.filter((x) => x !== 'shifa') } : c)),
                // this shop's chats (market suppliers, nearby pharmacies, own team) — the supplier portal's own threads stay
                ib_msgs: Object.fromEntries(Object.entries(s.ib_msgs || {}).filter(([k]) => !k.startsWith('mk:') && !k.startsWith('p2p:') && k !== 'team:pharmacy')),
                sb_targets: [], sb_seen: {}, bl_items: [], ses_setup: null, // a new shop starts setup at step 1, not on an earlier shop's draft
                dl_deals: (s.dl_deals || []).filter((d) => d.pharmacyId !== 'shifa'),
                pat_labBookings: (s.pat_labBookings || []).filter((b) => b.bookedBy !== 'shifa'),
                statements: [], reg_dispensing: [], vitals: (s.vitals || []).filter((v) => v.by !== 'shifa'), p2p: [],
                fin_transactions: [], fin_recurring: [], fin_incomes: [], fin_checks: [], fin_books: { closed: [] }, wf_roster: {}, wf_attendance: [], wf_swaps: [], wf_salary: {}, wf_advances: [], wf_salaryAdj: [], wf_payslips: [],
                wf_loyalty: {}, wf_pointsOpening: {}, wf_redemptions: [], wf_groups: [],
                aw_staffHistory: [], aw_runs: {}, aw_reorderMeta: {}, aw_dueAuto: {}, aw_patientLists: {}, aw_khataImports: [], sh_handovers: [], ch_days: {}, ch_deals: {}, lx_assign: [],
                stk_plan: { current: 'pro', trial: true, trialDaysLeft: 14 }, // a new shop gets the full trial
                // sensible defaults so nothing must be set before the first sale (owner 2026-11-24: no setup form; ask when needed)
                stk_settings: s.stk_settings ? { ...s.stk_settings, profile: { ...(s.stk_settings.profile || {}), name, owner, phone, address: '', location: null, license: '', licenseExpiry: '', tradeLicense: '', memberCode: `NK${String(phone || '').replace(/\D/g, '').slice(-8).padStart(8, '0')}` }, invoice: { ...(s.stk_settings.invoice || {}), header: name || '', printer: s.stk_settings.invoice?.printer || '80mm', printerAsked: false }, menu: { size: 'small', hidden: presetOf('small').hidden },
                      // most small pharmacies are not VAT-registered — no "ভ্যাট ৫%" on the first receipt; Settings → ভ্যাট চালু turns it on
                      tax: { ...(s.stk_settings.tax || {}), vatEnabled: false, showOnInvoice: false } } : s.stk_settings,
                ses_practice: null, // a real shop — the practice banner goes away
                session: { ...s.session, outletId: 'main', outlets: ['main'] },
            })),
        /**
         * "চালু ওষুধের লিস্ট" (owner 2026-11-24): the master's common medicines join the shop's list in one tap — names,
         * company, pack, MRP and a usual cost; stock 0 (stock comes from a purchase memo or a count). Never a sale or a due.
         */
        sessionAddStarterMeds: (globalIds) => {
            let added = 0;
            setState((s) => {
                const medicines = [...s.medicines];
                for (const g of (s.adm_globalMedicines || []).filter((x) => globalIds.includes(x.id))) {
                    if (medicines.some((m) => m.globalId === g.id || (m.brand === g.brand && m.strength === g.strength))) continue;
                    const pack = g.pack || packFor(g.form);
                    medicines.push({
                        id: shopMedId(medicines, g.id), brand: g.brand, nameBn: g.nameBn, aliases: g.aliases, generic: g.generic, genericBn: g.genericBn, strength: g.strength, form: g.form, company: g.company,
                        category: g.category || 'General', pack, sell: pack.map((x) => x.unit), mrp: g.mrp, cost: Math.round(g.mrp * 0.86 * 100) / 100,
                        maxDisc: 5, rack: '', reorder: 0, rx: !!g.rx, globalId: g.id,
                    });
                    added++;
                }
                return { ...s, medicines };
            });
            notify(added ? `${added}টা চালু ওষুধ লিস্টে যোগ হলো — স্টক ০, মাল কেনার মেমো তুললে বাড়বে` : 'সব ওষুধ আগেই লিস্টে আছে');
            return added;
        },
        /** অনুশীলন দোকান: the demo shop to learn on; remembers the real shop's name for "আসল দোকান শুরু করুন" */
        sessionSetPractice: (info) => setState((s) => ({ ...s, ses_practice: info })),
        sessionSaveSetup: (draft) => setState((s) => ({ ...s, ses_setup: { ...(s.ses_setup || {}), ...draft } })),

        /**
         * Finish first-time setup. data = { profile, location, picks: [{ medicineId | global, strips, costPerStrip, expiry, batch }],
         * staff: [{ name, phone, role }], invoice: { printer, header, footer } }
         * Opening stock is a stock-in path → batches + movement 'Opening' + WAC.
         */
        sessionCompleteSetup: (data) => {
            setState((s) => {
                let medicines = [...s.medicines];
                let bid = Math.max(0, ...s.batches.map((b) => b.id)) + 1;
                const newBatches = [];
                for (const p of data.picks || []) {
                    let med = p.medicineId ? medicines.find((m) => m.id === p.medicineId) : null;
                    if (!med && p.global) {
                        const g = p.global;
                        const pack = g.pack || packFor(g.form); // the master knows the real box (Ceevit 150, not 100)
                        med = {
                            id: shopMedId(medicines, g.id), brand: g.brand, nameBn: g.nameBn, aliases: g.aliases, generic: g.generic, genericBn: g.genericBn, strength: g.strength, form: g.form, company: g.company,
                            category: 'General', pack, sell: pack.map((x) => x.unit), mrp: p.mrp || g.mrp, cost: Math.round(g.mrp * 0.86 * 100) / 100,
                            maxDisc: 5, rack: '', reorder: 100, rx: false, globalId: g.id,
                        };
                        medicines.push(med);
                    }
                    if (!med || !(p.strips > 0)) continue;
                    const stripBase = med.pack.find((x) => x.unit === 'Strip')?.base || 1;
                    const qty = p.strips * stripBase;
                    if (daysUntil(p.expiry) < 0) continue;
                    newBatches.push({ id: bid++, medicineId: med.id, batch: p.batch || `OP${bid}`, expiry: p.expiry, qty, cost: (p.costPerStrip || med.cost * stripBase) / stripBase });
                }
                const moves = newBatches.map((b) => ({ id: nextId('MV'), at: new Date().toISOString(), medicineId: b.medicineId, batch: b.batch, qty: b.qty, type: 'Opening', ref: 'SETUP' }));
                medicines = applyWac(medicines, s.batches, newBatches.map((b) => ({ medicineId: b.medicineId, qty: b.qty, cost: b.cost })));
                const staffRows = (data.staff || []).filter((x) => x.name && x.phone).map((x, i) => ({
                    id: `U${Date.now()}${i}`, name: x.name, phone: x.phone, role: PERM_ROLE[x.role] || 'Cashier', outlets: ['main'], status: 'invited', sales: 0, discounts: 0, voids: 0, returns: 0,
                }));
                const st = s.stk_settings;
                return {
                    ...s,
                    medicines,
                    batches: [...s.batches, ...newBatches],
                    movements: [...moves, ...s.movements],
                    stk_staff: s.stk_staff ? [...s.stk_staff, ...staffRows] : s.stk_staff,
                    stk_settings: st
                        ? {
                              ...st,
                              profile: { ...st.profile, ...data.profile, address: data.location?.text || st.profile?.address },
                              invoice: { ...st.invoice, ...data.invoice },
                              // shop size from setup → which optional menus start hidden (owner can change in Settings → দোকানের মাপ ও মেনু)
                              ...(data.size ? { menu: { size: data.size, hidden: presetOf(data.size).hidden } } : {}),
                          }
                        : st,
                    session: { ...s.session, setupDone: true },
                    ses_setup: { ...(s.ses_setup || {}), ...data, finishedAt: new Date().toISOString() },
                };
            });
            notify('সেটআপ শেষ — ফার্মেসি চালু!');
        },
    }),
};
