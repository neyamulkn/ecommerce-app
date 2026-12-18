import { lazy } from 'react';
// Owner: Agent F. Partner portal (mobile-first field agent app) — exports an ARRAY of <Route> elements.
import { Route } from 'react-router-dom';
import { LayoutDashboard, House, UserPlus, Store, Coins, Banknote, Megaphone, Users, IdCard, Handshake, Plus, MessagesSquare } from 'lucide-react';
import AppShell from '../../ui/AppShell';
import { TodayTopLink } from '../../ui/DayPage';
import Dashboard from './Dashboard';
import Leads from './Leads';
import { Commissions, Payouts } from './Earnings';
import Profile from './Profile';

// Pages load on first visit (code splitting) — the first screen downloads only what it shows.
const MyPharmacies = lazy(() => import('./MyPharmacies'));
const MarketingKit = lazy(() => import('./MarketingKit'));
const TeamTerritory = lazy(() => import('./TeamTerritory'));
const PartnerToday = lazy(() => import('./PartnerToday.jsx'));

const P = '/partner';

const menu = [
    { label: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard, to: P },
    { label: 'Leads', bn: 'লিড', icon: UserPlus, to: `${P}/leads` },
    { label: 'My Pharmacies', bn: 'আমার ফার্মেসি', icon: Store, to: `${P}/pharmacies` },
    { label: 'Commissions', bn: 'কমিশন', icon: Coins, to: `${P}/commissions` },
    { label: 'Payouts', bn: 'টাকা তোলা', icon: Banknote, to: `${P}/payouts` },
    { label: 'Marketing Kit', bn: 'প্রচার সামগ্রী', icon: Megaphone, to: `${P}/kit` },
    { label: 'Team & Territory', bn: 'টিম ও এলাকা', icon: Users, to: `${P}/team` },
    { label: 'Profile & KYC', bn: 'প্রোফাইল ও KYC', icon: IdCard, to: `${P}/profile` },
    { label: 'Health Community', bn: 'হেলথ কমিউনিটি', icon: MessagesSquare, to: '/community?as=par' },
];

const bottomNav = [
    { label: 'হোম', icon: House, to: P, end: true },
    { label: 'লিড', icon: UserPlus, to: `${P}/leads` },
    { label: 'নতুন', icon: Plus, to: `${P}/leads?add=1`, primary: true },
    { label: 'কমিশন', icon: Coins, to: `${P}/commissions` },
];

const portal = {
    home: P,
    title: 'Partner Portal',
    brand: 'Care Partner',
    subtitle: 'মিজানুর রহমান — রংপুর',
    icon: Handshake,
    menu,
    bottomNav,
    primary: { to: `${P}/leads?add=1`, label: 'নতুন লিড', en: 'New lead' },
    user: { name: 'Mizanur Rahman' },
    searchPlaceholder: 'লিড, ফার্মেসি খুঁজুন…',
    topExtra: <TodayTopLink to={`${P}/today`} />, // 📅 আজ — the day page (ui/DayPage.jsx)
};

export const partnerRoutes = [
    <Route key="partner" path={P} element={<AppShell portal={portal} />}>
        <Route index element={<Dashboard />} />
        <Route path="leads" element={<Leads />} />
        <Route path="today" element={<PartnerToday />} />
        <Route path="pharmacies" element={<MyPharmacies />} />
        <Route path="commissions" element={<Commissions />} />
        <Route path="payouts" element={<Payouts />} />
        <Route path="kit" element={<MarketingKit />} />
        <Route path="team" element={<TeamTerritory />} />
        <Route path="profile" element={<Profile />} />
    </Route>,
];
