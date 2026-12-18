// ডাক্তারের পুরো প্রোফাইল — the ONE place for its parts (doctor's profile page, public page /d/:id, patient drawer).
//   education  [{ degree, subject?, institute?, year? }]  → the short "MBBS, FCPS (Medicine)" line is built from it
//   jobs       [{ post, place, from?, current }]           → "বর্তমানে: সহকারী অধ্যাপক, ঢাকা মেডিকেল কলেজ"
//   expertise  [string]                                    → "যা যা দেখেন" (else the department's usual list, TREATS)
//   trainings  [string]                                    → প্রশিক্ষণ, সদস্যপদ, পুরস্কার
//   photo, about, languages (already on the doctor)
// Degree changes = a credential change → checked again (same rule as before). Words patients use, not system words.
import { specsOf } from './careEngine';
import { lx } from './format';

/** What a patient would search for, per department (shown as "যা যা দেখেন"; also used by the landing symptom picker). */
export const TREATS = {
    Medicine: ['জ্বর', 'প্রেশার', 'ডায়াবেটিস', 'গ্যাস্ট্রিক', 'থাইরয়েড', 'সর্দি-কাশি'],
    'General Physician': ['জ্বর', 'সর্দি-কাশি', 'পেটের সমস্যা', 'গা ব্যথা', 'ছোটখাটো আঘাত'],
    Pediatrics: ['শিশুর জ্বর', 'ডায়রিয়া', 'টিকা পরামর্শ', 'ওজন ও বৃদ্ধি', 'অ্যালার্জি', 'নবজাতকের যত্ন'],
    Gynecology: ['গর্ভকালীন চেকআপ', 'অনিয়মিত মাসিক', 'PCOS', 'সাদা স্রাব', 'পরিবার পরিকল্পনা'],
    Dermatology: ['র‍্যাশ', 'চুলকানি', 'ব্রণ', 'ছত্রাক', 'চুল পড়া', 'একজিমা'],
    Cardiology: ['বুকে ব্যথা', 'উচ্চ রক্তচাপ', 'বুক ধড়ফড়', 'হার্টের রিপোর্ট দেখানো'],
    Ophthalmology: ['চোখ লাল', 'চোখে কম দেখা', 'চশমা', 'চোখে ব্যথা', 'ছানি'],
    Diabetes: ['ডায়াবেটিস', 'থাইরয়েড', 'ইনসুলিন শুরু', 'ওজন কমানো'],
    ENT: ['কানে ব্যথা', 'টনসিল', 'সাইনাস', 'নাক বন্ধ', 'কম শোনা'],
    Orthopedics: ['কোমর ব্যথা', 'হাঁটু ব্যথা', 'হাড় ভাঙা', 'বাত'],
    Nephrology: ['কিডনির সমস্যা', 'প্রস্রাবে প্রোটিন', 'ডায়ালাইসিস পরামর্শ'],
    Chest: ['হাঁপানি', 'দীর্ঘ কাশি', 'শ্বাসকষ্ট', 'যক্ষ্মা'],
    Gastro: ['গ্যাস্ট্রিক', 'লিভারের সমস্যা', 'পেট ব্যথা', 'কোষ্ঠকাঠিন্য'],
    Neurology: ['মাথাব্যথা', 'মাইগ্রেন', 'স্ট্রোক পরামর্শ', 'খিঁচুনি'],
    Psychiatry: ['দুশ্চিন্তা', 'বিষণ্ণতা', 'ঘুমের সমস্যা'],
};

// Quick chips (typing still allowed) — the words on Bangladeshi chamber boards.
export const DEGREES = ['MBBS', 'BDS', 'FCPS', 'MD', 'MS', 'MCPS', 'DCH', 'DGO', 'D-Card', 'DDV', 'MPH', 'MRCP', 'FRCS', 'PhD', 'CCD'];
export const POSTS = ['অধ্যাপক', 'সহযোগী অধ্যাপক', 'সহকারী অধ্যাপক', 'কনসালট্যান্ট', 'জুনিয়র কনসালট্যান্ট', 'রেজিস্ট্রার', 'মেডিকেল অফিসার'];

