import { userFor } from '../../lib/auth';
import { lazy } from 'react';
import { Navigate, Route, useLocation } from 'react-router-dom';
import { Store } from 'lucide-react';
import AppShell, { PausedPage } from '../../ui/AppShell';
import SupplierPeekHost from './SupplierPeek';
import { CustomerPeekHost } from './CustomerPeek';
import { QuickButton } from './QuickSheet';
import { pharmacy } from '../../mock/data';
import { pharmacyMenu, pharmacyBottomNav } from './menu';
import OutletGate from './OutletGate';
import { applyPlanMenu } from '../../lib/planMenus';
import { useStore } from '../../mock/store';
import OpenAiRoute from '../../ui/ai/OpenAiRoute';
import { planRankOf, planOf } from '../../lib/planList';

// Pages load on first visit (code splitting) — the first screen downloads only what it shows.
/** An old page that is now a tab somewhere else → go there, keeping its own query (?inv=, ?med=, ?purchase=, ?tab=…). */
function MovedTo({ path, k = 'view', v, extra }) {
    const q = new URLSearchParams(useLocation().search);
    q.set(k, v);
    Object.entries(extra || {}).forEach(([a, b]) => !q.get(a) && q.set(a, b));
    return <Navigate to={`/pharmacy/${path}?${q}`} replace />;
}
/** Old "পারচেজ ফেরত" / "মেয়াদ ক্লেইম" links → that tab of কেনার খাতা. */
const ToLedger = ({ view }) => <MovedTo path="purchase-history" v={view} />;
/** Old "অর্ডার ও মাল বুঝে নেওয়া" page → its tabs inside the one order page (কেনার লিস্ট ও অর্ডার); ?tab / ?grn kept. */
function ToOrders() {
    const q = new URLSearchParams(useLocation().search);
    if (!q.get('tab')) q.set('tab', 'po');
    return <Navigate to={`/pharmacy/buy-list?${q}`} replace />;
}

const Dashboard = lazy(() => import('./Dashboard'));
const Pos = lazy(() => import('./Pos'));
const Sales = lazy(() => import('./Sales'));
const HeldSales = lazy(() => import('./HeldSales'));
const DayClose = lazy(() => import('./DayClose'));
const Medicines = lazy(() => import('./Medicines'));
const PriceUpdate = lazy(() => import('./PriceUpdate'));
const Labels = lazy(() => import('./Labels'));
const ImportData = lazy(() => import('./ImportData'));
const Purchase = lazy(() => import('./Purchase'));
const Suppliers = lazy(() => import('./Suppliers'));
const SupplierProfile = lazy(() => import('./SupplierProfile')); // one supplier, everything with it
const FindSuppliers = lazy(() => import('./market/FindSuppliers'));
const AutoOrderPage = lazy(() => import('./RestockRules').then((m) => ({ default: m.AutoOrderPage })));
const ShopsPage = lazy(() => import('./ShopLending').then((m) => ({ default: m.ShopsPage })));
const Inbox = lazy(() => import('../../ui/Inbox'));
const BuyList = lazy(() => import('./BuyList'));
const NewOrder = lazy(() => import('./BuyList').then((m) => ({ default: m.NewOrder })));
const Stock = lazy(() => import('./Stock'));
const StockMatch = lazy(() => import('./StockMatch'));
const Movements = lazy(() => import('./Movements'));
const Transfers = lazy(() => import('./Transfers'));
const Requests = lazy(() => import('./Requests'));
const StockNetwork = lazy(() => import('./StockNetwork'));
const Customers = lazy(() => import('./Customers'));
const CustomerProfile = lazy(() => import('./CustomerProfile')); // one customer, everything with them (quick view = CustomerPeek drawer)
const Vitals = lazy(() => import('./Vitals'));
const LabBooking = lazy(() => import('./LabBooking'));
const RxInbox = lazy(() => import('./RxInbox'));
const RxScan = lazy(() => import('./RxScan'));
const CareDesk = lazy(() => import('./CareDesk'));
const PatientRecords = lazy(() => import('./PatientRecords'));
const DoctorBooking = lazy(() => import('./DoctorBooking'));
const Chamber = lazy(() => import('./Chamber'));
const CareReport = lazy(() => import('./CareReport'));
const OnlineOrders = lazy(() => import('./OnlineOrders'));
const Packets = lazy(() => import('./Packets'));
const Handover = lazy(() => import('./Handover'));
const DoctorNetwork = lazy(() => import('./DoctorNetwork'));
const Finance = lazy(() => import('./Finance'));
const Reports = lazy(() => import('./Reports'));
const SalesBook = lazy(() => import('./SalesBook'));
const MedLedgerPage = lazy(() => import('./MedLedgerPage'));
const Staff = lazy(() => import('./Staff'));
const StaffProfile = lazy(() => import('./StaffProfile'));
const Learning = lazy(() => import('./Learning'));
const Settings = lazy(() => import('./Settings'));
const Quotations = lazy(() => import('./Quotations'));
const CatalogLists = lazy(() => import('./CatalogLists'));
const PurchaseHistory = lazy(() => import('./PurchaseHistory'));
const Registers = lazy(() => import('./Registers'));
const ProfitLoss = lazy(() => import('./ProfitLoss'));
const Assistant = lazy(() => import('./Assistant'));
const Planner = lazy(() => import('./Planner'));
const Attendance = lazy(() => import('./Attendance'));
const Today = lazy(() => import('./Today.jsx')); // full name: never mix with a lower-case "today" file on Windows

