// One search helper for the whole app: medicines, hospitals, areas, doctors, pharmacies.
//
// Matches English, Bangla, generic (both languages), aliases and simple typos:
//   "napa", "নাপা", "npa", "paracetamol", "প্যারাসিটামল", "seclo" / "সেক্লো" all find the right rows.
// Rank: exact > prefix > word-prefix > contains > alias > phonetic (Bangla ↔ Latin sound key) > fuzzy (edit distance).
//
//   searchMeds(list, q, { limit })            → ranked medicines (no query → list unchanged)
//   matchMed(med, q)                          → boolean (for .filter)
//   searchItems(list, q, fieldsOf, { limit }) → generic ranked search; fieldsOf(item) → [text | [text, weight]]
//   searchPlaces(list, q, { limit })          → hospitals / clinics / pharmacies / areas
//   scoreText(q, text)                        → 0…100 for one string

import { areaBn, genericBn, medAliases, medBn, placeNames } from './names';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Lower-case, Bangla digits → Latin, punctuation → space, collapsed spaces. */
export function normalize(s) {
    return String(s ?? '')
        .toLowerCase()
        .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
        .replace(/[‌‍]/g, '')
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
        .trim();
}

const hasBn = (s) => /[ঀ-৿]/.test(s);

const BN_LATIN = {
    'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng', 'চ': 'c', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n', 'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh',
    'ণ': 'n', 'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n', 'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm', 'য': 'j', 'র': 'r', 'ল': 'l',
    'শ': 's', 'ষ': 's', 'স': 's', 'হ': 'h', 'ড়': 'r', 'ঢ়': 'r', 'য়': 'y','ৎ': 't', 'ং': 'ng', 'ঃ': '', 'ঁ': '',
    'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u', 'ঋ': 'ri', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou',
    'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou', '্': '',
};

/** Bangla script → rough Latin ("নাপা" → "napa"). Latin text passes through. */
export function bnToLatin(s) {
    // ড় / ঢ় / য় may arrive as base letter + nukta (U+09BC); ্য (ya-phala) is silent for matching.
    const t = String(s || '')
        .replace(/[ডঢ]়/g, 'ড়')
        .replace(/য়/g, 'য়')
        .replace(/্য/g, '');
    let out = '';
    for (const ch of t) out += ch in BN_LATIN ? BN_LATIN[ch] : ch === '়' ? '' : ch;
    return out;
}

/** Sound key: consonant skeleton shared by Bangla and English spellings ("Seclo" / "সেক্লো" / "seklo" → "skl"). */
export function phoneticKey(s) {
    let w = bnToLatin(normalize(s));
    w = w
        .replace(/c(?=[eiy])/g, 's')
        .replace(/g(?=[ei])/g, 'j')
        .replace(/ph/g, 'f')
        .replace(/x/g, 'ks')
        .replace(/ck|q|c/g, 'k')
        .replace(/z/g, 'j')
        .replace(/v|w/g, 'b')
        .replace(/sh/g, 's')
        .replace(/(?<=[a-z])h/g, '')
        .replace(/[aeiouy]/g, '')
        .replace(/([a-z])\1+/g, '$1');
    return w.replace(/\s+/g, ' ').trim();
}

/** Levenshtein distance, stops early once it passes `max`. */
export function editDistance(a, b, max = 3) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        let rowMin = i;
        for (let j = 1; j <= b.length; j++) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            rowMin = Math.min(rowMin, cur[j]);
        }
        if (rowMin > max) return max + 1;
        prev = cur;
    }
    return prev[b.length];
}

const words = (s) => s.split(' ').filter(Boolean);
const tolerance = (len) => (len >= 7 ? 2 : len >= 4 ? 1 : 0);

/** Does query token `q` fuzzily match the start of word `w`? */
const fuzzyPrefix = (q, w) => {
    const tol = tolerance(q.length);
    if (!tol) return false;
    for (let L = Math.max(1, q.length - tol); L <= Math.min(w.length, q.length + tol); L++) if (editDistance(q, w.slice(0, L), tol) <= tol) return true;
    return false;
};

const prepared = new Map();
const prep = (text) => {
    let p = prepared.get(text);
    if (!p) {
        const n = normalize(text);
        p = { n, w: words(n), k: phoneticKey(n), kw: words(phoneticKey(n)) };
        if (prepared.size > 4000) prepared.clear();
        prepared.set(text, p);
    }
    return p;
};