/** "MBBS, FCPS (Medicine)" from the education rows (old records keep their typed line). */
export const degreesLine = (education = []) => education.filter((e) => e.degree?.trim()).map((e) => `${e.degree.trim()}${e.subject?.trim() ? ` (${e.subject.trim()})` : ''}`).join(', ');
/** Where the doctor works now (first current job). */
export const currentJobs = (d) => (d?.jobs || []).filter((j) => j.current && j.place?.trim());
// English for the POSTS chips (the saved value stays the Bangla chip word).
const POST_EN = { অধ্যাপক: 'Professor', 'সহযোগী অধ্যাপক': 'Associate Professor', 'সহকারী অধ্যাপক': 'Assistant Professor', কনসালট্যান্ট: 'Consultant', 'জুনিয়র কনসালট্যান্ট': 'Junior Consultant', রেজিস্ট্রার: 'Registrar', 'মেডিকেল অফিসার': 'Medical Officer' };
/** Display line "সহকারী অধ্যাপক, ঢাকা মেডিকেল কলেজ" — a known post chip reads in English when the app is English. */
export const jobLine = (j) => [j.post && lx(j.post, POST_EN[j.post.trim()] || j.post), j.place].filter(Boolean).join(', ');
/** Shown name of a POSTS chip. */
export const postName = (p) => lx(p, POST_EN[p] || p);
/** "যা যা দেখেন": the doctor's own list, else the usual list of their departments. */
export const treatsOf = (d) => (d?.expertise?.length ? d.expertise : [...new Set(specsOf(d).flatMap((k) => TREATS[k] || []))]);

/** The parts patients look at before choosing a doctor — and whether each is filled. */
export function profileParts(d) {
    return [
        { k: 'photo', label: 'ছবি', done: !!d?.photo, why: 'ছবি থাকলে রোগী বেশি ভরসা পান' },
        { k: 'education', label: 'শিক্ষা ও ডিগ্রি', done: !!d?.education?.length },
        { k: 'jobs', label: 'কর্মস্থল ও পদ', done: currentJobs(d).length > 0 },
        { k: 'expertise', label: 'যা যা দেখেন', done: !!d?.expertise?.length },
        { k: 'trainings', label: 'প্রশিক্ষণ ও সদস্যপদ', done: !!d?.trainings?.length, optional: true },
        { k: 'about', label: 'নিজের সম্পর্কে', done: !!d?.about?.trim() },
        { k: 'chambers', label: 'চেম্বার ও সময়', done: (d?.chambers || []).length > 0 },
    ];
}

/**
 * Career timeline — education + jobs in one year-by-year line (doctor's profile page and the public page /d/:id).
 * Jobs may overlap (hospital + chamber at the same time), so it is a list by start year, never forced one-after-another.
 * Rows without a year go last. Everything here is what the doctor wrote — only BMDC is checked (shown beside it).
 */
export function careerTimeline(d) {
    const rows = [
        ...(d?.education || []).filter((e) => e.degree?.trim()).map((e) => ({
            kind: 'edu', year: e.year || '', title: `${e.degree}${e.subject ? ` (${e.subject})` : ''}`, sub: e.institute || '',
        })),
        ...(d?.jobs || []).filter((j) => j.place?.trim()).map((j) => ({
            kind: 'job', year: j.from || '', end: j.current ? 'now' : j.to || '', title: j.post || 'কর্মরত', sub: j.place, current: !!j.current,
        })),
    ];
    return rows.sort((a, b) => (a.year && b.year ? a.year.localeCompare(b.year) || (a.kind === 'edu' ? -1 : 1) : a.year ? -1 : b.year ? 1 : 0));
}