const portal = {
    home: '/pharmacy',
    title: 'Pharmacy Portal',
    brand: pharmacy.name,
    subtitle: pharmacy.outlet,
    icon: Store,
    menu: pharmacyMenu,
    bottomNav: pharmacyBottomNav,
    primary: { to: '/pharmacy/pos', label: 'New Sale' },
    user: pharmacy.user,
    searchPlaceholder: 'ওষুধ, কাস্টমার, ইনভয়েস খুঁজুন…',
    inbox: { to: '/pharmacy/messages', side: 'pharmacy' }, // 💬 in the top bar
    topExtra: <QuickButton />, // ⚡ দ্রুত কাজ — বাকি আদায়, খরচ, নেই লিখে রাখা (QuickSheet.jsx)
};

/** POS lives outside the shell — a person paused by a smaller plan (lib/seats.js) is stopped here too. */
function SeatGate({ children }) {
    const st = useStore();
    if (!userFor(st, 'pharmacy').paused) return children;
    return <PausedPage text={`দোকান এখন “${planOf(st, 'pharmacy', st.stk_plan?.current || 'starter')?.name}” প্ল্যানে — আপনার লগইন আপাতত বন্ধ। মালিক আবার চালু করলে বা বড় প্ল্যান নিলে বিক্রি করতে পারবেন; আপনার হিসাব সব আছে।`} />;
}

/** The shell with Admin's plan per menu item applied (lib/planMenus.js) — the rest of the portal object is fixed. */
import { PracticeBanner } from './FirstDay';

function PharmacyShell() {
    const st = useStore();
    const map = st.plan_menus?.pharmacy;
    // plan lock by position in Admin's plan list; "প্ল্যান দেখুন" → the plan cards in Settings
    const planAcc = { planRank: planRankOf(st, 'pharmacy', st.stk_plan?.current || 'starter') };
    // SupplierPeekHost: the one supplier quick drawer (+ pay drawer) every supplier tap opens
    return (
        <>
            <AppShell portal={{ ...portal, banner: <PracticeBanner />, menu: applyPlanMenu(pharmacyMenu, 'pharmacy', map, st), bottomNav: applyPlanMenu(pharmacyBottomNav, 'pharmacy', map, st), planAcc, planTo: '/pharmacy/settings?sec=subscription', pausedText: `দোকান এখন “${planOf(st, 'pharmacy', st.stk_plan?.current || 'starter')?.name}” প্ল্যানে — এতে কম জন ঢুকতে পারেন, তাই আপনার লগইন আপাতত বন্ধ। মালিক আপনাকে আবার চালু করলে বা বড় প্ল্যান নিলে ঢুকতে পারবেন; আপনার বিক্রি, হাজিরা আর বেতনের হিসাব সব আছে।` }} />
            <SupplierPeekHost />
            <CustomerPeekHost />
        </>
    );
}

