// Permission keys — the same shape as the core project's Modules/*/Config/menus.php:
//   { slug, name, permissions: [[key, name, action], …] }   (ModuleSeeder → `permissions` table → roles page ticks)
// Keys follow core naming: kebab, module first (core: `invoices-collect-payment`, `tour-bookings-create`).
// UI checks ONLY keys (lib/useCan.js — same API as core resources/js/backend/hooks/useCan.js), never role names.
// Real build: this catalogue becomes the module's Config/menus.php; ROLE_KEYS become the seeded role defaults
// (role_for 'vendor', seller_id = the pharmacy / distributor); the shop can change them on its roles page.
// Rules: docs/cross/ui-by-permission.md.

export const PERMISSION_MODULES = {
    pharmacy: [
        { slug: 'pharmacy-sales', name: 'বিক্রি', permissions: [['pharmacy-sales-create', 'নতুন বিক্রি', 'create'], ['pharmacy-invoices', 'বিল দেখা', 'view'], ['pharmacy-returns', 'ফেরত', 'create'], ['pharmacy-invoices-void', 'বিল বাতিল', 'delete']] },
        { slug: 'pharmacy-dues', name: 'বাকি', permissions: [['pharmacy-dues-collect', 'বাকি আদায়', 'create']] },
        // page door = 'pharmacy-patients' (menu); actions on the page like core crm-leads: create / edit / delete + two money keys
        {
            slug: 'pharmacy-customers',
            name: 'কাস্টমার',
            permissions: [
                ['pharmacy-customers-create', 'কাস্টমার যোগ', 'create'],
                ['pharmacy-customers-edit', 'কাস্টমারের নাম, নম্বর, ঠিকানা, ছবি বদল', 'edit'],
                ['pharmacy-customers-delete', 'কাস্টমার লিস্ট থেকে সরানো / ফেরানো', 'delete'],
                ['pharmacy-customers-credit', 'বাকির সীমা ও ছাড় বদল', 'edit'],
                ['pharmacy-customers-opening-due', 'আগের বাকি লেখা / ঠিক করা', 'edit'],
            ],
        },
        { slug: 'pharmacy-money', name: 'টাকা', permissions: [['pharmacy-expenses-create', 'খরচ লেখা', 'create'], ['pharmacy-expenses-approve', 'খরচ অনুমোদন', 'approve'], ['pharmacy-income-create', 'আয় লেখা', 'create'], ['pharmacy-profit-view', 'লাভ / কেনা দাম দেখা', 'view'], ['pharmacy-supplier-payments', 'সাপ্লায়ারকে টাকা', 'create']] },
        { slug: 'pharmacy-register', name: 'ক্যাশ ড্রয়ার', permissions: [['pharmacy-register-open', 'ড্রয়ার খোলা', 'create'], ['pharmacy-register-close', 'দিনশেষ', 'approve'], ['pharmacy-cash-handover', 'শিফট বদল', 'create'], ['pharmacy-register-expected', 'ড্রয়ারে কত থাকার কথা দেখা', 'view']] },
        { slug: 'pharmacy-requests', name: 'শর্ট লিস্ট', permissions: [['pharmacy-requests-create', 'নেই — লিখে রাখা', 'create'], ['pharmacy-requests', 'চাওয়া ওষুধের লিস্ট', 'view']] },
        { slug: 'pharmacy-orders', name: 'অনলাইন অর্ডার', permissions: [['pharmacy-orders', 'অনলাইন অর্ডার', 'view']] },
        { slug: 'pharmacy-care', name: 'রোগী সেবা', permissions: [['pharmacy-prescriptions', 'প্রেসক্রিপশন', 'view'], ['pharmacy-care-desk', 'কেয়ার ডেস্ক', 'view'], ['pharmacy-registers', 'রেজিস্টার (নিয়ন্ত্রিত ওষুধ)', 'view'], ['pharmacy-packets', 'মাসিক প্যাকেট', 'view']] },
        { slug: 'pharmacy-stock', name: 'স্টক', permissions: [['pharmacy-stock-view', 'স্টক ও মেয়াদ দেখা', 'view'], ['pharmacy-stock-count', 'স্টক গণনা', 'create'], ['pharmacy-stock-adjust', 'স্টক ঠিক করা', 'edit']] },
        // supplier book actions (owner 2026-11-25, same as customers): page door = 'pharmacy-purchase' (menu)
        {
            slug: 'pharmacy-suppliers',
            name: 'সাপ্লায়ার',
            permissions: [
                ['pharmacy-suppliers-create', 'সাপ্লায়ার যোগ', 'create'],
                ['pharmacy-suppliers-edit', 'সাপ্লায়ারের নাম, নম্বর, ঠিকানা, কোম্পানি বদল', 'edit'],
                ['pharmacy-suppliers-delete', 'সাপ্লায়ার লিস্ট থেকে সরানো / ফেরানো', 'delete'],
                ['pharmacy-suppliers-opening', 'সাপ্লায়ারের আগের হিসাব লেখা / ঠিক করা', 'edit'],
            ],
        },
        { slug: 'pharmacy-purchase', name: 'কেনা', permissions: [['pharmacy-buy-list', 'কেনার লিস্ট ও অর্ডার', 'create'], ['pharmacy-purchase-create', 'মাল কেনা', 'create'], ['pharmacy-purchase-receive', 'মাল বুঝে নেওয়া', 'create']] },
        { slug: 'pharmacy-messages', name: 'মেসেজ', permissions: [['pharmacy-messages', 'সাপ্লায়ার / অন্য ফার্মেসির মেসেজ', 'view']] },
        { slug: 'pharmacy-settings', name: 'সেটিংস', permissions: [['pharmacy-subscription', 'প্ল্যান ও অ্যাড-অন', 'edit'], ['pharmacy-settings', 'দোকানের সেটিংস', 'edit']] },
        // menu doors (the sidebar's `permission`) — each opens a whole area
        {
            slug: 'pharmacy-menu',
            name: 'মেনু',
            permissions: [
                ['pharmacy-pos', 'বিক্রির মেনু', 'view'], ['pharmacy-quotations', 'কোটেশন', 'view'], ['pharmacy-catalog', 'ওষুধের লিস্ট', 'view'], ['pharmacy-catalog-edit', 'ওষুধ যোগ / দাম / প্যাকেজিং', 'edit'],
                ['pharmacy-purchase', 'কেনা ও সাপ্লায়ার', 'view'], ['pharmacy-inventory', 'স্টক', 'view'], ['pharmacy-patients', 'কাস্টমার ও রোগী সেবা', 'view'], ['pharmacy-care-cases', 'কেস, ফলো-আপ, রেফারেল', 'view'],
                ['pharmacy-rx', 'প্রেসক্রিপশন', 'view'], ['pharmacy-finance', 'হিসাব', 'view'], ['pharmacy-finance-books', 'হিসাবরক্ষকের খাতা (ডেবিট / ক্রেডিট)', 'view'], ['pharmacy-shift-handover', 'শিফট বদল', 'view'], ['pharmacy-network', 'নেটওয়ার্ক ও অনলাইন অর্ডার', 'view'],
                ['pharmacy-stock-network', 'স্টক নেটওয়ার্ক', 'view'], ['pharmacy-doctor-network', 'ডাক্তার নেটওয়ার্ক', 'view'], ['pharmacy-reports', 'রিপোর্টের মেনু', 'view'], ['pharmacy-reports-view', 'রিপোর্ট', 'view'],
                ['pharmacy-care-report', 'রোগী সেবা রিপোর্ট', 'view'], ['pharmacy-planner', 'ব্যবসার পরিকল্পনা', 'view'], ['pharmacy-dgda-registers', 'DGDA রেজিস্টার', 'view'], ['pharmacy-staff-manage', 'স্টাফ, রোল ও আউটলেট', 'edit'],
                ['pharmacy-ai-assistant', 'ব্যবসার AI সহকারী', 'view'],
            ],
        },
    ],
    supplier: [
        { slug: 'supplier-orders', name: 'অর্ডার', permissions: [['supplier-orders-take', 'অর্ডার নেওয়া', 'create'], ['supplier-deals-reply', 'দোকানের অর্ডারে উত্তর / দরদাম', 'edit'], ['supplier-demand', 'চাহিদায় দাম দেওয়া', 'create'], ['supplier-dispatch', 'প্যাক করে পাঠানো', 'edit'], ['supplier-route', 'ডেলিভারি রুট', 'view'], ['supplier-claims', 'কোম্পানিতে দাবি', 'create']] },
        { slug: 'supplier-field', name: 'মাঠ', permissions: [['supplier-visits', 'ভিজিটের লিস্ট', 'view'], ['supplier-restock', 'দোকানের রিস্টক', 'view'], ['supplier-collections', 'টাকা তোলা', 'create'], ['supplier-collections-round', 'আজ কোথায় টাকা তুলবেন', 'view'], ['supplier-cash-handin', 'তোলা টাকা জমা', 'create']] },
        { slug: 'supplier-money', name: 'হিসাব', permissions: [['supplier-finance-view', 'হিসাব দেখা', 'view'], ['supplier-collections-track', 'আদায় নিশ্চিতের অপেক্ষা', 'view'], ['supplier-cost-view', 'কেনা দাম দেখা', 'view']] },
        { slug: 'supplier-stock', name: 'গুদাম', permissions: [['supplier-stock', 'গুদামের স্টক', 'view']] },
        { slug: 'supplier-team', name: 'টিম', permissions: [['supplier-team', 'টিম ও টার্গেট', 'view'], ['supplier-messages', 'মেসেজ', 'view'], ['supplier-shops-all', 'সব দোকান (এলাকা ছাড়াও)', 'view']] },
        {
            slug: 'supplier-menu',
            name: 'মেনু',
            permissions: [
                ['supplier-orders', 'অর্ডার ও ডেলিভারি', 'view'], ['supplier-returns', 'দাবি ও ফেরত', 'view'], ['supplier-delivery-route', 'ডেলিভারি রুটের মেনু', 'view'], ['supplier-catalog', 'ক্যাটালগ', 'edit'],
                ['supplier-offers-manage', 'অফার ও দাম', 'edit'], ['supplier-areas', 'এলাকা', 'edit'], ['supplier-staff-manage', 'স্টাফ ও অনুমতি', 'edit'], ['supplier-insights', 'চাহিদার বিশ্লেষণ', 'view'], ['supplier-settings', 'সেটিংস', 'edit'], ['supplier-market', 'ফার্মেসি খুঁজুন', 'view'],
            ],
        },
    ],
};

