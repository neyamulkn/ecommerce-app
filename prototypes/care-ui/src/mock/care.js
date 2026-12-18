// Shared healthcare data: doctors, patients, appointments, care cases,
// prescriptions, follow-ups, online orders and nearby pharmacies.
// Medicine ids refer to ./data.js medicines.

import { daysFromNow } from '../lib/format';
import { PATIENT_LOC, distanceKm } from '../lib/geo';

const at = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

// type: provider (পল্লী চিকিৎসক — no prescribing, not in marketplace) | physician (MBBS) | specialist
export const doctors = [
    {
        id: 'd1', name: 'Dr. Mahmudul Hasan', phone: '01711-000001', gender: 'M', type: 'physician', degrees: 'MBBS, FCPS (Medicine)', bmdc: 'A-45210', verified: true,
        // নমুনা: পুরো প্রোফাইলের অংশ (lib/doctorProfile.js) — ছবি আর "যা যা দেখেন" ডাক্তার নিজে দেবেন
        education: [{ degree: 'MBBS', institute: 'স্যার সলিমুল্লাহ মেডিকেল কলেজ', year: '2011' }, { degree: 'FCPS', subject: 'Medicine', institute: 'BCPS', year: '2018' }],
        jobs: [{ post: 'সহকারী অধ্যাপক', place: 'শহীদ সোহরাওয়ার্দী মেডিকেল কলেজ হাসপাতাল', from: '2020', current: true }, { post: 'মেডিকেল অফিসার', place: 'উপজেলা স্বাস্থ্য কমপ্লেক্স, সাভার', from: '2012', to: '2019', current: false }],
        trainings: ['বাংলাদেশ মেডিকেল অ্যাসোসিয়েশন (BMA) — সদস্য'],
        specialty: 'Medicine', languages: ['বাংলা', 'English'], experience: 11, rating: 4.7, reviews: 182,
        chambers: [
            // Real-life mix: pharmacy chamber by serial (20 a day), online by exact time (15 minutes each).
            { id: 'c1', name: 'Shifa Pharmacy Chamber', address: 'Mirpur 10, Dhaka', pharmacyId: 'shifa', serialPhone: '01711-000410' /* the desk takes serial calls (নমুনা) */, days: 'শনি, সোম, বুধ', time: '6:00–9:00 PM', mode: 'serial', maxPerDay: 20, weekly: { Sat: ['18:00-21:00'], Mon: ['18:00-21:00'], Wed: ['18:00-21:00'] } },
            // Own chamber (no pharmacyId): the doctor/assistant runs the line and takes the fee — money stays with the doctor.
            { id: 'c10', name: 'Hasan Clinic (নিজের চেম্বার)', address: 'Mirpur 6, Dhaka', serialPhone: '01911-220033' /* the doctor's assistant (নমুনা) */, fee: 800 /* own clinic costs more than the pharmacy chamber (নমুনা) */, days: 'শনি, মঙ্গল, বৃহঃ', time: '10:00 AM–1:00 PM', mode: 'serial', maxPerDay: 20, weekly: { Sat: ['10:00-13:00'], Tue: ['10:00-13:00'], Thu: ['10:00-13:00'] } },
            {
                // on Hasan Clinic days (Sat / Tue / Thu) the morning online slot moves to the afternoon — one place at a time
                id: 'c2', name: 'Online', address: 'Video consultation', days: 'প্রতিদিন', time: '10:00 AM–1:00 PM (ক্লিনিকের দিনে 2–4 PM), 9:30–11:30 PM', mode: 'slot', slotMin: 15, maxPerDay: 30,
                weekly: { Sat: ['14:00-16:00', '21:30-23:30'], Sun: ['10:00-13:00', '21:30-23:30'], Mon: ['10:00-13:00', '21:30-23:30'], Tue: ['14:00-16:00', '21:30-23:30'], Wed: ['10:00-13:00', '21:30-23:30'], Thu: ['14:00-16:00', '21:30-23:30'], Fri: ['21:30-23:30'] },
            },
        ],
        bookAheadDays: 7, minLeadMin: 30,
        weekly: { Sat: ['18:00-21:00'], Sun: [], Mon: ['18:00-21:00'], Tue: ['21:30-23:30'], Wed: ['18:00-21:00'], Thu: ['21:30-23:30'], Fri: [] },
        slotMin: 15, maxPerDay: 30, availableNow: true,
        fees: { chamber: 500, video: 700, audio: 500, review: 400, followup: 300, freeWindowDays: 7 },
    },
    {
        id: 'd2', name: 'Dr. Nusrat Jahan', gender: 'F', type: 'specialist', degrees: 'MBBS, DCH, FCPS (Paediatrics)', bmdc: 'A-38817', verified: true,
        specialty: 'Pediatrics', languages: ['বাংলা', 'English'], experience: 14, rating: 4.9, reviews: 311,
        chambers: [{ id: 'c3', name: 'Online', address: 'Video consultation', days: 'রবি–বৃহস্পতি', time: '8:00–10:00 PM', mode: 'slot', slotMin: 20, maxPerDay: 12, weekly: { Sun: ['20:00-22:00'], Mon: ['20:00-22:00'], Tue: ['20:00-22:00'], Wed: ['20:00-22:00'], Thu: ['20:00-22:00'] } }],
        bookAheadDays: 14, minLeadMin: 60,
        weekly: { Sat: [], Sun: ['20:00-22:00'], Mon: ['20:00-22:00'], Tue: ['20:00-22:00'], Wed: ['20:00-22:00'], Thu: ['20:00-22:00'], Fri: [] },
        slotMin: 20, maxPerDay: 12, availableNow: false, nextAvailable: '8:00 PM',
        fees: { chamber: 1000, video: 800, review: 500, followup: 400, freeWindowDays: 10 },
    },
    {
        id: 'd3', name: 'Dr. Farhana Akter', gender: 'F', type: 'specialist', degrees: 'MBBS, FCPS (Gynae & Obs)', bmdc: 'A-41102', verified: true,
        specialty: 'Gynecology', languages: ['বাংলা'], experience: 9, rating: 4.8, reviews: 140,
        chambers: [{ id: 'c4', name: 'Online', address: 'Video consultation', days: 'শনি–বুধ', time: '5:00–8:00 PM', mode: 'slot', slotMin: 20, maxPerDay: 10, weekly: { Sat: ['17:00-20:00'], Sun: ['17:00-20:00'], Mon: ['17:00-20:00'], Tue: ['17:00-20:00'], Wed: ['17:00-20:00'] } }],
        bookAheadDays: 3, minLeadMin: 30,
        weekly: { Sat: ['17:00-20:00'], Sun: ['17:00-20:00'], Mon: ['17:00-20:00'], Tue: ['17:00-20:00'], Wed: ['17:00-20:00'], Thu: [], Fri: [] },
        slotMin: 20, maxPerDay: 10, availableNow: false, nextAvailable: 'Tomorrow 5:00 PM',
        fees: { chamber: 1000, video: 900, review: 500, followup: 500, freeWindowDays: 14 },
    },
    {
        // নমুনা dentist (owner 2026-11-18): the same pad + a দাঁত part (DentalChart) — switch to her to see it
        id: 'd9', name: 'Dr. Sabrina Akter', gender: 'F', type: 'physician', dtype: 'dental', degrees: 'BDS', bmdc: 'D-8821', verified: true,
        specialty: 'Dental', languages: ['বাংলা'], experience: 6, rating: 4.6, reviews: 38,
        chambers: [{ id: 'c9', name: 'Smile Dental Care (নমুনা)', address: 'Mirpur 10, Dhaka', days: 'শনি–বৃহঃ', time: '5:00–9:00 PM', mode: 'serial', maxPerDay: 20, weekly: { Sat: ['17:00-21:00'], Sun: ['17:00-21:00'], Mon: ['17:00-21:00'], Tue: ['17:00-21:00'], Wed: ['17:00-21:00'], Thu: ['17:00-21:00'] } }],
        bookAheadDays: 7, minLeadMin: 15,
        weekly: { Sat: ['17:00-21:00'], Sun: ['17:00-21:00'], Mon: ['17:00-21:00'], Tue: ['17:00-21:00'], Wed: ['17:00-21:00'], Thu: ['17:00-21:00'] },
        slotMin: 15, maxPerDay: 20,
        fees: { chamber: 500, followup: 300, freeWindowDays: 7 },
    },
    {
        id: 'd4', name: 'Dr. Tanvir Ahmed', gender: 'M', type: 'physician', degrees: 'MBBS', bmdc: 'A-60233', verified: true,
        specialty: 'General Physician', languages: ['বাংলা', 'English'], experience: 4, rating: 4.5, reviews: 64,
        chambers: [{ id: 'c5', name: 'Online', address: 'Video / Chat', days: 'প্রতিদিন', time: '10:00 AM–2:00 PM, 7:00–10:00 PM', mode: 'slot', slotMin: 10, maxPerDay: 40, weekly: { Sat: ['10:00-14:00', '19:00-22:00'], Sun: ['10:00-14:00', '19:00-22:00'], Mon: ['10:00-14:00', '19:00-22:00'], Tue: ['10:00-14:00', '19:00-22:00'], Wed: ['10:00-14:00', '19:00-22:00'], Thu: ['10:00-14:00', '19:00-22:00'], Fri: ['10:00-14:00'] } }],
        bookAheadDays: 7, minLeadMin: 15,
        weekly: { Sat: ['10:00-14:00'], Sun: ['10:00-14:00'], Mon: ['10:00-14:00'], Tue: ['10:00-14:00'], Wed: ['10:00-14:00'], Thu: ['10:00-14:00'], Fri: ['10:00-14:00'] },
        slotMin: 10, maxPerDay: 40, availableNow: true,
        fees: { chamber: 300, video: 400, review: 250, followup: 200, freeWindowDays: 5 },
    },
    {
        // Real-life BD chamber doctor: on the app, but does NOT see patients online — own chamber + two pharmacies.
        // Patients/AI see "শুধু চেম্বারে"; Shifa has 2 doctors now (so the patient picks which doctor).
        id: 'd5', name: 'Dr. Shahidul Islam', phone: '01711-000005', gender: 'M', type: 'physician', degrees: 'MBBS, FCPS (Medicine)', bmdc: 'A-39950', verified: true,
        specialty: 'Medicine', languages: ['বাংলা'], experience: 16, rating: 4.6, reviews: 97,
        chambers: [
            { id: 'c7', name: 'Islam Clinic (নিজের চেম্বার)', address: 'Mirpur 2, Dhaka', days: 'বুধ, শুক্র', time: '4:00–9:00 PM', mode: 'serial', maxPerDay: 30, weekly: { Wed: ['16:00-21:00'], Fri: ['16:00-21:00'] } },
            { id: 'c8', name: 'Shifa Pharmacy Chamber', address: 'Mirpur 10, Dhaka', pharmacyId: 'shifa', days: 'রবি, মঙ্গল, বৃহঃ', time: '5:00–8:00 PM', mode: 'serial', maxPerDay: 25, weekly: { Sun: ['17:00-20:00'], Tue: ['17:00-20:00'], Thu: ['17:00-20:00'] } },
            { id: 'c9', name: 'Care Point Pharmacy Chamber', address: 'Mirpur 1, Dhaka', pharmacyId: 'carepoint', days: 'শনি, সোম', time: '10:00 AM–1:00 PM', mode: 'serial', maxPerDay: 15, weekly: { Sat: ['10:00-13:00'], Mon: ['10:00-13:00'] } },
        ],
        bookAheadDays: 7, minLeadMin: 30,
        weekly: {}, slotMin: 10, maxPerDay: 25, availableNow: false,
        fees: { chamber: 600, followup: 300, freeWindowDays: 7 },
    },
    // Specialists so the AI's department route (চর্ম / হৃদরোগ / চোখ) has real doctors to show (নমুনা).
    {
        id: 'd6', name: 'Dr. Sabrina Rahman', gender: 'F', type: 'specialist', degrees: 'MBBS, DDV, FCPS (Dermatology)', bmdc: 'A-47731', verified: true,
        specialty: 'Dermatology', languages: ['বাংলা', 'English'], experience: 8, rating: 4.7, reviews: 126,
        chambers: [
            { id: 'c11', name: 'Online', address: 'Video consultation', days: 'শনি–বৃহঃ', time: '7:00–10:00 PM', mode: 'slot', slotMin: 15, maxPerDay: 12, weekly: { Sat: ['19:00-22:00'], Sun: ['19:00-22:00'], Mon: ['19:00-22:00'], Tue: ['19:00-22:00'], Wed: ['19:00-22:00'], Thu: ['19:00-22:00'] } },
            { id: 'c12', name: 'Skin Care Centre', address: 'Mirpur 10, Dhaka', days: 'শুক্র', time: '10:00 AM–2:00 PM', mode: 'serial', maxPerDay: 25, weekly: { Fri: ['10:00-14:00'] } },
        ],
        bookAheadDays: 7, minLeadMin: 30,
        weekly: { Sat: ['19:00-22:00'], Sun: ['19:00-22:00'], Mon: ['19:00-22:00'], Tue: ['19:00-22:00'], Wed: ['19:00-22:00'], Thu: ['19:00-22:00'], Fri: [] },
        slotMin: 15, maxPerDay: 12, availableNow: false, nextAvailable: '7:00 PM',
        fees: { chamber: 800, video: 700, review: 400, followup: 400, freeWindowDays: 10 },
    },
    {
        id: 'd7', name: 'Dr. Kamal Uddin', gender: 'M', type: 'specialist', degrees: 'MBBS, MD (Cardiology)', bmdc: 'A-33208', verified: true,
        specialty: 'Cardiology', languages: ['বাংলা', 'English'], experience: 18, rating: 4.8, reviews: 254,
        chambers: [
            { id: 'c13', name: 'Online', address: 'Video consultation', days: 'রবি, মঙ্গল, বৃহঃ', time: '9:00–11:00 PM', mode: 'slot', slotMin: 20, maxPerDay: 8, weekly: { Sun: ['21:00-23:00'], Tue: ['21:00-23:00'], Thu: ['21:00-23:00'] } },
            { id: 'c14', name: 'Heart Care Chamber', address: 'Dhanmondi, Dhaka', days: 'শনি, সোম, বুধ', time: '5:00–9:00 PM', mode: 'serial', maxPerDay: 30, weekly: { Sat: ['17:00-21:00'], Mon: ['17:00-21:00'], Wed: ['17:00-21:00'] } },
        ],
        bookAheadDays: 10, minLeadMin: 60,
        weekly: { Sat: [], Sun: ['21:00-23:00'], Mon: [], Tue: ['21:00-23:00'], Wed: [], Thu: ['21:00-23:00'], Fri: [] },
        slotMin: 20, maxPerDay: 8, availableNow: false, nextAvailable: '9:00 PM',
        fees: { chamber: 1200, video: 1000, review: 600, followup: 600, freeWindowDays: 14 },
    },
    {
        // Chamber-only eye doctor (real-life: eye needs the machine) — the AI says "চেম্বারে গিয়ে দেখাতে হবে".
        id: 'd8', name: 'Dr. Rezaul Karim', gender: 'M', type: 'specialist', degrees: 'MBBS, DO, FCPS (Ophthalmology)', bmdc: 'A-36654', verified: true,
        specialty: 'Ophthalmology', languages: ['বাংলা'], experience: 15, rating: 4.6, reviews: 88, onlineOff: true,
        chambers: [
            { id: 'c15', name: 'Vision Eye Clinic', address: 'Mirpur 1, Dhaka', days: 'শনি–বৃহঃ', time: '4:00–8:00 PM', mode: 'serial', maxPerDay: 30, weekly: { Sat: ['16:00-20:00'], Sun: ['16:00-20:00'], Mon: ['16:00-20:00'], Tue: ['16:00-20:00'], Wed: ['16:00-20:00'], Thu: ['16:00-20:00'] } },
        ],
        bookAheadDays: 7, minLeadMin: 30,
        weekly: {}, slotMin: 10, maxPerDay: 30, availableNow: false,
        fees: { chamber: 700, followup: 400, freeWindowDays: 10 },
    },
    {
        id: 'p1', name: 'Md. Abdur Rahim', gender: 'M', type: 'provider', degrees: 'LMAF (Rural Medical Practitioner)', bmdc: null, verified: true,
        specialty: 'Primary care (পল্লী চিকিৎসক)', languages: ['বাংলা'], experience: 18,
        chambers: [{ id: 'c6', name: 'Rahman Pharmacy', address: 'Station Market, Mithapukur, Rangpur', pharmacyId: 'rahman', days: 'প্রতিদিন', time: '9:00 AM–1:00 PM', mode: 'serial', maxPerDay: 40, weekly: { Sat: ['09:00-13:00'], Sun: ['09:00-13:00'], Mon: ['09:00-13:00'], Tue: ['09:00-13:00'], Wed: ['09:00-13:00'], Thu: ['09:00-13:00'], Fri: ['09:00-13:00'] } }],
        weekly: {}, slotMin: 10, maxPerDay: 40, availableNow: true,
        fees: { chamber: 100 },
    },
];

