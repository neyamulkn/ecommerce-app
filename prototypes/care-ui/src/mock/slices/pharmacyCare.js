// Slice owned by: Agent C — Pharmacy prescriptions, care desk, stock network, online orders, doctor network.
// Contract: seed() returns NEW state keys (prefix them to avoid clashes);
// actions(api) returns functions. api = { setState, getState, notify, nextId, deductFefo }.
// Actions may update shared keys (e.g. batches, movements, prescriptions) with setState(s => ...).
//
// Own keys (prefix pc_): pc_scans, pc_delivery, pc_doctorLinks, pc_doctorOrders, pc_doctorCredit,
// pc_consultBills, pc_learning, pc_hospitals, pc_courses, pc_careSettings.

import { unitBase, daysFromNow, daysUntil } from '../../lib/format';

// Same rule as the sale itself (deductFefo): expired and recalled batches don't count — no more silent short deliveries.
const sellable = (s, id) => s.batches.filter((b) => b.medicineId === id && b.qty > 0 && !b.hold && daysUntil(b.expiry) >= 0).reduce((a, b) => a + b.qty, 0);
import { consultRows } from './doctor';
import { withStatus } from './shared';
import { arrivedPatch, arrivedText, HOLD_HOURS } from '../../lib/requestArrive';

const now = () => new Date().toISOString();
const at = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};
export const OUR = 'shifa';

/**
 * Care Desk privacy: a pharmacy sees only cases it opened, booked, or that were explicitly shared to it.
 * Provider cases stay in the doctor portal; the patient's own AI checks stay with the patient unless shared.
 */
export const caseVisibleTo = (c, pharmacyId = OUR) => c.openedBy === pharmacyId || c.bookedBy === pharmacyId || (c.sharedWith || []).includes(pharmacyId);
export const pharmacyCases = (s, pharmacyId = OUR) => (s.careCases || []).filter((c) => caseVisibleTo(c, pharmacyId));
/** A patient's own AI case the pharmacy may open at the counter: by the case code the patient shows, or phone (+ OTP). */
export const findSharedCase = (s, { code, phone }) => {
    const digits = (x) => String(x || '').replace(/\D/g, '');
    const open = (s.careCases || []).filter((c) => c.openedBy === 'patient-ai' && !['closed', 'referred'].includes(c.status));
    if (code) {
        const k = String(code).trim().toUpperCase();
        return open.find((c) => (c.shareCode || '').toUpperCase() === k || c.id.toUpperCase() === k) || null;
    }
    const ph = digits(phone);
    if (ph.length < 11) return null;
    const pids = (s.patients || []).filter((p) => digits(p.phone) === ph).map((p) => p.id);
    return open.filter((c) => pids.includes(c.patientId)).sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)))[0] || null;
};

/** Pharmacy "সেবা ফি" income — from POS service lines only (separate from medicine sales and from doctor fees). */
export const careFeeIncome = (s, fromIso) => {
    const rows = [
        ...(s.sales || []).flatMap((x) => (x.services || []).filter((v) => v.kind === 'care_fee').map((v) => ({ ...v, at: x.at, saleId: x.id, caseId: x.caseId }))),
        // Taken at the doctor-booking screen (ডাক্তার ফি খাতা), not through the POS.
        ...(s.pc_doctorFees || []).filter((r) => r.careFee).map((r) => ({ kind: 'care_fee', label: 'পরামর্শ সেবা ফি', amount: r.careFee, at: r.at, caseId: r.caseId, apptId: r.apptId })),
    ];
    const list = fromIso ? rows.filter((r) => r.at >= fromIso) : rows;
    const waived = (s.careCases || []).filter((c) => c.careFee?.waived && (!fromIso || (c.careFee.at || '') >= fromIso));
    return { total: list.reduce((a, r) => a + (Number(r.amount) || 0), 0), count: list.length, rows: list, waived: waived.length, waivedAmount: waived.reduce((a, c) => a + (c.careFee.amount || 0), 0) };
};

/** Follow-up is "due" from its due time until it is handled. */
export const followupDue = (c) => !!c.followUp && ['scheduled', 'answered'].includes(c.followUp.status) && new Date(c.followUp.due).getTime() <= new Date().setHours(23, 59, 59, 999);

/* ---------- Learning Center content ---------- */

const q = (text, options, answer) => ({ text, options, answer });