export const ALL_KEYS = Object.fromEntries(Object.entries(PERMISSION_MODULES).map(([m, mods]) => [m, mods.flatMap((x) => x.permissions.map((p) => p[0]))]));

// Keys that only come from the shop's own sensitive switches (Staff → permissions), never by default.
const PHARMACY_SENSITIVE = { view_cost: 'pharmacy-profit-view', return: 'pharmacy-returns', void: 'pharmacy-invoices-void', stock_adjust: 'pharmacy-stock-adjust', approve_expense: 'pharmacy-expenses-approve', close_register: 'pharmacy-register-close' };

/** Default keys per pharmacy role (the seeded role defaults). Owner / co-owner = all. */
// Which roles get each menu door by default (the role seeder). Owner / co-owner get everything anyway.
const MGMT = ['general_manager', 'branch_manager', 'manager'];
const SELLERS = [...MGMT, 'pharmacist', 'cashier', 'sales_staff'];
const MENU_SEED = {
    'pharmacy-ai-assistant': MGMT,
    'pharmacy-pos': SELLERS,
    'pharmacy-patients': SELLERS,
    'pharmacy-quotations': [...MGMT, 'pharmacist'],
    'pharmacy-care-cases': [...MGMT, 'pharmacist'],
    'pharmacy-rx': [...MGMT, 'pharmacist'],
    'pharmacy-network': [...MGMT, 'pharmacist'],
    'pharmacy-catalog': [...MGMT, 'store', 'inventory_manager', 'purchase_manager', 'pharmacist'],
    'pharmacy-catalog-edit': [...MGMT, 'store', 'inventory_manager', 'purchase_manager'],
    'pharmacy-stock-network': [...MGMT, 'store', 'inventory_manager', 'purchase_manager'],
    'pharmacy-purchase': [...MGMT, 'store', 'purchase_manager'],
    'pharmacy-inventory': [...MGMT, 'store', 'inventory_manager'],
    'pharmacy-finance': [...MGMT, 'accountant'],
    'pharmacy-finance-books': ['general_manager', 'accountant'], // owner has '*'
    'pharmacy-shift-handover': [...MGMT, 'accountant', 'pharmacist', 'cashier', 'sales_staff'],
    'pharmacy-reports': [...MGMT, 'pharmacist', 'accountant', 'inventory_manager', 'purchase_manager'],
    'pharmacy-reports-view': [...MGMT, 'accountant', 'inventory_manager', 'purchase_manager'],
    'pharmacy-dgda-registers': [...MGMT, 'pharmacist', 'inventory_manager'],
    'pharmacy-doctor-network': MGMT,
    'pharmacy-care-report': MGMT,
    'pharmacy-staff-manage': MGMT,
    'pharmacy-planner': [],
    'pharmacy-settings': [],
    // not a door, same role-list seeding: who sees the expected drawer cash (POS top strip, day close, shift handover).
    // Everyone else counts "blind" first — the cashier never sees the number they are counted against.
    'pharmacy-register-expected': [...MGMT, 'accountant'],
    // customer actions (owner 2026-11-25 "core a deko role permission"): counter staff add and fix a name/number every
    // day; money-changing ones (limit, discount, old due) and removing stay with managers — the shop can tick more.
    'pharmacy-customers-create': SELLERS,
    'pharmacy-customers-edit': SELLERS,
    'pharmacy-customers-delete': MGMT,
    'pharmacy-customers-credit': MGMT,
    'pharmacy-customers-opening-due': MGMT,
    // supplier book: whoever buys adds / fixes a supplier; the old balance and removing stay with managers
    'pharmacy-suppliers-create': [...MGMT, 'store', 'purchase_manager'],
    'pharmacy-suppliers-edit': [...MGMT, 'store', 'purchase_manager'],
    'pharmacy-suppliers-delete': MGMT,
    'pharmacy-suppliers-opening': MGMT,
};
const menuKeysOf = (role) => Object.keys(MENU_SEED).filter((k) => MENU_SEED[k].includes(role));

