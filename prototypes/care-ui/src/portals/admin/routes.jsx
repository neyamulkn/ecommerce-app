import { lazy } from 'react';
// Owner: Agent F. Platform Admin portal — exports an ARRAY of <Route> elements.
import { Navigate, Route, useSearchParams } from 'react-router-dom';
import {
    LayoutDashboard, House, Building2, BadgeCheck, Pill, MapPin, CreditCard, Network, ShoppingBag, Bot, LifeBuoy, BarChart3, Settings, ShieldCheck, MessagesSquare, UsersRound,
} from 'lucide-react';
import AppShell from '../../ui/AppShell';
import Dashboard from './Dashboard';
import Organizations from './Organizations';
import Verification from './Verification';
import Billing from './Billing';
import Marketplace from './Marketplace';
import Support from './Support';
import Reports from './Reports';
// Settings — same shape and URL as the core site (/admin/settings?tab=business-options …); the old সিস্টেম page redirects
const SettingsPage = lazy(() => import('./Settings'));
function OldSystem() {
    const [params] = useSearchParams();
    const tab = { lists: 'business-options' }[params.get('tab')] || params.get('tab');
    return <Navigate to={`${A}/settings${tab ? `?tab=${tab}` : ''}`} replace />;
}

// Pages load on first visit (code splitting) — the first screen downloads only what it shows.
const MedicineMaster = lazy(() => import('./MedicineMaster'));
const Locations = lazy(() => import('./Locations'));
const FeesPlans = lazy(() => import('./FeesPlans'));
const NetworkGrowth = lazy(() => import('./NetworkGrowth'));
const AiManagement = lazy(() => import('./AiManagement'));
const CommunityModeration = lazy(() => import('./CommunityModeration'));
const CommunityPulse = lazy(() => import('./CommunityPulse'));
const Team = lazy(() => import('./Team'));

const A = '/admin';
const t = (path, tab) => `${A}/${path}?tab=${tab}`;

