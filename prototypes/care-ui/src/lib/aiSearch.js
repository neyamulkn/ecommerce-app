// "AI খুঁজুন" — everyday Bangla / Banglish / English → filters the person can see and remove (chips).
// Prototype = keyword rules; the real app swaps parseQuery() for an LLM that returns the SAME shape, so the UI never changes.
// Ranking is transparent: every result carries the reasons it is shown. Nobody can pay to move up.
//
//   parseQuery('মিরপুরে মায়ের হাঁটুর ব্যথা, মহিলা ডাক্তার, ৫০০ টাকার মধ্যে')
//   → { kind: 'doctor', specialty: 'Medicine', area: 'Mirpur', female: true, maxFee: 500, … }

import { detectComplaints, inSpecialty, SPECIALTY_BN } from './careEngine';
import { labOptions, facilities, AMBULANCE_KINDS } from './facilities';
import { recStats } from '../portals/community/lib';
import { haversineKm, placeGeo, myLocOf, roundKm } from './geo';
import { areaBn } from './names';

const has = (t, words) => words.some((w) => t.includes(w));
const toLatin = (s) => String(s).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

const AREAS = [
    { key: 'Mirpur 10', words: ['মিরপুর ১০', 'mirpur 10', 'মিরপুর-১০'] },
    { key: 'Mirpur 1', words: ['মিরপুর ১ ', 'mirpur 1 ', 'মিরপুর-১ '] },
    { key: 'Mirpur 2', words: ['মিরপুর ২', 'mirpur 2'] },
    { key: 'Mirpur 11', words: ['মিরপুর ১১', 'mirpur 11'] },
    { key: 'Pallabi', words: ['পল্লবী', 'pallabi'] },
    { key: 'Kazipara', words: ['কাজীপাড়া', 'kazipara'] },
    { key: 'Kallyanpur', words: ['কল্যাণপুর', 'kallyanpur'] },
    { key: 'Banani', words: ['বনানী', 'banani'] },
    { key: 'Mithapukur', words: ['মিঠাপুকুর', 'mithapukur'] },
    { key: 'Rangpur', words: ['রংপুর', 'rangpur'] },
    { key: 'Mirpur', words: ['মিরপুর', 'mirpur'] },
];

const TESTS = [
    { code: 'CBC', words: ['cbc', 'রক্তের পরীক্ষা', 'blood count'] },
    { code: 'RBS', words: ['সুগার টেস্ট', 'sugar test', 'rbs'] },
    { code: 'FBS', words: ['খালি পেটে সুগার', 'fbs', 'fasting'] },
    { code: 'HbA1c', words: ['hba1c', '৩ মাসের সুগার'] },
    { code: 'Lipid profile', words: ['lipid', 'লিপিড', 'কোলেস্টেরল', 'cholesterol'] },
    { code: 'TSH', words: ['thyroid', 'থাইরয়েড', 'tsh'] },
    { code: 'Dengue NS1', words: ['ডেঙ্গু', 'dengue', 'ns1'] },
    { code: 'S. Creatinine', words: ['creatinine', 'ক্রিয়েটিনিন', 'কিডনি টেস্ট'] },
    { code: 'Urine R/E', words: ['urine', 'প্রস্রাব পরীক্ষা', 'ইউরিন'] },
    { code: 'Chest X-ray', words: ['x-ray', 'xray', 'এক্সরে', 'এক্স-রে'] },
    { code: 'ECG', words: ['ecg', 'ইসিজি'] },
];

/** Which kind of help the person wants. */
function kindOf(t, tests) {
    if (has(t, ['অ্যাম্বুলেন্স', 'এম্বুলেন্স', 'ambulance'])) return 'ambulance';
    if (tests.length || has(t, ['টেস্ট', 'ল্যাব', 'ডায়াগনস্টিক', 'test', 'lab', 'diagnostic'])) return 'lab';
    if (has(t, ['হাসপাতাল', 'hospital', 'ক্লিনিক', 'clinic', 'ভর্তি'])) return 'hospital';
    return 'doctor';
}

/** Specialty route from words (never a "best doctor" — only which kind of doctor). */
function specialtyOf(t) {
    if (has(t, ['শিশু', 'বাচ্চা', 'বাবু', 'child', 'baby', 'kid'])) return 'Pediatrics';
    if (has(t, ['গাইনি', 'গর্ভ', 'প্রেগন্যান্ট', 'pregnan', 'মাসিক', 'পিরিয়ড', 'gynae', 'gyne'])) return 'Gynecology';
    if (has(t, ['ডায়াবেটিস', 'সুগার', 'প্রেশার', 'diabetes', 'pressure', 'মেডিসিন', 'medicine']) || detectComplaints(t).length) return 'Medicine';
    return null;
}

