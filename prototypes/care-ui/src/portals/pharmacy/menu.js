// Pharmacy portal menu — follows FINAL_PORTAL_MENU_v1.md. Every item has a route.
//
// Opt-in gating fields read by AppShell (items without them always show, so other portals are unaffected):
//   permission: 'pharmacy-pos' — hidden without this key (lib/permissions.js, core useCan) · hideIf: key — a shortcut hidden from people who have that key
//   roles: [...]            — bottom bar only: which 5 buttons fit (layout, not access)
//   tier: 'pro'|'enterprise' — shown LOCKED ("Upgrade") when session plan is lower
//   addon: 'ai_scan'|...    — shown LOCKED until that add-on is on (pharmacy: hidden from the work menu, offered in Settings → Plan)
//   feature: 'packets'|…|'team' — hidden when the shop switched it off (lib/shopSize.js) or, for 'team', has no staff yet
// `plan` stays a display tag only. `bn` / `label` give Bangla / English text.
//
// `pharmacyShell` = extra shell behaviour for this portal (session login, outlet switcher, global search,
// notifications, extra topbar actions). AppShell picks it up by `portal.home`.

import {
    LayoutDashboard, ShoppingCart, ScanLine, Pill, PackagePlus, Truck, Boxes, ClipboardList, Network, Users, FileText, CalendarCheck,
    Stethoscope, Globe, UserRound, Wallet, BarChart3, ShieldCheck, GraduationCap, Settings,
    AlertTriangle, CalendarClock, HeartPulse, HandCoins, Tag, Receipt, MessagesSquare, House, FlaskConical, Package, TrendingUp, PartyPopper,
} from 'lucide-react';
import { CirclePause, Undo2, History, PackageX, Handshake, Search, CalendarX2, Tags, Factory, Archive, TrendingDown, SlidersHorizontal, ArrowRightLeft, ScrollText, ClipboardCheck, MessageSquarePlus, PieChart, Landmark, Banknote, BookOpen, CalendarRange, Repeat, UserPlus, Building, PackageCheck, NotebookPen, Activity, ShoppingBag, LineChart, FileSpreadsheet, Target, BookMarked, Clock } from 'lucide-react';
import { daysUntil, taka, timeOf, fmtNum } from '../../lib/format';
import { cycleOf } from '../../mock/slices/pharmacyPacket';
import { pharmacyCases, followupDue } from '../../mock/slices/pharmacyCare';
import { TransfersLocked } from './Transfers';
import { fastRunningOut, seasonOutlook, monthBn } from './auto/demandPlan';
import { festivalOutlook } from './auto/festivals';
import { closeAt, closeTimeOf, countRequiredOf } from './dayCloseCalc';
import { DEFAULT_EXPIRY_STAGES } from '../../lib/expiry';
import { similarSuppliers } from './market/marketData';
import { salesBook, targetProgress } from './salesBookCalc';
import { leakAlerts } from './auto/leakWatch';
import { comingLess } from './auto/comingLess';
import { rangeFor, prevRange } from './F_engine';
import { menuFeatures } from '../../lib/shopSize';
import { accessOf } from '../../mock/slices/session';

const P = '/pharmacy';

// Role lists below only pick the bottom bar's 5 buttons (layout). Access = `permission` keys (lib/permissions.js).
const MGMT = ['owner', 'co_owner', 'general_manager', 'branch_manager', 'manager'];
const SELLERS = [...MGMT, 'pharmacist', 'cashier', 'sales_staff'];
const INVENTORY = [...MGMT, 'store', 'inventory_manager'];
const CLINICAL = [...MGMT, 'pharmacist'];

