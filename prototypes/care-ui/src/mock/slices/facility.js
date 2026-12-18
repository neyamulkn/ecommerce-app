// Slice: health facilities (lab, diagnostic, ambulance now; clinic / hospital later — see lib/facilities.js FACILITY_TYPES).
// Keys (prefix fc_):
//   fc_facilities  [{ id, type, name, nameBn, area, areaBn, phone, hours, license, verified, active,
//                     prices: { [testCode]: ৳ } (only tests offered), homeCollection, homeFee, pharmacyFee,
//                     fleet: [kind], fare, available, since }]
//                   lab/diagnostic ids `popular`, `ibnsina`, `praava` are the same partners the patient app always used.
//   fc_reviews     [{ id, facilityId, bookingId, patientId, at, stars, answers: { clean, wait, behavior, onTime|fair }, text, reply: { text, at } }]
//                   one per finished booking (verified); ambulance reviews come from a logged call (callId).
//   fc_current     facility the demo portal acts as
//   fc_calls       ambulance calls made from the app [{ id, facilityId, patientId, at }] (lets the caller review later)
// Bookings themselves stay in pat_labBookings (labId = facility id) — one record for patient, pharmacy, lab and doctor.

const ago = (days, h = 10) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(h, 0, 0, 0);
    return d.toISOString();
};

// Prices differ by place — that is the point of comparing.
const P = (base, f) => Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Math.round((v * f) / 10) * 10]));
const BASE = { CBC: 400, RBS: 150, FBS: 150, HbA1c: 1100, 'Lipid profile': 1200, 'S. Creatinine': 500, TSH: 900, 'Dengue NS1': 500, 'Urine R/E': 300, 'Vitamin D': 2500, 'Chest X-ray': 600, ECG: 400 };
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

const facilities = [
    {
        id: 'popular', type: 'diagnostic', name: 'Popular Diagnostic Centre', nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার', area: 'Mirpur 10', areaBn: 'মিরপুর ১০',
        phone: '09613-787801', hours: 'সকাল ৭টা – রাত ১০টা', license: 'DGHS-HSM-41887', verified: true, active: true,
        prices: P(BASE, 1), homeCollection: true, homeFee: 200, pharmacyFee: 50, since: '2025-02-01',
    },
    {
        id: 'ibnsina', type: 'diagnostic', name: 'Ibn Sina Diagnostic', nameBn: 'ইবনে সিনা ডায়াগনস্টিক', area: 'Kallyanpur', areaBn: 'কল্যাণপুর',
        phone: '09610-009610', hours: 'সকাল ৮টা – রাত ৯টা', license: 'DGHS-HSM-30214', verified: true, active: true,
        prices: P(BASE, 0.9), homeCollection: true, homeFee: 150, pharmacyFee: 40, since: '2025-04-10',
    },
    {
        id: 'praava', type: 'diagnostic', name: 'Praava Health', nameBn: 'প্রাভা হেলথ', area: 'Banani', areaBn: 'বনানী',
        phone: '09606-112233', hours: 'সকাল ৮টা – রাত ৮টা', license: 'DGHS-HSM-52740', verified: true, active: true,
        prices: P(BASE, 1.15), homeCollection: true, homeFee: 300, pharmacyFee: 60, since: '2025-06-15',
    },
    {
        id: 'mirpurlab', type: 'lab', name: 'Mirpur Medical Lab', nameBn: 'মিরপুর মেডিকেল ল্যাব', area: 'Mirpur 2', areaBn: 'মিরপুর ২',
        phone: '01711-560044', hours: 'সকাল ৮টা – রাত ৮টা', license: 'DGHS-HSM-61102', verified: true, active: true,
        prices: P(pick(BASE, ['CBC', 'RBS', 'FBS', 'S. Creatinine', 'Urine R/E', 'Dengue NS1', 'Lipid profile']), 0.75), homeCollection: false, homeFee: 0, pharmacyFee: 30, since: '2026-09-01',
    },
    // Ambulances: listed with a call button (no in-app booking). fare = starting fare inside Dhaka.
    {
        id: 'amb-mirpur', type: 'ambulance', name: 'Mirpur Ambulance Service', nameBn: 'মিরপুর অ্যাম্বুলেন্স সার্ভিস', area: 'Mirpur 10', areaBn: 'মিরপুর ১০',
        phone: '01711-999101', hours: '২৪ ঘণ্টা', license: 'BRTA-AMB-2231', verified: true, active: true, fleet: ['basic', 'ac', 'icu'], fare: 1500, available: true, since: '2025-08-01',
    },
    {
        id: 'amb-alhelal', type: 'ambulance', name: 'Al-Helal Hospital Ambulance', nameBn: 'আল-হেলাল হাসপাতাল অ্যাম্বুলেন্স', area: 'Mirpur 10', areaBn: 'মিরপুর ১০',
        phone: '01711-000001', hours: '২৪ ঘণ্টা', license: 'BRTA-AMB-1180', verified: true, active: true, fleet: ['basic', 'ac'], fare: 1200, available: true, since: '2025-05-01',
    },
    {
        id: 'amb-pallabi', type: 'ambulance', name: 'Pallabi Freezer & Ambulance', nameBn: 'পল্লবী ফ্রিজার ও অ্যাম্বুলেন্স', area: 'Pallabi', areaBn: 'পল্লবী',
        phone: '01819-445566', hours: '২৪ ঘণ্টা', license: 'BRTA-AMB-3307', verified: true, active: true, fleet: ['basic', 'freezer'], fare: 1000, available: false, since: '2026-01-20',
    },
    {
        id: 'amb-rangpur', type: 'ambulance', name: 'Rangpur Medical Ambulance', nameBn: 'রংপুর মেডিকেল অ্যাম্বুলেন্স', area: 'Rangpur', areaBn: 'রংপুর',
        phone: '01755-120120', hours: '২৪ ঘণ্টা', license: 'BRTA-AMB-4410', verified: true, active: true, fleet: ['basic', 'ac'], fare: 1800, available: true, since: '2026-03-01',
    },
];

