// Money, number, quantity, date and distance helpers shared by every screen.
//
// Language: the fmt* helpers follow the app language (Bangla digits when lang = 'bn').
// The store calls setFormatLang(lang) on every render, so plain calls like `taka(120)` just work;
// pass { lang } (or a lang string) to force one language, e.g. on a printed receipt.

import { resolveCurrencyFormat } from '../core/shared/utils/currencyFormat';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
let currentLang = 'bn';

/** Called by the store provider; components never need to call it. */
export const setFormatLang = (lang) => {
    currentLang = lang === 'en' ? 'en' : 'bn';
};
export const getFormatLang = () => currentLang;
/** Bangla / English pick for plain .js helpers (no store `L` there) — follows the same language switch. */
export const lx = (bn, en) => (currentLang === 'en' ? en : bn);

const langOf = (opt) => (typeof opt === 'string' ? opt : opt?.lang) || currentLang;

/** Latin digits in any string → Bangla digits when lang = 'bn'. */
/** 272 → "৪ ঘণ্টা ৩২ মিনিট", 45 → "৪৫ মিনিট" — long waits read as hours, not "২৭২ মিনিট". */
export const minsBn = (m) => {
    const n = Math.max(0, Math.round(Number(m) || 0));
    const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]); // was /d/ — every wait showed Latin digits ("0 মিনিট")
    if (n < 60) return `${bn(n)} মিনিট`;
    return `${bn(Math.floor(n / 60))} ঘণ্টা${n % 60 ? ` ${bn(n % 60)} মিনিট` : ''}`;
};

/** Bangla "of": করিম চাচা → করিম চাচার, রফিক → রফিকের, Karim → Karim-এর (the way a shop says it). */
export const nameOf = (name) => {
    const n = String(name || '').trim();
    if (!n) return n;
    const last = n.slice(-1);
    if (/[া-ৌৗঅ-ঔ]/.test(last)) return `${n}র`; // ends in a vowel (চাচা, মামি, ভাই…)
    if (/[ক-হৎড়-য়]/.test(last)) return `${n}ের`; // ends in a consonant (রফিক → রফিকের)
    return `${n}-এর`; // English / other
};

export const digits = (value, lang = currentLang) => (lang === 'en' ? String(value) : String(value).replace(/\d/g, (d) => BN_DIGITS[d]));

/** 12 → "১২" (defaults to Bangla for backward compatibility with the POS helpers). */
export const bnNum = (n, lang = 'bn') => digits(n, lang);

/** 12500.5 → "১২,৫০০.৫" (bn) / "12,500.5" (en). opts: { lang, decimals (max, default 2) } or a lang string. */
export function fmtNum(n, opts) {
    const lang = langOf(opts);
    const decimals = typeof opts === 'object' && opts?.decimals != null ? opts.decimals : 2;
    const text = Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
    return digits(text, lang);
}

/**
 * 1250 → "৳১,২৫০" (bn) / "৳1,250" (en); negatives → "−৳৫০".
 * Symbol and its side come from the site's currency settings through the core helper (core/shared/utils/currencyFormat.js,
 * copied unchanged) — change the currency in settings and every screen follows. Digits and lakh grouping stay ours
 * (Bangla digits, ১,২৫,০০০) — core has no Bangla number style yet (docs/cross/core-reuse.md §৪).
 */
export function fmtMoney(n, opts) {
    const v = Number(n || 0);
    const cur = resolveCurrencyFormat();
    const sym = cur.symbol || '৳';
    const num = fmtNum(Math.abs(v), opts);
    return `${v < 0 ? '−' : ''}${cur.symbol_position === 'after' ? `${num}${sym}` : `${sym}${num}`}`;
}

/** Old name, still used everywhere — now follows the app language like fmtMoney. */
export const taka = (n, opts) => fmtMoney(n, opts);

export const pct = (n) => `${digits(Number(n || 0).toFixed(1).replace(/\.0$/, ''))}%`;

/* ---------- units / quantities ---------- */

const UNIT_BN = { Box: 'বক্স', Strip: 'স্ট্রিপ', Tablet: 'ট্যাবলেট', Capsule: 'ক্যাপসুল', Bottle: 'বোতল', Carton: 'কার্টন', Sachet: 'স্যাশে', Vial: 'ভায়াল', Ampoule: 'অ্যাম্পুল', Tube: 'টিউব', Pcs: 'পিস', Jar: 'জার', Inhaler: 'ইনহেলার', Drop: 'ড্রপ' };

/** "Strip" → "স্ট্রিপ" (bn) / "Strip" (en). */
export const unitName = (unit, lang = 'bn') => (lang === 'en' ? unit : UNIT_BN[unit] || unit);

/**
 * A dose written in the prescription data ("1 Tablet", "½ Tablet", "2 Capsule", "5 ml") for a patient: "১টা ট্যাবলেট",
 * "আধা ট্যাবলেট", "৫ মি.লি." in Bangla (patients are often elderly; "1 Capsule" was shown as is). Unknown shapes stay.
 */
export const doseText = (dose, lang = currentLang) => {
    const t = String(dose ?? '');
    if (lang === 'en') return t;
    const m = t.match(/^\s*([\d.]+|½|¼|¾|1\/2)\s*([A-Za-z]+)\.?\s*$/);
    if (!m) return t;
    const [, n, u0] = m;
    if (/^ml$/i.test(u0)) return `${digits(n)} মি.লি.`;
    const u = u0.charAt(0).toUpperCase() + u0.slice(1).toLowerCase().replace(/s$/, '');
    const num = n === '½' || n === '0.5' || n === '1/2' ? 'আধা' : n === '¼' || n === '0.25' ? 'সিকি' : `${digits(n)}টা`;
    return `${num} ${unitName(u, 'bn')}`;
};