const PHARMACY_ROLE_KEYS = (() => {
    const base = ALL_KEYS.pharmacy.filter((k) => !Object.values(PHARMACY_SENSITIVE).includes(k) && !(k in MENU_SEED));
    const counter = ['pharmacy-sales-create', 'pharmacy-invoices', 'pharmacy-dues-collect', 'pharmacy-expenses-create', 'pharmacy-requests-create', 'pharmacy-register-open', 'pharmacy-cash-handover', 'pharmacy-orders'];
    return {
        owner: ['*'],
        co_owner: ['*'],
        general_manager: base,
        branch_manager: base,
        manager: base,
        accountant: base,
        inventory_manager: base,
        purchase_manager: base,
        cashier: counter,
        sales_staff: counter,
        pharmacist: ['pharmacy-sales-create', 'pharmacy-invoices', 'pharmacy-prescriptions', 'pharmacy-care-desk', 'pharmacy-registers', 'pharmacy-packets', 'pharmacy-requests-create', 'pharmacy-requests', 'pharmacy-orders', 'pharmacy-stock-view'],
        store: ['pharmacy-purchase-receive', 'pharmacy-purchase-create', 'pharmacy-buy-list', 'pharmacy-stock-count', 'pharmacy-stock-view', 'pharmacy-requests-create', 'pharmacy-requests'],
    };
})();