export const patients = [
    { id: 'pt1', name: 'Abdul Karim', phone: '01711-223344', age: 45, sex: 'M', weight: 72, allergies: ['Penicillin'], chronic: ['Type 2 Diabetes'], memberCode: 'NK58294173' },
    { id: 'pt2', name: 'Rokeya Begum', phone: '01822-556677', age: 38, sex: 'F', weight: 61, allergies: [], chronic: [], memberCode: 'NK58294188' },
    { id: 'pt3', name: 'Nasrin Akter', phone: '01644-112299', age: 34, sex: 'F', weight: 56, allergies: [], chronic: [], pregnant: false, memberCode: 'NK58300421', family: ['pt4', 'pt5'], app: true },
    { id: 'pt4', name: 'Ayaan', phone: '01644-112299', age: 7, sex: 'M', weight: 24, allergies: [], chronic: [], guardian: 'pt3', relation: 'ছেলে' },
    { id: 'pt5', name: 'Abul Kashem', phone: '01644-112299', age: 68, sex: 'M', weight: 66, allergies: [], chronic: ['Hypertension', 'Type 2 Diabetes'], guardian: 'pt3', relation: 'বাবা' },
    { id: 'pt6', name: 'Jamal Uddin', phone: '01755-334455', age: 52, sex: 'M', weight: 80, allergies: [], chronic: ['Asthma'], memberCode: 'NK58301102', app: true },
    // Care Desk walk-ins at Shifa Pharmacy (counter cases).
    { id: 'pt7', name: 'Sumon Mia', phone: '01913-447788', age: 29, sex: 'M', weight: 64, allergies: [], chronic: [], walkIn: true },
    { id: 'pt8', name: 'Rafiqul Islam', phone: '01716-902211', age: 56, sex: 'M', weight: 78, allergies: [], chronic: ['Hypertension'], walkIn: true },
    { id: 'pt9', name: 'Tasnim', phone: '01829-660044', age: 4, sex: 'F', weight: 15, allergies: [], chronic: [], walkIn: true, relation: 'মেয়ে' },
    { id: 'pt10', name: 'Moriom Begum', phone: '01558-123400', age: 61, sex: 'F', weight: 58, allergies: [], chronic: ['Hypertension'], walkIn: true, app: true }, // booked her serial in the app (নমুনা)
    { id: 'pt11', name: 'Abul Kalam', phone: '01671-552200', age: 47, sex: 'M', weight: 60, allergies: [], chronic: [], walkIn: true },
    { id: 'pt12', name: 'Arif', phone: '01934-778811', age: 2, sex: 'M', weight: 11, allergies: [], chronic: [], walkIn: true, relation: 'ছেলে' },
];