// Order = a counter day: ড্যাশবোর্ড → বিক্রি → কেনা → ওষুধ → স্টক → সাপ্লায়ার → হিসাব → প্রেসক্রিপশন → কাস্টমার,
// then weekly work (রোগী সেবা, নেটওয়ার্ক), doors reached from the top bar (মেসেজ), and rare pages last.
// Structure = chat 16's 13 main menus (Dashboard … Settings) + "Network & Care" group + Community.
export const pharmacyMenu = [
    { label: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard, to: P },
    // Owner 2026-11-23 — menu by the counter's day (GPT layout), every line a DIRECT door to an existing page.
    // ONE LINE PER DATA (owner, same day): a filter / tab of the same list is not its own line — ফেরত, কম আছে, মেয়াদ,
    // পাবো / দেবো open as tabs / filters on that page; a job that adds to the list (মাল কেনা, সাপ্লায়ার খুঁজুন) is the
    // button at the top of that page, not a line. A line with ?tab= lights only on that tab (AppShell childOn).
    { label: 'POS / New Sale', bn: 'নতুন বিক্রি (POS)', icon: ScanLine, to: `${P}/pos`, permission: 'pharmacy-pos' },
    {
        label: 'Sales', bn: 'বিক্রি', icon: ShoppingCart, permission: 'pharmacy-pos',
        children: [
            // all bills · বাকি · ফেরত are tabs on this page
            { label: 'Sales History', bn: 'বিক্রির ইতিহাস', to: `${P}/sales` },
            { label: 'Held Sales', bn: 'হোল্ড করা বিক্রি', to: `${P}/held` },
            // ours: a Pro feature the shop switches on (plan lock lives in the menu) · the cashier's day end
            { label: 'Quotations / Draft Orders', bn: 'কোটেশন / খসড়া অর্ডার', to: `${P}/quotations`, feature: 'quotations', tier: 'pro', permission: 'pharmacy-quotations' },
            { label: 'Day Close', bn: 'দিনশেষ', to: `${P}/day-close`, permission: 'pharmacy-register-close' },
        ],
    },
    {
        label: 'Purchases', bn: 'কেনা', icon: PackagePlus, permission: 'pharmacy-purchase',
        // in the order of the job (owner 2026-11-24): note what must come → order it → the bills
        children: [
            // the shop's "আনতে হবে" notebook — staff write what is out / low / a customer asked / just needed (each with
            // its reason); it feeds অর্ডার দিন → লাগবে by itself. "শর্ট" = out of stock in pharmacy / MR talk. Was under
            // স্টক as "চাওয়া ওষুধ" (only customers' asks) — it is a buying list, so it sits with buying.
            { label: 'Short list', bn: 'শর্ট লিস্ট', to: `${P}/requests` },
            // what we need to buy → sent to a supplier (docs/cross/order-deal.md). ONE order page: list → দরদাম → অর্ডার →
            // মাল বুঝে নিন are its steps (the old "অর্ডার ও মাল বুঝে নেওয়া" page folded in).
            { label: 'Order from suppliers', bn: 'অর্ডার দিন', to: `${P}/buy-list` }, // goods not here yet (মাল কেনা = memo in hand)
            // the bought bills: কেনা · ফেরত · মেয়াদ ক্লেইম are tabs; "মাল কেনা" is the button at its top (and on the Dashboard)
            { label: 'Purchase book', bn: 'কেনার খাতা', to: `${P}/purchase-history` },
        ],
    },
    {
        // the people we buy from — their own menu (owner 2026-11-23), not inside কেনা. Two DIFFERENT data, so two lines:
        // my suppliers vs the market of all suppliers (its own plan lock 'find-suppliers'; also a button on my list).
        label: 'Suppliers', bn: 'সাপ্লায়ার', icon: Handshake, permission: 'pharmacy-purchase',
        children: [
            { label: 'My suppliers', bn: 'আমার সাপ্লায়ার', to: `${P}/suppliers` },
            { label: 'Find Suppliers', bn: 'সাপ্লায়ার খুঁজুন', to: `${P}/find-suppliers` },
            // shops next door not on the app: take / give a strip when a customer waits (ধার / বাকি / নগদ) — every plan
            { label: 'Nearby shops', bn: 'পাশের দোকান', to: `${P}/shops` },
        ],
    },
    {
        label: 'Medicines', bn: 'ওষুধ', icon: Pill, permission: 'pharmacy-catalog',
        children: [
            { label: 'Medicine List', bn: 'ওষুধের লিস্ট', to: `${P}/medicines` },
            { label: 'Categories & Generic', bn: 'ধরন ও জেনেরিক', to: `${P}/catalog?tab=generics` },
            { label: 'Brands & Manufacturers', bn: 'কোম্পানি', to: `${P}/catalog?tab=companies` },
            // ours: shelves and pack sizes live on the same setup page
            { label: 'Racks', bn: 'তাক', to: `${P}/catalog?tab=racks` },
            { label: 'Units & Packaging', bn: 'ইউনিট ও প্যাকেট', to: `${P}/catalog?tab=units`, permission: 'pharmacy-catalog-edit' },
        ],
    },
    {
        label: 'Inventory', bn: 'স্টক', icon: Boxes, permission: 'pharmacy-inventory',
        children: [
            // কম আছে · মেয়াদ শেষের পথে are tabs on this page
            { label: 'Stock Overview', bn: 'স্টকের অবস্থা', to: `${P}/stock` },
            // shelf count + স্টক ঠিক করা (a tab, behind pharmacy-stock-adjust) — one page
            { label: 'Stock Count & Adjust', bn: 'স্টক গণনা ও ঠিক করা', to: `${P}/stock-count` },
            { label: 'Stock Transfer', bn: 'ট্রান্সফার', to: `${P}/transfers`, multi: true }, // appears with the 2nd outlet
            { label: 'Stock History', bn: 'স্টকের ইতিহাস', to: `${P}/movements` },
        ],
    },
    // counter staff who may write the শর্ট লিস্ট but can't open কেনা — the same page, its own line
    { label: 'Short list', bn: 'শর্ট লিস্ট', icon: ClipboardList, to: `${P}/requests`, permission: 'pharmacy-requests-create', hideIf: 'pharmacy-purchase' },
    {
        label: 'Finance & Accounting', bn: 'হিসাব', icon: Wallet, permission: 'pharmacy-finance',
        children: [
            { label: 'Overview', bn: 'হিসাবের সারাংশ', to: `${P}/finance` },
            { label: 'Cash & Bank · Transactions', bn: 'লেনদেন (ক্যাশ ও ব্যাংক)', to: `${P}/finance?tab=ledger` },
            { label: 'Income & Expenses', bn: 'আয় ও খরচ', to: `${P}/finance?tab=expenses` },
            // পাবো (কাস্টমার) · দেবো (সাপ্লায়ার) is the switch at the top of this tab
            { label: 'Dues', bn: 'বাকি (পাবো ও দেবো)', to: `${P}/finance?tab=dues` },
            // the full double-entry book only for whoever keeps the books (rule: the khata stays simple for the rest)
            { label: 'Accounts & Ledger', bn: 'হিসাবের খাতা', to: `${P}/finance?tab=books`, permission: 'pharmacy-finance-books' },
            // ours, same parent
            { label: 'Month end', bn: 'মাস শেষ', to: `${P}/finance?tab=month` },
            // same page as বিক্রি → দিনশেষ: shown here only to people who can't close the drawer themselves
            { label: 'Day Close', bn: 'দিনশেষ', to: `${P}/day-close`, permission: 'pharmacy-finance', hideIf: 'pharmacy-register-close' },
            // Mid-day drawer change between two people: blind count + open work list + incoming recount.
            { label: 'Shift handover', bn: 'শিফট বদল', to: `${P}/handover`, feature: 'shifts', permission: 'pharmacy-shift-handover' },
        ],
    },
    // প্রেসক্রিপশন (GPT: Prescription Management) — own menu: a paper/online Rx is a daily job, not only a care case.
    {
        // ONE item (owner 2026-11-23): code / QR / mobile search + paper scan (popup) + scans tab all on this page;
        // at the counter the same door is the POS "প্রেসক্রিপশন" button (F3). Every plan (a doctor's Rx reaches here).
        label: 'Prescriptions', bn: 'প্রেসক্রিপশন', icon: FileText, permission: 'pharmacy-rx', to: `${P}/prescriptions`,
    },
    { label: 'Customers & Patients', bn: 'কাস্টমার', icon: Users, to: `${P}/customers`, permission: 'pharmacy-patients' },
    // রোগী সেবা (Patient Care) — GPT's Patient Care module, ordered by what the counter does most:
    //   রোগী এল (AI) → ডাক্তার চাইলেন (no AI needed) → চলমান কেস → আজ কার খোঁজ → কাকে পাঠালাম → আগে কী হয়েছিল → মাপা / টেস্ট.
    // "New Assessment" + "AI Care Assistant" are one screen; "Assessment History / Follow-up / Referral" are Care Desk tabs
    // (same list, one tap each). Doctor booking + health check + lab tests work on every plan; Care Desk needs ai_care.
    {
        label: 'Patient Care', bn: 'রোগী সেবা', icon: Stethoscope, permission: 'pharmacy-patients',
        children: [
            // ONE entry for every patient (GPT "New Patient Care"): inside, "সমস্যা দেখি (AI)" or "সরাসরি ডাক্তার" on the same
            // screen. Not add-on gated — without ai_care the direct-doctor road still works.
            { label: 'New patient', bn: 'নতুন রোগী', to: `${P}/care-desk?new=1` },
            { label: 'Doctor Bookings', bn: 'ডাক্তার বুকিং', to: `${P}/doctor-booking`, feature: 'doctorBooking' },
            // Doctors who sit in this shop (on the app or not): live serial, late/absent SMS, fee, day-end settlement.
            { label: 'Chamber today', bn: 'আজকের চেম্বার', to: `${P}/chamber`, feature: 'chamber' }, // only when সেটিং → ডাক্তারের চেম্বার is on
            // Same medicines every month (BP / sugar): SMS 3 days before by itself → রেডি → one-tap bill.
            { label: 'Monthly packets', bn: 'মাসিক প্যাকেট', to: `${P}/packets`, feature: 'packets' },
            // one door: সব কেস / ফলো-আপ / রেফারেল are tabs on the same page (ux-audit 2026-11-19)
            { label: 'Cases & follow-ups', bn: 'কেস ও ফলো-আপ', to: `${P}/care-desk`, addon: 'ai_care', permission: 'pharmacy-care-cases' },
            { label: 'Patient History', bn: 'রোগীর ইতিহাস', to: `${P}/patient-history` },
            { label: 'Health Check', bn: 'স্বাস্থ্য মাপা', to: `${P}/vitals`, feature: 'vitals' },
            // Patient brings the doctor's test list; we book the lab / home sample. Patient pays the lab; the lab pays the
            // pharmacy a fixed booking fee (counted in ড্যাশবোর্ড → ওষুধের বাইরে আয়).
            { label: 'Lab Tests', bn: 'ল্যাব টেস্ট বুকিং', to: `${P}/lab`, feature: 'lab' },
        ],
    },
    // The group itself is on every plan (own plan key 'network', not a movable extra) so অনলাইন অর্ডার — daily work a
    // patient relies on — is never behind Pro; the two networks keep their own Pro lock (planMenus 'stock-network' / 'doctors').
    {
        label: 'Online Orders', bn: 'অনলাইন অর্ডার', icon: Network, planFeature: 'network', permission: 'pharmacy-network',
        children: [
            { label: 'Online Orders', bn: 'অনলাইন অর্ডার', to: `${P}/online-orders`, feature: 'online' },
            { label: 'Stock Network', bn: 'স্টক নেটওয়ার্ক', to: `${P}/stock-network`, plan: 'Pro', permission: 'pharmacy-stock-network' },
            { label: 'Doctor Network', bn: 'ডাক্তার নেটওয়ার্ক', to: `${P}/doctors`, plan: 'Pro', permission: 'pharmacy-doctor-network' },
        ],
    },
    // one inbox: suppliers, other pharmacies, team (docs/cross/messaging-inbox.md) — also the 💬 icon in the top bar
    { label: 'Messages', bn: 'মেসেজ', icon: MessagesSquare, to: `${P}/messages` },
    {
        label: 'Reports', bn: 'রিপোর্ট', icon: BarChart3, permission: 'pharmacy-reports',
        children: [
            { label: 'Buy & sell book', bn: 'কেনা-বেচার হিসাব', to: `${P}/sales-book`, permission: 'pharmacy-reports-view' }, // ওষুধ / কোম্পানি / সাপ্লায়ার / কর্মী / কাস্টমার ধরে, যেকোনো দিন
            { label: 'Profit & Loss', bn: 'লাভ-লোকসান', to: `${P}/profit-loss`, permission: 'pharmacy-finance' },
            // owner 2026-11-24: each name says its job — no catch-all 'সব রিপোর্ট' (its tabs moved to the page that owns them)
            { label: 'Stock reports', bn: 'স্টকের হিসাব', to: `${P}/reports`, permission: 'pharmacy-reports-view' },
            { label: 'Govt registers & VAT', bn: 'সরকারি খাতা', to: `${P}/registers`, permission: 'pharmacy-dgda-registers' },
            { label: 'Patient Care Report', bn: 'রোগী সেবা রিপোর্ট', to: `${P}/care-report`, permission: 'pharmacy-care-report' },
            { label: 'Business Planner', bn: 'ব্যবসার পরিকল্পনা', to: `${P}/planner`, feature: 'planner', permission: 'pharmacy-planner' },
        ],
    },
    {
        label: 'Branches & Staff', bn: 'শাখা ও স্টাফ', icon: ShieldCheck,
        children: [
            { label: 'Staff, Roles & Outlets', bn: 'স্টাফ, রোল ও আউটলেট', to: `${P}/staff`, permission: 'pharmacy-staff-manage' },
            { label: 'Attendance, Shifts & Salary', bn: 'হাজিরা, শিফট ও বেতন', to: `${P}/attendance`, feature: 'team' },
        ],
    },
    { label: 'Health Community', bn: 'হেলথ কমিউনিটি', icon: MessagesSquare, to: '/community?as=ph' },
    // Help / user guide is free for everyone; the paid courses inside the page are the "learning" add-on.
    { label: 'Help & Learning', bn: 'সাহায্য ও শেখা', icon: GraduationCap, to: `${P}/learning` },
    { label: 'Settings', bn: 'সেটিংস', icon: Settings, to: `${P}/settings`, permission: 'pharmacy-settings' },
];