// supplier: the org role's own perms (orgStaff.js) → keys, plus what each role's day needs
const SUPPLIER_PERM = { finance: 'supplier-finance-view', view_cost: 'supplier-cost-view', demand: 'supplier-demand', take_order: 'supplier-orders-take', collect: 'supplier-collections', dispatch: 'supplier-dispatch', stock: 'supplier-stock', messages: 'supplier-messages', all_shops: 'supplier-shops-all', team: 'supplier-team', route: 'supplier-route' };
const SUPPLIER_EXTRA = {
    office: ['supplier-visits', 'supplier-restock', 'supplier-deals-reply', 'supplier-route', 'supplier-claims', 'supplier-cash-handin', 'supplier-collections-track', 'supplier-collections-round'],
    manager: ['supplier-visits', 'supplier-restock', 'supplier-deals-reply', 'supplier-route', 'supplier-cash-handin', 'supplier-collections-track', 'supplier-collections-round'],
    mr: ['supplier-visits', 'supplier-restock', 'supplier-deals-reply', 'supplier-cash-handin', 'supplier-collections-round'],
    delivery: ['supplier-cash-handin'],
    godown: ['supplier-route'],
};

// supplier menu doors → which roles get them by default (role seeder; a custom role follows its base role)
const SUPPLIER_MENU_SEED = {
    'supplier-orders': ['office', 'manager', 'mr', 'godown'],
    'supplier-returns': ['office', 'manager', 'godown'],
    'supplier-delivery-route': ['office', 'manager', 'delivery'],
    'supplier-catalog': ['office'],
    'supplier-offers-manage': ['office', 'manager'],
    'supplier-areas': ['manager'],
    'supplier-staff-manage': ['manager'],
    'supplier-insights': ['manager'],
    'supplier-settings': [],
    'supplier-market': ['office', 'manager', 'mr', 'godown', 'delivery'],
};

