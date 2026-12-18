// "AI দিয়ে খুঁজুন" chat — what one message means: medicines + quantities, filter wishes, "remove", a question, or
// "find now". Plain code so the same rules can sit behind the real model as a fallback.
// Real build: POST /ai/market-chat { messages, list, filters } → the model returns the same shape
// ({ items, f, find, question }) and the page applies it — the filters stay the page's own filters.

import { parseSpoken } from '../auto/voice';
import { BLANK_FILTERS } from './Filters';
import { medFields } from '../../../lib/search';

// does a spoken part really name this medicine? (stops a word like “শুধু” fuzzy-matching some brand)
const namesIt = (said, m) => {
    const w = said.trim().split(/[\s,]+/).find((x) => x && !/^[\d.]+$/.test(x));
    if (!w) return false;
    const k = w.toLowerCase().slice(0, 2);
    return medFields(m).some((x) => String((Array.isArray(x) ? x[0] : x) || '').toLowerCase().split(/\s+/).some((p) => p.startsWith(k)));
};

const BN_D = '০১২৩৪৫৬৭৮৯';
const en = (s) => String(s || '').replace(/[০-৯]/g, (c) => BN_D.indexOf(c));
const BN_NAMES = {
    মিরপুর: 'Mirpur', উত্তরা: 'Uttara', পল্লবী: 'Pallabi', কাজীপাড়া: 'Kazipara', শেওড়াপাড়া: 'Shewrapara', এয়ারপোর্ট: 'Airport',
    স্কয়ার: 'Square', স্কোয়ার: 'Square', বেক্সিমকো: 'Beximco', ইনসেপ্টা: 'Incepta', রেনাটা: 'Renata', একমি: 'ACME', হেলথকেয়ার: 'Healthcare', রেডিয়েন্ট: 'Radiant', অপসোনিন: 'Opsonin', এসকেএফ: 'SK+F', ড্রাগ: 'Drug International',
};
const normalize = (t) => Object.entries(BN_NAMES).reduce((s, [bn, e]) => s.split(bn).join(e), en(t));

// filter wishes: [key, regex, value(match) ]
const RULES = [
    ['sameDay', /আজই|আজকে|আজ\s*(দিতে|ডেলিভারি|লাগবে|চাই)|same\s*day|today|জরুরি|urgent/i, () => true],
    ['creditMin', /(\d+)\s*দিন(ের)?\s*(বাকি|ধার)|(বাকি|ধার|credit)\s*(\d+)\s*দিন/i, (m) => snap(Number(m[1] || m[5]), [7, 15, 30])],
    ['credit', /বাকিতে|বাকি|ধারে|credit/i, () => true],
    ['myArea', /আমার\s*এলাকা|কাছে|কাছের|near/i, () => true],
    ['verified', /যাচাই|ভেরিফাই|verified|বিশ্বস্ত/i, () => true],
    ['ratingMin', /4\.5|ভালো\s*রেটিং|রেটিং\s*ভালো|ভালো\s*সাপ্লায়ার|rating/i, (m) => (m[0].includes('4.5') ? 4.5 : 4)],
    ['discMin', /(\d+)\s*%|ছাড়\s*(\d+)|বেশি\s*ছাড়|ভালো\s*ছাড়/i, (m) => snap(Number(m[1] || m[2] || 10), [8, 10, 12])],
    ['hasOffer', /অফার|ফ্রি|offer|bonus/i, () => true],
    ['who', /আমার\s*সাপ্লায়ার|পুরনো\s*সাপ্লায়ার|পুরোনো\s*সাপ্লায়ার|চেনা/i, () => 'mine'],
    ['who', /নতুন\s*সাপ্লায়ার/i, () => 'new'],
    ['openPrice', /দাম\s*খোলা|দাম\s*দেখা\s*যায়/i, () => true],
    ['minOrderMax', /ছোট\s*অর্ডার|অল্প\s*অর্ডার|কম\s*অর্ডার/i, () => 2000],
];
const snap = (n, opts) => opts.filter((o) => o <= Math.max(n, opts[0])).pop() || opts[0];
const NEG = /বাদ|লাগবে\s*না|চাই\s*না|দরকার\s*নেই|off|remove/i;
const FIND = /খুঁজে\s*দা|খুঁজে\s*দি|খুজে\s*দা|খোঁজো|খুঁজো|দেখাও|find|search|ফলাফল/i;
const RESET = /সব\s*মুছ|নতুন\s*করে|শুরু\s*থেকে|reset/i;
const CLEAR_F = /ফিল্টার\s*(বাদ|মুছ|তুলে|সরাও)/i;
const Q_CHEAP = /সস্তা|কম\s*দাম|cheap|সবচেয়ে\s*কম/i;
const Q_WHO = /কে\s*কে|কারা|কার\s*কাছে|কোথায়\s*পা|who/i;

/**
 * text + current { items, f } → { items, f, find, reset, question, added:[], removed:[], qtyChanged:[], fOn:[], fOff:[], understood }
 * ctx: { master, areas, companies }
 */
