// Recognisable names for medicines, generics, hospitals and areas (Bangla + English).
//
// Rules (owner-approved):
//   • Medicine brand + strength: English exactly as on the box is the main line everywhere.
//     Patient-facing screens add a small Bangla pronunciation line (নাপা এক্সট্রা).
//   • Generic: English for staff; English + Bangla for patients.
//   • Hospitals / clinics / diagnostic centres / areas: bn mode → Bangla big + English small; en → reverse.
//
// Every helper reads explicit seed fields first (`nameBn`, `genericBn`, `nameEn`, `areaBn`) and falls
// back to the dictionaries below, so medicines added at runtime (POS quick-add, admin master) still work.

import { digits, getFormatLang } from './format';

/* ---------- dictionaries ---------- */

/** Brand words → Bangla pronunciation (lower-case keys). */
export const BRAND_BN = {
    napa: 'নাপা', extra: 'এক্সট্রা', extend: 'এক্সটেন্ড', rapid: 'র‍্যাপিড', seclo: 'সেক্লো', sergel: 'সারজেল', maxpro: 'ম্যাক্সপ্রো', fexo: 'ফেক্সো',
    monas: 'মোনাস', azithrocin: 'অ্যাজিথ্রোসিন', comet: 'কমেট', bislol: 'বিসলল', ceevit: 'সিভিট', syrup: 'সিরাপ', orsaline: 'ওরস্যালাইন',
    n: 'এন', savlon: 'স্যাভলন', liquid: 'লিকুইড', zimax: 'জিম্যাক্স', rivotril: 'রিভোট্রিল', ace: 'এইস', plus: 'প্লাস', losectil: 'লোসেকটিল',
    alatrol: 'অ্যালাট্রল', amdocal: 'অ্যামডোকাল', osartil: 'ওসারটিল', cef: 'সেফ', filmet: 'ফিলমেট', tusca: 'টুসকা', histacin: 'হিস্টাসিন',
    rolac: 'রোলাক', moxacil: 'মক্সাসিল', filwel: 'ফিলওয়েল', gold: 'গোল্ড', calbo: 'ক্যালবো', d: 'ডি', entacyd: 'এন্টাসিড', amodis: 'অ্যামোডিস',
    nexum: 'নেক্সাম', montene: 'মন্টিন', flexi: 'ফ্লেক্সি', ciprocin: 'সিপ্রোসিন', sabitar: 'সাবিটার', tofen: 'টোফেন', suspension: 'সাসপেনশন',
    tablet: 'ট্যাবলেট', capsule: 'ক্যাপসুল', ml: 'মিলি', mg: 'মি.গ্রা.', g: 'গ্রাম', drop: 'ড্রপ', cream: 'ক্রিম', gel: 'জেল',
};

/** Generic words → Bangla (lower-case keys; multi-word keys are matched first). */
export const GENERIC_BN = {
    'oral rehydration salt': 'খাবার স্যালাইন', 'vitamin c': 'ভিটামিন সি', 'vitamin d3': 'ভিটামিন ডি৩', 'losartan potassium': 'লোসারটান পটাসিয়াম',
    paracetamol: 'প্যারাসিটামল', caffeine: 'ক্যাফেইন', omeprazole: 'ওমিপ্রাজল', esomeprazole: 'ইসোমিপ্রাজল', fexofenadine: 'ফেক্সোফেনাডিন',
    montelukast: 'মন্টেলুকাস্ট', azithromycin: 'অ্যাজিথ্রোমাইসিন', metformin: 'মেটফরমিন', bisoprolol: 'বিসোপ্রোলল', antiseptic: 'জীবাণুনাশক',
    clonazepam: 'ক্লোনাজেপাম', cetirizine: 'সেটিরিজিন', amlodipine: 'অ্যামলোডিপিন', cefixime: 'সেফিক্সিম', metronidazole: 'মেট্রোনিডাজল',
    dextromethorphan: 'ডেক্সট্রোমেথরফান', guaifenesin: 'গুয়াইফেনেসিন', chlorpheniramine: 'ক্লোরফেনিরামিন', ketorolac: 'কেটোরোলাক',
    amoxicillin: 'অ্যামোক্সিসিলিন', ciprofloxacin: 'সিপ্রোফ্লক্সাসিন', salbutamol: 'সালবিউটামল', ketotifen: 'কিটোটিফেন', multivitamin: 'মাল্টিভিটামিন',
    multimineral: 'মাল্টিমিনারেল', calcium: 'ক্যালসিয়াম', antacid: 'অ্যান্টাসিড', simethicone: 'সিমেথিকন', aceclofenac: 'অ্যাসিক্লোফেনাক',
    'cough syrup': 'কাশির সিরাপ', combo: 'কম্বো', vitamin: 'ভিটামিন', losartan: 'লোসারটান', potassium: 'পটাসিয়াম', hydroxide: 'হাইড্রক্সাইড',
    insulin: 'ইনসুলিন', atorvastatin: 'অ্যাটরভাস্ট্যাটিন', pantoprazole: 'প্যান্টোপ্রাজল', ranitidine: 'রেনিটিডিন', domperidone: 'ডমপেরিডন',
};

