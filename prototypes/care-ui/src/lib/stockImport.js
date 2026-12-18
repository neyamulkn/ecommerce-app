// Opening stock from the shop's own sheet (first day): columns in Bangla or English, in any order, dates and units
// the way shops really write them. Used by Import & opening stock and by the setup wizard.
// Matching: the shop's own catalog first, then the Global Medicine Master (the medicine is created in the shop on
// import), else "new" — added to the shop and sent to Admin review. Same rules for the backend:
// docs/backend/changes-2026-11-15.md §14.

import { normalize } from './search';

/** Column names we understand (lower-case, spaces ignored). First matching header wins. */
export const COLUMNS = {
    name: ['ওষুধ', 'ওষুধের নাম', 'ঔষধ', 'ঔষধের নাম', 'নাম', 'ব্র্যান্ড', 'brand', 'medicine', 'medicine name', 'item', 'item name', 'product', 'name'],
    generic: ['জেনেরিক', 'generic'],
    strength: ['শক্তি', 'মাত্রা', 'strength', 'power'],
    company: ['কোম্পানি', 'company', 'manufacturer'],
    batch: ['ব্যাচ', 'ব্যাচ নং', 'batch', 'batch no', 'lot'],
    expiry: ['মেয়াদ', 'মেয়াদ শেষ', 'expiry', 'exp', 'expiry date', 'exp date'],
    qty: ['পরিমাণ', 'সংখ্যা', 'স্টক', 'qty', 'quantity', 'stock'],
    unit: ['ইউনিট', 'একক', 'unit', 'pack'],
    cost: ['কেনা দাম', 'কেনার দাম', 'ক্রয় মূল্য', 'cost', 'purchase price', 'buy price', 'tp', 'rate'],
    mrp: ['বিক্রির দাম', 'বিক্রয় মূল্য', 'এমআরপি', 'mrp', 'sale price', 'price'],
};

/** Template rows for "খালি ফাইল নামান" (first row = headers the importer reads back). */
export const TEMPLATE = [
    ['ওষুধ (brand)', 'শক্তি (strength)', 'ব্যাচ (batch)', 'মেয়াদ (expiry)', 'পরিমাণ (qty)', 'ইউনিট (unit)', 'কেনা দাম — প্রতি ইউনিট (cost)', 'বিক্রির দাম — প্রতি ইউনিট (mrp)'],
    ['Napa 500', '500 mg', 'NP2501', '31/12/2027', '5', 'বক্স', '102', '120'],
    ['Seclo 20', '20 mg', 'SC2502', '06/2027', '20', 'স্ট্রিপ', '49', '60'],
    ['Napa Syrup', '120 mg/5 ml', '', '30/09/2027', '12', 'বোতল', '30', '35'],
];

const BN = '০১২৩৪৫৬৭৮৯';
const ascii = (v) => String(v ?? '').replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).trim();
const key = (v) => String(v ?? '').toLowerCase().replace(/[\s_\-.:/()—]+/g, '');

