// Supplier sidebar. Access = `permission` keys (lib/permissions.js, core useCan). Plan = menuKey(item) looked up in
// sup_planFeatures (Admin → ফি ও প্ল্যান → সাপ্লায়ারের প্ল্যান ticks which plan opens each item; daily / pharmacy-facing
// items are fixed to every plan — SUPPLIER_DAILY in mock/slices/supplierOps.js).
//
// Owner 2026-11-23 — same idea as the pharmacy menu: grouped by the distributor's day (get orders → send them → stock →
// money → setup), every line a DIRECT door to an existing page or tab (no new pages), and no job twice:
//   মেসেজ is only the 💬 in the top bar (+ the MR's phone bottom bar), not a sidebar line too;
//   "ভিজিটের লিস্ট" (the MR's own day) vs "টিম" (the manager's people) — renamed so they don't read as the same thing.
import { LayoutDashboard, Package, Store, Wallet, Boxes, Settings, GraduationCap, MessagesSquare, HandCoins, MapPinned } from 'lucide-react';
import { Scale, Radar, RefreshCw, Tag, Flame, BadgePercent, LineChart, Truck, PackageCheck, AlertTriangle, Undo2, Route, Search, MapPin, UsersRound, Warehouse, TrendingDown, CalendarClock, BookOpen, Factory, Receipt, FileText, ScrollText, TrendingUp, ShieldCheck, BarChart3 } from 'lucide-react';

const S = '/supplier';