export const courses = [
    {
        id: 'concept', title: 'Medicine Concept', bn: 'ওষুধের মূল ধারণা', level: 'Beginner', minutes: 40, color: 'brand',
        lessons: ['Generic বনাম Brand', 'Strength, Dosage form ও Route', 'Dose, Frequency ও Duration পড়া', 'Storage ও Expiry'],
        quiz: [
            q('Napa 500 এর Generic নাম কী?', ['Paracetamol', 'Omeprazole', 'Metformin', 'Fexofenadine'], 0),
            q('"1+0+1" মানে কী?', ['দিনে ১ বার', 'সকালে ও রাতে ১টি করে', 'দুপুরে ২টি', 'প্রয়োজন হলে'], 1),
            q('FEFO-তে কোন ব্যাচ আগে বিক্রি হয়?', ['নতুন ব্যাচ', 'যেটার Expiry আগে', 'যেটার দাম বেশি', 'যেকোনো'], 1),
            q('Syrup 120 mg/5 ml — 10 ml এ কত mg?', ['120 mg', '240 mg', '60 mg', '500 mg'], 1),
            q('মেয়াদ শেষ ওষুধ কী করবেন?', ['ছাড়ে বিক্রি', 'আলাদা করে Expiry Claim/ধ্বংস', 'নতুন স্টকের সাথে রাখা', 'রোগীকে ফ্রি দেওয়া'], 1),
        ],
    },
    {
        id: 'otc', title: 'OTC Basics', bn: 'OTC ওষুধ — কখন দেবেন, কখন না', level: 'Beginner', minutes: 35, color: 'green',
        lessons: ['OTC কী, Rx কী', 'জ্বর ও ব্যথা', 'সর্দি-অ্যালার্জি', 'গ্যাস্ট্রিক ও ডায়রিয়া (ORS)', 'কখন ডাক্তারের কাছে পাঠাবেন'],
        quiz: [
            q('৪ বছরের শিশুর জ্বরের সাথে বারবার বমি — কী করবেন?', ['OTC দিয়ে দিন', 'ডাক্তার/হাসপাতালে রেফার', 'অ্যান্টিবায়োটিক দিন', 'কিছু না'], 1),
            q('ডায়রিয়ায় প্রথম প্রয়োজন কী?', ['Antibiotic', 'ORS / খাবার স্যালাইন', 'Vitamin C', 'Antacid'], 1),
            q('Paracetamol প্রাপ্তবয়স্কের দিনে সর্বোচ্চ সাধারণত কত?', ['১ g', '৪ g', '১০ g', 'সীমা নেই'], 1),
            q('শ্বাসকষ্টসহ কাশি — কোন পথ?', ['Green — OTC', 'Red — জরুরি রেফার', 'শুধু কফ সিরাপ', 'পরে আসতে বলুন'], 1),
            q('Fexofenadine সাধারণত কিসে ব্যবহার হয়?', ['অ্যালার্জি/সর্দি', 'ডায়াবেটিস', 'উচ্চ রক্তচাপ', 'গ্যাস্ট্রিক'], 0),
        ],
    },
    {
        id: 'abx', title: 'Antibiotic Awareness', bn: 'অ্যান্টিবায়োটিক সচেতনতা (AMR)', level: 'Important', minutes: 30, color: 'amber',
        lessons: ['AMR কী ও কেন বিপজ্জনক', 'প্রেসক্রিপশন ছাড়া নয়', 'পুরো কোর্স শেষ করা', 'রোগীকে কীভাবে বোঝাবেন'],
        quiz: [
            q('প্রেসক্রিপশন ছাড়া Azithromycin চাইলে?', ['বিক্রি করুন', 'বুঝিয়ে ডাক্তার দেখাতে বলুন / Care Desk', 'অর্ধেক কোর্স দিন', 'অন্য অ্যান্টিবায়োটিক দিন'], 1),
            q('ভাইরাস জ্বরে অ্যান্টিবায়োটিক কাজ করে?', ['হ্যাঁ', 'না', 'কখনো কখনো সবসময়', 'শিশুদের ক্ষেত্রে হ্যাঁ'], 1),
            q('কোর্স মাঝপথে বন্ধ করলে কী হতে পারে?', ['কিছু না', 'রেজিস্ট্যান্স তৈরি', 'দ্রুত সুস্থ', 'ওষুধ সস্তা হয়'], 1),
            q('AMR পুরো রূপ?', ['Anti Medicine Rule', 'Antimicrobial Resistance', 'Auto Medical Report', 'কোনোটিই না'], 1),
            q('অ্যান্টিবায়োটিক বিক্রির সময় কী রেকর্ড রাখা উচিত?', ['কিছু না', 'Rx Code / ডাক্তারের নাম', 'শুধু দাম', 'শুধু ব্যাচ'], 1),
        ],
    },
    {
        id: 'pos', title: 'Staff POS Training', bn: 'স্টাফ POS ট্রেনিং', level: 'Staff', minutes: 25, color: 'violet',
        lessons: ['বিক্রি শুরু ও ওষুধ খোঁজা', 'Box/Strip/Tablet ইউনিট', 'বাকি ও পেমেন্ট', 'Return ও Day Close'],
        quiz: [
            q('১ Box Napa 500 = কত Tablet?', ['10', '50', '100', '12'], 2),
            q('কাস্টমার বাকিতে নিলে কোথায় ওঠে?', ['খরচে', 'বাকির খাতায় (Customers & Due)', 'পারচেজে', 'কোথাও না'], 1),
            q('স্টকে না থাকা ওষুধ চাইলে?', ['না বলে দিন', 'Medicine Request তৈরি করুন', 'বিক্রি দেখান', 'অন্য দাম দিন'], 1),
            q('দিন শেষে ক্যাশ মিলাতে কোন মেনু?', ['Day Close', 'Labels', 'Packaging', 'Learning'], 0),
            q('ছাড় দেওয়ার সীমা কে ঠিক করে?', ['কাস্টমার', 'ওষুধের safe max discount ও মালিকের সেটিং', 'ক্যাশিয়ার ইচ্ছামতো', 'সাপ্লায়ার'], 1),
        ],
    },
];