// Patient-portal demo user
export const patientUser = 'pt3';

export const appointments = [
    // Today's Shifa chamber (serial): a mix the desk meets in real life — paid at the counter, paid in the app, booked by
    // phone (fee at the chamber), a walk-in — so ডাকুন / আসেননি / ফি নিন / দিনশেষের হিসাব all have something to show.
    { id: 'AP-901', doctorId: 'd1', patientId: 'pt1', mode: 'chamber', chamberId: 'c1', at: at(0, 18, 0), serial: 1, status: 'done', fee: 500, paid: true, via: 'pharmacy', bookedBy: 'shifa', bookerType: 'pharmacy', bookerId: 'shifa', settle: 'chamber' },
    { id: 'AP-902', doctorId: 'd1', patientId: 'pt6', mode: 'chamber', chamberId: 'c1', at: at(0, 18, 15), serial: 2, status: 'in', fee: 500, paid: true, via: 'app', bookerType: 'patient', bookerId: 'pt6', payment: 'bKash' },
    { id: 'AP-903', doctorId: 'd1', patientId: 'pt2', mode: 'chamber', chamberId: 'c1', at: at(0, 18, 30), serial: 3, status: 'waiting', fee: 500, paid: false, via: 'phone', bookedBy: 'shifa', bookerType: 'pharmacy', bookerId: 'shifa', settle: 'chamber' },
    { id: 'AP-915', doctorId: 'd1', patientId: 'pt7', mode: 'chamber', chamberId: 'c1', at: at(0, 18, 45), serial: 4, status: 'waiting', fee: 500, paid: false, via: 'phone', bookedBy: 'shifa', bookerType: 'pharmacy', bookerId: 'shifa', settle: 'chamber' },
    { id: 'AP-916', doctorId: 'd1', patientId: 'pt10', mode: 'chamber', chamberId: 'c1', at: at(0, 19, 0), serial: 5, status: 'waiting', fee: 500, paid: true, via: 'app', bookerType: 'patient', bookerId: 'pt10', payment: 'Nagad' },
    { id: 'AP-904', doctorId: 'd1', patientId: 'pt5', mode: 'video', chamberId: 'c2', at: at(0, 21, 45), serial: 1, status: 'confirmed', fee: 700, paid: true },
    { id: 'AP-905', doctorId: 'd2', patientId: 'pt4', mode: 'video', chamberId: 'c3', at: at(0, 20, 20), serial: 2, status: 'confirmed', fee: 800, paid: true, caseId: 'CC-10291' },
    { id: 'AP-906', doctorId: 'd4', patientId: 'pt3', mode: 'video', chamberId: 'c5', at: at(1, 11, 0), serial: 4, status: 'confirmed', fee: 400, paid: true },
    // Care Desk round trip: Shifa booked Dr. Mahmudul (connected) → video done → Rx came back to Shifa.
    // Own chamber this morning (নমুনা): one paid in cash, one seen but fee still due → doctor's আয় "জায়গা অনুযায়ী".
    { id: 'AP-911', doctorId: 'd1', patientId: 'pt3', mode: 'chamber', chamberId: 'c10', at: at(0, 10, 15), serial: 1, status: 'done', fee: 500, paid: true, paidMethod: 'cash', paidVia: 'ক্যাশ (নিজের চেম্বার)', via: 'phone', bookerType: 'doctor', bookerId: 'd1' },
    { id: 'AP-912', doctorId: 'd1', patientId: 'pt8', mode: 'chamber', chamberId: 'c10', at: at(0, 10, 30), serial: 2, status: 'done', fee: 500, paid: false, via: 'walkin', bookerType: 'doctor', bookerId: 'd1' },
    { id: 'AP-907', doctorId: 'd1', patientId: 'pt2', mode: 'video', chamberId: 'c2', at: at(0, 11, 15), serial: 1, status: 'done', fee: 700, paid: true, paidBy: 'patient', caseId: 'CC-10294', bookedBy: 'shifa', join: 'shop' },
    // Nasrin (patient app): Dr. Farhana did not join → full refund as ৳500 credit (CARE_BRIEF_2 §E).
    { id: 'AP-899', doctorId: 'd3', patientId: 'pt3', mode: 'review', chamberId: 'c4', at: at(-3, 21, 0), serial: 1, status: 'cancelled', fee: 500, paid: true, paidBy: 'patient', bookerType: 'patient', bookerId: 'pt3', noShow: 'doctor', cancelReason: 'Dr. Farhana Akter যোগ দেননি — ৳500 ক্রেডিটে' },
    // Nasrin's AI check for Ayaan → 🟠 → Dr. Nusrat (শিশু) video, paid by bKash at booking; AI summary travels with the case.
    { id: 'AP-910', doctorId: 'd2', patientId: 'pt4', mode: 'video', chamberId: 'c3', at: at(1, 20, 20), serial: 1, status: 'confirmed', fee: 800, paid: true, paidBy: 'patient', bookerType: 'patient', bookerId: 'pt3', caseId: 'CC-10321', referredBy: 'patient' },
];