// One icon per menu line (owner 2026-11-23: the phone "আরও" grid shows every line as a tile — each needs its own
// picture, not the group's). Keyed by the line's link (without /pharmacy/); a line not listed keeps its group's icon.
const LINE_ICON = {
    sales: Receipt, held: CirclePause, quotations: FileText, 'day-close': CalendarCheck,
    'purchase-history': BookOpen, 'buy-list': ClipboardList,
    suppliers: Handshake, 'find-suppliers': Search, shops: Repeat,
    medicines: Pill, 'catalog?tab=generics': Tags, 'catalog?tab=companies': Factory, 'catalog?tab=racks': Archive, 'catalog?tab=units': Package,
    stock: Boxes,
    transfers: ArrowRightLeft, movements: ScrollText, 'stock-count': ClipboardCheck, requests: MessageSquarePlus,
    finance: PieChart, 'finance?tab=ledger': Landmark, 'finance?tab=expenses': Wallet, 'finance?tab=dues': HandCoins,
    'finance?tab=books': BookOpen, 'finance?tab=month': CalendarRange, handover: Repeat,
    'care-desk?new=1': UserPlus, 'doctor-booking': Stethoscope, chamber: Building, packets: PackageCheck, 'care-desk': HeartPulse,
    'patient-history': NotebookPen, vitals: Activity, lab: FlaskConical,
    'online-orders': ShoppingBag, 'stock-network': Network, doctors: UserRound,
    'sales-book': BarChart3, 'profit-loss': TrendingUp, 'care-report': LineChart, reports: FileSpreadsheet, planner: Target, registers: BookMarked,
    staff: ShieldCheck, attendance: Clock,
};
for (const g of pharmacyMenu) for (const c of g.children || []) c.icon ||= LINE_ICON[String(c.to || '').replace(`${P}/`, '')];

// AppShell keeps the first 3 visible items + the primary (max 4) for the current role, so each role gets a fitting bar.
export const pharmacyBottomNav = [
    { label: 'Home', bn: 'হোম', icon: House, to: P, end: true }, // house, so it never looks like the "আরও" grid icon
    { label: 'Stock', bn: 'স্টক', icon: Boxes, to: `${P}/stock`, roles: INVENTORY },
    { label: 'Customers', bn: 'কাস্টমার', icon: Users, to: `${P}/customers`, roles: ['pharmacist', 'cashier', 'sales_staff'] },
    { label: 'Sell', bn: 'বিক্রি', icon: ShoppingCart, to: `${P}/pos`, primary: true, roles: SELLERS },
    { label: 'Purchase', bn: 'মাল কেনা', icon: PackagePlus, to: `${P}/purchase`, roles: ['store', 'purchase_manager'] },
    { label: 'Rx', bn: 'Rx', icon: FileText, to: `${P}/prescriptions`, roles: CLINICAL }, // every plan
    { label: 'Short list', bn: 'শর্ট লিস্ট', icon: ClipboardList, to: `${P}/requests`, roles: ['cashier', 'store', 'sales_staff', 'inventory_manager'] },
];

/* ---------- shell extension: search + notifications from live data ---------- */

const norm = (v) => String(v || '').toLowerCase().replace(/[\s-]/g, '');

