// How a treatment ended — the doctor's one optional tap when closing a follow-up (mock/slices/doctor.js doc_setOutcome).
// Only two real endings; "চলবে" is simply "দেখা হলো", and "didn't come back" is never a label (shown as "খোঁজ নেওয়া বাকি").
// Text fields are getters so they follow the app language (Bangla / English) at read time; keys + tone never change.
import { lx } from './format';

export const OUTCOME = {
    cured: {
        get label() { return lx('সেরে গেছেন', 'Recovered'); },
        get done() { return lx('সেরে গেছেন — চিকিৎসা শেষ', 'Recovered — treatment done'); },
        get patient() { return lx('ডাক্তার লিখেছেন: সেরে গেছেন — চিকিৎসা শেষ', 'Doctor noted: recovered — treatment done'); },
        tone: 'green',
    },
    referred: {
        get label() { return lx('রেফার করেছি', 'Referred'); },
        get done() { return lx('অন্য ডাক্তার / হাসপাতালে পাঠানো', 'Sent to another doctor / hospital'); },
        get patient() { return lx('ডাক্তার অন্য ডাক্তার / হাসপাতালে পাঠিয়েছেন', 'The doctor referred you to another doctor / hospital'); },
        tone: 'blue',
    },
};
