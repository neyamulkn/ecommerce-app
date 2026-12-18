import { lx } from './format';
// Opening hours — ONE shape for shops, labs, hospitals (owner 2026-11-25; docs/cross/opening-hours.md).
// Real life: most shops keep the same time every day, close 0–2 weekdays, sometimes shut suddenly (illness, hartal) or for
// Eid. So the shape is simple first, details only when needed — and "open now" is worked out by itself, nobody toggles daily.
//   schedule = {
//     open24: false,                      // 24 hours (hospital, some pharmacies)
//     open: '08:00', close: '23:00',      // every day (close ≤ open → closes after midnight)
//     off: ['fri'],                       // weekly closed days — any number
//     days: { fri: { open: '15:00', close: '23:00' } },   // a day with its own time (rare)
//     closedOn: '2026-11-25',             // "আজ বন্ধ" — one tap, only that date, opens again by itself next day
//     holidays: [{ from: '2026-03-30', to: '2026-04-01', note: 'ঈদ' }],  // date ranges (inclusive), closed all day
//               or { from, to, note, open: '10:00', close: '14:00' } — open but a different time those days (core: special hours)
//   }
// Same data core's BusinessHoursFields keeps (7 day rows + exceptions), shown the simple way.
// Real build: business_hours (owner morph, day 0–6, open, close, closed) + business_hour_exceptions (from, to, closed, note).

export const DAYS = [
    { key: 'sat', bn: 'শনি', full: 'শনিবার' },
    { key: 'sun', bn: 'রবি', full: 'রবিবার' },
    { key: 'mon', bn: 'সোম', full: 'সোমবার' },
    { key: 'tue', bn: 'মঙ্গল', full: 'মঙ্গলবার' },
    { key: 'wed', bn: 'বুধ', full: 'বুধবার' },
    { key: 'thu', bn: 'বৃহঃ', full: 'বৃহস্পতিবার' },
    { key: 'fri', bn: 'শুক্র', full: 'শুক্রবার' },
]; // Bangladesh week order
const JS_DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const bnD = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
const mins = (t) => {
    const [h, m] = String(t || '0:0').split(':').map(Number);
    return h * 60 + (m || 0);
};
export const dayKey = (d = new Date()) => JS_DAY[d.getDay()];
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayBn = (key) => DAYS.find((d) => d.key === key)?.full || key;

/** "সকাল ৮টা" · "রাত ১১:৩০" · "রাত ১২টা" — how people say it. */
export function timeBn(t) {
    if (!t) return '';
    let [h, m] = t.split(':').map(Number);
    if (h === 24) h = 0;
    const part = h < 4 ? 'রাত' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
    const h12 = h % 12 || 12;
    return lx(`${part} ${bnD(h12)}${m ? `:${bnD(String(m).padStart(2, '0'))}` : 'টা'}`, `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`);
}

// "সকাল ৭টা – রাত ১০টা" / "7am-10pm" → ['07:00', '22:00'] (old free-text hours, e.g. labs) — null if it can't tell
const enD = (v) => String(v).replace(/[০-৯]/g, (x) => '০১২৩৪৫৬৭৮৯'.indexOf(x));
function parseTextHours(text) {
    const t = enD(text || '');
    const found = [...t.matchAll(/(সকাল|দুপুর|বিকেল|বিকাল|সন্ধ্যা|রাত)?\s*(\d{1,2})(?::(\d{2}))?\s*(টা|am|pm)?/gi)].filter((m) => m[1] || m[4]);
    if (found.length < 2) return null;
    const to24 = ([, part, h, m = '00', ap]) => {
        let x = Number(h) % 12;
        const pm = /pm/i.test(ap || '') || ['দুপুর', 'বিকেল', 'বিকাল', 'সন্ধ্যা'].includes(part) || (part === 'রাত' && Number(h) >= 6 && Number(h) !== 12);
        if (pm && !(part === 'দুপুর' && Number(h) === 12)) x += 12;
        if (part === 'দুপুর' && Number(h) === 12) x = 12;
        return `${String(x).padStart(2, '0')}:${m}`;
    };
    return [to24(found[0]), to24(found[1])];
}