/**
 * Text → filters. Every field is optional. `chips` = what the person sees ("AI বুঝেছে"), each removable by key.
 */
export function parseQuery(text) {
    const raw = ` ${String(text || '').toLowerCase()} `;
    // Both spellings: "মিরপুর ১০" and "মিরপুর 10" / "৫০০" and "500".
    const t = `${raw} ${toLatin(raw)} `;
    const tests = TESTS.filter((x) => has(t, x.words)).map((x) => x.code);
    const kind = kindOf(t, tests);
    const area = AREAS.find((a) => has(t, a.words))?.key || null;
    const money = t.match(/(\d{3,5})\s*(টাকা|tk|৳|taka)?\s*(এর|র)?\s*(মধ্যে|নিচে|under|below|এর মধ্যে)?/);
    const maxFee = money && /(মধ্যে|নিচে|under|below|টাকা|tk|৳)/.test(money[0]) ? Number(money[1]) : null;
    const q = {
        kind,
        specialty: kind === 'doctor' ? specialtyOf(t) : null,
        complaints: detectComplaints(raw),
        area,
        female: has(t, ['মহিলা', 'নারী', 'female', 'lady', 'woman']),
        online: has(t, ['অনলাইন', 'online', 'ভিডিও', 'video']),
        today: has(t, ['আজ', 'এখন', 'today', 'now', 'জরুরি']),
        home: has(t, ['বাসা থেকে', 'বাসায়', 'home']),
        cheap: has(t, ['সস্তা', 'কম দাম', 'কম খরচ', 'cheap', 'low cost']),
        maxFee,
        tests,
        ambulanceKind: has(t, ['icu', 'আইসিইউ']) ? 'icu' : has(t, ['ফ্রিজার', 'লাশ', 'freezer']) ? 'freezer' : has(t, [' ac ', 'এসি']) ? 'ac' : null,
    };
    q.chips = chipsOf(q);
    q.understood = q.chips.length > 1 || !!(q.specialty || q.tests.length || q.area || q.kind !== 'doctor');
    return q;
}

const KIND_BN = { doctor: 'ডাক্তার', lab: 'টেস্ট / ল্যাব', ambulance: 'অ্যাম্বুলেন্স', hospital: 'হাসপাতাল' };
const bnNum = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

export function chipsOf(q) {
    const c = [{ key: 'kind', label: KIND_BN[q.kind], fixed: true }];
    if (q.specialty) c.push({ key: 'specialty', label: `${SPECIALTY_BN[q.specialty] || q.specialty} বিশেষজ্ঞ` });
    for (const code of q.tests) c.push({ key: `test:${code}`, label: code });
    if (q.area) c.push({ key: 'area', label: areaBn(q.area) || q.area });
    if (q.female) c.push({ key: 'female', label: 'মহিলা ডাক্তার' });
    if (q.online) c.push({ key: 'online', label: 'অনলাইনে' });
    if (q.today) c.push({ key: 'today', label: 'আজ / এখন' });
    if (q.home) c.push({ key: 'home', label: 'বাসা থেকে' });
    if (q.cheap) c.push({ key: 'cheap', label: 'কম দাম আগে' });
    if (q.maxFee) c.push({ key: 'maxFee', label: `≤ ৳${bnNum(q.maxFee)}` });
    if (q.ambulanceKind) c.push({ key: 'ambulanceKind', label: AMBULANCE_KINDS.find((k) => k.id === q.ambulanceKind)?.bn });
    return c;
}

/** Remove one chip → the filter it stood for. */
export function dropChip(q, key) {
    const n = { ...q, tests: [...q.tests] };
    if (key.startsWith('test:')) n.tests = n.tests.filter((x) => x !== key.slice(5));
    else if (key === 'maxFee' || key === 'specialty' || key === 'area' || key === 'ambulanceKind') n[key] = null;
    else n[key] = false;
    n.chips = chipsOf(n);
    return n;
}

const TODAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
const nearIn = (place, area) => !area || `${place?.area || ''} ${place?.address || ''}`.toLowerCase().includes(area.toLowerCase());
let ME = myLocOf(null); // set from the store at the start of every rank* call (the person's own place)
const distOf = (place) => {
    const g = placeGeo(place);
    return g ? roundKm(haversineKm(ME, g)) : null;
};