// One Care Case follows the patient across hops (provider → AI → doctor → specialist → Rx → pharmacy).
export const careCases = [
    {
        id: 'CC-10291', patientId: 'pt4', openedBy: 'p1', openedAt: at(0, 10, 5), status: 'specialist', urgency: 'yellow',
        complaint: 'জ্বর ৪ দিন, আজ থেকে বমি, খাবার কম খাচ্ছে',
        vitals: { temp: '102.2°F', pulse: 112, spo2: '97%', weight: '24 kg' },
        aiSummary: 'AI-generated: Fever × 4 days with new vomiting in a 7-year-old. Ask: urine output, rash, abdominal pain, breathing difficulty. Red flags to check: dehydration, lethargy, bleeding. Suggest specialist review today.',
        notes: 'Provider note: শিশু দুর্বল, পানি কম খাচ্ছে। CBC করা হয়েছে।',
        attachments: ['CBC.pdf', 'Photo.jpg'],
        timeline: [
            { at: at(0, 10, 5), text: 'Case খোলা — পল্লী চিকিৎসক Md. Abdur Rahim' },
            { at: at(0, 10, 8), text: 'AI প্রশ্ন ও red-flag যাচাই — হলুদ (ডাক্তার দেখা দরকার)' },
            { at: at(0, 10, 18), text: 'Specialist Request পাঠানো — Pediatrics' },
            { at: at(0, 10, 48), text: 'Dr. Nusrat Jahan সাড়া দিয়েছেন — রাত ৮:২০ ভিডিও' },
        ],
    },
    {
        id: 'CC-10302', patientId: 'pt6', openedBy: 'shifa', openedAt: at(0, 12, 30), status: 'pharmacist', urgency: 'green',
        complaint: 'হালকা সর্দি আর হাঁচি ২ দিন', vitals: { temp: '98.6°F' },
        aiSummary: 'AI-generated: Mild allergic rhinitis symptoms, no red flags. OTC antihistamine pathway allowed by protocol; pharmacist decides.',
        notes: '', attachments: [],
        timeline: [{ at: at(0, 12, 30), text: 'কাউন্টারে Care Case — Shifa Pharmacy' }],
    },
    // ---- Shifa Pharmacy Care Desk cases (one per level) ----
    {
        id: 'CC-10305', patientId: 'pt9', openedBy: 'shifa', openedAt: at(0, 13, 10), status: 'awaiting_doctor', urgency: 'yellow',
        complaint: 'জ্বর ৩ দিন, আজ গায়ে লাল র‍্যাশ', complaints: ['জ্বর', 'র‍্যাশ'],
        answers: { duration: 3, temp: '101.8', rash: 'yes', breath: 'no', vomiting: 'no', drinking: 'yes', bleeding: 'no', worse: 'no', allergy: '', meds: 'Napa Syrup' },
        reasons: ['জ্বরের সাথে র‍্যাশ — ডেঙ্গু/হাম যাচাই দরকার', '৫ বছরের কম শিশু'], completeness: 90, specialty: 'Pediatrics',
        vitals: { temp: '101.8°F', weight: '15 kg' },
        aiSummary: 'AI সহায়তা (নিয়মে যাচাই করা): ৪ বছরের শিশু, জ্বর ৩ দিন (101.8°F), আজ র‍্যাশ। শ্বাসকষ্ট/বমি/রক্তপাত নেই, পানি খাচ্ছে। Red-flag নেই, কিন্তু র‍্যাশসহ জ্বর — শিশু ডাক্তার দেখানো দরকার।',
        notes: '', attachments: ['Rash_photo.jpg'],
        timeline: [
            { at: at(0, 13, 10), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(0, 13, 13), text: 'নিয়মে যাচাই — 🟠 ডাক্তার দেখান (জ্বরের সাথে র‍্যাশ)' },
        ],
    },
    {
        id: 'CC-10307', patientId: 'pt12', openedBy: 'shifa', openedAt: at(0, 11, 50), status: 'awaiting_doctor', urgency: 'yellow',
        complaint: 'পাতলা পায়খানা ২ দিন, দিনে ৭–৮ বার, প্রস্রাব কম', complaints: ['পেট খারাপ'],
        answers: { duration: 2, stools: 8, dehydration: 'yes', drinking: 'yes', vomiting: 'no', stoolBlood: 'no', allergy: '', meds: '' },
        reasons: ['পানিশূন্যতার লক্ষণ (প্রস্রাব কম)', '২ বছরের কম শিশু — ওজন অনুযায়ী ডোজ'], completeness: 85, specialty: 'Pediatrics',
        vitals: { weight: '11 kg' },
        aiSummary: 'AI সহায়তা: ২ বছরের শিশু, পাতলা পায়খানা দিনে ৭–৮ বার, প্রস্রাব কম। এখনো পানি খেতে পারছে — তাই আজই ডাক্তার; খেতে না পারলে বা নিস্তেজ হলে জরুরি। ORS চালু রাখুন।',
        notes: 'মা জানালেন: চোখ একটু বসে গেছে।', attachments: [],
        timeline: [
            { at: at(0, 11, 50), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(0, 11, 54), text: 'নিয়মে যাচাই — 🟠 ডাক্তার দেখান (পানিশূন্যতার লক্ষণ)' },
            { at: at(0, 11, 56), text: 'ORS (Orsaline-N) খাওয়ানোর নিয়ম বুঝিয়ে দেওয়া হয়েছে' },
        ],
    },
    {
        id: 'CC-10308', patientId: 'pt8', openedBy: 'shifa', openedAt: at(0, 9, 40), status: 'referred', urgency: 'red', outcome: 'referred',
        complaint: 'বুকে চাপ ধরা ব্যথা ৩০ মিনিট, ঘামছেন', complaints: ['বুক ব্যথা'],
        answers: { chestPain: 'yes', sweating: 'yes', breath: 'yes', duration: 0 },
        reasons: ['বুকে ব্যথা + ঘাম', 'শ্বাসকষ্ট'], completeness: 70,
        vitals: { bp: '150/95' },
        aiSummary: 'নিয়ম আগে চলেছে: বুকে ব্যথা + ঘাম = জরুরি। কোনো ওষুধ দেওয়া হয়নি। AI ব্যবহার হয়নি।',
        notes: '', attachments: [],
        timeline: [
            { at: at(0, 9, 40), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(0, 9, 41), text: 'নিয়মে যাচাই — 🔴 জরুরি (বুকে ব্যথা + ঘাম, শ্বাসকষ্ট) — ওষুধ বিক্রি বন্ধ' },
            { at: at(0, 9, 43), text: '999 কল · রেফারেল স্লিপ প্রিন্ট — Al-Helal Specialized Hospital' },
            { at: at(0, 9, 50), text: 'জরুরি রেফার — রোগীকে হাসপাতালে পাঠানো হয়েছে' },
        ],
    },
    {
        id: 'CC-10301', patientId: 'pt10', openedBy: 'shifa', openedAt: at(0, 10, 20), status: 'closed', urgency: 'review', outcome: 'otc', saleId: 'INV-DEMO-1',
        complaint: 'বুক জ্বালা, টক ঢেকুর ৫ দিন', complaints: ['অ্যাসিডিটি'],
        answers: { duration: 5, blackStool: 'no', vomiting: 'no', meds: 'Amlodipine', allergy: '' },
        reasons: ['দীর্ঘমেয়াদি রোগ: উচ্চ রক্তচাপ', 'চলমান ওষুধ: Amlodipine — interaction যাচাই'], completeness: 95,
        vitals: {},
        aiSummary: 'AI সহায়তা: ৬১ বছর, অম্বল ৫ দিন, কালো পায়খানা/রক্তবমি নেই। ফার্মাসিস্ট যাচাই করে PPI দিতে পারেন।',
        notes: '', attachments: [],
        timeline: [
            { at: at(0, 10, 20), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(0, 10, 22), text: 'নিয়মে যাচাই — 🟡 ফার্মাসিস্ট দেখবেন (উচ্চ রক্তচাপ, চলমান ওষুধ)' },
            { at: at(0, 10, 26), text: 'OTC — Seclo 20 (ফার্মাসিস্টের সিদ্ধান্ত, যাচাই করে) · পরামর্শপত্র প্রিন্ট' },
            { at: at(0, 10, 28), text: 'বিক্রি হয়েছে — কেস বন্ধ' },
        ],
    },
    {
        id: 'CC-10303', patientId: 'pt11', openedBy: 'shifa', openedAt: at(0, 12, 45), status: 'awaiting_doctor', urgency: 'yellow',
        complaint: 'কাশি ৩ সপ্তাহ, রাতে ঘাম, ওজন কমছে', complaints: ['কাশি'],
        answers: { duration: 21, cough: 'wet', breath: 'no', fever: 'yes', weightLoss: 'yes', allergy: '', meds: '' },
        reasons: ['২ সপ্তাহের বেশি কাশি — যক্ষ্মা (TB) পরীক্ষা দরকার', 'ওজন কমছে'], completeness: 80, specialty: 'Medicine',
        vitals: {},
        aiSummary: 'AI সহায়তা: ৩ সপ্তাহের কাশি, রাতে ঘাম, ওজন কমা — কফ পরীক্ষা (GeneXpert) দরকার; সরকারি DOTS কর্নারে ফ্রি। কাশির সিরাপ/এন্টিবায়োটিক কাউন্টারে নয় — ডাক্তার দেখান।',
        notes: '', attachments: [],
        timeline: [
            { at: at(0, 12, 45), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(0, 12, 48), text: 'নিয়মে যাচাই — 🟠 ডাক্তার দেখান (২ সপ্তাহের বেশি কাশি — TB স্ক্রিনিং পরামর্শ)' },
        ],
    },
    {
        // Sumon's earlier fever 12 days ago (closed) — with CC-10298 this makes a NEW fever visit his 3rd in 30 days, so
        // নতুন রোগী shows "আগেও এই সমস্যায় এসেছেন" and steps the result up to 🟠 ডাক্তার দেখান (repeated-complaint rule).
        id: 'CC-10276', patientId: 'pt7', openedBy: 'shifa', openedAt: at(-12, 18, 40), status: 'closed', urgency: 'green', outcome: 'otc',
        complaint: 'জ্বর, মাথা ব্যথা ১ দিন', complaints: ['fever', 'headache'],
        answers: { duration: 1, temp: '100', rash: 'no', breath: 'no', vomiting: 'no', bleeding: 'no', worse: 'no', allergy: '', meds: '' },
        reasons: ['কোনো বিপদচিহ্ন পাওয়া যায়নি'], completeness: 90,
        aiSummary: 'AI সহায়তা: প্রাপ্তবয়স্ক, জ্বর ১ দিন, বিপদচিহ্ন নেই। প্যারাসিটামল + বিশ্রাম।',
        notes: '', attachments: [],
        timeline: [
            { at: at(-12, 18, 40), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(-12, 18, 45), text: 'OTC — Napa 500 (ফার্মাসিস্টের সিদ্ধান্ত) · বিক্রি · কেস বন্ধ' },
        ],
    },
    {
        // OTC 2 days ago → 48h follow-up due today → patient replied "একই আছে" (needs action).
        id: 'CC-10298', patientId: 'pt7', openedBy: 'shifa', openedAt: at(-2, 19, 5), status: 'follow_up', urgency: 'green', outcome: 'otc', saleId: 'INV-DEMO-2',
        complaint: 'জ্বর আর গা ব্যথা ২ দিন', complaints: ['জ্বর'],
        answers: { duration: 2, temp: '100.4', rash: 'no', breath: 'no', vomiting: 'no', bleeding: 'no', worse: 'no', allergy: '', meds: '' },
        reasons: ['কোনো বিপদচিহ্ন পাওয়া যায়নি'], completeness: 100,
        vitals: { temp: '100.4°F' },
        aiSummary: 'AI সহায়তা: প্রাপ্তবয়স্ক, জ্বর ২ দিন (100.4°F), কোনো বিপদচিহ্ন নেই। প্যারাসিটামল + পানি/ORS + বিশ্রাম; ৪৮ ঘণ্টা পর খোঁজ।',
        followUp: { hours: 48, due: at(0, 10, 0), status: 'answered', reply: 'same', replyText: 'একই আছে — জ্বর কমেনি', repliedAt: at(0, 10, 25), sms: 'sent' },
        notes: '', attachments: [],
        timeline: [
            { at: at(-2, 19, 5), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(-2, 19, 7), text: 'নিয়মে যাচাই — 🟢 নিজে যত্ন (বিপদচিহ্ন নেই)' },
            { at: at(-2, 19, 10), text: 'OTC — Napa 500, Orsaline-N (ফার্মাসিস্টের সিদ্ধান্ত) · পরামর্শপত্র প্রিন্ট' },
            { at: at(-2, 19, 12), text: 'বিক্রি হয়েছে — ৪৮ ঘণ্টা পর ফলো-আপ SMS নির্ধারিত' },
            { at: at(0, 10, 0), text: 'ফলো-আপ SMS গেছে — “আপনি কেমন আছেন? ভালো / একই / খারাপ”' },
            { at: at(0, 10, 25), text: 'রোগীর উত্তর: একই আছে — জ্বর কমেনি' },
        ],
    },
    // ---- Patient app AI checks (openedBy 'patient-ai' — stay with the patient unless shared / shown at a counter) ----
    {
        id: 'CC-10321', patientId: 'pt4', openedBy: 'patient-ai', mode: 'patient', shareCode: 'AYN482', openedAt: at(-1, 19, 0), status: 'doctor', urgency: 'yellow', doctorId: 'd2', assignedTo: 'd2',
        complaint: 'পাতলা পায়খানা ৩ দিন, দিনে ৮–৯ বার', complaints: ['diarrhea'],
        answers: { duration: 3, stools: 9, stoolBlood: 'no', dehydration: 'no', vomiting: 'no', drinking: 'yes', worse: 'no', allergy: '', meds: '', chronic: [] },
        reasons: ['দিনে ৮ বারের বেশি পাতলা পায়খানা'], completeness: 100, missing: [], specialty: 'Pediatrics',
        vitals: { weight: '24 kg' },
        aiSummary: 'AI সহায়তা (রোগীর অ্যাপ, নিয়মে যাচাই করা): ৭ বছর ছেলে (মা Nasrin অ্যাপে উত্তর দিয়েছেন), পাতলা পায়খানা ৩ দিন, দিনে ৮–৯ বার। পানি খেতে পারছে, রক্ত/আম নেই, বমি নেই, পানিশূন্যতার লক্ষণ নেই। ফলাফল: ডাক্তার দেখান — দিনে ৮ বারের বেশি পাতলা পায়খানা।',
        notes: '', attachments: [],
        timeline: [
            { at: at(-1, 19, 0), text: 'AI চেক — রোগীর অ্যাপ (Nasrin, ছেলে Ayaan-এর জন্য) · প্রোফাইল থেকে বয়স/ওজন/অ্যালার্জি নেওয়া' },
            { at: at(-1, 19, 4), text: 'নিয়মে যাচাই — 🟠 ডাক্তার দেখান (দিনে ৮ বারের বেশি পাতলা পায়খানা) · বিভাগ: শিশু' },
            { at: at(-1, 19, 12), text: 'Dr. Nusrat Jahan বুক — ভিডিও · আগামীকাল 8:20 PM · ৳800 bKash (রোগী দিয়েছেন) · AP-910 · AI সারাংশ ডাক্তারের কাছে গেছে' },
        ],
    },
    {
        id: 'CC-10322', patientId: 'pt3', openedBy: 'patient-ai', mode: 'patient', shareCode: 'NSR7Q2', openedAt: at(0, 7, 40), status: 'ai', urgency: 'green',
        complaint: 'মাথাব্যথা ১ দিন', complaints: ['headache'],
        answers: { duration: 1, stiffNeck: 'no', vomiting: 'no', worse: 'no', pregnant: 'no', allergy: '', meds: '', chronic: [] },
        reasons: ['কোনো বিপদচিহ্ন পাওয়া যায়নি'], completeness: 100, missing: [],
        vitals: {},
        aiSummary: 'AI সহায়তা (রোগীর অ্যাপ, নিয়মে যাচাই করা): ৩৪ বছর মহিলা, মাথাব্যথা ১ দিন। তীব্র মাথাব্যথা/ঘাড় শক্ত নেই, বমি নেই। ফলাফল: ঘরে যত্ন — কোনো বিপদচিহ্ন পাওয়া যায়নি।',
        followUp: { hours: 12, due: at(0, 19, 40), status: 'scheduled', sms: 'queued' },
        notes: '', attachments: [],
        timeline: [
            { at: at(0, 7, 40), text: 'AI চেক — রোগীর অ্যাপ (Nasrin)' },
            { at: at(0, 7, 43), text: 'নিয়মে যাচাই — 🟢 ঘরে যত্ন · কাছের ফার্মেসিতে ফার্মাসিস্টের সাথে কথা বলার পরামর্শ' },
            { at: at(0, 7, 44), text: '১২ ঘণ্টা পর চেক-ইন — “কেমন আছেন?”' },
        ],
    },
    {
        // Round trip done: Shifa → Dr. Mahmudul (connected) video → Rx issued → waiting at Shifa ("Rx এসেছে").
        id: 'CC-10294', patientId: 'pt2', openedBy: 'shifa', openedAt: at(0, 10, 55), status: 'rx_ready', urgency: 'yellow', doctorId: 'd1', assignedTo: 'd1', bookedBy: 'shifa', rxId: 'RX-26-5TR4K9',
        consent: { rxShare: true, at: at(0, 11, 2), by: 'রোগী (মৌখিক, ফার্মাসিস্ট লিখেছেন)' },
        complaint: 'জ্বর ৪ দিন, গলা ব্যথা', complaints: ['জ্বর'],
        answers: { duration: 4, temp: '101.2', rash: 'no', breath: 'no', vomiting: 'no', bleeding: 'no', worse: 'no', allergy: '', meds: 'Napa 500' },
        reasons: ['৪ দিন ধরে জ্বর (>৩ দিন)'], completeness: 90, specialty: 'Medicine',
        vitals: { temp: '101.2°F', weight: '61 kg' },
        aiSummary: 'AI সহায়তা: প্রাপ্তবয়স্ক, জ্বর ৪ দিন (101.2°F), গলা ব্যথা। বিপদচিহ্ন নেই, কিন্তু ৩ দিনের বেশি জ্বর — ডাক্তার দেখানো দরকার।',
        notes: '', attachments: [],
        timeline: [
            { at: at(0, 10, 55), text: 'কাউন্টারে Care Case — Shifa Pharmacy' },
            { at: at(0, 10, 58), text: 'নিয়মে যাচাই — 🟠 ডাক্তার দেখান (৪ দিন ধরে জ্বর)' },
            { at: at(0, 11, 2), text: 'Dr. Mahmudul Hasan বুক — ভিডিও (এই দোকানের ট্যাবে) · ৳700 রোগী কাউন্টারে দিয়েছেন · AP-907' },
            { at: at(0, 11, 40), text: 'Rx ইস্যু — Dr. Mahmudul Hasan · Rx 5TR4K9 · রোগীর সম্মতিতে Shifa Pharmacy-তে এসেছে' },
        ],
    },
];

