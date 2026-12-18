import { lazy, useEffect } from 'react';
// Owner: Agent F. Supplier portal (mobile-first, MRs use phones) — exports an ARRAY of <Route> elements.
import { Route, useSearchParams } from 'react-router-dom';
import { House, Radar, MapPinned, Package, Store, Wallet, Truck, MessagesSquare, Boxes, ClipboardList } from 'lucide-react';
import OrgStaffPage from '../../ui/OrgStaffPage';
import LearnHub from '../../ui/LearnHub';
import { useStore } from '../../mock/store';
import { supplierHas, menuKey } from '../../mock/slices/supplierOps';
import { planOf, planRankOf } from '../../lib/planList';
import { supplierMenu as menu } from './menu';
import Messages from './Messages';
import AppShell from '../../ui/AppShell';
import PharmacyPeekHost from './PharmacyPeek';
import { TodayTopLink } from '../../ui/DayPage';
import Dashboard from './Dashboard';
import Offers from './Offers';
import Orders from './Orders';
import Pharmacies from './Pharmacies';
import Catalog from './Catalog';
import Finance from './Finance';
import Team from './Team';
import Insights from './Insights';
import Deals from './Deals';

// Pages load on first visit (code splitting) — the first screen downloads only what it shows.
const SupplierStock = lazy(() => import('./Stock'));
const NewOrder = lazy(() => import('./NewOrder')); // অর্ডার নিন — a page (TakeOrder.jsx)
const Companies = lazy(() => import('./Companies'));
const PharmacyProfile = lazy(() => import('./PharmacyProfile')); // one pharmacy, everything with it
const TradeBook = lazy(() => import('./TradeBook')); // কেনা-বেচার হিসাব — owner / office (menu: রিপোর্ট)
const DeliveryRoute = lazy(() => import('./Route'));
const DemandFeed = lazy(() => import('./DemandFeed'));
const ServiceAreas = lazy(() => import('./ServiceAreas'));
const FindPharmacies = lazy(() => import('./FindPharmacies'));
const OrderTalk = lazy(() => import('./OrderTalk'));
const Restock = lazy(() => import('./Restock'));
const MrDay = lazy(() => import('./MrDay'));
const SupplierToday = lazy(() => import('./SupplierToday.jsx'));
const SupplierSettings = lazy(() => import('./Settings'));
// মাঠের খাতা (one person, employer not on the app) — the same doors, a simpler page body for its own workbook
const FieldHome = lazy(() => import('../field/Home'));
const FieldShops = lazy(() => import('../field/Shops'));
const FieldToday = lazy(() => import('../field/Today'));

/** Same URL, same menu door — the page body follows the workspace kind. */
function ByWs({ team, field }) {
    return useStore().sup_ws === 'field' ? field : team;
}

const S = '/supplier';

// Role gates (orgStaff ORG_ROLES.supplier): owner passes everything; MR / delivery / godown see a short phone menu.
const ORD = ['owner', 'office', 'manager', 'mr', 'godown'];

// the sidebar lives in ./menu.js (Admin → সাপ্লায়ারের প্ল্যান reads the same list)

// First 4 visible win: owner → হোম · চাহিদা · অর্ডার · ফার্মেসি; MR → হোম · চাহিদা · মেসেজ · অর্ডার;
// delivery → হোম · রুট; godown → হোম · অর্ডার · স্টক.
const bottomNav = [
    { label: 'হোম', en: 'Home', icon: House, to: S, end: true },
    { label: 'ভিজিট', en: 'Visits', icon: MapPinned, to: `${S}/visits`, roles: ['mr'] },
    { label: 'দাম চেয়েছে', en: 'Price asked', icon: Radar, to: `${S}/demand`, perm: 'demand' },
    { label: 'মেসেজ', en: 'Messages', icon: MessagesSquare, to: `${S}/messages`, roles: ['mr'] },
    { label: 'অর্ডার', en: 'Orders', icon: Package, to: `${S}/orders`, roles: ORD },
    { label: 'রুট', en: 'Route', icon: Truck, to: `${S}/route`, roles: ['delivery'] },
    { label: 'স্টক', en: 'Stock', icon: Boxes, to: `${S}/stock`, roles: ['godown'] },
    { label: 'ফার্মেসি', en: 'Pharmacies', icon: Store, to: `${S}/pharmacies`, perm: 'all_shops' },
];

// Plan → extra doors (sup_planFeatures, editable later in Admin). A door the plan lacks leaves the work menu and its
// link shows "… প্ল্যানে আছে — প্ল্যান দেখুন" (→ সেটিংস → প্ল্যান). Keys: menuKey(); SUPPLIER_DAILY is never gated.
const withPlan = (items, st) =>
    items.map((m) => {
        const key = menuKey(m);
        const need = !supplierHas(st, key) ? st.sup_planFeatures[key] : null;
        const out = need ? { ...m, tierRank: planRankOf(st, 'supplier', need), tierName: planOf(st, 'supplier', need)?.name } : m;
        return m.children ? { ...out, children: withPlan(m.children, st) } : out;
    });

