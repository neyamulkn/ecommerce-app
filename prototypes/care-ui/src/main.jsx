import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom';
import NotFound from './NotFound';
import './index.css';
import { StoreProvider } from './mock/store';
import { ToastHost, PageLoading } from './ui/AppShell';
import { ConfirmHost } from './ui/overlays';
import AutoRunner from './ui/AutoRunner';
import { initTheme } from './ui/theme';
import { applyMotion } from './lib/motion';
import { seedSiteSettings } from './lib/siteSettings';
import { BackendTranslationProvider } from '@backend/contexts/BackendTranslationContext';
import { groupForPath } from './lib/translationGroups';

// the site settings core helpers read (currency, date format, timezone) — core's SettingsContext does this from the API
seedSiteSettings();
import { pharmacyRoutes } from './portals/pharmacy/routes';
import { doctorRoutes } from './portals/doctor/routes';
import { patientRoutes } from './portals/patient/routes';
import { adminRoutes } from './portals/admin/routes';
import { supplierRoutes } from './portals/supplier/routes';
import { partnerRoutes } from './portals/partner/routes';
import { communityRoutes } from './portals/community/routes';
import { facilityRoutes } from './portals/facility/routes';
import { fieldRoutes } from './portals/field/routes';
import TourHost, { TourChooser, TourResults } from './tour/Tour';
import { Tips } from './ui/Tips';
import { HScroll } from './ui/HScroll';

// Public pages load on first visit too (code splitting).
const Room = lazy(() => import('./Room'));
const LiveQueue = lazy(() => import('./pages/LiveQueue'));
const CareLink = lazy(() => import('./pages/CareLink'));
const RxLink = lazy(() => import('./pages/RxLink'));
const DoctorProfile = lazy(() => import('./landing/DoctorProfile'));
const DoctorFinder = lazy(() => import('./landing/DoctorFinder'));
const PortalHome = lazy(() => import('./PortalHome'));
const Landing = lazy(() => import('./landing/Landing'));
const RolePage = lazy(() => import('./landing/RolePage'));
const ForHub = lazy(() => import('./landing/ForHub'));
const Login = lazy(() => import('./Login'));
const Onboarding = lazy(() => import('./Onboarding'));
const Join = lazy(() => import('./landing/Join'));
const Medicines = lazy(() => import('./landing/Medicines'));
const MedicinePage = lazy(() => import('./landing/MedicinePage'));
const Pharmacies = lazy(() => import('./landing/Pharmacies'));
const PharmacyPage = lazy(() => import('./landing/PharmacyPage'));
const LabTests = lazy(() => import('./landing/LabTests'));
const LabPage = lazy(() => import('./landing/LabPage'));
const Hospitals = lazy(() => import('./landing/Hospitals'));
const TrackOrder = lazy(() => import('./landing/TrackOrder'));
const Legal = lazy(() => import('./landing/Legal'));

// Light / Dark / System theme — applied before the first render so there is no flash.
initTheme();
// motion level (no-motion / lite-motion on <html>) before the first paint — lib/motion.js
applyMotion();

// Installable app + offline shell. Only in the production build (a service worker would fight Vite's dev reload).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// t() words: shared + the open portal's group (lib/translationGroups.js). Real build: each portal layout passes its own group.
function PortalTranslations({ children }) {
    return <BackendTranslationProvider group={groupForPath(useLocation().pathname)}>{children}</BackendTranslationProvider>;
}

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <StoreProvider>
            <HashRouter>
            <PortalTranslations>
                {/* full-screen pages (POS, room …) load on first visit too */}
                <Suspense fallback={<div className="mx-auto max-w-3xl px-4 pt-6"><PageLoading /></div>}>
                <Routes>
                    <Route path="/" element={<Landing />} />
                    {/* "কার জন্য কী আছে" — every role: what you can do, how you earn, cost, what you need */}
                    <Route path="/for" element={<ForHub />} />
                    <Route path="/for/:role" element={<RolePage />} />
                    <Route path="/portals" element={<PortalHome />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/onboarding" element={<Onboarding />} />
                    {/* one signup door for every portal — one NK account, community profile / page made automatically */}
                    <Route path="/join" element={<Join />} />
                    <Route path="/tour" element={<TourChooser />} />
                    <Route path="/tour/results" element={<TourResults />} />
                    <Route path="/room/:apptId" element={<Room />} />
                    {/* Patient's live serial page from the SMS link (no login): care.app/q/:chamberId?s=7 */}
                    <Route path="/q/:chamberId" element={<LiveQueue />} />
                    {/* চলমান চিকিৎসা link for a patient not on the app (SMS → code → chat) */}
                    <Route path="/c/:id" element={<CareLink />} />
                    {/* the Rx SMS link for a patient not on the app (private token, no login): care.app/r/:token */}
                    <Route path="/r/:token" element={<RxLink />} />
                    <Route path="/d/:doctorId" element={<DoctorProfile />} />
                    {/* public doctor finder (main site, no login) */}
                    <Route path="/doctors" element={<DoctorFinder />} />
                    {/* public medicine + pharmacy pages (no login) — read through the demo API (src/mock/api) */}
                    <Route path="/medicines" element={<Medicines />} />
                    <Route path="/m/:id" element={<MedicinePage />} />
                    <Route path="/pharmacies" element={<Pharmacies />} />
                    <Route path="/p/:id" element={<PharmacyPage />} />
                    <Route path="/lab-tests" element={<LabTests />} />
                    <Route path="/lab/:id" element={<LabPage />} />
                    <Route path="/hospitals" element={<Hospitals />} />
                    {/* order tracking link (no login, secret ?t= code) — family follows it, no SMS needed */}
                    <Route path="/o/:id" element={<TrackOrder />} />
                    {/* about / privacy / terms / contact — footer links (draft until a lawyer checks) */}
                    <Route path="/legal/:page" element={<Legal />} />
                    {pharmacyRoutes}
                    {doctorRoutes}
                    {patientRoutes}
                    {adminRoutes}
                    {supplierRoutes}
                    {partnerRoutes}
                    {communityRoutes}
                    {facilityRoutes}
                    {fieldRoutes}
                    <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
                <TourHost />
            </PortalTranslations>
            </HashRouter>
            <ToastHost />
            <ConfirmHost />
            <Tips />
            <HScroll />
            <AutoRunner />
        </StoreProvider>
    </StrictMode>,
);