export const specialistRequests = [
    {
        id: 'SR-77', caseId: 'CC-10291', from: 'p1', specialty: 'Pediatrics', modes: ['video', 'review'], within: '২ ঘণ্টা', budget: [500, 1000], at: at(0, 10, 18), status: 'booked',
        responses: [
            { doctorId: 'd2', when: 'আজ ৮:২০ PM', fee: 800, mode: 'video', chosen: true },
            { doctorId: 'd4', when: 'এখনই', fee: 400, mode: 'video' },
        ],
    },
];

// Structured prescription items → quantity is calculated, doctor may override.
export const prescriptions = [
    {
        id: 'RX-26-2SC4L1', code: '2SC4L1', patientId: 'pt3', doctorId: 'd4', issuedAt: at(-20, 18, 0), status: 'issued', demo: true,
        complaint: 'বুক জ্বালা', diagnosis: 'Acid peptic disease',
        items: [{ medicineId: 3, dose: '1 Capsule', perDay: 2, timing: 'খাবারের আগে', days: 30, route: 'Oral', qty: 60, unit: 'Capsule', schedule: ['07:30', '19:30'] }],
        tests: [], advice: 'তেল-মশলা কম।', followUpDays: 21, access: [],
        // নমুনা (v114): 40 of 60 bought → 4 left when the newer Rx (RX-26-5TB3N7) came — carried into it (case 6)
        dispense: { 3: 40 }, partial: true,
        dispenseLog: [{ at: at(-20, 18, 30), by: 'Shifa Pharmacy', pharmacyId: 'shifa', saleId: 'INV-S-2010', lines: [{ medicineId: 3, base: 40 }] }],
    },
    {
        id: 'RX-26-8K4P72', code: '8K4P72', patientId: 'pt1', doctorId: 'd1', issuedAt: at(-1, 19, 10), status: 'issued',
        complaint: 'জ্বর, গা ব্যথা ৩ দিন; গ্যাস্ট্রিক', diagnosis: 'Viral fever, Dyspepsia',
        vitals: { bp: '130/85', temp: '101°F', pulse: 92, weight: '72 kg' },
        items: [
            { medicineId: 1, dose: '1 Tablet', perDay: 3, timing: 'খাবারের পরে', days: 5, route: 'Oral', qty: 15, unit: 'Tablet', schedule: ['08:00', '14:00', '22:00'] },
            { medicineId: 3, dose: '1 Capsule', perDay: 2, timing: 'খাবারের আগে', days: 14, route: 'Oral', qty: 28, unit: 'Capsule', schedule: ['07:30', '19:30'] },
            { medicineId: 6, dose: '1 Tablet', perDay: 1, timing: 'রাতে', days: 7, route: 'Oral', qty: 7, unit: 'Tablet', schedule: ['22:00'] },
        ],
        tests: ['CBC', 'Dengue NS1'], advice: 'প্রচুর পানি পান করুন। জ্বর ১০২°F-এর বেশি হলে যোগাযোগ করুন।', followUpDays: 5,
        access: [],
        // নমুনা: Seclo only 7 days' worth bought (of 14) — the rest is "আবার লাগবে"
        dispense: { 1: 15, 3: 14, 6: 7 }, partial: true,
        dispenseLog: [{ at: at(-1, 19, 40), by: 'Shifa Pharmacy', pharmacyId: 'shifa', saleId: 'INV-S-2201', lines: [{ medicineId: 1, base: 15 }, { medicineId: 3, base: 14 }, { medicineId: 6, base: 7 }] }],
    },
    {
        id: 'RX-26-3QW9D1', code: '3QW9D1', patientId: 'pt5', doctorId: 'd1', issuedAt: at(-6, 21, 50), status: 'issued',
        complaint: 'নিয়মিত চেকআপ — উচ্চ রক্তচাপ, ডায়াবেটিস', diagnosis: 'HTN, T2DM — stable',
        vitals: { bp: '140/90', sugar: '9.1 mmol/L' },
        items: [
            { medicineId: 10, dose: '1 Tablet', perDay: 1, timing: 'সকালে', days: 30, route: 'Oral', qty: 30, unit: 'Tablet', schedule: ['08:00'] },
            { medicineId: 9, dose: '1 Tablet', perDay: 2, timing: 'খাবারের পরে', days: 30, route: 'Oral', qty: 60, unit: 'Tablet', schedule: ['09:00', '21:00'] },
        ],
        tests: ['HbA1c'], advice: 'লবণ কম খাবেন, প্রতিদিন ৩০ মিনিট হাঁটবেন।', followUpDays: 30, refill: true,
        access: [{ grantee: 'shifa', at: at(0, 11, 41), once: true }],
        // নমুনা: bought 15 days of Bislol, only 7 days of Comet → Comet "শেষ হতে চলেছে"
        dispense: { 10: 15, 9: 14 }, partial: true,
        dispenseLog: [{ at: at(-6, 22, 5), by: 'Shifa Pharmacy', pharmacyId: 'shifa', saleId: 'INV-S-2188', lines: [{ medicineId: 10, base: 15 }, { medicineId: 9, base: 14 }] }],
    },
    // নমুনা (v77): a chronic patient's history — an older Rx by the same doctor, and one by another doctor (the pad's
    // "আগের মতো" list: own → place whole, other → view and take one medicine at a time)
    {
        id: 'RX-26-1PB6M3', code: '1PB6M3', patientId: 'pt5', doctorId: 'd1', issuedAt: at(-37, 20, 15), status: 'dispensed',
        complaint: 'প্রেশার আর সুগারের চেকআপ', diagnosis: 'HTN, T2DM',
        vitals: { bp: '150/95', sugar: '10.4 mmol/L' },
        items: [
            { medicineId: 10, dose: '1 Tablet', perDay: 1, timing: 'সকালে', days: 30, route: 'Oral', qty: 30, unit: 'Tablet', schedule: ['08:00'] },
            { medicineId: 9, dose: '1 Tablet', perDay: 2, timing: 'খাবারের পরে', days: 30, route: 'Oral', qty: 60, unit: 'Tablet', schedule: ['09:00', '21:00'] },
            // নমুনা (v114): Maxpro for 60 days, 42 bought — the newer Rx left it out and the doctor did not tap "বন্ধ" →
            // the patient is asked "চলবে?" (medicine-care-handoff.md §৬ case 5); ends in ~5 days → Shifa's refill list (case 7)
            { medicineId: 5, dose: '1 Capsule', perDay: 1, timing: 'খাবারের আগে', days: 60, route: 'Oral', qty: 60, unit: 'Capsule', schedule: ['07:30'] },
        ],
        tests: ['Lipid profile', 'Serum creatinine'], advice: 'লবণ কম খাবেন। মিষ্টি বাদ।', followUpDays: 30,
        access: [],
        dispense: { 10: 30, 9: 60, 5: 42 }, dispensedAt: at(-37, 20, 40), dispensedBy: 'Shifa Pharmacy',
        dispenseLog: [{ at: at(-37, 20, 40), by: 'Shifa Pharmacy', pharmacyId: 'shifa', saleId: 'INV-S-1890', lines: [{ medicineId: 10, base: 30 }, { medicineId: 9, base: 60 }, { medicineId: 5, base: 42 }] }],
    },
    {
        id: 'RX-26-9DL4X2', code: '9DL4X2', patientId: 'pt5', doctorId: 'd5', issuedAt: at(-15, 18, 30), status: 'issued',
        complaint: 'কাশি আর নাক দিয়ে পানি ৪ দিন', diagnosis: 'Allergic rhinitis',
        vitals: { temp: '98.8°F' },
        items: [
            { medicineId: 6, dose: '1 Tablet', perDay: 1, timing: 'রাতে', days: 10, route: 'Oral', qty: 10, unit: 'Tablet', schedule: ['22:00'] },
            { medicineId: 7, dose: '1 Tablet', perDay: 1, timing: 'রাতে', days: 30, route: 'Oral', qty: 30, unit: 'Tablet', schedule: ['22:00'] },
        ],
        tests: [], advice: 'ধুলো এড়িয়ে চলবেন।', followUpDays: 14,
        access: [],
    },
    {
        id: 'RX-26-7HM2C8', code: '7HM2C8', patientId: 'pt4', doctorId: 'd2', issuedAt: null, status: 'draft', caseId: 'CC-10291', assistedBy: 'p1',
        complaint: 'জ্বর ৪ দিন, বমি', diagnosis: '',
        vitals: { temp: '102.2°F', weight: '24 kg' },
        items: [
            { medicineId: 12, dose: '5 ml', perDay: 3, timing: 'খাবারের পরে', days: 5, route: 'Oral', qty: 1, unit: 'Bottle', override: true, schedule: ['08:00', '14:00', '20:00'] },
            { medicineId: 13, dose: '1 Sachet', perDay: 3, timing: 'বমির পরে', days: 3, route: 'Oral', qty: 9, unit: 'Sachet', schedule: ['10:00', '16:00', '22:00'] },
        ],
        tests: [], advice: '', followUpDays: 3,
        access: [],
    },
    {
        id: 'RX-26-5TR4K9', code: '5TR4K9', patientId: 'pt2', doctorId: 'd1', issuedAt: at(0, 11, 40), status: 'issued', kind: 'prescription', caseId: 'CC-10294', apptId: 'AP-907',
        complaint: 'জ্বর ৪ দিন, গলা ব্যথা', diagnosis: 'Viral pharyngitis',
        vitals: { temp: '101.2°F', weight: '61 kg' },
        items: [
            { medicineId: 1, name: 'Napa 500', dose: '1 Tablet', perDay: 3, timing: 'খাবারের পরে', days: 5, route: 'Oral', qty: 15, unit: 'Tablet', schedule: ['08:00', '14:00', '22:00'] },
            { medicineId: 6, name: 'Fexo 120', dose: '1 Tablet', perDay: 1, timing: 'রাতে শোয়ার আগে', days: 7, route: 'Oral', qty: 7, unit: 'Tablet', schedule: ['22:00'] },
        ],
        tests: ['CBC'], advice: 'কুসুম গরম লবণ-পানিতে গার্গল করুন। জ্বর ৩ দিনে না কমলে CBC করে জানাবেন।', followUpDays: 3,
        access: [{ grantee: 'shifa', at: at(0, 11, 40), via: 'case', ref: 'CC-10294' }],
    },
];