// মাঠের খাতা: three doors (the menu above already shrinks to them by key; the bottom bar is layout)
const fieldNav = [
    { label: 'হোম', en: 'Home', icon: House, to: S, end: true },
    { label: 'দোকান ও বাকি', en: 'Shops & due', icon: Store, to: `${S}/pharmacies` },
    { label: 'আজকের হিসাব', en: "Today's account", icon: Wallet, to: `${S}/today` },
];

function SupplierShell() {
    const st = useStore();
    const { sup_ws, sup_switchWs, field_ws } = st;
    const pkg = planOf(st, 'supplier', st.sup_package || 'business') || { name: '' };
    const [params] = useSearchParams();
    const want = params.get('ws');
    useEffect(() => {
        if (want === 'field' || want === 'team') sup_switchWs(want); // demo: PortalHome cards open one workspace or the other
    }, [want]); // eslint-disable-line react-hooks/exhaustive-deps
    if (sup_ws === 'field') {
        const portal = {
            org: 'supplier',
            home: S,
            title: 'Supplier Portal',
            brand: field_ws.employer.name,
            subtitle: `${field_ws.name} · ${field_ws.role === 'delivery' ? st.L('ডেলিভারি', 'Delivery') : 'MR'} · ${st.L('মাঠের খাতা', 'Field book')}`,
            icon: Truck,
            menu,
            bottomNav: fieldNav,
            user: { name: field_ws.name },
            searchPlaceholder: st.L('দোকান, ওষুধ খুঁজুন…', 'Search shops, medicines…'),
        };
        return <AppShell portal={portal} />;
    }
    const portal = {
        org: 'supplier',
        home: S,
        title: 'Supplier Portal',
        brand: 'Rahman Medicine',
        subtitle: st.L(`রহমান মেডিসিন ডিস্ট্রিবিউশন · ${pkg.name} প্ল্যান`, `Rahman Medicine Distribution · ${pkg.name} plan`),
        icon: Truck,
        menu: withPlan(menu, st),
        planAcc: { planRank: planRankOf(st, 'supplier', st.sup_package || 'business'), hideLocked: true },
        planTo: `${S}/settings`,
        pausedText: st.L(`রহমান মেডিসিন এখন “${pkg.name}” প্ল্যানে — এতে শুধু মালিক ঢোকেন। মালিক বড় প্ল্যান নিলে আবার ঢুকতে পারবেন; আপনার অর্ডার, টাকা আর দোকানের হিসাব সব আছে।`, `Rahman Medicine is now on the “${pkg.name}” plan — only the owner can enter. When the owner takes a bigger plan you can enter again; your orders, money and shop accounts are all kept.`),
        bottomNav,
        user: { name: 'Mokhlesur Rahman' },
        searchPlaceholder: st.L('ফার্মেসি, ওষুধ, অর্ডার খুঁজুন…', 'Search pharmacies, medicines, orders…'),
        inbox: { to: `${S}/messages`, side: 'supplier' }, // 💬 in the top bar
        shell: { notifications: supplierBell }, // 🔔 was always empty
        topExtra: <TodayTopLink to={`${S}/today`} />, // 📅 আজ — the day page (ui/DayPage.jsx)
    };
    // PharmacyPeekHost: the one quick drawer every pharmacy name opens (PharmacyLink, the list)
    return (
        <>
            <AppShell portal={portal} />
            <PharmacyPeekHost />
        </>
    );
}

/**
 * The supplier's bell (was always empty): shops' order lists waiting for an answer (with how long), a shop's counter
 * price, app orders not yet sent, shops asking to connect, payments the shop confirmed or disputed. In-app only.
 */