/** Common spellings people type for a brand (lower-case brand root → aliases). Used by search only. */
export const BRAND_ALIASES = {
    napa: ['nappa', 'napaa', 'নাপা'], seclo: ['secklo', 'seclow', 'সেকলো', 'সেক্লো'], sergel: ['sargel', 'sergil', 'সার্জেল'], maxpro: ['maxpro', 'max pro', 'ম্যাক্স প্রো'],
    fexo: ['fexso', 'ফেক্সো'], monas: ['monus', 'মোনাস'], azithrocin: ['azithro', 'azith', 'এজিথ্রোসিন'], zimax: ['zimex', 'জিমেক্স'], ceevit: ['cevit', 'c vit', 'সি ভিট'],
    orsaline: ['orsalin', 'saline', 'oral saline', 'স্যালাইন', 'ওরস্যালাইন'], savlon: ['savlone', 'স্যাভলন', 'সেভলন'], rivotril: ['rivo', 'রিভো'],
    comet: ['kamet', 'কমেট'], bislol: ['bisolol', 'বিসলল'], alatrol: ['alatrole', 'এলাট্রল'], losectil: ['losec', 'লোসেক'],
};

/** Area / place words → Bangla (lower-case keys; multi-word keys first). */
export const AREA_BN = {
    'sher-e-bangla nagar': 'শেরেবাংলা নগর', 'sher e bangla nagar': 'শেরেবাংলা নগর', 'station market': 'স্টেশন মার্কেট', 'shaheb bazar': 'সাহেব বাজার',
    'jahaj company mor': 'জাহাজ কোম্পানি মোড়', 'ganginar par': 'গাঙ্গিনার পাড়', 'modern mor': 'মডার্ন মোড়', 'sadar road': 'সদর রোড', 'rangpur sadar': 'রংপুর সদর',
    mirpur: 'মিরপুর', pallabi: 'পল্লবী', kazipara: 'কাজীপাড়া', senpara: 'সেনপাড়া', mithapukur: 'মিঠাপুকুর', rangpur: 'রংপুর', dhaka: 'ঢাকা',
    kallyanpur: 'কল্যাণপুর', banani: 'বনানী', mohakhali: 'মহাখালী', shyamoli: 'শ্যামলী', uttara: 'উত্তরা', sector: 'সেক্টর', agrabad: 'আগ্রাবাদ',
    zindabazar: 'জিন্দাবাজার', dakbangla: 'ডাকবাংলা', satmatha: 'সাতমাথা', kandirpar: 'কান্দিরপাড়', bogura: 'বগুড়া', jaigirhat: 'জায়গীরহাট',
    pirganj: 'পীরগঞ্জ', sadar: 'সদর', online: 'অনলাইন', chattogram: 'চট্টগ্রাম', sylhet: 'সিলেট', khulna: 'খুলনা', rajshahi: 'রাজশাহী',
    cumilla: 'কুমিল্লা', mymensingh: 'ময়মনসিংহ', barishal: 'বরিশাল', gulshan: 'গুলশান', dhanmondi: 'ধানমন্ডি', mohammadpur: 'মোহাম্মদপুর',
    shewrapara: 'শেওড়াপাড়া', agargaon: 'আগারগাঁও', farmgate: 'ফার্মগেট', motijheel: 'মতিঝিল', badda: 'বাড্ডা', rampura: 'রামপুরা',
    market: 'মার্কেট', bazar: 'বাজার', road: 'রোড', mor: 'মোড়', nagar: 'নগর', general: 'সাধারণ', area: 'এলাকা',
};