// POS is full-screen (outside the shell); everything else lives inside it.
// OutletGate: pages that work on ONE shop's stock / cash ask for the outlet in the owner's "সব আউটলেট" view
// (and selling pages send a warehouse to transfers).
export const pharmacyRoutes = [
    <Route key="pos" path="/pharmacy/pos" element={<SeatGate><OutletGate sell standalone><Pos /></OutletGate></SeatGate>} />,
    <Route key="shell" path="/pharmacy" element={<PharmacyShell />}>
        <Route index element={<Dashboard />} />
        <Route path="today" element={<Today />} />
        <Route path="sales" element={<Sales />} />
        <Route path="held" element={<OutletGate sell><HeldSales /></OutletGate>} />
        {/* a tab of বিক্রির খাতা; the "ফেরত" door (home tile, help) opens the return drawer on it (ret=new) */}
        <Route path="returns" element={<MovedTo path="sales" v="returns" extra={{ ret: 'new' }} />} />
        <Route path="day-close" element={<OutletGate sell><DayClose /></OutletGate>} />
        <Route path="medicines" element={<Medicines />} />
        <Route path="medicines/new" element={<Navigate to="/pharmacy/medicines?add=1" replace />} /> {/* old link → the one "ওষুধ যোগ" drawer */}
        <Route path="packaging" element={<MovedTo path="catalog" k="tab" v="units" />} /> {/* a tab of লিস্ট সেটআপ now */}
        <Route path="price-update" element={<PriceUpdate />} />
        <Route path="labels" element={<Labels />} />
        <Route path="import" element={<ImportData />} />
        <Route path="purchase" element={<OutletGate><Purchase /></OutletGate>} />
        <Route path="purchase-orders" element={<ToOrders />} /> {/* tabs of the one order page now */}
        {/* old pages → tabs of কেনার খাতা (query kept: ?purchase=, ?tab=challan, ?list=1) */}
        <Route path="purchase-returns" element={<ToLedger view="returns" />} />
        <Route path="expiry-claims" element={<ToLedger view="claims" />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="suppliers/:id" element={<SupplierProfile />} />
        <Route path="find-suppliers" element={<FindSuppliers />} />
        <Route path="auto-order" element={<AutoOrderPage />} /> {/* set once — its own page (owner 2026-11-24) */}
        <Route path="shops" element={<ShopsPage />} /> {/* পাশের দোকান — every plan */}
        <Route path="messages" element={<Inbox side="pharmacy" />} />
        <Route path="buy-list" element={<BuyList />} />
        <Route path="buy-list/new" element={<NewOrder />} />
        <Route path="stock" element={<Stock />} />
        <Route path="adjustments" element={<MovedTo path="stock-count" v="adjust" />} /> {/* a tab of স্টক মেলানো now */}
        <Route path="stock-count" element={<OutletGate><StockMatch /></OutletGate>} />
        <Route path="movements" element={<OutletGate><Movements /></OutletGate>} />
        <Route path="transfers" element={<Transfers />} />
        <Route path="requests" element={<Requests />} />
        <Route path="stock-network" element={<StockNetwork />} />
        <Route path="customers" element={<Customers />} />
        <Route path="customers/:id" element={<CustomerProfile />} />
        <Route path="vitals" element={<Vitals />} />
        <Route path="lab" element={<LabBooking />} />
        <Route path="prescriptions" element={<RxInbox />} />
        {/* old link → the প্রেসক্রিপশন page with the paper-scan popup open (no separate page) */}
        <Route path="rx-scan" element={<Navigate to="/pharmacy/prescriptions?scan=1" replace />} />
        <Route path="care-desk" element={<CareDesk />} />
        <Route path="patient-history" element={<PatientRecords />} />
        <Route path="doctor-booking" element={<DoctorBooking />} />
        <Route path="chamber" element={<Chamber />} />
        <Route path="packets" element={<Packets />} />
        <Route path="handover" element={<Handover />} />
        <Route path="care-report" element={<CareReport />} />
        <Route path="online-orders" element={<OnlineOrders />} />
        <Route path="doctors" element={<DoctorNetwork />} />
        <Route path="finance" element={<Finance />} />
        <Route path="reports" element={<Reports />} />
        <Route path="sales-book" element={<SalesBook />} />
        <Route path="sales-book/med/:id" element={<MedLedgerPage />} />
        <Route path="staff" element={<Staff />} />
        <Route path="staff/:id" element={<StaffProfile />} />
        <Route path="learning" element={<Learning />} />
        <Route path="settings" element={<Settings />} />
        <Route path="quotations" element={<Quotations />} />
        <Route path="catalog" element={<CatalogLists />} />
        <Route path="purchase-history" element={<PurchaseHistory />} />
        <Route path="registers" element={<Registers />} />
        <Route path="profit-loss" element={<ProfitLoss />} />
        {/* the business assistant is now the one AI's "দোকানের হিসাব" (same answers, in the drawer) */}
        <Route path="assistant" element={<OpenAiRoute to="/pharmacy" ctx={{ topic: 'shop' }} />} />
        <Route path="planner" element={<Planner />} />
        <Route path="attendance" element={<Attendance />} />
    </Route>,
];