function supplierBell(st) {
    const day = 864e5;
    const recent = (iso, ms) => iso && Date.now() - new Date(iso) < ms;
    const L = st.L;
    const bn = (v) => (st.lang === 'en' ? String(v) : String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]));
    const shop = (pid, oid) => (st.networkPharmacies || []).find((p) => p.id === pid)?.name || (st.supplierOutletBook || []).find((o) => o.id === oid || o.id === pid)?.name || L('ফার্মেসি', 'Pharmacy');
    const mins = (iso) => Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
    const items = [];
    for (const d of (st.dl_deals || []).filter((x) => ['sent', 'countered'].includes(x.status)))
        items.push({
            id: `dl-${d.id}-${d.status}-${d.round || 1}`, icon: ClipboardList, tone: d.status === 'countered' ? 'amber' : 'brand', at: d.updatedAt || d.at,
            title: d.status === 'countered' ? L(`${shop(d.pharmacyId, d.outletId)} অন্য দাম চেয়েছে`, `${shop(d.pharmacyId, d.outletId)} asked a different price`) : L(`${shop(d.pharmacyId, d.outletId)}-এর অর্ডার লিস্ট — উত্তর দিন`, `${shop(d.pharmacyId, d.outletId)} order list — reply`),
            sub: L(`${bn(d.lines.length)}টা ওষুধ · ${mins(d.updatedAt || d.at) < 60 ? `${bn(mins(d.updatedAt || d.at))} মিনিট` : `${bn(Math.round(mins(d.updatedAt || d.at) / 60))} ঘণ্টা`} ধরে অপেক্ষায়`, `${d.lines.length} medicines · waiting ${mins(d.updatedAt || d.at) < 60 ? `${mins(d.updatedAt || d.at)} min` : `${Math.round(mins(d.updatedAt || d.at) / 60)} h`}`), to: `${S}/order-talk`,
        });
    for (const p of (st.purchaseOrders || []).filter((x) => x.status === 'ordered' && !x.dispatchedAt && !x.offApp && recent(x.at, 3 * day)))
        items.push({ id: `po-${p.id}`, icon: Package, tone: 'brand', at: p.at, title: L(`অর্ডার ${p.id} — পাঠাতে হবে`, `Order ${p.id} — to send`), sub: L(`${shop(p.pharmacyId, p.outletId)} · ${bn((p.lines || []).length)}টা আইটেম`, `${shop(p.pharmacyId, p.outletId)} · ${(p.lines || []).length} items`), to: `${S}/orders` });
    for (const j of (st.sup_joinRequests || []).filter((x) => x.status === 'pending'))
        items.push({ id: `jr-${j.id}`, icon: Store, tone: 'green', at: j.at, title: L(`${shop(j.pharmacyId)} যুক্ত হতে চায়`, `${shop(j.pharmacyId)} wants to connect`), sub: j.note || L('রাজি হলে সরাসরি অর্ডার দিতে পারবে', 'If you agree, they can order directly'), to: `${S}/pharmacies` });
    for (const c of (st.sup_collections || []).filter((x) => x.status === 'disputed' || (x.status === 'confirmed' && recent(x.confirmedAt, day))))
        items.push({ id: `col-${c.id}-${c.status}`, icon: Wallet, tone: c.status === 'disputed' ? 'red' : 'green', at: c.confirmedAt || c.at, title: c.status === 'disputed' ? L(`${c.pharmacy} টাকার হিসাব মানেনি`, `${c.pharmacy} disputed the payment`) : L(`${c.pharmacy} টাকা পাওয়া নিশ্চিত করেছে`, `${c.pharmacy} confirmed the payment`), sub: `৳${bn(c.amount)} · ${c.by || ''}`, to: `${S}/finance` });
    return items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** Learn page — title read at render so the language switch applies. */
function SupplierLearn() {
    const { L } = useStore();
    return <LearnHub portal="supplier" audience="supplier" title={L('শেখা ও পণ্য তথ্য', 'Learn & product info')} subtitle={L('ওষুধ কী কাজ করে, পার্শ্বপ্রতিক্রিয়া — ফার্মেসিকে সৎভাবে বোঝাতে; MR ও ডিস্ট্রিবিউশনের কোর্স', 'What a medicine does, side effects — to explain honestly to pharmacies; MR and distribution courses')} />;
}

export const supplierRoutes = [
    <Route key="supplier" path={S} element={<SupplierShell />}>
        <Route index element={<ByWs team={<Dashboard />} field={<FieldHome />} />} />
        <Route path="demand" element={<DemandFeed />} />
        <Route path="offers" element={<Offers />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/new" element={<NewOrder />} />
        <Route path="pharmacies" element={<ByWs team={<Pharmacies />} field={<FieldShops />} />} />
        <Route path="pharmacies/:id" element={<PharmacyProfile />} />
        <Route path="find-pharmacies" element={<FindPharmacies />} />
        <Route path="order-talk" element={<OrderTalk />} />
        <Route path="restock" element={<Restock />} />
        <Route path="visits" element={<MrDay />} />
        <Route path="today" element={<ByWs team={<SupplierToday />} field={<FieldToday />} />} />
        <Route path="stock" element={<SupplierStock />} />
        <Route path="staff" element={<OrgStaffPage org="supplier" />} />
        <Route path="messages" element={<Messages />} />
        <Route path="companies" element={<Companies />} />
        <Route path="route" element={<DeliveryRoute />} />
        <Route path="catalog" element={<Catalog />} />
        <Route path="deals" element={<Deals />} />
        <Route path="finance" element={<Finance />} />
        <Route path="trade-book" element={<TradeBook />} />
        <Route path="learn" element={<SupplierLearn />} />
        <Route path="areas" element={<ServiceAreas />} />
        <Route path="team" element={<Team />} />
        <Route path="insights" element={<Insights />} />
        <Route path="settings" element={<SupplierSettings />} />
    </Route>,
];

// menu exported for checks (docs/cross/ui-by-permission.md)
export { supplierMenu } from './menu';