/* ---------- auto transliteration (Latin → Bangla), demo quality ---------- */

const CONS = [
    ['sh', 'শ'], ['ch', 'চ'], ['th', 'থ'], ['ph', 'ফ'], ['kh', 'খ'], ['gh', 'ঘ'], ['bh', 'ভ'], ['dh', 'ধ'], ['ck', 'ক'], ['x', 'ক্স'], ['q', 'ক'],
    ['z', 'জ'], ['v', 'ভ'], ['f', 'ফ'], ['k', 'ক'], ['j', 'জ'], ['t', 'ট'], ['d', 'ড'], ['n', 'ন'], ['p', 'প'], ['b', 'ব'], ['m', 'ম'],
    ['r', 'র'], ['l', 'ল'], ['s', 'স'], ['h', 'হ'], ['w', 'ও'], ['y', 'য়'],
];
const VOW_INIT = [['ee', 'ই'], ['oo', 'উ'], ['ai', 'আই'], ['ou', 'আউ'], ['a', 'আ'], ['e', 'এ'], ['i', 'ই'], ['o', 'ও'], ['u', 'উ'], ['y', 'ই']];
const VOW_SIGN = [['ee', 'ি'], ['oo', 'ু'], ['ai', 'াই'], ['ou', 'াউ'], ['a', 'া'], ['e', 'ে'], ['i', 'ি'], ['o', 'ো'], ['u', 'ু'], ['y', 'ি']];
const startsAt = (w, i, list) => list.find(([k]) => w.startsWith(k, i));

/** One Latin word → rough Bangla spelling ("seclo" → "সেক্লো"). Admin approves before it is saved. */
export function autoBnWord(word) {
    const w = String(word || '').toLowerCase().replace(/[^a-z]/g, '').replace(/([b-df-hj-np-tv-z])\1+/g, '$1');
    let out = '';
    let prev = null; // 'c' after a consonant, 'v' after a vowel
    let prevCons = '';
    for (let i = 0; i < w.length; ) {
        const v = startsAt(w, i, prev === 'c' ? VOW_SIGN : VOW_INIT);
        if (v && !(v[0] === 'y' && prev !== 'c' && i > 0)) {
            out += v[1];
            i += v[0].length;
            prev = 'v';
            continue;
        }
        let c;
        if (w[i] === 'c' && !/[hk]/.test(w[i + 1] || '')) c = /[eiy]/.test(w[i + 1] || '') ? ['c', 'স'] : ['c', 'ক'];
        else if (w[i] === 'g' && w[i + 1] !== 'h') c = /[ei]/.test(w[i + 1] || '') ? ['g', 'জ'] : ['g', 'গ'];
        else c = startsAt(w, i, CONS);
        if (!c) {
            i += 1;
            continue;
        }
        const next = c[0];
        const cluster = prev === 'c' && (/^[rl]$/.test(next) ? !/[rls]/.test(prevCons) : /[ns]/.test(prevCons) && /^[tdk]$/.test(next));
        out += (cluster ? '্' : '') + c[1];
        prevCons = next;
        prev = 'c';
        i += c[0].length;
    }
    return out;
}

const lookupWords = (text, dict, auto) => {
    const src = String(text || '').trim();
    if (!src) return '';
    const lower = src.toLowerCase();
    if (dict[lower]) return dict[lower];
    const phrases = Object.keys(dict).filter((k) => k.includes(' ')).sort((a, b) => b.length - a.length);
    let work = lower;
    const marks = [];
    for (const p of phrases) {
        if (work.includes(p)) {
            marks.push(dict[p]);
            work = work.split(p).join(` \u0000${marks.length - 1} `);
        }
    }
    let unknown = false;
    const out = work
        .split(/(\s+|[,+/()&-])/)
        .map((tok) => {
            if (!tok || /^\s+$/.test(tok) || /^[,+/()&-]$/.test(tok)) return tok;
            const mark = tok.match(/^\u0000(\d+)$/);
            if (mark) return marks[Number(mark[1])];
            if (/[ঀ-৿]/.test(tok)) return tok;
            if (/^[\d.]+$/.test(tok)) return digits(tok, 'bn');
            const m = tok.match(/^([\d.]+)([a-z]+)$/); // "500mg"
            if (m && dict[m[2]]) return `${digits(m[1], 'bn')} ${dict[m[2]]}`;
            if (dict[tok]) return dict[tok];
            if (!auto) unknown = true;
            return auto ? autoBnWord(tok) || tok : tok;
        })
        .join('')
        .replace(/\s+/g, ' ')
        .replace(/\s+([,)])/g, '$1')
        .trim();
    return unknown ? null : out;
};