function search(q, st) {
    const n = norm(q);
    if (n.length < 2) return [];
    const L = st.L;
    const out = [];
    for (const m of st.medicines) {
        if (![m.brand, m.generic, m.company].some((v) => norm(v).includes(n))) continue;
        const qty = st.stockOf(m.id);
        const strip = m.pack.find((p) => p.unit === 'Strip') ? 'Strip' : m.pack[m.pack.length - 1].unit;
        out.push({
            group: L('ওষুধ', 'Medicines'), id: `m${m.id}`, icon: Pill,
            title: `${m.brand} ${m.strength ? `· ${m.strength}` : ''}`, sub: `${m.company} · ${m.generic} · তাক ${m.rack}`,
            badge: qty > 0 ? { tone: qty <= m.reorder ? 'amber' : 'green', text: `${qty} ${m.pack[m.pack.length - 1].unit}` } : { tone: 'red', text: L('স্টক নেই', 'Out') },
            to: `${P}/stock`,
            actions: [
                qty > 0 && { label: L('বিক্রি করুন', 'Sell'), to: `${P}/pos`, run: () => st.sendToPos([{ medicineId: m.id, unit: strip, qty: 1 }], { source: 'search' }) },
                qty <= 0 && { label: L('আশেপাশে খুঁজুন', 'Find nearby'), to: `${P}/stock-network?med=${m.id}` },
                { label: L('প্যাকেজিং', 'Packaging'), to: `${P}/packaging?med=${m.id}` },
            ].filter(Boolean),
        });
    }
    for (const c of st.customers) {
        if (!c.id || ![c.name, c.phone].some((v) => norm(v).includes(n))) continue;
        out.push({
            group: L('কাস্টমার', 'Customers'), id: `c${c.id}`, icon: Users, title: c.name, sub: c.phone,
            badge: c.due ? { tone: 'amber', text: `${L('বাকি', 'Due')} ${taka(c.due)}` } : null, to: `${P}/customers`,
        });
    }
    const sales = [...(st.sales || [])];
    for (const s of sales) {
        if (!norm(s.id).includes(n)) continue;
        const cust = st.customers.find((c) => c.id === s.customerId)?.name || 'Walk-in';
        out.push({
            group: L('ইনভয়েস', 'Invoices'), id: s.id, icon: Receipt, title: `${s.id} · ${taka(s.total)}`, sub: `${cust} · ${timeOf(s.at)} · ${s.method}`,
            badge: s.paid < s.total ? { tone: 'amber', text: `${L('বাকি', 'Due')} ${taka(s.total - s.paid)}` } : null,
            to: `${P}/sales?bill=${s.id}`, actions: [{ label: L('ফেরত নিন', 'Return'), to: `${P}/returns?inv=${s.id}` }], // the bill itself opens its drawer
        });
    }
    for (const r of st.prescriptions || []) {
        if (![r.code, r.id].some((v) => norm(v).includes(n))) continue;
        out.push({ group: 'Rx', id: r.id, icon: FileText, title: `Rx ${r.code}`, sub: r.diagnosis || '', to: `${P}/prescriptions` });
    }
    for (const sp of st.suppliers || []) {
        if (!norm(sp.name).includes(n)) continue;
        out.push({ group: L('সাপ্লায়ার', 'Suppliers'), id: `s${sp.id}`, icon: Truck, title: sp.name, sub: sp.due ? `${L('বাকি', 'Payable')} ${taka(sp.due)}` : '', to: `${P}/suppliers/${sp.id}` });
    }
    return out.slice(0, 30);
}

/**
 * Who a bell line is for — the same permission keys as "আজকের কাজ" (Dashboard TASK_KEY). The shell shows a line only to
 * people with that key (owner 2026-11-24: "1 or 20+ staff": a cashier's bell must not ring for supplier offers).
 * By the line's id prefix; a line with no key is for everyone at the counter.
 */
const BELL_PERM = [
    ['ord-', 'pharmacy-orders'], ['dr-', 'pharmacy-supplier-payments'], ['sj-', 'pharmacy-buy-list'], ['cr-', 'pharmacy-buy-list'],
    ['pk-', 'pharmacy-packets'], ['sh-', 'pharmacy-cash-handover'], ['dc-', 'pharmacy-register-close'], ['rx-', 'pharmacy-prescriptions'],
    ['sa-', 'pharmacy-stock-view'], ['fast-', 'pharmacy-buy-list'], ['season-', 'pharmacy-buy-list'], ['fest-', 'pharmacy-buy-list'],
    ['low-', 'pharmacy-buy-list'], ['out-', 'pharmacy-buy-list'], ['exp-', 'pharmacy-stock-view'], ['po-', 'pharmacy-purchase-receive'],
    ['of-', 'pharmacy-buy-list'], ['due-', 'pharmacy-dues-collect'], ['cls-', 'pharmacy-reports-view'], ['mro-', 'pharmacy-buy-list'], ['lic-', 'pharmacy-settings'],
];
const permOf = (id) => BELL_PERM.find(([p]) => String(id).startsWith(p))?.[1];