// label = English (search + lang=en), bn = shown first.
const menu = [
    { label: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard, to: A },
    {
        label: 'Organizations', bn: 'প্রতিষ্ঠান', icon: Building2,
        children: [
            { label: 'Pharmacies', bn: 'ফার্মেসি', to: t('orgs', 'pharmacies') },
            { label: 'Suppliers', bn: 'সাপ্লায়ার', to: t('orgs', 'suppliers') },
            { label: 'Doctors / Providers', bn: 'ডাক্তার / সেবাদাতা', to: t('orgs', 'doctors') },
            { label: 'Partners', bn: 'পার্টনার', to: t('orgs', 'partners') },
        ],
    },
    { label: 'Verification', bn: 'যাচাই', icon: BadgeCheck, to: `${A}/verification` },
    {
        label: 'Medicine Master', bn: 'ওষুধের লিস্ট', icon: Pill,
        children: [
            { label: 'Medicines', bn: 'ওষুধ', to: t('master', 'medicines') },
            { label: 'Categories', bn: 'ক্যাটাগরি', to: t('master', 'categories') },
            { label: 'Generics', bn: 'জেনেরিক', to: t('master', 'generics') },
            { label: 'Manufacturers', bn: 'কোম্পানি', to: t('master', 'manufacturers') },
            { label: 'Forms · Units · Packaging', bn: 'ধরন · একক · প্যাকেট', to: t('master', 'units') },
            { label: 'Pharmacy Submissions', bn: 'ফার্মেসির জমা', to: t('master', 'submissions') },
            { label: 'DGDA Import · MRP', bn: 'DGDA ইমপোর্ট · MRP', to: t('master', 'mrp') },
        ],
    },
    {
        label: 'Location Master', bn: 'এলাকা', icon: MapPin,
        children: [
            { label: 'Division → Area', bn: 'বিভাগ → এলাকা', to: t('locations', 'tree') },
            { label: 'New area requests', bn: 'নতুন এলাকা/বাজার', to: t('locations', 'queue') },
            { label: 'Zones', bn: 'জোন', to: t('locations', 'zones') },
        ],
    },
    {
        label: 'Subscriptions & Billing', bn: 'বিলিং', icon: CreditCard,
        children: [
            { label: 'Plans & Add-ons', bn: 'প্ল্যান ও অ্যাড-অন', to: t('billing', 'plans') },
            { label: 'Usage & cost', bn: 'ব্যবহার ও খরচ', to: t('billing', 'usage') },
            { label: 'Fees & rules', bn: 'ফি ও নিয়ম', to: `${A}/fees` },
            { label: 'Subscriptions', bn: 'সাবস্ক্রিপশন', to: t('billing', 'subscriptions') },
            { label: 'Invoices', bn: 'ইনভয়েস', to: t('billing', 'invoices') },
            { label: 'Coupons · SaaS Credit', bn: 'কুপন · ক্রেডিট', to: t('billing', 'coupons') },
            { label: 'SMS credit · Gateway', bn: 'SMS ক্রেডিট · গেটওয়ে', to: t('billing', 'sms') },
        ],
    },
    { label: 'Network Growth', bn: 'নেটওয়ার্ক বৃদ্ধি', icon: Network, to: `${A}/growth` },
    { label: 'Marketplace', bn: 'মার্কেটপ্লেস', icon: ShoppingBag, to: `${A}/marketplace` },
    {
        label: 'AI Management', bn: 'AI', icon: Bot, plan: 'Add-on',
        children: [
            { label: 'Safety Rules', bn: 'নিরাপত্তা নিয়ম', to: t('ai', 'safety') },
            { label: 'Triage Protocols', bn: 'ট্রায়াজ প্রোটোকল', to: t('ai', 'protocols') },
            { label: 'Providers · Prompts', bn: 'প্রোভাইডার · প্রম্পট', to: t('ai', 'providers') },
            { label: 'Usage & Cost', bn: 'ব্যবহার ও খরচ', to: t('ai', 'usage') },
        ],
    },
    {
        label: 'Community', bn: 'কমিউনিটি', icon: MessagesSquare,
        children: [
            { label: 'Moderation queue', bn: 'মডারেশন (কাজের লিস্ট)', to: `${A}/community` },
            { label: 'Community Pulse', bn: 'কমিউনিটির হালচাল', to: `${A}/community/pulse` },
        ],
    },
    { label: 'Support', bn: 'সাপোর্ট', icon: LifeBuoy, to: `${A}/support` },
    { label: 'Reports', bn: 'রিপোর্ট', icon: BarChart3, to: `${A}/reports` },
    { label: 'Team & roles', bn: 'টিম ও রোল', icon: UsersRound, to: `${A}/team` },
    { label: 'Settings', bn: 'সেটিংস', icon: Settings, to: `${A}/settings` },
];

const bottomNav = [
    { label: 'হোম', icon: House, to: A, end: true },
    { label: 'প্রতিষ্ঠান', icon: Building2, to: `${A}/orgs` },
    { label: 'যাচাই', icon: BadgeCheck, to: `${A}/verification` },
    { label: 'ওষুধ', icon: Pill, to: `${A}/master` },
];

const portal = {
    home: A,
    title: 'Platform Admin',
    brand: 'NKPharmix',
    subtitle: 'প্ল্যাটফর্ম অ্যাডমিন — সব প্রতিষ্ঠান',
    icon: ShieldCheck,
    menu,
    bottomNav,
    user: { name: 'Nadia Islam' },
    searchPlaceholder: 'ফার্মেসি, সাপ্লায়ার, ডাক্তার, ইনভয়েস খুঁজুন…',
};

export const adminRoutes = [
    <Route key="admin" path={A} element={<AppShell portal={portal} />}>
        <Route index element={<Dashboard />} />
        <Route path="orgs" element={<Organizations />} />
        <Route path="verification" element={<Verification />} />
        <Route path="master" element={<MedicineMaster />} />
        <Route path="locations" element={<Locations />} />
        <Route path="billing" element={<Billing />} />
        <Route path="fees" element={<FeesPlans />} />
        <Route path="growth" element={<NetworkGrowth />} />
        <Route path="marketplace" element={<Marketplace />} />
        <Route path="ai" element={<AiManagement />} />
        <Route path="support" element={<Support />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="system" element={<OldSystem />} />
        <Route path="team" element={<Team />} />
        <Route path="lists" element={<Navigate to={`${A}/settings?tab=business-options`} replace />} />
        <Route path="community" element={<CommunityModeration />} />
        <Route path="community/pulse" element={<CommunityPulse />} />
    </Route>,
];