const R = (id, facilityId, days, stars, answers, text = '', reply = null) => ({ id, facilityId, bookingId: `old-${id}`, patientId: null, at: ago(days), stars, answers, text, reply });
const yes = { clean: true, wait: true, behavior: true, onTime: true };
const reviews = [
    R('FR-1', 'popular', 40, 5, yes, 'বাসা থেকে সকাল ৭টায় এসে নমুনা নিল, বিকেলেই রিপোর্ট।'),
    R('FR-2', 'popular', 33, 4, { ...yes, wait: false }, 'ভিড় ছিল, তবে ব্যবহার ভালো।', { text: 'দুঃখিত — সকাল ৮–১০টায় ভিড় বেশি থাকে, এখন আরেকটা কাউন্টার খোলা হয়েছে।', at: ago(32) }),
    R('FR-3', 'popular', 21, 5, yes),
    R('FR-4', 'popular', 14, 4, { ...yes, onTime: false }, 'রিপোর্ট ২ ঘণ্টা দেরিতে এসেছে।'),
    R('FR-5', 'popular', 9, 5, yes),
    R('FR-6', 'popular', 3, 5, yes, 'দাম আগে থেকে জানা ছিল, কোনো ঝামেলা নেই।'),
    R('FR-7', 'ibnsina', 12, 4, yes),
    R('FR-8', 'ibnsina', 6, 5, yes, 'টেকনোলজিস্ট খুব যত্ন করে রক্ত নিয়েছেন।'),
    R('FR-9', 'amb-mirpur', 20, 5, { onTime: true, fair: true, behavior: true, clean: true }, 'রাত ২টায় ১৫ মিনিটে এসেছে।'),
];

export default {
    seed: () => ({ fc_facilities: facilities, fc_reviews: reviews, fc_current: 'popular', fc_calls: [] }),

    actions: ({ setState, getState, notify, nextId }) => {
        const mapFac = (id, fn) => setState((s) => ({ ...s, fc_facilities: s.fc_facilities.map((f) => (f.id === id ? fn(f) : f)) }));
        const cur = () => getState().fc_current;
        return {
            /** Demo: which facility the portal acts as. */
            fc_setCurrent: (id) => setState((s) => ({ ...s, fc_current: id })),

            /** Profile fields (name, phone, hours, home collection, fees, fleet, fare, available). */
            fc_update: (patch, silent) => {
                mapFac(cur(), (f) => ({ ...f, ...patch }));
                if (!silent) notify('সেভ হয়েছে');
            },

            /** Set / remove one test price. price null = this place doesn't do the test. */
            fc_setPrice: (code, price) => {
                mapFac(cur(), (f) => {
                    const prices = { ...(f.prices || {}) };
                    if (price == null || price === '') delete prices[code];
                    else prices[code] = Math.max(0, Math.round(Number(price) || 0));
                    return { ...f, prices };
                });
            },

            /** Verified review (one per finished booking or logged ambulance call). */
            fc_review: ({ facilityId, bookingId, patientId, stars, answers, text }) => {
                if (!stars) return notify('তারকা দিন', 'error');
                if ((getState().fc_reviews || []).some((r) => r.bookingId === bookingId)) return notify('এই সেবার রিভিউ আগেই দিয়েছেন', 'error');
                setState((s) => ({ ...s, fc_reviews: [{ id: nextId('FR'), facilityId, bookingId, patientId, at: new Date().toISOString(), stars, answers, text: (text || '').trim() }, ...s.fc_reviews] }));
                notify('ধন্যবাদ — আপনার রিভিউ অন্যদের কাজে লাগবে');
            },

            /** Facility's official reply (can't edit or delete the review itself). */
            fc_reply: (reviewId, text) => {
                if (!text?.trim()) return;
                setState((s) => ({ ...s, fc_reviews: s.fc_reviews.map((r) => (r.id === reviewId ? { ...r, reply: { text: text.trim(), at: new Date().toISOString() } } : r)) }));
                notify('জবাব প্রকাশিত');
            },

            /** Ambulance call from the app → logged so the caller can review it later. */
            fc_logCall: (facilityId, patientId) => {
                const id = nextId('CALL');
                setState((s) => ({ ...s, fc_calls: [{ id, facilityId, patientId, at: new Date().toISOString() }, ...(s.fc_calls || [])] }));
                return id;
            },
        };
    },
};