/** A schedule from the old data ({ hours: '08:00-23:00' | 'সকাল ৭টা – রাত ১০টা', open24 }) — nothing typed twice. */
export function scheduleFrom(p = {}) {
    if (p.schedule) return p.schedule;
    if (/২৪ ঘণ্টা|24\s*(h|ঘণ্টা)/i.test(p.hours || '')) return { open24: true, open: '09:00', close: '22:00', off: [], days: {}, holidays: [] };
    const fromText = !/^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/.test(p.hours || '') && parseTextHours(p.hours);
    if (fromText) return { open24: !!p.open24, open: fromText[0], close: fromText[1], off: [], days: {}, holidays: [] };
    const [open = '09:00', close = '22:00'] = String(p.hours || '').match(/^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/) ? p.hours.split('-') : [];
    return { open24: !!p.open24, open, close: close === '24:00' ? '00:00' : close, off: [], days: {}, holidays: [] };
}

/** Why closed today (or null): the "আজ বন্ধ" tap, a holiday, a weekly off day. */
export function closedReason(s, d = new Date()) {
    if (!s) return null;
    const today = dateKey(d);
    if (s.closedOn === today) return { kind: 'today', text: 'আজ বন্ধ' };
    const h = (s.holidays || []).find((x) => x.from <= today && today <= (x.to || x.from));
    if (h && h.open) return null; // special hours that day — open, see todayTimes
    if (h) return { kind: 'holiday', text: h.note ? `${h.note} — বন্ধ` : 'ছুটি — বন্ধ', until: h.to || h.from };
    if ((s.off || []).includes(dayKey(d))) return { kind: 'off', text: `${dayBn(dayKey(d))} বন্ধ` };
    return null;
}

/** Today's open / close (null when closed all day). */
export function todayTimes(s, d = new Date()) {
    if (!s || closedReason(s, d)) return null;
    const today = dateKey(d);
    const special = (s.holidays || []).find((x) => x.open && x.from <= today && today <= (x.to || x.from));
    if (special) return { open: special.open, close: special.close, note: special.note };
    if (s.open24) return { open24: true };
    return s.days?.[dayKey(d)] || { open: s.open, close: s.close };
}

/** Open right now? Also counts last night's hours that run past midnight. */
export function openNow(s, d = new Date()) {
    if (!s) return true;
    const t = d.getHours() * 60 + d.getMinutes();
    const y = new Date(d);
    y.setDate(d.getDate() - 1);
    const prev = todayTimes(s, y);
    if (prev && !prev.open24 && mins(prev.close) <= mins(prev.open) && t < mins(prev.close)) return true;
    const tt = todayTimes(s, d);
    if (!tt) return false;
    if (tt.open24) return true;
    const a = mins(tt.open);
    const b = mins(tt.close);
    return b > a ? t >= a && t < b : t >= a;
}

/** One short line for lists: "আজ বন্ধ" · "২৪ ঘণ্টা খোলা" · "সকাল ৮টা – রাত ১১টা". */
export function todayText(s, d = new Date()) {
    const why = closedReason(s, d);
    if (why) return why.text;
    const tt = todayTimes(s, d);
    if (tt?.open24) return lx('২৪ ঘণ্টা খোলা', 'Open 24 hours');
    return tt ? `${tt.note ? `${tt.note}: ` : ''}${timeBn(tt.open)} – ${timeBn(tt.close)}` : '';
}

/** The whole week in one line for the public page: "প্রতিদিন সকাল ৮টা – রাত ১১টা · শুক্র বন্ধ · শুক্র বিকেল ৩টা – …". */
export function weekText(s) {
    if (!s) return '';
    const off = (s.off || []).map((k) => DAYS.find((x) => x.key === k)?.bn).filter(Boolean);
    const base = s.open24 ? '২৪ ঘণ্টা খোলা' : `${off.length ? 'অন্য দিন' : 'প্রতিদিন'} ${timeBn(s.open)} – ${timeBn(s.close)}`;
    const own = Object.entries(s.days || {})
        .filter(([k]) => !(s.off || []).includes(k))
        .map(([k, v]) => `${DAYS.find((x) => x.key === k)?.bn} ${timeBn(v.open)} – ${timeBn(v.close)}`);
    return [base, ...own, off.length ? `${off.join(', ')} বন্ধ` : ''].filter(Boolean).join(' · ');
}

/** Next holiday that hasn't ended (shown to patients ahead of time: "ঈদে ৩০ মার্চ – ১ এপ্রিল বন্ধ"). */
export const nextHoliday = (s, d = new Date()) => (s?.holidays || []).filter((h) => (h.to || h.from) >= dateKey(d)).sort((a, b) => a.from.localeCompare(b.from))[0] || null;