// Dose reminders + follow-up check-ins generated from prescriptions.
export const followups = [
    // Due today (নমুনা) → AutoRunner sends "কেমন আছেন? ১/২/৩" once (SMS log).
    // overdue, no answer → doctor sees "উত্তর আসেনি — খোঁজ নেওয়া বাকি" + কল (never "treatment failed")
    { id: 'FU-30', rxId: 'RX-26-3QW9D1', patientId: 'pt5', doctorId: 'd1', due: daysFromNow(-4), method: 'message', status: 'scheduled', ask: ['Symptoms', 'Medicine adherence'] },
    { id: 'FU-32', rxId: 'RX-26-5TR4K9', patientId: 'pt2', doctorId: 'd1', due: daysFromNow(0), method: 'message', status: 'scheduled', ask: ['Symptoms'] },
    { id: 'FU-31', rxId: 'RX-26-8K4P72', patientId: 'pt1', doctorId: 'd1', due: daysFromNow(4), method: 'ai', status: 'scheduled', ask: ['Symptoms', 'Medicine adherence', 'Side effects', 'Temperature'] },
    { id: 'FU-28', rxId: null, patientId: 'pt2', doctorId: 'd1', due: daysFromNow(0), method: 'message', status: 'answered', priority: 'yellow', answer: 'একই আছে', report: 'Cough same, no fever. Taking medicines. Needs review.' },
    { id: 'FU-27', rxId: null, patientId: 'pt6', doctorId: 'd1', due: daysFromNow(0), method: 'ai', status: 'answered', priority: 'red', answer: 'খারাপ', report: 'AI FOLLOW-UP: ✓ fever improved ⚠ cough worsened ⚠ mild breathing difficulty. Needs clinician review.' },
    { id: 'FU-25', rxId: null, patientId: 'pt5', doctorId: 'd1', due: daysFromNow(0), method: 'message', status: 'answered', priority: 'green', answer: 'ভালো', report: 'BP controlled at home (128/82). No side effects.' },
];