export const supplierMenu = [
    { label: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard, to: S },
    {
        // getting orders: what shops sent / asked / are running out of, and what I push to them
        label: 'Sales', bn: 'বিক্রি', icon: HandCoins,
        children: [
            // shops' buy lists + bargaining, answered line by line (docs/cross/order-deal.md)
            { label: 'Shop orders & bargaining', bn: 'ফার্মেসির অর্ডার ও দরদাম', to: `${S}/order-talk`, permission: 'supplier-orders' },
            { label: 'Demand Feed', bn: 'দাম চেয়েছে — অফার দিন', en: 'Price asked — make an offer', to: `${S}/demand`, permission: 'supplier-demand' },
            // shops' stock at / under their limit for what I bring + open opportunities (mock/slices/restock.js)
            { label: 'Restock', bn: 'রিস্টক (স্টক কমেছে)', en: 'Restock (stock low)', to: `${S}/restock`, permission: 'supplier-demand' },
            { label: 'Offers / Quotations', bn: 'আমার অফার', en: 'My offers', to: `${S}/offers`, planFeature: 'offers', permission: 'supplier-demand' },
            { label: 'Hot deals / Scheme', bn: 'হট ডিল / স্কিম', to: `${S}/deals?tab=deals`, planFeature: 'deals', permission: 'supplier-offers-manage' },
            { label: 'MRP update feed', bn: 'MRP বদলের খবর', en: 'MRP changes', to: `${S}/deals?tab=mrp`, planFeature: 'deals', permission: 'supplier-offers-manage' },
            { label: 'Demand Insights', bn: 'চাহিদার বিশ্লেষণ', en: 'Demand analysis', to: `${S}/insights`, planFeature: 'insights', plan: 'Pro', permission: 'supplier-insights' },
        ],
    },
    {
        label: 'Orders & Deliveries', bn: 'অর্ডার ও ডেলিভারি', icon: Package,
        children: [
            // one line per data (owner 2026-11-23): নতুন · পাঠানো · পৌঁছেছে · কম/নষ্ট · ফেরত are the tabs on this page
            { label: 'Orders', bn: 'অর্ডার', to: `${S}/orders`, permission: 'supplier-orders' },
            // only for someone who handles returns but not orders (the full menu doesn't need it)
            { label: 'Claims & returns', bn: 'দাবি ও ফেরত', en: 'Returns & claims', to: `${S}/orders?tab=returns`, permission: 'supplier-returns', hideIf: 'supplier-orders' },
            { label: 'Delivery route', bn: 'ডেলিভারি রুট', to: `${S}/route`, planFeature: 'route', permission: 'supplier-delivery-route' },
        ],
    },
    {
        // the shops (my customers) and the people who go to them
        label: 'Pharmacies & Field', bn: 'ফার্মেসি ও মাঠ', icon: Store,
        children: [
            { label: 'My pharmacies', bn: 'আমার ফার্মেসিগুলো', to: `${S}/pharmacies`, permission: 'supplier-shops-all' },
            // the MR's route day, ready before leaving: shops of the day + what each will need (mock/slices/mrRoute.js)
            { label: 'Visit list', bn: 'ভিজিটের লিস্ট', to: `${S}/visits`, permission: 'supplier-visits' },
            // find shops from the office (pair of the pharmacy's "সাপ্লায়ার খুঁজুন")
            { label: 'Find pharmacies', bn: 'নতুন ফার্মেসি খুঁজুন', en: 'Find new pharmacies', to: `${S}/find-pharmacies`, permission: 'supplier-market' },
            { label: 'Service Areas', bn: 'এলাকা', en: 'Areas', to: `${S}/areas`, planFeature: 'areas', permission: 'supplier-areas' },
            { label: 'Team', bn: 'টিম', to: `${S}/team`, planFeature: 'team', permission: 'supplier-team' },
        ],
    },
    {
        label: 'Stock & Catalog', bn: 'স্টক ও ক্যাটালগ', icon: Boxes,
        children: [
            // কম আছে · মেয়াদ কাছে are tabs on this page (one line per data — owner 2026-11-23)
            { label: 'Warehouse stock', bn: 'গুদামের স্টক', to: `${S}/stock`, permission: 'supplier-stock' },
            { label: 'Product Catalog', bn: 'ক্যাটালগ ও দর', en: 'Catalog & rates', to: `${S}/catalog`, permission: 'supplier-catalog' },
            // buying from the company depots + claims to them — the stock side, not the shops' money
            { label: 'Company accounts', bn: 'কোম্পানির হিসাব', to: `${S}/companies`, planFeature: 'companies', permission: 'supplier-cost-view' },
        ],
    },
    {
        // money with the shops: who owes, what came in, bills, statements, the khata
        label: 'Sales & Finance', bn: 'হিসাব', en: 'Accounts', icon: Wallet, permission: 'supplier-finance-view',
        children: [
            { label: 'Receivables', bn: 'কার কাছে কত বাকি', en: 'Who owes how much', to: `${S}/finance?tab=receivables` },
            { label: 'Collections', bn: 'টাকা আদায়', en: 'Collect money', to: `${S}/finance?tab=collections` },
            { label: 'Invoices', bn: 'ইনভয়েস', to: `${S}/finance?tab=invoices` },
            { label: 'Statements', bn: 'স্টেটমেন্ট', to: `${S}/finance?tab=statements` },
            { label: 'Ledger', bn: 'খাতা', en: 'Ledger (khata)', to: `${S}/finance?tab=ledger` },
        ],
    },
    {
        // looking back: what sold / bought / came back, profit — same group name and order as the pharmacy's রিপোর্ট
        // (owner 2026-11-26: "report under naki account under"). Two lines, no third report page.
        label: 'Reports', bn: 'রিপোর্ট', icon: BarChart3, permission: 'supplier-finance-view',
        children: [
            // by medicine / company / shop / staff (TradeBook.jsx)
            { label: 'Sales & purchase book', bn: 'কেনা-বেচার হিসাব', en: 'Buy & sell book', to: `${S}/trade-book` },
            { label: 'Profit & costs', bn: 'লাভ-খরচ', to: `${S}/finance?tab=profit` },
        ],
    },
    {
        // set once, rarely opened — one group at the bottom
        label: 'Setup', bn: 'সেটআপ', icon: Settings,
        children: [
            { label: 'Settings', bn: 'সেটিংস', to: `${S}/settings`, permission: 'supplier-settings' },
            { label: 'Staff & permissions', bn: 'স্টাফ ও অনুমতি', to: `${S}/staff`, planFeature: 'staff', permission: 'supplier-staff-manage' },
        ],
    },
    // Product knowledge for MRs (what a medicine does, side effects — told honestly) + MR / distribution courses.
    { label: 'Learn & product info', bn: 'শেখা ও পণ্য তথ্য', icon: GraduationCap, to: `${S}/learn` },
    { label: 'Health Community', bn: 'হেলথ কমিউনিটি', icon: MessagesSquare, to: '/community?as=sup' },
];

// One icon per menu line (owner 2026-11-23: every line is its own tile in the phone "আরও" grid).
// Keyed by the line's link (without /supplier/); a line not listed keeps its group's icon.
const LINE_ICON = {
    'order-talk': Scale, demand: Radar, restock: RefreshCw, offers: Tag, 'deals?tab=deals': Flame, 'deals?tab=mrp': BadgePercent, insights: LineChart,
    orders: Package,
    'orders?tab=returns': Undo2, route: Route,
    pharmacies: Store, visits: MapPinned, 'find-pharmacies': Search, areas: MapPin, team: UsersRound,
    stock: Warehouse, catalog: BookOpen, companies: Factory,
    'finance?tab=receivables': HandCoins, 'finance?tab=collections': Wallet, 'finance?tab=invoices': Receipt, 'finance?tab=statements': FileText,
    'finance?tab=ledger': ScrollText, 'finance?tab=profit': TrendingUp, 'trade-book': BarChart3,
    settings: Settings, staff: ShieldCheck,
};
for (const g of supplierMenu) for (const c of g.children || []) c.icon ||= LINE_ICON[String(c.to || '').replace(`${S}/`, '')];
