import { lazy } from 'react';
// Facility portal (প্রতিষ্ঠান) — lab, diagnostic centre, ambulance now; clinic / hospital later.
// The menu is built from the facility TYPE's features (lib/facilities.js), so a new type only needs its features listed there.
import { Route } from 'react-router-dom';
import { LayoutDashboard, House, Inbox, Tags, Star, Building2, Receipt, MessagesSquare, Ambulance, FlaskConical, ShieldCheck, Globe } from 'lucide-react';
import OrgStaffPage from '../../ui/OrgStaffPage';
import AppShell from '../../ui/AppShell';
import { useStore } from '../../mock/store';
import { facilityById, hasFeature, typeBn } from '../../lib/facilities';
import Dashboard from './Dashboard';
import Bookings from './Bookings';
import Reviews from './Reviews';
import Profile from './Profile';
import { F } from './paths';

// Pages load on first visit (code splitting) — the first screen downloads only what it shows.
const Prices = lazy(() => import('./Prices'));
const Statement = lazy(() => import('./Statement'));

/**
 * The lab's bell (was always empty): new bookings to accept (home collection says so), a booking the patient cancelled,
 * reports waiting for a signature, new reviews. In-app only.
 */
function facilityBell(st, fac) {
    const day = 864e5;
    const recent = (iso, ms) => iso && Date.now() - new Date(iso) < ms;
    const pt = (id) => st.patients.find((p) => p.id === id)?.name || 'রোগী';
    const mine = (st.pat_labBookings || []).filter((b) => b.labId === fac.id);
    const items = [];
    for (const b of mine.filter((x) => x.status === 'booked'))
        items.push({ id: `lb-${b.id}`, icon: Inbox, tone: 'brand', at: b.at, title: `নতুন বুকিং — ${pt(b.patientId)}${b.home ? ' (বাসা থেকে নমুনা)' : ''}`, sub: `${b.tests.join(', ')} · ${b.slot || ''}`, to: `${F}/bookings` });
    for (const b of mine.filter((x) => x.status === 'processing'))
        items.push({ id: `lp-${b.id}`, icon: FlaskConical, tone: 'amber', at: b.log?.at(-1)?.at || b.at, title: `রিপোর্টে সই বাকি — ${pt(b.patientId)}`, sub: b.tests.join(', '), to: `${F}/bookings?tab=processing` });
    for (const b of mine.filter((x) => x.status === 'cancelled' && recent(x.cancelledAt, day)))
        items.push({ id: `lc-${b.id}`, icon: Inbox, tone: 'slate', at: b.cancelledAt, title: `বুকিং বাতিল — ${pt(b.patientId)}`, sub: b.tests.join(', '), to: `${F}/bookings?tab=done` });
    for (const r of (st.fc_reviews || []).filter((x) => x.facilityId === fac.id && recent(x.at, 3 * day)))
        items.push({ id: `rv-${r.id}`, icon: Star, tone: r.stars >= 4 ? 'green' : 'amber', at: r.at, title: `নতুন রিভিউ — ${'★'.repeat(r.stars)}`, sub: r.text || 'লেখা নেই', to: `${F}/reviews` });
    return items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

function FacilityShell() {
    const st = useStore();
    const fac = facilityById(st, st.fc_current) || {};
    const has = (f) => hasFeature(fac, f);
    // Staff gates (orgStaff ORG_ROLES.facility): reception / technologist / pathologist see bookings; prices,
    // profile and staff are the owner's; money pages need 'money'. The driver sees home (ambulance calls).
    const LAB = ['owner', 'reception', 'technologist', 'pathologist'];
    const menu = [
        { label: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard, to: F },
        has('bookings') && { label: 'Bookings', bn: 'বুকিং', icon: Inbox, to: `${F}/bookings`, roles: LAB },
        has('tests') && { label: 'Services & prices', bn: 'সেবা ও দাম', icon: Tags, to: `${F}/prices`, roles: ['owner'] },
        has('reviews') && { label: 'Reviews', bn: 'রিভিউ', icon: Star, to: `${F}/reviews`, roles: ['owner', 'reception'] },
        has('statement') && { label: 'Pharmacy statement', bn: 'ফার্মেসির হিসাব', icon: Receipt, to: `${F}/statement`, perm: 'money' },
        { label: 'Staff & permissions', bn: 'স্টাফ ও অনুমতি', icon: ShieldCheck, to: `${F}/staff`, roles: ['owner'] },
        { label: 'Profile', bn: 'প্রোফাইল', icon: Building2, to: `${F}/profile`, roles: ['owner'] },
        // how patients see this lab: the public page they compare prices on and book from
        has('tests') && { label: 'Public page', bn: 'আমার পাবলিক পাতা', icon: Globe, to: `/lab/${fac.id}` },
        { label: 'Health Community', bn: 'হেলথ কমিউনিটি', icon: MessagesSquare, to: '/community' },
    ].filter(Boolean);
    const bottomNav = [
        { label: 'হোম', icon: House, to: F, end: true },
        has('bookings') && { label: 'বুকিং', icon: Inbox, to: `${F}/bookings`, roles: LAB },
        has('tests') && { label: 'দাম', icon: Tags, to: `${F}/prices`, roles: ['owner'] },
        { label: 'প্রোফাইল', icon: Building2, to: `${F}/profile`, roles: ['owner'] },
    ].filter(Boolean);
    const portal = {
        org: 'facility',
        home: F,
        title: 'Facility Portal',
        brand: fac.name || 'প্রতিষ্ঠান',
        subtitle: `${typeBn(fac.type)} · ${fac.areaBn || fac.area || ''}`,
        icon: fac.type === 'ambulance' ? Ambulance : FlaskConical,
        menu,
        bottomNav,
        // the signed-in staff member, not a fixed "Front desk"
        user: { name: (st.org_members?.facility || []).find((m) => m.id === st.org_active?.facility)?.name || 'Front desk' },
        searchPlaceholder: 'বুকিং, রোগী, টেস্ট খুঁজুন…',
        shell: { notifications: (s) => facilityBell(s, fac) }, // 🔔 was always empty
    };
    return <AppShell portal={portal} />;
}

export const facilityRoutes = [
    <Route key="facility" path={F} element={<FacilityShell />}>
        <Route index element={<Dashboard />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="prices" element={<Prices />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="statement" element={<Statement />} />
        <Route path="profile" element={<Profile />} />
        <Route path="staff" element={<OrgStaffPage org="facility" />} />
    </Route>,
];