// মাঠের খাতা (one person, employer not on the app): a fixed list, no roles — own shops, memo / order, cash, hand to owner.
export const FIELD_KEYS = ['supplier-shops-all', 'supplier-orders-take', 'supplier-collections', 'supplier-cash-handin'];

/**
 * permission_keys of the person signed in on a portal (what core's `user.permission_keys` will be).
 * pharmacy: role defaults + the shop's sensitive switches · supplier: the org role's perms + its day's keys.
 */
export function permissionKeysFor(portal, { role, perms = {}, orgPerms = [], base } = {}) {
    if (portal === 'pharmacy') {
        const def = PHARMACY_ROLE_KEYS[role] || PHARMACY_ROLE_KEYS.cashier;
        if (def.includes('*')) return ['*'];
        const on = Object.entries(PHARMACY_SENSITIVE).filter(([p]) => perms[p]).map(([, k]) => k);
        return [...new Set([...def, ...menuKeysOf(role in PHARMACY_ROLE_KEYS ? role : 'cashier'), ...on])];
    }
    if (portal === 'supplier') {
        if (base === 'field' || role === 'field') return FIELD_KEYS;
        const menu = Object.keys(SUPPLIER_MENU_SEED).filter((k) => SUPPLIER_MENU_SEED[k].includes(base || role));
        if (role === 'owner' || orgPerms === '*' || (Array.isArray(orgPerms) && orgPerms.includes('*'))) return ['*'];
        const own = (Array.isArray(orgPerms) ? orgPerms : []).map((p) => SUPPLIER_PERM[p]).filter(Boolean);
        return [...new Set([...own, ...(SUPPLIER_EXTRA[base || role] || []), ...menu])];
    }
    return ['*'];
}