/** "৳ 1,250.50" → 1250.5 · '' → NaN */
export function num(v) {
    const s = ascii(v).replace(/[৳,\s]|tk|taka/gi, '');
    return s === '' ? NaN : Number(s);
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const lastDay = (y, m) => new Date(y, m, 0).getDate();
const year = (y) => (y < 100 ? 2000 + y : y);

/**
 * Expiry as shops write it → 'YYYY-MM-DD' or '' (unreadable).
 * 2027-12-31 · 31/12/2027 · 31-12-27 · 12/2027 · 12/27 · Dec-27 · Dec 2027 · Excel serial (46752).
 * Month only → last day of that month (how packs print "EXP 12/27").
 */
export function parseExpiry(v) {
    const s = ascii(v).toLowerCase();
    if (!s) return '';
    let m;
    if (/^\d{5}(\.\d+)?$/.test(s)) {
        const d = new Date(Math.round((Number(s) - 25569) * 864e5)); // Excel day number
        return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return valid(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) return valid(year(+m[3]), +m[2], +m[1]); // day first (Bangladesh)
    if ((m = s.match(/^(\d{1,2})[-/.](\d{2,4})$/))) return valid(year(+m[2]), +m[1], 'end');
    if ((m = s.match(/^([a-z]{3,4})[a-z]*[\s\-/.']*(\d{2,4})$/)) && MONTHS[m[1]]) return valid(year(+m[2]), MONTHS[m[1]], 'end');
    return '';
}
function valid(y, mo, d) {
    if (!(mo >= 1 && mo <= 12) || y < 2000 || y > 2100) return '';
    const day = d === 'end' ? lastDay(y, mo) : d;
    return day >= 1 && day <= lastDay(y, mo) ? iso(y, mo, day) : '';
}

const UNIT_WORDS = [
    ['Box', ['box', 'bx', 'বক্স', 'বাক্স', 'প্যাকেট', 'packet', 'pkt']],
    ['Strip', ['strip', 'str', 'স্ট্রিপ', 'পাতা', 'leaf', 'blister']],
    ['Tablet', ['tablet', 'tab', 'tabs', 'ট্যাবলেট', 'বড়ি', 'pcs', 'pc', 'piece', 'পিস']],
    ['Capsule', ['capsule', 'cap', 'caps', 'ক্যাপসুল']],
    ['Bottle', ['bottle', 'btl', 'বোতল', 'শিশি']],
];
/** Shop's word → a unit of this medicine's pack ('' when it has no such unit). Empty → Strip, else the first unit. */
export function parseUnit(v, pack = []) {
    const has = (u) => pack.some((p) => p.unit === u);
    const w = key(v);
    if (!w) return has('Strip') ? 'Strip' : pack[0]?.unit || '';
    const found = UNIT_WORDS.find(([, words]) => words.some((x) => key(x) === w))?.[0] || pack.find((p) => key(p.unit) === w)?.unit;
    if (!found) return '';
    if (has(found)) return found;
    // "pcs" for a capsule pack / "tablet" for capsules: the single piece
    if (found === 'Tablet' || found === 'Capsule') return pack.find((p) => p.base === 1)?.unit || '';
    return '';
}

/** Pack for a medicine created from a sheet / the master: syrups by the bottle, tablets 10 × 10. */
export const packFor = (form) =>
    /syrup|suspension|drop|bottle|সিরাপ/i.test(form || '')
        ? [{ unit: 'Bottle', base: 1 }]
        : [
              { unit: 'Box', base: 100 },
              { unit: 'Strip', base: 10 },
              { unit: /cap/i.test(form || '') ? 'Capsule' : 'Tablet', base: 1 },
          ];

/** Guess the form from the name a shop wrote ("Napa Syrup", "Seclo 20 cap"). */
export const guessForm = (name) => (/syrup|susp|সিরাপ/i.test(name) ? 'Syrup' : /drop|ড্রপ/i.test(name) ? 'Drops' : /\bcap|ক্যাপ/i.test(name) ? 'Capsule' : 'Tablet');

/** Sheet table → { rows: [{ row, name, … }], missing: ['name' | 'qty' …], headerRow } */
export function rowsFromSheet(table) {
    const want = Object.fromEntries(Object.entries(COLUMNS).map(([k, list]) => [k, list.map(key)]));
    // header = first of the top 10 rows that names the medicine column
    const headerRow = table.slice(0, 10).findIndex((r) => r.some((c) => colOf(c, want) === 'name'));
    if (headerRow < 0) return { rows: [], missing: ['name'], headerRow: -1 };
    const cols = {};
    table[headerRow].forEach((c, i) => {
        const k = colOf(c, want);
        if (k && cols[k] == null) cols[k] = i;
    });
    const missing = ['name', 'qty', 'cost', 'expiry'].filter((k) => cols[k] == null);
    const get = (r, k) => (cols[k] == null ? '' : String(r[cols[k]] ?? '').trim());
    const rows = [];
    table.slice(headerRow + 1).forEach((r, i) => {
        const name = get(r, 'name');
        if (!name) return;
        rows.push({
            row: headerRow + i + 2, // the row number the shop sees in Excel
            name, generic: get(r, 'generic'), strength: get(r, 'strength'), company: get(r, 'company'),
            batch: get(r, 'batch').toUpperCase(), expiryRaw: get(r, 'expiry'), expiry: parseExpiry(get(r, 'expiry')),
            qty: num(get(r, 'qty')), unitRaw: get(r, 'unit'), cost: num(get(r, 'cost')), mrp: num(get(r, 'mrp')),
        });
    });
    return { rows, missing, headerRow };
}
function colOf(cell, want) {
    const c = key(String(cell).replace(/\(.*\)/, '')) || key(cell);
    const full = key(cell);
    for (const [k, list] of Object.entries(want)) if (list.includes(c) || list.includes(full)) return k;
    // "কেনা দাম — প্রতি ইউনিট (cost)" → the English word in brackets
    const inner = key((String(cell).match(/\(([^)]+)\)/) || [])[1] || '');
    for (const [k, list] of Object.entries(want)) if (inner && list.includes(inner)) return k;
    return null;
}

const tight = (s) => normalize(s).replace(/(\d)\s*(mg|ml|gm|mcg)\b/g, '$1').replace(/\b(tab|tabs|tablet|cap|caps|capsule|mg|ml|syp|syrup)\b/g, ' ').replace(/\s+/g, '');

/** Name (+ strength) → { med } from the shop, { global } from the master, or null. */
export function matchMedicine(name, strength, medicines = [], globals = []) {
    const full = tight(`${name} ${strength || ''}`);
    const bare = tight(name);
    const same = (m) => {
        const b = tight(m.brand);
        const bs = tight(`${m.brand} ${m.strength || ''}`);
        return b === full || bs === full || b === bare || (m.aliases || []).some((a) => tight(a) === bare);
    };
    const med = medicines.find(same);
    if (med) return { med };
    const global = globals.find(same);
    return global ? { global } : null;
}