/** Score one string against a query: 100 exact, 90 prefix, 80 word-prefix, 70 contains, 55 sound, 35 typo, 0 none. */
export function scoreText(query, text) {
    if (!text) return 0;
    const q = typeof query === 'object' ? query : prep(query);
    if (!q.n) return 0;
    const t = prep(text);
    if (!t.n) return 0;
    if (t.n === q.n) return 100;
    if (t.n.startsWith(q.n)) return 90;
    if (q.w.every((qw) => t.w.some((tw) => tw.startsWith(qw)))) return q.w.length > 1 || t.w.some((tw) => tw.startsWith(q.n)) ? 80 : 75;
    if (t.n.includes(q.n)) return 70;
    // Sound key: Bangla ↔ Latin, dropped vowels ("npa" → napa, "সেক্লো" → seclo).
    if (q.k.replace(/\s/g, '').length >= 2 && q.kw.length && q.kw.every((qk) => t.kw.some((tk) => tk.startsWith(qk)))) return 55;
    // Typos: every query word is within 1–2 edits of the start of some word (in letters or in sound keys).
    if (q.w.every((qw, i) => t.w.some((tw) => fuzzyPrefix(qw, tw)) || (q.kw[i] && q.kw[i].length >= 3 && t.kw.some((tk) => fuzzyPrefix(q.kw[i], tk))))) return 35;
    return 0;
}

/**
 * Ranked search over any list. fieldsOf(item) → array of text or [text, weight] (weight 0…1, default 1).
 * Empty query → the list unchanged (sliced to limit). Results keep the original order on equal score.
 */
export function searchItems(list, query, fieldsOf, { limit, min = 1 } = {}) {
    const items = list || [];
    const q = prep(String(query ?? '').trim());
    if (!q.n) return limit ? items.slice(0, limit) : items;
    const scored = [];
    items.forEach((item, i) => {
        let best = 0;
        for (const f of fieldsOf(item)) {
            const [text, weight = 1] = Array.isArray(f) ? f : [f, 1];
            if (!text) continue;
            const s = scoreText(q, String(text)) * weight;
            if (s > best) best = s;
            if (best >= 100) break;
        }
        if (best >= min) scored.push({ item, best, i });
    });
    scored.sort((a, b) => b.best - a.best || a.i - b.i);
    const out = scored.map((x) => x.item);
    return limit ? out.slice(0, limit) : out;
}

/** Search fields of a medicine row (brand/name, Bangla, aliases, generic both languages, company, codes). */
export const medFields = (m) => [
    m.brand || m.name,
    m.brand && m.strength ? `${m.brand} ${m.strength}` : null,
    m.name && m.brand ? m.name : null,
    medBn(m),
    ...medAliases(m).map((a) => [a, 0.9]),
    [m.generic, 0.85],
    [genericBn(m), 0.85],
    [m.company, 0.5],
    [m.category, 0.4],
    [m.barcode, 0.9],
    [m.sku, 0.9],
];

/** Ranked medicine search (POS, lists, landing, patient, Rx builder, supplier catalog, admin master …). */
export const searchMeds = (list, q, opts) => searchItems(list, q, medFields, opts);

/** Boolean filter version: `list.filter((m) => matchMed(m, q))`. */
/**
 * The ONE medicine whose name the text is, exactly ("napa 500", "Napa500" = Napa 500; brand + strength also counts) —
 * null when it is not, or when two medicines share that name. For "typed the full name → show it without a tap".
 */
export function exactMed(list, q) {
    const key = (s) => normalize(s).replace(/\s+/g, '');
    const n = key(q);
    if (n.length < 3) return null;
    const hits = (list || []).filter((m) => key(m.brand) === n || key(`${m.brand} ${m.strength || ''}`) === n);
    return hits.length === 1 ? hits[0] : null;
}

export const matchMed = (m, q) => !String(q ?? '').trim() || searchItems([m], q, medFields).length > 0;

/** Search fields of a place row (hospital / clinic / pharmacy / lab) — Bangla + English name and area. */
export const placeFields = (p) => {
    const { bn, en } = placeNames(p);
    return [bn, en, p.name, ...(p.aliases || []).map((a) => [a, 0.9]), [p.area, 0.6], [areaBn(p), 0.6], [p.type, 0.4], ...(p.depts || []).map((d) => [d, 0.4])];
};

export const searchPlaces = (list, q, opts) => searchItems(list, q, placeFields, opts);

/** Simple text-list match (names, areas): same rules, any number of strings. */
export const matchText = (q, ...texts) => !String(q ?? '').trim() || texts.some((t) => t && scoreText(String(q).trim(), String(t)) > 0);