// Patient → pharmacy online orders.
export const orders = [
    // নমুনা (v114, medicine-care-handoff.md §৬): Ayaan's medicine from Al-Madina (not on the app), agreed by phone a day
    // and a half ago — nobody can tap "দিয়েছি" there → the guardian is asked "ওষুধ পৌঁছেছে?" (case 3)
    {
        id: 'ORD-485', patientId: 'pt3', forPatientId: 'pt4', careFor: 'pt4', pharmacyId: 'madina', at: at(-2, 10, 0), status: 'accepted', offApp: true, confirmedBy: 'phone', demo: true,
        log: [{ s: 'new', at: at(-2, 10, 0) }, { s: 'accepted', at: at(-2, 10, 20) }],
        delivery: 'pickup', payment: 'COD', payBy: 'member', total: 120, deliveryCharge: 0,
        lines: [{ medicineId: 1, unit: 'Tablet', qty: 10 }],
    },
    // নমুনা (v114): father's medicine on Shifa's khata, the guardian settles monthly — one from last month, one this
    // month, both delivered → "শিফা ফার্মেসি — খাতা · ২টা অর্ডার" + "দুইবার ঠিকঠাক — নিজে থেকে?" (case 2)
    {
        id: 'ORD-482', patientId: 'pt3', forPatientId: 'pt5', careFor: 'pt5', pharmacyId: 'shifa', at: at(-33, 9, 30), status: 'delivered', demo: true,
        log: [{ s: 'new', at: at(-33, 9, 30) }, { s: 'accepted', at: at(-33, 9, 40) }, { s: 'delivered', at: at(-33, 13, 0) }],
        delivery: 'home', address: 'House 12, Road 4, Mirpur 10', payment: 'due', payBy: 'khata', total: 1050, deliveryCharge: 40,
        lines: [{ medicineId: 10, unit: 'Tablet', qty: 30 }, { medicineId: 9, unit: 'Tablet', qty: 60 }],
    },
    {
        id: 'ORD-484', patientId: 'pt3', forPatientId: 'pt5', careFor: 'pt5', pharmacyId: 'shifa', at: at(-14, 10, 0), status: 'delivered', demo: true,
        log: [{ s: 'new', at: at(-14, 10, 0) }, { s: 'accepted', at: at(-14, 10, 5) }, { s: 'delivered', at: at(-14, 12, 30) }],
        delivery: 'home', address: 'House 12, Road 4, Mirpur 10', payment: 'due', payBy: 'khata', total: 300, deliveryCharge: 40,
        lines: [{ medicineId: 10, unit: 'Tablet', qty: 15 }], // not Monas — Monas stays finished by the count (case 4)
    },
    {
        id: 'ORD-501', patientId: 'pt3', forPatientId: 'pt5', pharmacyId: 'shifa', rxId: 'RX-26-3QW9D1', at: at(0, 11, 40), status: 'new', delivery: 'home',
        address: 'House 12, Road 4, Mirpur 10', payment: 'COD', deliveryCharge: 40,
        lines: [
            { medicineId: 10, unit: 'Tablet', qty: 30 },
            { medicineId: 9, unit: 'Tablet', qty: 60 },
        ],
    },
    {
        id: 'ORD-497', patientId: 'pt2', pharmacyId: 'shifa', at: at(-1, 16, 5), status: 'delivered', delivery: 'pickup', payment: 'bKash', deliveryCharge: 0,
        lines: [{ medicineId: 11, unit: 'Strip', qty: 2 }],
    },
    {
        id: 'ORD-493', patientId: 'pt5', pharmacyId: 'shifa', at: at(-3, 19, 40), deliveredAt: at(-3, 21, 0), status: 'delivered', delivery: 'home', address: 'Mirpur 10', payment: 'COD', deliveryCharge: 40,
        lines: [{ medicineId: 9, unit: 'Strip', qty: 3 }, { medicineId: 10, unit: 'Strip', qty: 3 }],
    },
    {
        id: 'ORD-490', patientId: 'pt1', pharmacyId: 'shifa', at: at(-6, 18, 10), deliveredAt: at(-6, 19, 30), status: 'delivered', delivery: 'home', address: 'Mirpur 2', payment: 'bKash', deliveryCharge: 40,
        lines: [{ medicineId: 9, unit: 'Strip', qty: 2 }],
    },
];

