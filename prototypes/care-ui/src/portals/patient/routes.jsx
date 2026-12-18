import { lazy } from 'react';
// Owner: Agent E. Export an ARRAY of <Route> elements (rendered inside <Routes> in main.jsx).
import { Route } from 'react-router-dom';
import LearnHub from '../../ui/LearnHub';
import OpenAiRoute from '../../ui/ai/OpenAiRoute';
import MyCare from './MyCare';
import FindMedicines, { Orders, Waiting } from './Medicines';
import { useStore } from '../../mock/store';

// Pages load on first visit (code splitting) — the first screen downloads only what it shows.
const PatientLayout = lazy(() => import('./PatientLayout'));
const Home = lazy(() => import('./Home'));
const Prescriptions = lazy(() => import('./Prescriptions'));
const Reminders = lazy(() => import('./Reminders'));
const Doctors = lazy(() => import('./Doctors'));
const Records = lazy(() => import('./Records'));
const Family = lazy(() => import('./Family'));
const Me = lazy(() => import('./Me'));
const LabTests = lazy(() => import('./Lab'));
const PatientToday = lazy(() => import('./PatientToday.jsx'));

// The learn page title follows the language switch.
function PatientLearn() {
    const { L } = useStore();
    return <LearnHub portal="patient" audience="patient" teach={false} title={L('স্বাস্থ্য শিখুন', 'Learn about health')} subtitle={L('নিজের ওষুধ কী কাজ করে, পার্শ্বপ্রতিক্রিয়া কী — সহজ ভাষায়; ডায়াবেটিস, প্রেশার, শিশুর যত্নের কোর্স', 'What your medicines do and their side effects — in simple words; courses on diabetes, blood pressure and child care')} />;
}

export const patientRoutes = [
    <Route key="patient" path="/patient" element={<PatientLayout />}>
        <Route index element={<Home />} />
        <Route path="rx" element={<Prescriptions />} />
        <Route path="medicines" element={<FindMedicines />} />
        <Route path="orders" element={<Orders />} />
        <Route path="waiting" element={<Waiting />} />
        <Route path="reminders" element={<Reminders />} />
        <Route path="today" element={<PatientToday />} />
        <Route path="doctors" element={<Doctors />} />
        {/* the AI page is now the one AI drawer (top ✨ / home tile) — old links land on home with it open */}
        <Route path="ai" element={<OpenAiRoute to="/patient" />} />
        <Route path="records" element={<Records />} />
        <Route path="care/:id" element={<MyCare />} />
        <Route path="lab" element={<LabTests />} />
        <Route path="family" element={<Family />} />
        <Route path="me" element={<Me />} />
        <Route path="learn" element={<PatientLearn />} />
    </Route>,
];