export default {
    seed: () => ({
        pc_scans: [
            {
                id: 'SCN-41', at: at(-1, 18, 20), patient: 'Rokeya Begum', source: 'camera', status: 'sent',
                lines: [
                    { raw: 'Tab. Napa 500mg 1+1+1 x 5d', medicineId: 1, confidence: 97, qty: 15, unit: 'Tablet', state: 'confirmed' },
                    { raw: 'Cap. Seclo 20 1+0+1 x 14d', medicineId: 3, confidence: 92, qty: 28, unit: 'Capsule', state: 'confirmed' },
                ],
            },
            {
                id: 'SCN-38', at: at(-3, 11, 5), patient: 'Walk-in', source: 'upload', status: 'discarded',
                lines: [{ raw: 'Tab. Mon?s 10 0+0+1', medicineId: 7, confidence: 74, qty: 10, unit: 'Tablet', state: 'rejected' }],
            },
        ],
        pc_delivery: {
            areas: ['Mirpur 10', 'Mirpur 11', 'Mirpur 2', 'Kazipara', 'Pallabi'],
            charge: 40, freeAbove: 1500, minOrder: 200, hours: '9:00 AM – 11:00 PM', autoAccept: false, pickup: true, cod: true, bkash: true,
            // who takes orders out (নমুনা) — picked at hand-over; the patient / tracking link sees the name + phone
            riders: [{ name: 'Rakib (দোকানের রাইডার)', phone: '01711-000441' }, { name: 'Sohel (পাঠাও/চুক্তি)', phone: '01911-552210' }],
        },
        pc_doctorLinks: [
            { id: 'DL-1', doctorId: 'd1', status: 'connected', since: daysFromNow(-210), chamber: 'c1', note: 'Shifa Pharmacy Chamber — নিয়মিত বসেন' },
            { id: 'DL-2', doctorId: 'd4', status: 'connected', since: daysFromNow(-45), note: 'Online partner — Care Desk কেস নেন' },
            { id: 'DL-3', doctorId: 'd2', status: 'connected', since: daysFromNow(-30), note: 'শিশু রোগীর Online রেফারেল নেন — Care Desk কেস' },
            { id: 'DL-5', external: { name: 'Dr. Shirin Sultana (ENT)', phone: '01712-448800', bmdc: 'A-52107' }, status: 'pending', direction: 'incoming', at: at(0, 9, 10), note: 'নাক-কান-গলার রোগীদের Online রেফারেল নিতে চান' },
            { id: 'DL-4', doctorId: 'd3', status: 'pending', direction: 'outgoing', at: at(-1, 16, 0), note: 'আমরা পাঠিয়েছি — Gynae রেফারেল' },
        ],
        pc_doctorOrders: [
            { id: 'DO-21', doctorId: 'd1', at: at(0, 17, 30), status: 'pending', note: 'চেম্বারের জন্য', lines: [{ medicineId: 1, unit: 'Box', qty: 1 }, { medicineId: 13, unit: 'Box', qty: 1 }] },
            { id: 'DO-18', doctorId: 'd1', at: at(-4, 19, 0), status: 'supplied', amount: 360, lines: [{ medicineId: 6, unit: 'Strip', qty: 4 }] },
        ],
        pc_doctorCredit: [
            { id: 'DC-1', doctorId: 'd1', at: at(-12, 20, 0), text: 'চেম্বার ভাড়া (মাসিক) — ডাক্তার পাবেন না, আমরা পাব', amount: 3000 },
            { id: 'DC-2', doctorId: 'd1', at: at(-4, 19, 0), text: 'DO-18 ওষুধ সাপ্লাই', amount: 360 },
            { id: 'DC-3', doctorId: 'd1', at: at(-2, 21, 0), text: 'পেমেন্ট পাওয়া — Cash', amount: -2000 },
        ],
        pc_consultBills: [
            { id: 'CB-7', doctorId: 'd4', patientName: 'Jamal Uddin', caseId: null, fee: 400, at: at(-2, 13, 0), status: 'unpaid', recover: 'free' },
            { id: 'CB-5', doctorId: 'd1', patientName: 'Abul Kashem', caseId: null, fee: 300, at: at(-6, 20, 0), status: 'paid', recover: 'bill' },
        ],
        pc_learning: { concept: { done: [0, 1], score: null }, pos: { done: [0, 1, 2, 3], score: 5 } },
        pc_hospitals: [
            // name = English (old field); nameBn / nameEn / areaBn → placeLabel() shows Bangla big in bn mode.
            { name: 'Al-Helal Specialized Hospital', nameEn: 'Al-Helal Specialized Hospital', nameBn: 'আল-হেলাল স্পেশালাইজড হাসপাতাল', area: 'Mirpur 10 গোলচত্বর', areaBn: 'মিরপুর ১০ গোলচত্বর', km: 0.6, phone: '01711-000001', er: '24/7 Emergency' },
            { name: 'Delta Medical College & Hospital', nameEn: 'Delta Medical College & Hospital', nameBn: 'ডেল্টা মেডিকেল কলেজ ও হাসপাতাল', area: 'Mirpur 1', areaBn: 'মিরপুর ১', km: 2.4, phone: '01711-000002', er: '24/7 Emergency' },
            { name: 'Shaheed Suhrawardy Medical College Hospital', nameEn: 'Shaheed Suhrawardy Medical College Hospital', nameBn: 'শহীদ সোহরাওয়ার্দী মেডিকেল কলেজ হাসপাতাল', aliases: ['suhrawardy', 'সোহরাওয়ার্দী'], area: 'Sher-e-Bangla Nagar', areaBn: 'শেরেবাংলা নগর', km: 5.1, phone: '01711-000003', er: 'সরকারি — জরুরি বিভাগ' },
            { name: 'National Institute of Diseases of the Chest & Hospital', nameEn: 'National Institute of Diseases of the Chest & Hospital', nameBn: 'জাতীয় বক্ষব্যাধি ইনস্টিটিউট ও হাসপাতাল', aliases: ['nidch', 'chest hospital', 'বক্ষব্যাধি'], area: 'Mohakhali', areaBn: 'মহাখালী', km: 7.8, phone: '01711-000004', er: 'শ্বাসকষ্ট/বুকের রোগ' },
        ],
        // "পরামর্শ সেবা ফি" — the pharmacy's own income (Finance: "সেবা ফি"), never a commission on medicine and never mixed with
        // the doctor's fee. serviceFeeWhen: 'doctor' (শুধু অনলাইন ডাক্তার বুক করলে) | 'every' (প্রতিটা কেয়ার কেসে).
        // Owner decision: the pharmacy decides — default OFF (৳30 ready if they switch it on). The platform takes nothing from it.
        // vitalsFeeOn / vitalsFee: "স্বাস্থ্য মাপা" fee — also the pharmacy's choice, default OFF.
        // chamberOn: this shop runs a doctor chamber (ডাক্তার এখানে বসেন) → "আজকের চেম্বার" menu shows and patients can find the
        // shop's chamber in their app. Most shops don't, so it is one switch in সেটিং (may become a paid add-on later).
        pc_careSettings: { serviceFeeOn: false, serviceFee: 30, serviceFeeWhen: 'doctor', vitalsFeeOn: false, vitalsFee: 20, chamberOn: true },
        // ডাক্তার ফি খাতা — money taken at the doctor-booking screen (never through the POS, never in sales/profit).
        // { id, at, apptId, caseId, doctorId, patientId, docFee (doctor's fee), fee (doctor's part taken from the patient),
        //   careFee (pharmacy's own সেবা ফি), method: cash|bkash|direct|free, settle: account|prepay|chamber|patient, by }
        // Demo: serial 1 at today's Shifa chamber paid ৳500 cash at the counter (the doctor's money, settled at day end).
        pc_doctorFees: [{ id: 'DF-1', at: new Date().toISOString(), apptId: 'AP-901', doctorId: 'd1', patientId: 'pt1', docFee: 500, fee: 500, careFee: 0, method: 'cash', settle: 'chamber', by: 'Hasan Ali' }],
        // Counter readings ("স্বাস্থ্য মাপা"). Shared health record: the patient and their doctor see the same rows.
        // { id, patientId|null, name (walk-in without record), at, by (pharmacy), bp:{sys,dia}, sugar:{v,when}, temp:{v}, spo2:{v}, pulse:{v}, weight:{v}, level, sms }
        vitals: [
            { id: 'VT-1', patientId: 'pt5', at: at(-92, 10, 5), by: OUR, bp: { sys: 162, dia: 98 }, sugar: { v: 11.8, when: 'fasting' }, weight: { v: 67 }, level: 2, sms: true },
            { id: 'VT-2', patientId: 'pt5', at: at(-61, 10, 20), by: OUR, bp: { sys: 150, dia: 94 }, sugar: { v: 9.6, when: 'fasting' }, weight: { v: 66.5 }, level: 2, sms: true },
            { id: 'VT-3', patientId: 'pt5', at: at(-30, 9, 50), by: OUR, bp: { sys: 142, dia: 90 }, sugar: { v: 8.1, when: 'fasting' }, weight: { v: 66 }, level: 2, sms: true },
            { id: 'VT-4', patientId: 'pt5', at: at(-2, 10, 10), by: OUR, bp: { sys: 136, dia: 86 }, sugar: { v: 7.2, when: 'fasting' }, weight: { v: 66 }, level: 2, sms: true },
            { id: 'VT-5', patientId: 'pt8', at: at(-28, 19, 0), by: OUR, bp: { sys: 148, dia: 92 }, pulse: { v: 84 }, level: 2, sms: true },
            { id: 'VT-6', patientId: 'pt8', at: at(-1, 18, 40), by: OUR, bp: { sys: 138, dia: 88 }, pulse: { v: 80 }, level: 1, sms: true },
            { id: 'VT-7', patientId: 'pt1', at: at(-15, 11, 0), by: OUR, sugar: { v: 10.4, when: 'after' }, level: 1, sms: true },
            { id: 'VT-8', patientId: null, name: 'Walk-in', at: at(0, 9, 30), by: OUR, bp: { sys: 124, dia: 80 }, level: 0, sms: false },
        ],
    }),

    actions: ({ setState, getState, notify, nextId, deductFefo }) => {
        const medOf = (s, id) => s.medicines.find((m) => m.id === id);

        /** Add a batch for stock received from another pharmacy (counts as goods receive). */
        const receiveInto = (s, medicineId, baseQty, ref, type) => {
            const med = medOf(s, medicineId);
            const id = Math.max(0, ...s.batches.map((b) => b.id)) + 1;
            const batch = { id, medicineId, batch: `NW${id}`, expiry: daysFromNow(365), qty: baseQty, cost: med?.cost ?? 0 };
            return { batches: [...s.batches, batch], movements: [{ id: nextId('MV'), at: now(), medicineId, batch: batch.batch, qty: baseQty, type, ref }, ...s.movements] };
        };

        // ওষুধ এসেছে → the waiting customers (one function: pcTellArrived and the old pcNotifyAll name)
        const tellArrived = (ids = null) => {
                const s0 = getState();
                const rows = (s0.requests || []).filter((r) => r.status === 'received' && (!ids || ids.includes(r.id)));
                const res = arrivedPatch(s0, new Set(rows.map((r) => r.id)));
                setState((s) => ({ ...s, ...res.patch(s) }));
                notify(res.told ? arrivedText(res).slice(3) : 'জানানোর মতো কেউ নেই (ফোন নম্বর নেই)', res.told ? 'success' : 'info');
            };

        return {
            /** One row in the ডাক্তার ফি খাতা (booking screen). Returns the id. */
            pcDoctorFee: (row) => {
                const id = nextId('DF');
                setState((s) => ({ ...s, pc_doctorFees: [{ id, at: now(), ...row }, ...(s.pc_doctorFees || [])] }));
                return id;
            },

            /* ---------- walk-in patients ---------- */
            pcAddPatient: (p) => {
                const id = nextId('PT');
                setState((s) => ({ ...s, patients: [...s.patients, { allergies: [], chronic: [], ...p, id }] }));
                return id;
            },

            /* ---------- স্বাস্থ্য মাপা ---------- */
            /** Save one counter reading. level is computed by the caller (lib/vitals rateReading). Returns the id. */
            pcSaveVitals: (row) => {
                const id = nextId('VT');
                setState((s) => ({ ...s, vitals: [{ id, at: now(), by: OUR, ...row }, ...(s.vitals || [])] }));
                notify(row.sms ? 'মাপ সেভ হয়েছে — রোগীর ফোনে SMS গেছে' : 'মাপ সেভ হয়েছে');
                return id;
            },

            /* ---------- Rx scan ---------- */
            pcSaveScan: (scan) => {
                const id = scan.id || nextId('SCN');
                setState((s) => {
                    const exists = s.pc_scans.some((x) => x.id === id);
                    return { ...s, pc_scans: exists ? s.pc_scans.map((x) => (x.id === id ? { ...x, ...scan } : x)) : [{ at: now(), ...scan, id }, ...s.pc_scans] };
                });
                return id;
            },

            /* ---------- requests ---------- */
            pcReserveRequest: (id) => {
                const until = new Date(Date.now() + HOLD_HOURS * 3600e3).toISOString();
                setState((s) => ({ ...s, requests: s.requests.map((r) => (r.id === id ? { ...r, reservedUntil: until } : r)) }));
                notify('২৪ ঘণ্টা তুলে রাখা হলো — এর মধ্যে অন্য কাউকে বিক্রি করতে গেলে সতর্ক করবে');
            },
            /**
             * "ওষুধ এসেছে" to everyone waiting on these requests (all arrived ones when ids is empty). SMS cost rule: a
             * customer on the app gets a free notice there; only the others get an SMS. One message per phone.
             * Real build: POST /pharmacy/requests/notify { ids } → app notification or sms_outbox per phone.
             */
            pcTellArrived: tellArrived,
            pcNotifyAll: () => tellArrived(),

            /* ---------- reminders ---------- */

            /* ---------- Stock Network (P2P) ---------- */
            /** We ask another pharmacy (`to` = them). type: sell | credit | borrow | redirect */
            pcRequestP2P: ({ pharmacyId, medicineId, qty, unit, type, note }) => {
                const s0 = getState();
                const med = medOf(s0, medicineId);
                const amount = type === 'sell' || type === 'credit' ? Math.round(qty * unitBase(med, unit) * med.mrp * 0.9) : 0;
                const id = nextId('P2P');
                const row = {
                    id, from: pharmacyId, to: OUR, medicineId, qty, unit, type, amount, note, at: now(), direction: 'outgoing',
                    status: type === 'redirect' ? 'redirected' : 'pending',
                };
                setState((s) => ({ ...s, p2p: [row, ...s.p2p] }));
                const ph = s0.networkPharmacies.find((p) => p.id === pharmacyId)?.name;
                notify(type === 'redirect' ? `রোগীকে ${ph}-এর ঠিকানা SMS করা হয়েছে (হিসাব হবে না)` : `${ph}-এ রিকোয়েস্ট গেছে`);
                return id;
            },
            pcSimulateIncomingP2P: () => {
                const id = nextId('P2P');
                const row = { id, from: OUR, to: 'maa', medicineId: 3, qty: 3, unit: 'Strip', type: 'credit', amount: 162, at: now(), direction: 'incoming', status: 'pending', note: 'রোগী দাঁড়িয়ে আছে' };
                setState((s) => ({ ...s, p2p: [row, ...s.p2p] }));
                notify('Maa Pharmacy থেকে নতুন রিকোয়েস্ট এসেছে', 'info');
            },
            pcSetP2PStatus: (id, status) => setState((s) => ({ ...s, p2p: s.p2p.map((r) => (r.id === id ? { ...r, status } : r)) })),

            /** Incoming: we hand over medicine → deduct our stock FEFO. */
            pcDeliverP2P: (id) => {
                const s0 = getState();
                const r = s0.p2p.find((x) => x.id === id);
                const med = medOf(s0, r.medicineId);
                const base = r.qty * unitBase(med, r.unit);
                const have = sellable(s0, r.medicineId);
                if (have < base) return notify('স্টকে যথেষ্ট নেই — ডেলিভারি করা যাবে না', 'error');
                setState((s) => {
                    const batches = s.batches.map((b) => ({ ...b }));
                    const moves = deductFefo(batches, r.medicineId, base, { type: 'Inter-pharmacy out', id });
                    const status = r.type === 'borrow' ? 'return_pending' : r.type === 'credit' ? 'credit_due' : 'completed';
                    return { ...s, batches, movements: [...moves, ...s.movements], p2p: s.p2p.map((x) => (x.id === id ? { ...x, status, deliveredAt: now() } : x)) };
                });
                notify('ডেলিভারি হয়েছে — স্টক কমেছে (অন্য ফার্মেসিতে গেছে)');
            },

            /** Outgoing: medicine arrived from the other pharmacy → stock rises (goods receive). */
            pcReceiveP2P: (id) => {
                const s0 = getState();
                const r = s0.p2p.find((x) => x.id === id);
                const med = medOf(s0, r.medicineId);
                const base = r.qty * unitBase(med, r.unit);
                setState((s) => {
                    const status = r.type === 'borrow' ? 'return_pending' : r.type === 'credit' ? 'credit_due' : 'completed';
                    return { ...s, ...receiveInto(s, r.medicineId, base, id, 'Inter-pharmacy in'), p2p: s.p2p.map((x) => (x.id === id ? { ...x, status, receivedAt: now() } : x)) };
                });
                notify('মাল বুঝে নেওয়া হয়েছে — স্টক বেড়েছে');
            },

            /** Settle: money paid, or borrowed medicine returned in kind. */
            pcSettleP2P: (id) => {
                const s0 = getState();
                const r = s0.p2p.find((x) => x.id === id);
                const med = medOf(s0, r.medicineId);
                const base = r.qty * unitBase(med, r.unit);
                if (r.type === 'borrow' && r.to === OUR) {
                    // we borrowed → we return medicine
                    const have = sellable(s0, r.medicineId);
                    if (have < base) return notify('ফেরত দেওয়ার মতো স্টক নেই', 'error');
                    setState((s) => {
                        const batches = s.batches.map((b) => ({ ...b }));
                        const moves = deductFefo(batches, r.medicineId, base, { type: 'Inter-pharmacy out', id });
                        return { ...s, batches, movements: [...moves, ...s.movements], p2p: s.p2p.map((x) => (x.id === id ? { ...x, status: 'settled', settledAt: now() } : x)) };
                    });
                    return notify('ধার করা ওষুধ ফেরত দেওয়া হয়েছে');
                }
                if (r.type === 'borrow') {
                    setState((s) => ({ ...s, ...receiveInto(s, r.medicineId, base, id, 'Inter-pharmacy in'), p2p: s.p2p.map((x) => (x.id === id ? { ...x, status: 'settled', settledAt: now() } : x)) }));
                    return notify('ধার দেওয়া ওষুধ ফেরত পাওয়া গেছে — স্টক বেড়েছে');
                }
                setState((s) => ({ ...s, p2p: s.p2p.map((x) => (x.id === id ? { ...x, status: 'settled', settledAt: now() } : x)) }));
                notify(r.to === OUR ? `৳${r.amount} দেওয়া হয়েছে` : `৳${r.amount} বুঝে পাওয়া গেছে`);
            },

            /* ---------- Online orders ---------- */
            pcSetDelivery: (patch) => {
                setState((s) => ({ ...s, pc_delivery: { ...s.pc_delivery, ...patch } }));
            },
            /**
             * Not everything in stock: send the patient a changed cart (only what the shop has, fewer pieces where short)
             * instead of rejecting the whole order. The patient confirms or cancels (pat_confirmQuote) — same "quote" step
             * as photo orders. lines = [{ medicineId, unit, qty }], total includes delivery.
             */
            pcSendPartial: (id, lines, total, note) => {
                setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...withStatus(o, 'quote'), origLines: o.origLines || o.lines, lines, total, pharmacistNote: note } : o)) }));
                notify('বদলানো কার্ট রোগীকে পাঠানো হয়েছে — রাজি হলে অর্ডার চলবে', 'info');
            },
            pcRejectOrder: (id, reason) => {
                setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...withStatus(o, 'rejected'), rejectReason: reason } : o)) }));
                notify('অর্ডার বাতিল — রোগীকে কারণসহ জানানো হয়েছে', 'info');
            },
            pcPatchOrder: (id, patch) => setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...(patch.status ? withStatus(o, patch.status) : o), ...patch } : o)) })),

            /* ---------- Doctor network ---------- */
            pcSetDoctorLink: (id, status) => {
                setState((s) => ({ ...s, pc_doctorLinks: s.pc_doctorLinks.map((l) => (l.id === id ? { ...l, status, since: status === 'connected' ? daysFromNow(0) : l.since } : l)) }));
                notify(status === 'connected' ? 'ডাক্তার কানেক্টেড' : 'রিকোয়েস্ট বাতিল', status === 'connected' ? 'success' : 'info');
            },
            pcInviteDoctor: ({ name, phone, bmdc }) => {
                setState((s) => ({ ...s, pc_doctorLinks: [{ id: nextId('DL'), external: { name, phone, bmdc }, status: 'pending', direction: 'outgoing', at: now(), note: 'আমন্ত্রণ SMS পাঠানো হয়েছে' }, ...s.pc_doctorLinks] }));
                notify(`${name}-কে আমন্ত্রণ SMS পাঠানো হয়েছে`);
            },
            /** Visit fee collected (counter POS line, bKash link, or manually) → appointment paid, consult PAID, case can start. */
            pcMarkApptPaid: (id, via) => {
                const s0 = getState();
                const a = s0.appointments.find((x) => x.id === id);
                if (!a || a.paid) return;
                setState((s) => ({
                    ...s,
                    appointments: s.appointments.map((x) => (x.id === id ? { ...x, paid: true, paidVia: via || x.paidVia } : x)),
                    // Counter-collected fee on a "pay at booking" partner booking → the pharmacy pays the doctor now (statement row).
                    doc_accountRows: a.settle === 'prepay' ? [...consultRows(nextId, a, { settle: 'prepay', method: via || 'bKash' }), ...(s.doc_accountRows || [])] : s.doc_accountRows,
                    doc_consults: (s.doc_consults || []).map((c) => (c.apptId === id && c.state === 'AWAITING_PAYMENT' ? { ...c, state: 'PAID', method: via || c.method } : c)),
                    careCases: a.caseId
                        ? s.careCases.map((c) =>
                              c.id === a.caseId
                                  ? { ...c, status: c.status === 'payment_pending' ? 'doctor' : c.status, timeline: [...(c.timeline || []), { at: now(), text: `ভিজিট ফি ৳${a.fee} দেওয়া হয়েছে${via ? ` — ${via}` : ''} · ডাক্তার এখন শুরু করতে পারবেন` }] }
                                  : c,
                          )
                        : s.careCases,
                }));
                notify(`ভিজিট ফি নেওয়া হয়েছে${via ? ` (${via})` : ''} — ডাক্তারকে জানানো হলো`);
            },

            /* ---------- Care Desk (cases) ---------- */
            pcSetCareSettings: (patch) => setState((s) => ({ ...s, pc_careSettings: { ...s.pc_careSettings, ...patch } })),

            /** Service fee waived for this case — reason is logged on the case (and counted in Finance as "মওকুফ"). */
            pcWaiveCareFee: (caseId, reason, amount) => {
                setState((s) => ({
                    ...s,
                    careCases: s.careCases.map((c) =>
                        c.id === caseId ? { ...c, careFee: { amount, waived: true, reason, at: now(), by: s.session?.userName }, timeline: [...(c.timeline || []), { at: now(), text: `পরামর্শ সেবা ফি ৳${amount} মওকুফ — কারণ: ${reason}` }] } : c,
                    ),
                }));
                notify(`সেবা ফি মওকুফ — কারণ লেখা হলো`, 'info');
            },

            /**
             * The patient's own AI case shown at the counter (case code / phone + OTP / patient shared it) → this pharmacy can see it,
             * the answers come along (no re-asking) and the case gets the next counter step from its level.
             */
            pcOpenSharedCase: (caseId, via) => {
                setState((s) => ({
                    ...s,
                    careCases: s.careCases.map((c) =>
                        c.id === caseId
                            ? {
                                  ...c,
                                  sharedWith: [...new Set([...(c.sharedWith || []), OUR])],
                                  status: c.status === 'ai' ? (c.urgency === 'red' ? 'referral' : c.urgency === 'yellow' ? 'awaiting_doctor' : 'pharmacist') : c.status,
                                  timeline: [...(c.timeline || []), { at: now(), text: `রোগীর AI কেস Shifa Pharmacy-তে খোলা হয়েছে (${via}) — উত্তর আগেই আছে, আবার জিজ্ঞেস করতে হয়নি` }],
                              }
                            : c,
                    ),
                }));
                notify('রোগীর AI কেস খোলা হয়েছে — আগের উত্তরসহ');
            },

            /** Demo: the patient pays the bKash link on their phone a moment later. */
            pcSimulateBkashPay: (apptId) => {
                setTimeout(() => {
                    const a = getState().appointments.find((x) => x.id === apptId);
                    if (!a || a.paid) return;
                    setState((s) => ({
                        ...s,
                        appointments: s.appointments.map((x) => (x.id === apptId ? { ...x, paid: true, paidVia: 'bKash লিংক' } : x)),
                        doc_consults: (s.doc_consults || []).map((c) => (c.apptId === apptId && c.state === 'AWAITING_PAYMENT' ? { ...c, state: 'PAID', method: 'bKash' } : c)),
                        careCases: s.careCases.map((c) =>
                            c.id === a.caseId ? { ...c, status: c.status === 'payment_pending' ? 'doctor' : c.status, timeline: [...(c.timeline || []), { at: now(), text: `রোগী bKash লিংকে ৳${a.fee} দিয়েছেন (ডেমো) · ডাক্তার শুরু করতে পারবেন` }] } : c,
                        ),
                    }));
                    notify(`bKash পেমেন্ট এসেছে — ৳${a.fee} (ডেমো)`);
                }, 2500);
            },

            /**
             * A POS sale that carried this case. Rx sale → dispensed → closed; OTC sale → closed.
             * A planned follow-up is scheduled now (due = sale + hours) with a queued SMS (demo).
             */
            pcCaseSold: (caseId, invoiceId, { rxId } = {}) => {
                const s0 = getState();
                const c0 = s0.careCases.find((c) => c.id === caseId);
                if (!c0) return;
                const fu = c0.followUp?.status === 'planned' ? c0.followUp : null;
                const due = fu ? new Date(Date.now() + fu.hours * 3600e3).toISOString() : null;
                const rows = [
                    { at: now(), text: `বিক্রি হয়েছে ${invoiceId}${rxId ? ` — Rx ${rxId.slice(-6)} অনুযায়ী` : ''}` },
                    ...(rxId ? [{ at: now(), text: 'Rx ওষুধ দেওয়া হয়েছে' }] : []),
                    fu
                        ? { at: now(), text: `ফলো-আপ ${fu.hours} ঘণ্টা পর — SMS লাইনে আছে (${new Date(due).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})` }
                        : { at: now(), text: 'কেস বন্ধ' },
                ];
                setState((s) => ({
                    ...s,
                    careCases: s.careCases.map((c) =>
                        c.id === caseId
                            ? {
                                  ...c,
                                  saleId: invoiceId,
                                  status: fu ? 'follow_up' : 'closed',
                                  outcome: rxId ? 'dispensed' : c.outcome || 'otc',
                                  ...(rxId ? { dispensedAt: now() } : {}),
                                  ...(fu ? { followUp: { ...fu, status: 'scheduled', due, sms: 'queued' } } : {}),
                                  timeline: [...(c.timeline || []), ...rows],
                              }
                            : c,
                    ),
                }));
            },

            /** Demo: bring a scheduled follow-up to "now" so the tester can see the reply flow. */
            pcFollowupDueNow: (caseId) => {
                setState((s) => ({
                    ...s,
                    careCases: s.careCases.map((c) =>
                        c.id === caseId && c.followUp ? { ...c, followUp: { ...c.followUp, due: now(), sms: 'sent' }, timeline: [...(c.timeline || []), { at: now(), text: 'ফলো-আপ SMS গেছে — “আপনি কেমন আছেন? ভালো / একই / খারাপ”' }] } : c,
                    ),
                }));
                notify('ফলো-আপ SMS গেছে (ডেমো) — রোগীর উত্তর বাছুন');
            },

            /**
             * Patient's follow-up reply: good → close · same / worse → suggest doctor · danger (new warning sign) → urgent.
             * Fixed rules — no AI medicine suggestion here.
             */
            pcFollowupReply: (caseId, reply, { silent } = {}) => {
                const TXT = { good: 'ভালো আছি', same: 'একই আছে', worse: 'খারাপ লাগছে', danger: 'নতুন বিপদচিহ্ন (শ্বাসকষ্ট/অজ্ঞান/রক্তপাত)' };
                setState((s) => ({
                    ...s,
                    careCases: s.careCases.map((c) => {
                        if (c.id !== caseId || !c.followUp) return c;
                        c = { ...c, timeline: c.timeline || [] };
                        const rows = [{ at: now(), text: `রোগীর উত্তর: ${TXT[reply]}` }];
                        if (reply === 'good') return { ...c, status: 'closed', followUp: { ...c.followUp, status: 'done', reply, replyText: TXT[reply], repliedAt: now() }, timeline: [...c.timeline, ...rows, { at: now(), text: 'ফলো-আপ শেষ — কেস বন্ধ' }] };
                        if (reply === 'danger')
                            return { ...c, status: 'referral', urgency: 'red', reasons: ['ফলো-আপে নতুন বিপদচিহ্ন'], followUp: { ...c.followUp, status: 'done', reply, replyText: TXT[reply], repliedAt: now() }, timeline: [...c.timeline, ...rows, { at: now(), text: '🔴 জরুরি — রোগীকে এখনই হাসপাতালে যেতে SMS/ফোন' }] };
                        return { ...c, followUp: { ...c.followUp, status: 'answered', reply, replyText: TXT[reply], repliedAt: now() }, timeline: [...c.timeline, ...rows] };
                    }),
                }));
                if (!silent) notify(reply === 'good' ? 'ভালো আছেন — কেস বন্ধ' : reply === 'danger' ? 'জরুরি — রেফার করুন' : 'ডাক্তার দেখানোর পরামর্শ দিন', reply === 'good' ? 'success' : 'info');
            },

            /** Follow-up answered "একই/খারাপ" → pharmacist moves the case to the doctor route. */
            pcCaseToDoctor: (caseId, reason) => {
                setState((s) => ({
                    ...s,
                    careCases: s.careCases.map((c) =>
                        c.id === caseId
                            ? { ...c, status: 'awaiting_doctor', urgency: c.urgency === 'red' ? 'red' : 'yellow', followUp: c.followUp ? { ...c.followUp, status: 'done' } : c.followUp, timeline: [...(c.timeline || []), { at: now(), text: `ডাক্তার দেখানোর পথে — ${reason}` }] }
                            : c,
                    ),
                }));
            },
            pcSupplyDoctorOrder: (id) => {
                const s0 = getState();
                const o = s0.pc_doctorOrders.find((x) => x.id === id);
                for (const l of o.lines) {
                    const med = medOf(s0, l.medicineId);
                    const have = sellable(s0, l.medicineId);
                    if (have < l.qty * unitBase(med, l.unit)) return notify(`${med.brand} স্টকে কম`, 'error');
                }
                setState((s) => {
                    const batches = s.batches.map((b) => ({ ...b }));
                    let amount = 0;
                    const moves = o.lines.flatMap((l) => {
                        const med = medOf(s, l.medicineId);
                        const base = l.qty * unitBase(med, l.unit);
                        amount += base * med.mrp;
                        return deductFefo(batches, l.medicineId, base, { type: 'Doctor order', id });
                    });
                    amount = Math.round(amount);
                    return {
                        ...s, batches, movements: [...moves, ...s.movements],
                        pc_doctorOrders: s.pc_doctorOrders.map((x) => (x.id === id ? { ...x, status: 'supplied', amount } : x)),
                        pc_doctorCredit: [{ id: nextId('DC'), doctorId: o.doctorId, at: now(), text: `${id} ওষুধ সাপ্লাই (বাকিতে)`, amount }, ...s.pc_doctorCredit],
                    };
                });
                notify('সাপ্লাই হয়েছে — ডাক্তারের খাতায় বাকি উঠেছে');
            },
            pcDoctorPayment: (doctorId, amount) => {
                setState((s) => ({ ...s, pc_doctorCredit: [{ id: nextId('DC'), doctorId, at: now(), text: 'পেমেন্ট পাওয়া — Cash', amount: -amount }, ...s.pc_doctorCredit] }));
                notify(`৳${amount} জমা নেওয়া হয়েছে`);
            },
            pcAddConsultBill: (bill) => {
                setState((s) => ({ ...s, pc_consultBills: [{ id: nextId('CB'), at: now(), status: 'unpaid', ...bill }, ...s.pc_consultBills] }));
            },
            pcPayConsultBill: (id) => {
                setState((s) => ({ ...s, pc_consultBills: s.pc_consultBills.map((b) => (b.id === id ? { ...b, status: 'paid', paidAt: now() } : b)) }));
                notify('ডাক্তারকে কনসাল্টেশন ফি দেওয়া হলো (bKash/Bank)');
            },

            /* ---------- Learning ---------- */
            pcLessonDone: (courseId, idx) => {
                setState((s) => {
                    const cur = s.pc_learning[courseId] || { done: [], score: null };
                    const done = cur.done.includes(idx) ? cur.done : [...cur.done, idx];
                    return { ...s, pc_learning: { ...s.pc_learning, [courseId]: { ...cur, done } } };
                });
            },
            pcQuizScore: (courseId, score) => {
                setState((s) => {
                    const cur = s.pc_learning[courseId] || { done: [], score: null };
                    return { ...s, pc_learning: { ...s.pc_learning, [courseId]: { ...cur, score: Math.max(score, cur.score ?? 0), lastScore: score } } };
                });
            },
        };
    },
};