// Other pharmacies on the network (for Find Medicines and Stock Network).
// stock = base units by medicineId. "shifa" = our own pharmacy (live stock comes from batches).
// lat/lng = shop position; distanceKm is computed from it (straight line from the demo patient, Mirpur 10).
// hours = 'HH:MM-HH:MM' or open24; open: false = closed today (see lib/geo isOpenNow).
// NETWORK_BN: [nameBn, areaBn] → nameEn / nameBn / areaBn on each row (shared place shape, lib/names.js).
const NETWORK_BN = {
    shifa: ['শিফা ফার্মেসি', 'মিরপুর ১০'],
    lazz: ['লেকসাইড ফার্মা', 'মিরপুর ২'],
    popular: ['পপুলার মেডিসিন কর্নার', 'মিরপুর ১১'],
    madina: ['আল-মদিনা ফার্মেসি', 'মিরপুর ১০, সেনপাড়া'],
    bismillah: ['বিসমিল্লাহ ড্রাগ হাউস', 'পল্লবী'],
    maa: ['মা ফার্মেসি', 'কাজীপাড়া'],
    carepoint: ['কেয়ার পয়েন্ট ফার্মেসি', 'মিরপুর ১'],
    rahman: ['রহমান ফার্মেসি', 'মিঠাপুকুর, রংপুর'],
};
export const networkPharmacies = [
    { id: 'shifa', name: 'Shifa Pharmacy', area: 'Mirpur 10', address: 'Shop 4, Mirpur 10 Golchattar, Dhaka', lat: 23.8091, lng: 90.3696, hours: '08:00-24:00', delivery: true, deliveryCharge: 40, open: true, live: true, licence: 'DL-DHK-10482', licenceVerified: true },
    // sharing = what THAT pharmacy allows others to see (none | availability | approximate | quantity).
    // syncedMinsAgo > 120 → shown as "নিশ্চিত নয় — জিজ্ঞেস করুন".
    // licence = drug licence no. (DGDA); licenceVerified = our team checked it (being on the app is NOT a licence check).
    { id: 'lazz', name: 'Lakeside Pharma', area: 'Mirpur 2', address: 'Road 1, Mirpur 2 (Stadium side), Dhaka', lat: 23.8058, lng: 90.353, open24: true, delivery: true, deliveryCharge: 60, open: true, sharing: 'quantity', syncedMinsAgo: 4, phone: '01711-500600', connected: true, licence: 'DL-DHK-08817', licenceVerified: true, stock: { 1: 3000, 3: 900, 6: 200, 7: 60, 8: 36, 9: 500, 10: 90, 12: 20, 13: 200 } },
    { id: 'popular', name: 'Popular Medicine Corner', area: 'Mirpur 11', address: 'Main Road, Mirpur 11 Bus Stand, Dhaka', lat: 23.815, lng: 90.3668, hours: '09:00-23:00', delivery: false, open: true, sharing: 'availability', syncedMinsAgo: 12, phone: '01822-000222', connected: true, licence: 'DL-DHK-11350', licenceVerified: true, stock: { 1: 800, 3: 300, 7: 20, 8: 12, 10: 30, 11: 300 } },
    { id: 'madina', name: 'Al-Madina Pharmacy', area: 'Mirpur 10, Senpara', address: 'Senpara Parbata, Mirpur 10, Dhaka', lat: 23.804, lng: 90.3705, hours: '08:00-22:30', delivery: false, open: true, sharing: 'availability', syncedMinsAgo: 260, phone: '01933-414141', connected: false, licence: 'DL-DHK-12907', stock: { 8: 9, 5: 40 } },
    { id: 'bismillah', name: 'Bismillah Drug House', area: 'Pallabi', address: 'Pallabi Main Road, Mirpur, Dhaka', lat: 23.8175, lng: 90.364, hours: '10:00-23:00', delivery: false, open: true, sharing: 'none', syncedMinsAgo: 6, phone: '01855-000555', connected: false, stock: { 8: 30, 7: 40 } },
    { id: 'maa', name: 'Maa Pharmacy', area: 'Kazipara', address: 'Kazipara Bus Stop, Mirpur, Dhaka', lat: 23.7955, lng: 90.3745, hours: '09:00-22:00', delivery: true, deliveryCharge: 50, open: false, sharing: 'approximate', syncedMinsAgo: 30, phone: '01844-000444', connected: false, stock: { 1: 600, 6: 100, 8: 6, 9: 900, 10: 120, 12: 6 } },
    { id: 'carepoint', name: 'Care Point Pharmacy', area: 'Mirpur 1', address: 'Mirpur 1 Shah Ali Market Road, Dhaka', lat: 23.798, lng: 90.354, open24: true, delivery: true, deliveryCharge: 50, open: true, sharing: 'approximate', syncedMinsAgo: 18, phone: '01766-240240', connected: false, stock: { 1: 400, 3: 200, 8: 24, 10: 60, 11: 120 } },
    { id: 'rahman', name: 'Rahman Pharmacy', area: 'Mithapukur, Rangpur', address: 'Mithapukur Bazar, Rangpur', lat: 25.556, lng: 89.289, hours: '08:00-22:00', delivery: false, open: true, sharing: 'availability', syncedMinsAgo: 15, phone: '01700-998877', connected: false, stock: { 1: 1200, 12: 14, 13: 120 } },
].map((p) => ({ ...p, nameEn: p.name, nameBn: NETWORK_BN[p.id]?.[0], areaBn: NETWORK_BN[p.id]?.[1], distanceKm: distanceKm(PATIENT_LOC, p) }));

// Pharmacy-to-pharmacy (Stock Network) transactions.
export const p2p = [
    { id: 'P2P-12', from: 'lazz', to: 'shifa', medicineId: 8, qty: 6, unit: 'Tablet', type: 'credit', status: 'pending', amount: 270, at: at(0, 9, 30), direction: 'outgoing' },
    { id: 'P2P-09', from: 'shifa', to: 'popular', medicineId: 1, qty: 2, unit: 'Box', type: 'borrow', status: 'return_pending', amount: 0, at: at(-3, 18, 0), direction: 'incoming' },
];