/** Suggest a Bangla spelling for any English medicine name (dictionary words first, then auto). */
export const suggestBn = (text) => lookupWords(text, BRAND_BN, true) || '';

/* ---------- medicines ---------- */

/** English brand as on the box ("Napa Extra"); works for {brand} and {name} rows. */
export const medEn = (m) => (typeof m === 'string' ? m : m?.brand || m?.name || '');

/** Bangla pronunciation line ("নাপা এক্সট্রা"). Uses m.nameBn, else the brand dictionary + auto spelling. */
export function medBn(m) {
    if (m && typeof m === 'object' && m.nameBn) return m.nameBn;
    const en = medEn(m).replace(/\s*\(.*?\)\s*/g, ' ');
    return en ? suggestBn(en) : '';
}

/** English generic ("Paracetamol + Caffeine"). */
/** Strength to show next to the brand — '' when there is none or the brand already says it ("Napa 500" + "500 mg"). */
export function strengthOf(m) {
    const s = m?.strength && m.strength !== '—' ? String(m.strength) : '';
    if (!s) return '';
    const num = s.match(/[\d.]+/)?.[0];
    return num && medEn(m).includes(num) ? '' : s;
}

export const genericEn = (m) => (typeof m === 'string' ? m : m?.generic || '');

/** Bangla generic ("প্যারাসিটামল + ক্যাফেইন"); null when a word is unknown (never shows a wrong guess). */
export function genericBn(m) {
    if (m && typeof m === 'object' && m.genericBn) return m.genericBn;
    const en = genericEn(m);
    if (!en || en === '—') return '';
    return lookupWords(en, GENERIC_BN, false) || '';
}

/** Search aliases for a medicine: explicit m.aliases + dictionary aliases of its brand root. */
export function medAliases(m) {
    const root = medEn(m).toLowerCase().split(/[\s-]+/)[0];
    return [...(m?.aliases || []), ...(BRAND_ALIASES[root] || [])];
}

/* ---------- places (hospitals, clinics, diagnostic centres, areas) ---------- */

/** "Mirpur 10" → "মিরপুর ১০"; returns '' when a word is not in the dictionary. */
export function areaBn(area) {
    if (!area) return '';
    if (typeof area === 'object') return area.areaBn || areaBn(area.area);
    if (/[ঀ-৿]/.test(area) && !/[a-z]/i.test(area)) return area;
    return lookupWords(area, AREA_BN, false) || '';
}

/** Area in the app language: bn → Bangla (falls back to English), en → English. */
export function areaText(area, lang = getFormatLang()) {
    const en = typeof area === 'object' ? area?.area || area?.areaEn || '' : area || '';
    if (lang === 'en') return typeof area === 'object' && area?.areaEn ? area.areaEn : en;
    return areaBn(area) || en;
}

const hasBn = (s) => /[ঀ-৿]/.test(String(s || ''));

/** Bangla + English names of a place row: {name, nameBn, nameEn, en}. Old rows keep working. */
export function placeNames(p) {
    if (!p) return { bn: '', en: '' };
    if (typeof p === 'string') return hasBn(p) ? { bn: p, en: '' } : { bn: lookupWords(p, AREA_BN, false) || '', en: p };
    const en = p.nameEn || p.en || (!hasBn(p.name) ? p.name : '') || '';
    const bn = p.nameBn || (hasBn(p.name) ? p.name : '') || '';
    return { bn, en };
}

/** { main, sub } for a place in the app language: bn → Bangla big + English small, en → reverse. */
export function placeLabel(p, lang = getFormatLang()) {
    const { bn, en } = placeNames(p);
    if (lang === 'en') return { main: en || bn, sub: en && bn ? bn : '' };
    return { main: bn || en, sub: bn && en ? en : '' };
}