export function understand(raw, { items, f }, { master, areas, companies }) {
    let t = normalize(raw);
    const out = { items: items.map((x) => ({ ...x })), f: { ...f, areas: [...f.areas], companies: [...f.companies] }, added: [], removed: [], qtyChanged: [], fOn: [], fOff: [], find: FIND.test(t), reset: RESET.test(t), question: Q_CHEAP.test(t) ? 'cheap' : Q_WHO.test(t) ? 'who' : null };
    if (out.reset) return { ...out, items: [], f: BLANK_FILTERS, understood: true };
    if (CLEAR_F.test(t)) (out.f = { ...BLANK_FILTERS }), out.fOff.push('সব ফিল্টার');
    const neg = NEG.test(t);
    const cut = (re) => (t = t.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), ', '));

    // filters
    const seen = new Set();
    for (const [key, re, val] of RULES) {
        const m = t.match(re);
        if (!m || seen.has(key)) continue;
        if (key === 'credit' && seen.has('creditMin')) continue;
        seen.add(key);
        const v = neg ? BLANK_FILTERS[key] : val(m);
        if (out.f[key] !== v) (out.f[key] = v), (neg ? out.fOff : out.fOn).push(key);
        cut(re);
    }
    for (const a of areas)
        if (t.toLowerCase().includes(a.toLowerCase())) {
            if (neg) out.f.areas = out.f.areas.filter((x) => x !== a);
            else if (!out.f.areas.includes(a)) out.f.areas.push(a);
            (neg ? out.fOff : out.fOn).push(`area:${a}`);
            t = t.replace(new RegExp(a.replace(/[+.]/g, '\\$&'), 'ig'), ', ');
        }
    for (const c of companies)
        if (new RegExp(`(^|[^a-z])${c.replace(/[+.]/g, '\\$&')}([^a-z]|$)`, 'i').test(t)) {
            if (neg) out.f.companies = out.f.companies.filter((x) => x !== c);
            else if (!out.f.companies.includes(c)) out.f.companies.push(c);
            (neg ? out.fOff : out.fOn).push(`company:${c}`);
            t = t.replace(new RegExp(c.replace(/[+.]/g, '\\$&'), 'ig'), ', ');
        }
    [FIND, RESET, CLEAR_F, Q_CHEAP, Q_WHO, NEG].forEach(cut);
    // filler words (whole words only — Bangla medicine names must stay intact)
    t = t.replace(/(^|[\s,])(সাপ্লায়ার\S*|কোম্পানি\S*|এমন|যারা|যে|দেয়|দেবে|লাগবে|চাই|কে|কোন|প্লিজ|please|দিন|দাও|আমার|এবার|তো)(?=[\s,]|$)/gi, '$1');

    // medicines
    const byId = (id) => master.find((m) => m.id === id);
    const withSell = master.map((m) => (m.sell ? m : { ...m, sell: [...new Set([...(m.pack || []).map((p) => p.unit), 'Box'])] }));
    const rows = parseSpoken(t, withSell).filter((r) => r.med && r.said.replace(/[\s,]/g, '').length > 2 && namesIt(r.said, r.med));
    for (const r of rows) {
        const m = byId(r.med.id) || r.med;
        const i = out.items.findIndex((x) => x.medicineId === m.id);
        if (neg) {
            if (i >= 0) out.items.splice(i, 1), out.removed.push(m.brand);
            continue;
        }
        const unit = m.pack?.some((p) => p.unit === r.unit) ? r.unit : m.pack?.[0]?.unit || 'Box';
        const saidQty = /[\d]|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ|বারো|পনেরো|বিশ|ত্রিশ/.test(r.said.replace(/\b\d+\s*(mg|ml|mcg)\b/gi, '').replace(new RegExp(m.strength || '^$', 'i'), ''));
        if (i >= 0) {
            if (saidQty && out.items[i].qty !== r.qty) (out.items[i] = { ...out.items[i], qty: r.qty }), out.qtyChanged.push(`${m.brand} ×${r.qty}`);
        } else out.items.push({ medicineId: m.id, qty: r.qty || 1, unit }), out.added.push(`${m.brand} ×${r.qty || 1}`);
    }
    out.understood = !!(out.added.length || out.removed.length || out.qtyChanged.length || out.fOn.length || out.fOff.length || out.find || out.question);
    return out;
}

export const FILTER_BN = { sameDay: 'আজই ডেলিভারি', credit: 'বাকিতে দেয়', creditMin: 'বাকির দিন', myArea: 'আমার এলাকায় দেয়', verified: 'যাচাই করা', ratingMin: 'ভালো রেটিং', discMin: 'ছাড়', hasOffer: 'অফার আছে', who: 'কোন সাপ্লায়ার', openPrice: 'দাম খোলা', minOrderMax: 'ছোট অর্ডার' };
export const fLabel = (k) => (k.startsWith('area:') ? k.slice(5) : k.startsWith('company:') ? k.slice(8) : FILTER_BN[k] || k);