function notifications(st) {
    const L = st.L;
    const patient = (id) => (st.patients || []).find((p) => p.id === id)?.name || id;
    const items = [];
    // the supplier's SR took an order for us → it waits for OUR "ঠিক আছে" before the godown sends it (time-bound: "এখন
    // নিশ্চিত করলে কাল সকালে") — it was only a hidden home task (audit 2026-11-25)
    for (const po of (st.purchaseOrders || []).filter((x) => x.pharmacyId === 'shifa' && x.status === 'proposed')) {
        const sup = (st.suppliers || []).find((x) => x.id === po.supplierId)?.name || L('সাপ্লায়ার', 'Supplier');
        const amt = (po.lines || []).reduce((a, l) => a + (l.qty || 0) * (l.rate || 0), 0);
        items.push({ id: `mro-${po.id}`, icon: Truck, tone: 'brand', at: po.at, title: L(`${sup} — ${po.takenBy || 'SR'} অর্ডার নিয়েছেন · ${taka(Math.round(amt))}`, `${sup} — order by ${po.takenBy || 'SR'}`), sub: L(`${po.id} · ঠিক থাকলে নিশ্চিত করুন, তবেই মাল পাঠাবে`, `${po.id} · confirm so they send it`), to: `${P}/buy-list` });
    }
    for (const o of (st.orders || []).filter((o) => o.pharmacyId === 'shifa' && o.status === 'new')) {
        items.push({ id: `ord-${o.id}`, icon: Globe, tone: 'brand', at: o.at, title: L(`নতুন অনলাইন অর্ডার ${o.id}`, `New online order ${o.id}`), sub: `${patient(o.patientId)} · ${fmtNum(o.lines.length)} ${L('আইটেম', 'items')} · ${o.payment === 'COD' ? L('ক্যাশ অন ডেলিভারি', 'COD') : o.payment}`, to: `${P}/online-orders` });
    }
    // A supplier reminded us of our due (supplier "মনে করিয়ে দিন" → free in-app note, no SMS) — last 3 days.
    for (const r of (st.sup_dueReminders || []).filter((x) => x.via === 'app' && Date.now() - new Date(x.at) < 3 * 864e5)) {
        items.push({ id: `dr-${r.id}`, icon: Truck, tone: 'amber', at: r.at, title: L(`সাপ্লায়ার বাকির কথা মনে করিয়েছে — ${taka(r.amount)}`, `Supplier due reminder — ${taka(r.amount)}`), sub: r.text, to: `${P}/suppliers` });
    }
    // A supplier this shop kept by hand joined the app (e.g. its MRs' field books moved in) — same row, same due.
    for (const sp of (st.suppliers || []).filter((x) => x.joinedAt && Date.now() - new Date(x.joinedAt) < 7 * 864e5)) {
        items.push({ quiet: true, id: `sj-${sp.id}`, icon: Truck, tone: 'green', at: sp.joinedAt, title: L(`${sp.name} এখন অ্যাপে`, `${sp.name} is on the app now`), sub: L(`আগের বাকি ${taka(sp.due || 0)} আর ইতিহাস যেমন ছিল তেমনই — এখন সরাসরি অর্ডার দিন`, `Same due ${taka(sp.due || 0)} and history — order directly now`), to: `${P}/suppliers` });
    }
    // A supplier said "দিতে পারব না" on our order (last 7 days, not yet moved to another supplier) → reason + where to fix it.
    for (const p of (st.purchaseOrders || []).filter((x) => x.pharmacyId === 'shifa' && x.status === 'cancelled' && x.cancelledBy === 'supplier' && !x.movedToList && Date.now() - new Date(x.cancelledAt) < 7 * 864e5)) {
        const sp = (st.suppliers || []).find((x) => x.id === p.supplierId);
        items.push({ id: `pc-${p.id}`, icon: Truck, tone: 'amber', at: p.cancelledAt, title: L(`${sp?.name || 'সাপ্লায়ার'} ${p.id} দিতে পারবেন না`, `${sp?.name || 'Supplier'} cannot supply ${p.id}`), sub: L(`${p.cancelReason ? `কারণ: ${p.cancelReason} · ` : ''}অন্য সাপ্লায়ার থেকে আনুন`, `${p.cancelReason ? `Reason: ${p.cancelReason} · ` : ''}get it from another supplier`), to: `${P}/purchase-orders` });
    }
    // "যুক্ত হোন" answered (last 7 days): yes → its terms, start ordering; no → its reason + similar suppliers.
    for (const r of (st.stk_connectRequests || []).filter((x) => x.decidedAt && Date.now() - new Date(x.decidedAt) < 7 * 864e5)) {
        const p = (st.stk_platformSuppliers || []).find((x) => x.id === r.platformId);
        if (!p) continue;
        if (r.status === 'connected') {
            const t = r.terms || {};
            items.push({ id: `cr-${r.id}-ok`, icon: Truck, tone: 'green', at: r.decidedAt, title: L(`${p.name} রাজি — যুক্ত হলেন`, `${p.name} accepted`), sub: t.creditLimit ? L(`বাকির সীমা ${taka(t.creditLimit)} · ${fmtNum(t.termsDays || 0)} দিন — এখন সরাসরি অর্ডার দিন`, `Credit ${taka(t.creditLimit)} · ${t.termsDays} days — order directly now`) : L('শুধু নগদে — এখন সরাসরি অর্ডার দিন', 'Cash only — order directly now'), to: `${P}/buy-list` });
        } else if (r.status === 'declined' && !(st.stk_connectRequests || []).some((x) => x.platformId === r.platformId && x.at > r.at)) {
            // (asked again later → that newer answer is the one to show)
            const alt = similarSuppliers(st, r.platformId).map((x) => x.name).join(', ');
            items.push({ id: `cr-${r.id}-no`, icon: Truck, tone: 'amber', at: r.decidedAt, title: L(`${p.name} যুক্ত হতে রাজি হয়নি`, `${p.name} declined`), sub: [r.reason && L(`কারণ: ${r.reason}`, `Reason: ${r.reason}`), alt && L(`একই রকম: ${alt}`, `Similar: ${alt}`)].filter(Boolean).join(' · '), to: `${P}/find-suppliers` });
        }
    }
    // মাসিক প্যাকেট: the patient answered "এ মাসে না" / "ঠিক আছে", or today's packets are not ready yet.
    for (const p of (st.pk_packets || []).filter((x) => x.status === 'requested')) items.push({ id: `pk-q-${p.id}`, icon: Package, tone: 'brand', at: p.requestedAt, title: L(`মাসিক প্যাকেট চান — ${p.forName || p.name}`, `Packet request — ${p.forName || p.name}`), sub: L('অ্যাপ থেকে — দাম মিলিয়ে চালু করুন', 'From the app — check and turn on'), to: `${P}/packets` });
    for (const p of (st.pk_packets || []).filter((x) => x.status === 'active')) {
        const c = cycleOf(p);
        const who = p.forName || p.name;
        if (c.rec.replyAt && c.rec.by === 'patient' && !c.rec.ready) items.push({ id: `pk-r-${p.id}-${c.key}`, icon: Package, tone: c.rec.reply === 'skip' ? 'slate' : 'brand', at: c.rec.replyAt, title: L(`মাসিক প্যাকেট — ${who}`, `Monthly packet — ${who}`), sub: c.rec.reply === 'skip' ? L('এ মাসে লাগবে না বলেছেন', 'Skipping this month') : L('ঠিক আছে বলেছেন — রেডি করুন', 'Confirmed — pack it'), to: `${P}/packets` });
        else if (c.left <= 0 && !c.rec.ready && !c.rec.status) items.push({ quiet: true, id: `pk-d-${p.id}-${c.key}`, icon: Package, tone: 'amber', at: c.due.toISOString(), title: L(`আজ প্যাকেট দেওয়ার দিন — ${who}`, `Packet due — ${who}`), sub: c.left < 0 ? L(`${fmtNum(-c.left)} দিন দেরি`, `${-c.left} days late`) : L('এখনো রেডি হয়নি', 'Not packed yet'), to: `${P}/packets` });
    }
    // শিফট বদল: handed over but the next person has not counted and accepted yet.
    const shifts = menuFeatures(st).shifts; // one shift a day → no shift handover in the bell
    for (const h of (st.sh_handovers || []).filter((x) => shifts && x.status === 'waiting')) {
        items.push({ id: `sh-${h.id}`, icon: Wallet, tone: 'amber', at: h.at, title: L(`শিফট বুঝে নেওয়া বাকি — ${h.to}`, `Shift not accepted — ${h.to}`), sub: L(`${h.from} বুঝিয়ে দিয়েছেন · ${taka(h.counted)} — গুনে "বুঝে নিলাম" চাপুন`, `${h.from} handed over ${taka(h.counted)} — count and accept`), to: `${P}/handover` });
    }
    // বিক্রির হিসাব automation (salesBookCalc.js): night summary after closing time + company target reminders — owner /
    // manager only (can see cost). In-app only: an app user never gets an SMS for what a page can show.
    if (accessOf(st).can('view_cost')) {
        try {
            // নজরে রাখুন (leakWatch.js): only the red ones reach the bell (cash short, antibiotic without Rx); amber stay on
            // the home card. "দেখেছি" there (aw_seen) also hides it here. Tap → বিক্রির হিসাব → কর্মী with the proof.
            for (const a of leakAlerts(st).filter((x) => menuFeatures(st).team && x.tone === 'red' && x.who && !(st.aw_seen || {})[x.key]))
                items.push({ quiet: true, id: `leak-${a.key}-${a.rows?.length || 0}`, icon: AlertTriangle, tone: 'red', at: a.rows?.[0]?.at, title: L(a.title, a.title), sub: L(`গত ৩০ দিনে ${fmtNum(a.rows?.length || 0)} বার${a.amount ? ` · ${taka(Math.round(a.amount))}` : ''} — প্রমাণ দেখুন`, 'See proof'), to: `${P}/sales-book?by=staff&p=this_month` });
            // আসা কমেছে (comingLess.js): one line a week (id carries the week + who), not one per person
            const less = comingLess(st);
            if (less.length) {
                const wk = Math.floor(Date.now() / (7 * 864e5));
                const money = less.reduce((a, r) => a + r.monthSpend, 0);
                items.push({ quiet: true, id: `cw-${wk}-${less.map((r) => r.c.id).join('.')}`, icon: Users, tone: 'amber', title: L(`${fmtNum(less.length)} জন নিয়মিত কাস্টমার আসা কমিয়েছেন`, `${less.length} regulars coming less`), sub: L(`${less.slice(0, 3).map((r) => r.c.name).join(', ')} · আগে মাসে ~${taka(money)} কিনতেন — একটা ফোন দিন`, 'Give them a call'), to: `${P}/customers?view=less` });
            }
            // after closing time → today's summary; after midnight (before 6 am) → yesterday's, so a late look still finds it
            const late = new Date() >= closeAt(st);
            const early = !late && new Date().getHours() < 6;
            if (late || early) {
                const today = rangeFor(late ? 'today' : 'yesterday');
                const tb = salesBook(st, today, { by: 'med' });
                const yb = salesBook(st, prevRange(late ? 'today' : 'yesterday', today), { by: 'med' });
                const top = tb.rows.find((r) => r.medId);
                const pv = yb.total.net ? Math.round(((tb.total.net - yb.total.net) / yb.total.net) * 100) : null;
                const vs = pv == null ? '' : ` (গতকালের চেয়ে ${pv >= 0 ? '↑' : '↓'}${fmtNum(Math.abs(pv))}%)`;
                if (tb.total.net > 0)
                    items.push({
                        quiet: true, id: `sb-night-${today.from}`, icon: TrendingUp, tone: 'brand', at: closeAt(st).toISOString(),
                        title: L(`${late ? 'আজকের' : 'গতকালের'} বিক্রি ${taka(Math.round(tb.total.net))}${late ? vs : vs.replace('গতকালের', 'আগের দিনের')}`, `${late ? "Today's" : "Yesterday's"} sales ${taka(Math.round(tb.total.net))}`),
                        sub: L([`লাভ ${taka(Math.round(tb.total.net - tb.total.cogs))}`, top && `সবচেয়ে বেশি: ${top.label} ${taka(Math.round(top.net))}`].filter(Boolean).join(' · '), 'Open the sales book'),
                        to: `${P}/sales-book${late ? '?p=today' : '?p=yesterday'}`,
                    });
            }
            const month = rangeFor('this_month');
            for (const t of st.sb_targets || []) {
                const p = targetProgress(st, t, month);
                const key = `sb-t-${t.id}-${month.from}`;
                const to = `${P}/sales-book?pin=company:${encodeURIComponent(t.company)}&p=this_month`;
                if (p.pct >= 100) items.push({ quiet: true, id: `${key}-done`, icon: PartyPopper, tone: 'green', title: L(`${t.company}-এর স্ল্যাব পূরণ — এই মাসে ${taka(Math.round(p.bought))}-এর মাল কেনা হয়েছে`, `${t.company} slab reached`), sub: t.reward ? L(`SR / কোম্পানিকে বলুন: ${t.reward}`, t.reward) : '', to });
                else if (p.pct >= 80) items.push({ quiet: true, id: `${key}-80`, icon: TrendingUp, tone: 'amber', title: L(`${t.company}-এর স্ল্যাব ${fmtNum(Math.round(p.pct))}% — আর ${taka(Math.round(p.left))}-এর মাল কিনলে`, `${t.company} slab ${Math.round(p.pct)}%`), sub: L(`${fmtNum(p.daysLeft)} দিন বাকি${p.lastsIfFilled > 60 ? ` · কিনলে স্টক চলবে ~${fmtNum(p.lastsIfFilled)} দিন — মেয়াদ দেখে নিন` : ''}`, `${p.daysLeft} days left`), to });
                else if (p.daysLeft <= 5) items.push({ quiet: true, id: `${key}-late`, icon: AlertTriangle, tone: 'amber', title: L(`${t.company}-এর স্ল্যাবের ${fmtNum(p.daysLeft)} দিন বাকি — ${fmtNum(Math.round(p.pct))}% কেনা হয়েছে`, `${t.company} slab: ${p.daysLeft} days left`), sub: L(`আর ${taka(Math.round(p.left))}-এর মাল কিনলে${p.lastsIfFilled > 60 ? ` · কিনলে স্টক চলবে ~${fmtNum(p.lastsIfFilled)} দিন — যা চলে শুধু তাই নিন` : ''}`, `${taka(Math.round(p.left))} to go`), to });
            }
        } catch {
            /* a report must never break the bell */
        }
    }
    // a staff member closed the day → the owner's night summary, here instead of a paid SMS (last 20 hours)
    // (also a day nobody counted — closed by itself at midnight)
    for (const c of (st.sales_closings || []).filter((x) => (x.byOwner === false || x.uncounted) && x.closedAt && Date.now() - new Date(x.closedAt).getTime() < 20 * 3600e3).slice(0, 1))
        items.push({ id: `cls-${c.id}`, icon: Wallet, tone: c.uncounted ? 'amber' : Math.abs(c.diff || 0) >= 1 ? 'amber' : 'green', at: c.closedAt, title: c.uncounted ? L('দিনশেষ হয়নি — নিজে থেকে বন্ধ (গোনা হয়নি)', 'Day not counted — closed by itself') : L(`দিনশেষ — ${c.closedBy} বন্ধ করলেন`, `Day closed by ${c.closedBy}`), sub: L(`বিক্রি ${taka(Math.round((c.total || 0) - (c.returned || 0)))} · ${fmtNum(c.invoices || 0)}টা বিল · ${Math.abs(c.diff || 0) >= 1 ? `গরমিল ${taka(c.diff)}` : 'ক্যাশ মিলেছে'}`, `Sales ${taka(c.total || 0)} · diff ${taka(c.diff || 0)}`), to: `${P}/day-close` });
    // ড্রাগ লাইসেন্সের মেয়াদ — Settings promises "৬০ দিন আগে মনে করিয়ে দেওয়া হবে"; selling with an expired licence is the
    // inspection's first question. ≤ 60 days: a reminder; ≤ 15 days or expired: "now" (not quiet).
    {
        const exp = st.stk_settings?.profile?.licenseExpiry;
        const d = exp ? daysUntil(exp) : null;
        if (d != null && d <= 60)
            items.push({ ...(d > 15 ? { quiet: true } : {}), id: `lic-${exp}`, icon: AlertTriangle, tone: d <= 15 ? 'red' : 'amber', at: new Date().toISOString(), title: d < 0 ? L(`ড্রাগ লাইসেন্সের মেয়াদ শেষ — ${fmtNum(-d)} দিন আগে`, 'Drug licence expired') : L(`ড্রাগ লাইসেন্সের মেয়াদ ${fmtNum(d)} দিনে শেষ`, `Drug licence expires in ${d} days`), sub: L('নবায়ন করে নতুন তারিখ সেটিংয়ে দিন', 'Renew and put the new date in Settings'), to: `${P}/settings?sec=profile` });
    }
    // দিনশেষ বাকি: closing time passed, drawer still open, and this shop counts the drawer (has staff / owner's choice).
    if (st.register?.openedAt && st.register.status !== 'closed' && countRequiredOf(st) && new Date() >= closeAt(st)) {
        items.push({ id: `dc-${new Date().toDateString()}`, icon: Wallet, tone: 'amber', at: closeAt(st).toISOString(), title: L('দিনশেষ বাকি — ড্রয়ারের টাকা গুনে বন্ধ করুন', 'Day close pending — count the drawer'), sub: L(`বন্ধের সময় ${closeTimeOf(st)} পার হয়েছে। না গুনলে রাতে নিজে থেকে বন্ধ হবে, মালিক জানবেন।`, `Closing time ${closeTimeOf(st)} passed. If not counted it closes by itself and the owner is told.`), to: `${P}/day-close` });
    }
    // Care Desk: the online doctor's Rx came back to this counter → one tap loads it into POS.
    const cases = pharmacyCases(st);
    const rxCase = new Map(cases.filter((c) => c.status === 'rx_ready' && c.rxId).map((c) => [c.rxId, c]));
    for (const c of rxCase.values()) {
        const r = (st.prescriptions || []).find((x) => x.id === c.rxId);
        const doc = (st.doctors || []).find((d) => d.id === r?.doctorId)?.name || '';
        items.push({ id: `care-rx-${c.id}`, icon: Stethoscope, tone: 'violet', at: r?.issuedAt || c.openedAt, title: L(`Rx এসেছে — ${patient(c.patientId)}`, `Rx arrived — ${patient(c.patientId)}`), sub: `${doc} · ${L('এক চাপে বিক্রির পাতায়', 'One tap to POS')}`, to: c.source === 'direct' ? `${P}/doctor-booking` : `${P}/care-desk?case=${c.id}` });
    }
    for (const c of cases.filter((x) => followupDue(x))) {
        items.push({ quiet: !c.followUp.replyText, id: `care-fu-${c.id}-${c.followUp.status}`, icon: HeartPulse, tone: 'amber', at: c.followUp.repliedAt || c.followUp.due, title: L(`কেয়ার ফলো-আপ — ${patient(c.patientId)}`, `Care follow-up — ${patient(c.patientId)}`), sub: c.followUp.replyText ? `${L('রোগী', 'Patient')}: “${c.followUp.replyText}”` : L('আজ খোঁজ নেওয়ার দিন', 'Due today'), to: `${P}/care-desk?case=${c.id}` });
    }
    for (const r of (st.prescriptions || []).filter((r) => r.status === 'issued' && !rxCase.has(r.id) && (r.access || []).some((a) => a.grantee === 'shifa'))) {
        items.push({ quiet: true, id: `rx-${r.id}`, icon: FileText, tone: 'violet', at: r.issuedAt, title: L(`Rx অ্যাক্সেস পেয়েছেন — ${r.code}`, `Rx access granted — ${r.code}`), sub: `${patient(r.patientId)} · ${fmtNum(r.items.length)} ${L('ওষুধ', 'medicines')}`, to: `${P}/prescriptions` });
    }
    // Offline sale sold more than the stock the device knew → owner counts the shelf (POS offline sync).
    for (const a of (st.sales_stockAlerts || []).filter((x) => x.status === 'open')) {
        const med = st.medicines.find((m) => m.id === a.medicineId);
        items.push({
            id: `sa-${a.id}`, icon: AlertTriangle, tone: 'red', at: a.at,
            title: L(`স্টক মেলান — ${med?.brand || a.medicineId}`, `Check stock — ${med?.brand || a.medicineId}`),
            sub: L(`অফলাইন বিল ${a.invoiceId}: স্টকের চেয়ে ${a.short} ${med ? med.pack[med.pack.length - 1].unit : ''} বেশি বিক্রি — তাক গুনে ঠিক করুন`, `Offline bill ${a.invoiceId} sold ${a.short} more than stock — count the shelf`),
            to: `${P}/stock-count`,
        });
    }
    const low = st.medicines.filter((m) => {
        const q = st.stockOf(m.id);
        return q > 0 && q <= m.reorder;
    });
    const out = st.medicines.filter((m) => st.stockOf(m.id) <= 0);
    // Fast sellers (ABC top ~70% of sale value) that will not last until the next delivery — these lose customers.
    const fastOut = fastRunningOut(st);
    if (fastOut.length) items.push({ quiet: true, id: `fast-${fastOut.map((r) => r.m.id).join('.')}`, icon: AlertTriangle, tone: 'red', title: L(`বেশি বিক্রির ${fmtNum(fastOut.length)}টা ওষুধ শিগগির শেষ`, `${fastOut.length} fast sellers running out`), sub: fastOut.slice(0, 3).map((r) => `${r.m.brand} (${r.daysLeft < 1 ? 'আজ' : `${fmtNum(Math.round(r.daysLeft))} দিন`})`).join(', '), to: `${P}/stock?tab=speed` });
    // Next month's season (last 20 days of the month): stock up before the rush.
    const season = seasonOutlook(st);
    if (season.show) items.push({ quiet: true, id: `season-${season.month}-${season.todo.map((x) => x.m.id).join('.')}`, icon: TrendingUp, tone: 'violet', title: L(`${monthBn(season.month)}-এ চাহিদা বাড়বে — আগে থেকে রাখুন`, `Demand rises in ${monthBn(season.month)}`), sub: season.todo.slice(0, 3).map((x) => `${x.m.brand} +${fmtNum(x.upPct)}%`).join(', '), to: `${P}/stock?tab=speed` });
    // Festival coming (inside its own reminder window, something still to stock) — Ramadan, Eid, Puja, own events.
    for (const f of festivalOutlook(st).filter((x) => x.show)) items.push({ quiet: true, id: `fest-${f.id}-${f.start}-${f.todo.map((x) => x.m.id).join('.')}`, icon: PartyPopper, tone: 'amber', title: L(`${f.name} ${f.daysTo <= 0 ? 'চলছে' : `${fmtNum(f.daysTo)} দিন পরে`} — আগে থেকে রাখুন`, `${f.name} in ${f.daysTo} days — stock up`), sub: f.todo.slice(0, 3).map((x) => `${x.m.brand} +${fmtNum(Math.round(x.lift * 100))}%`).join(', '), to: `${P}/stock?tab=speed` });
    if (low.length) items.push({ quiet: true, id: `low-${low.map((m) => m.id).join('.')}`, icon: Boxes, tone: 'amber', title: L(`${fmtNum(low.length)}টা ওষুধ কম স্টকে`, `${low.length} medicines low on stock`), sub: low.slice(0, 3).map((m) => m.brand).join(', '), to: `${P}/stock?tab=low` });
    if (out.length) items.push({ quiet: true, id: `out-${out.map((m) => m.id).join('.')}`, icon: AlertTriangle, tone: 'red', title: L(`${fmtNum(out.length)}টা ওষুধ শেষ`, `${out.length} medicines out of stock`), sub: out.slice(0, 3).map((m) => m.brand).join(', '), to: `${P}/stock?tab=out` });
    // Expiry, step by step (Settings → স্টক ও মেয়াদ → "কত দিন আগে জানাবে", default 60 / 30 / 7):
    // a batch shows under the nearest stage it has reached, so the reminder comes back at each stage — time to sell
    // first or return it before it is lost. The id carries stage + batches, so a new stage is a new (unread) alert.
    const stages = [...(st.stk_settings?.inventory?.expiryStages || DEFAULT_EXPIRY_STAGES)].sort((x, y) => x - y);
    const medName = (id) => st.medicines.find((m) => m.id === id)?.brand || '';
    if (stages.length) {
        const groups = {};
        for (const b of st.batches || []) {
            const d = daysUntil(b.expiry);
            if (!(b.qty > 0) || d < 0 || d > stages[stages.length - 1]) continue;
            const stage = stages.find((x) => d <= x);
            (groups[stage] ||= []).push({ b, d });
        }
        for (const [stage, list] of Object.entries(groups)) {
            const value = list.reduce((acc, x) => acc + x.b.qty * (x.b.cost || 0), 0);
            const today = list.some((x) => x.d === 0);
            items.push({
                quiet: Number(stage) > 7, id: `exp-${stage}-${list.map((x) => x.b.id).join('.')}`, icon: CalendarClock, tone: Number(stage) <= 7 ? 'red' : Number(stage) <= 30 ? 'amber' : 'slate',
                title: L(`${fmtNum(list.length)}টা ব্যাচের মেয়াদ ${fmtNum(Number(stage))} দিনের মধ্যে শেষ${today ? ' (আজও আছে)' : ''} — ${taka(Math.round(value))}`, `${list.length} batches expire within ${stage} days — ${taka(Math.round(value))}`),
                sub: `${list.slice(0, 3).map((x) => medName(x.b.medicineId)).join(', ')}${list.length > 3 ? '…' : ''} · ${L('আগে বিক্রি করুন বা কোম্পানিকে ফেরত দিন', 'Sell first or return to the company')}`,
                to: `${P}/stock?tab=expiring`,
            });
        }
    }
    // Expiry day: the app took them off the shelf by itself — say so, and point to the return.
    const todayKey = new Date().toDateString();
    const goneToday = (st.sales_quarantine || []).filter((q) => q.auto && q.status === 'held' && new Date(q.at).toDateString() === todayKey);
    if (goneToday.length) items.push({ id: `exp-today-${goneToday.map((q) => q.id).join('.')}`, icon: AlertTriangle, tone: 'red', at: goneToday[0].at, title: L(`আজ মেয়াদ শেষ — ${fmtNum(goneToday.length)}টা ব্যাচ বিক্রি বন্ধ করা হয়েছে`, `Expired today — ${goneToday.length} batches taken off sale`), sub: `${goneToday.map((q) => medName(q.medicineId)).slice(0, 3).join(', ')} · ${L('কোম্পানিকে ফেরত দিন', 'Return to the company')}`, to: `${P}/expiry-claims` });
    // Expired / broken stock waiting in the shop for 30+ days — returns get harder the longer it waits.
    const stale = (st.sales_quarantine || []).filter((q) => q.status === 'held' && daysUntil(q.at) <= -30);
    if (stale.length) {
        const v = stale.reduce((acc, q) => acc + q.baseQty * (q.cost ?? st.medicines.find((m) => m.id === q.medicineId)?.cost ?? 0), 0);
        items.push({ quiet: true, id: `exp-stale-${stale.map((q) => q.id).join('.')}`, icon: AlertTriangle, tone: 'amber', title: L(`${taka(Math.round(v))}-এর নষ্ট মাল ৩০ দিনের বেশি পড়ে আছে`, `${taka(Math.round(v))} of bad stock waiting 30+ days`), sub: L('যত দেরি, কোম্পানি তত কম নেয় — এখনই ফেরত চালান করুন', 'The longer it waits, the less the company takes back'), to: `${P}/expiry-claims` });
    }
    for (const po of (st.purchaseOrders || []).filter((p) => p.pharmacyId === 'shifa' && p.status === 'dispatched')) {
        const sp = (st.suppliers || []).find((x) => x.id === po.supplierId)?.name || '';
        items.push({ id: `po-${po.id}`, icon: Truck, tone: 'blue', at: po.dispatchedAt || po.at, title: L(`সাপ্লায়ার মাল পাঠিয়েছে — ${po.id}`, `Supplier dispatched ${po.id}`), sub: `${sp} · ${L('মাল বুঝে নিন', 'Receive goods')}`, to: `${P}/buy-list?tab=receive` });
    }
    for (const r of (st.supplierRequests || []).filter((r) => r.pharmacyId === 'shifa' && (r.offers || []).some((o) => o.status === 'open'))) {
        items.push({ id: `of-${r.id}-${r.offers.length}`, icon: Tag, tone: 'brand', at: r.at, title: L(`${fmtNum(r.offers.length)}টা সাপ্লায়ার অফার — ${r.id}`, `${r.offers.length} supplier offers — ${r.id}`), sub: L('দাম মিলিয়ে একটা বেছে নিন', 'Compare and accept'), to: `${P}/buy-list?tab=offers` });
    }
    // Admin decided on a medicine this shop wrote itself — told once (read state by id), for a week
    const REV_BN = { approved: 'সবার লিস্টে উঠেছে', merged: 'লিস্টের ওষুধের সাথে মেলানো হয়েছে', private: 'শুধু আপনার দোকানের জন্য রাখা হয়েছে', rejected: 'সবার লিস্টে নেওয়া হয়নি' };
    for (const m of (st.medicines || []).filter((x) => x.review?.at && Date.now() - new Date(x.review.at).getTime() < 7 * 864e5)) {
        items.push({ quiet: true, id: `rev-${m.id}-${m.review.status}`, icon: Boxes, tone: m.review.status === 'rejected' ? 'red' : 'brand', at: m.review.at, title: L(`${m.brand} — ${REV_BN[m.review.status] || ''}`, `${m.brand} — Admin decided`), sub: m.review.note ? `${L('কারণ', 'Reason')}: ${m.review.note}` : L('অ্যাডমিন যাচাই করেছেন', 'Reviewed by Admin'), to: `${P}/medicines?med=${m.id}` });
    }
    // only this shop's own customers (a doctor's follow-ups of other patients are not the counter's work)
    const dg = (x) => String(x || '').replace(/D/g, '');
    const phones = new Set((st.customers || []).map((c) => dg(c.phone)).filter(Boolean));
    const ours = (pid) => phones.has(dg((st.patients || []).find((p) => p.id === pid)?.phone));
    for (const f of (st.followups || []).filter((f) => f.status === 'scheduled' && daysUntil(f.due) <= 5 && ours(f.patientId))) {
        const d = daysUntil(f.due);
        const when = d < 0 ? L(`${fmtNum(-d)} দিন পেরিয়েছে`, `${-d} days overdue`) : d === 0 ? L('আজ', 'today') : L(`${fmtNum(d)} দিনের মধ্যে`, `in ${d} days`);
        items.push({ quiet: true, id: `fu-${f.id}`, icon: HeartPulse, tone: 'violet', title: L(`ফলো-আপ বাকি — ${patient(f.patientId)}`, `Follow-up due — ${patient(f.patientId)}`), sub: L(`${when} · রিফিল লাগতে পারে`, `${when} · may need refill`), to: `${P}/customers` });
    }
    const overdue = st.customers.filter((c) => c.due > 0 && c.since && daysUntil(c.since) <= -30);
    if (overdue.length) items.push({ quiet: true, id: `due-${overdue.map((c) => c.id).join('.')}`, icon: HandCoins, tone: 'amber', title: L(`${fmtNum(overdue.length)} জনের বাকি ৩০ দিনের বেশি`, `${overdue.length} customers due over 30 days`), sub: overdue.map((c) => `${c.name} ${taka(c.due)}`).join(', '), to: `${P}/customers` });
    return items.map((it) => (it.perm || !permOf(it.id) ? it : { ...it, perm: permOf(it.id) }));
}

export const pharmacyShell = {
    session: true, // requires login (/login); menu gated by session role / plan / add-ons
    outlets: true, // topbar outlet switcher from stk_outlets
    search,
    notifications,
    // the top bar keeps only what is used every day: "আজ" (owner: "mal kena header a lagbe na — daily toh r mal kene na";
    // মাল কেনা stays in the menu, on home and from the buy list)
    actions: [{ label: 'Today', bn: 'আজ', to: `${P}/today`, icon: CalendarCheck }],
    primaryRoles: SELLERS,
    primaryBn: 'নতুন বিক্রি',
};