/** Stock in human units, biggest first, at most `parts` levels: 420 Tablet → "৪ বক্স + ২ স্ট্রিপ". */
export function humanStock(baseQty, pack, lang = 'bn', parts = 2) {
    let rest = Math.max(0, Math.floor(baseQty));
    if (!pack?.length) return bnNum(rest, lang);
    if (!rest) return `${bnNum(0, lang)} ${unitName(pack[pack.length - 1].unit, lang)}`;
    const out = [];
    for (const p of pack) {
        if (out.length >= parts) break;
        const n = Math.floor(rest / p.base);
        if (n > 0) {
            out.push(`${bnNum(n, lang)} ${unitName(p.unit, lang)}`);
            rest -= n * p.base;
        }
    }
    return out.join(' + ');
}

/**
 * Quantity in plain words, following the app language.
 *   fmtQty(420, med.pack)          → "৪ বক্স + ২ স্ট্রিপ"   (base qty + packaging, max 2 levels)
 *   fmtQty(420, med.pack, { parts: 3 })
 *   fmtQty(3, 'Strip')             → "৩ স্ট্রিপ"
 *   fmtQty(5)                      → "৫"
 */
export function fmtQty(qty, packOrUnit, opts) {
    const lang = langOf(opts);
    if (Array.isArray(packOrUnit)) return humanStock(qty, packOrUnit, lang, (typeof opts === 'object' && opts?.parts) || 2);
    if (packOrUnit) return `${fmtNum(qty, lang)} ${unitName(packOrUnit, lang)}`;
    return fmtNum(qty, lang);
}

/** Base quantity → "12 Box + 8 Strip + 5 Tablet" using the medicine's own packaging (English, all levels). */
export function packText(baseQty, pack) {
    if (!pack?.length) return String(baseQty);
    let rest = Math.max(0, Math.round(baseQty));
    if (rest === 0) return `0 ${pack[pack.length - 1].unit}`;
    const parts = [];
    for (const level of pack) {
        const n = Math.floor(rest / level.base);
        if (n > 0) {
            parts.push(`${n} ${level.unit}`);
            rest -= n * level.base;
        }
    }
    return parts.join(' + ');
}

export const unitBase = (med, unit) => med.pack.find((p) => p.unit === unit)?.base ?? 1;

export const baseUnit = (med) => med.pack[med.pack.length - 1].unit;

/* ---------- dates / times ---------- */

// LOCAL calendar dates. (toISOString() is UTC — in Bangladesh, UTC+6, it gave yesterday's date for "today", and
// daysUntil of today's date came out −1. Found 15 Nov in the purchase bill date.)
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A local calendar day "YYYY-MM-DD" (default today). Use this, never toISOString().slice(0, 10) — that is UTC. */
export const localDay = (d = new Date()) => ymd(d instanceof Date ? d : new Date(d));

export const daysFromNow = (n) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return ymd(d);
};

export const daysUntil = (isoDate) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // a date-only string is a local calendar day (new Date('2026-11-15') would be UTC midnight)
    const d = typeof isoDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? new Date(`${isoDate}T00:00:00`) : new Date(isoDate);
    return Math.round((d - today) / 86400000);
};

const two = (n) => String(n).padStart(2, '0');

/** ISO / Date / timestamp → "১২/১১/২০২৬" (dd/mm/yyyy). Date-only ISO strings are read as local dates. */
export function fmtDate(value, opts) {
    if (value == null || value === '') return '';
    const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return digits(`${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`, langOf(opts));
}

const dayPart = (h) => (h >= 4 && h < 12 ? 'সকাল' : h >= 12 && h < 15 ? 'দুপুর' : h >= 15 && h < 18 ? 'বিকাল' : h >= 18 && h < 20 ? 'সন্ধ্যা' : 'রাত');

/** ISO / Date / "HH:mm" → "সকাল ৯:৩০" (bn) / "9:30 AM" (en). */
export function fmtTime(value, opts) {
    if (value == null || value === '') return '';
    let h;
    let m;
    if (typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value)) [h, m] = value.split(':').map(Number);
    else {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return String(value);
        h = d.getHours();
        m = d.getMinutes();
    }
    const h12 = h % 12 || 12;
    const lang = langOf(opts);
    return lang === 'en' ? `${h12}:${two(m)} ${h < 12 ? 'AM' : 'PM'}` : `${dayPart(h)} ${digits(`${h12}:${two(m)}`, 'bn')}`;
}

/** Distance in km → "৮০০ মিটার" / "১.২ কিমি" (bn), "800 m" / "1.2 km" (en). */
export function fmtKm(km, opts) {
    const lang = langOf(opts);
    const v = Number(km || 0);
    if (v < 1) {
        const m = Math.max(10, Math.round((v * 1000) / 10) * 10);
        return lang === 'en' ? `${m} m` : `${digits(m, 'bn')} মিটার`;
    }
    const text = v < 10 ? v.toFixed(1).replace(/\.0$/, '') : String(Math.round(v));
    return lang === 'en' ? `${text} km` : `${digits(text, 'bn')} কিমি`;
}

export const shortDate = (iso) =>
    new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });

export const timeOf = (iso) =>
    new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();

export const cx = (...c) => c.filter(Boolean).join(' ');