/** Doctors that fit, best first, each with plain reasons ("কেন দেখাচ্ছে"). */
export function rankDoctors(st, q) {
    ME = myLocOf(st);
    return (st.doctors || [])
        .filter((d) => d.type !== 'provider' && d.verified)
        .map((d) => {
            const reasons = [];
            const off = [];
            let score = 0;
            if (q.specialty) {
                if (inSpecialty(d, q.specialty)) { score += 5; reasons.push(`${SPECIALTY_BN[q.specialty] || q.specialty} — মিলেছে`); }
                else off.push('specialty');
            }
            const chamber = (d.chambers || []).find((c) => c.name !== 'Online' && nearIn(c, q.area));
            const online = (d.chambers || []).some((c) => c.name === 'Online');
            if (q.area) {
                if (chamber) { score += 3; reasons.push(`চেম্বার ${q.area}-এ`); }
                else if (online && !q.online) { score += 1; reasons.push('অনলাইনে দেখান'); }
                else off.push('area');
            }
            if (q.online) { if (online) { score += 2; reasons.push('অনলাইনে দেখান'); } else off.push('online'); }
            if (q.female) { if (d.gender === 'F') { score += 2; reasons.push('মহিলা ডাক্তার'); } else off.push('female'); }
            const fee = q.online ? d.fees?.video : chamber ? d.fees?.chamber : Math.min(d.fees?.video || 1e9, d.fees?.chamber || 1e9);
            if (q.maxFee) { if (fee <= q.maxFee) { score += 1; reasons.push(`ফি ৳${bnNum(fee)}`); } else off.push('fee'); }
            const today = d.availableNow || (d.weekly?.[TODAY] || []).length > 0;
            const warn = [];
            if (q.today) { if (today) { score += 2; reasons.push(d.availableNow ? 'এখনই পাওয়া যাবে' : 'আজ বসেন'); } else { off.push('today'); warn.push(`আজ বসেন না${d.nextAvailable ? ` — পরের সময় ${d.nextAvailable}` : ''}`); } }
            if (q.maxFee && fee > q.maxFee) warn.push(`ফি ৳${bnNum(fee)} — আপনার সীমার বেশি`);
            const rs = recStats(`doc:${d.id}`, st);
            if (rs.verified) { score += Math.min(2, rs.verified / 3); reasons.push(`${bnNum(rs.verified)} জন যাচাইকৃত রোগী সুপারিশ করেছেন`); }
            return { d, score, reasons, warn, off, fee, today, distanceKm: chamber ? distOf({ ...chamber, id: d.id }) : null, geo: chamber ? placeGeo({ ...chamber, id: d.id }) : null, chamber };
        })
        // hard filters only for what the person clearly asked for
        .filter((x) => !x.off.includes('specialty') && !x.off.includes('female') && !x.off.includes('online') && !x.off.includes('area'))
        .sort((a, b) => b.score - a.score || (q.cheap ? a.fee - b.fee : 0) || (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
}

/** Labs for the asked tests (cheapest first) — reuses the facility price lists. */
export function rankLabs(st, q) {
    ME = myLocOf(st);
    const codes = q.tests.length ? q.tests : ['CBC'];
    return labOptions(st, codes, { home: q.home })
        .filter((o) => !q.home || o.canHome)
        .map((o) => ({
            ...o,
            reasons: [
                `সব টেস্ট এখানে হয় · ৳${bnNum(o.subtotal)}`,
                o.canHome ? `বাসা থেকে নেয় (+৳${bnNum(o.fac.homeFee)})` : 'শুধু সেন্টারে',
                nearIn(o.fac, q.area) && q.area ? `${q.area}-এ` : null,
            ].filter(Boolean),
            distanceKm: distOf(o.fac),
            geo: placeGeo(o.fac),
        }))
        .sort((a, b) => (q.area ? Number(nearIn(b.fac, q.area)) - Number(nearIn(a.fac, q.area)) : 0) || a.total - b.total);
}

export function rankAmbulances(st, q) {
    ME = myLocOf(st);
    return facilities(st)
        .filter((f) => f.type === 'ambulance' && f.verified && f.active !== false)
        .filter((f) => !q.ambulanceKind || (f.fleet || []).includes(q.ambulanceKind))
        .map((f) => ({ f, distanceKm: distOf(f), geo: placeGeo(f), reasons: [f.available ? 'এখন খালি' : 'এখন ব্যস্ত', `৳${bnNum(f.fare)} থেকে`, nearIn(f, q.area) && q.area ? `${q.area}-এ` : null].filter(Boolean) }))
        .sort((a, b) => Number(b.f.available) - Number(a.f.available) || (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
}

export function rankHospitals(st, q) {
    ME = myLocOf(st);
    return (st.com_hospitals || [])
        .map((h) => ({ h, distanceKm: distOf(h), geo: placeGeo(h), match: nearIn(h, q.area) }))
        .sort((a, b) => Number(b.match) - Number(a.match) || (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
}

/** Example questions shown under the box (tap = fill). */
export const AI_EXAMPLES = [
    'মিরপুরে বাচ্চার জ্বর, আজ দেখাবো',
    'মহিলা গাইনি ডাক্তার অনলাইনে, ১০০০ টাকার মধ্যে',
    'CBC আর সুগার টেস্ট বাসা থেকে, কম দামে',
    'ICU অ্যাম্বুলেন্স এখন',
];
