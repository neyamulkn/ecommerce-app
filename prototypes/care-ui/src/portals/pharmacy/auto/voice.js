// Spoken order → cart lines. "নাপা দুই পাতা আর সেকলো এক বক্স" → [{Napa 500, Strip, 2}, {Seclo 20, Box, 1}].
// Works on the browser's speech-to-text (bn-BD); the parser is plain code so it can move to the backend unchanged.
// Real build: same parser server-side (POST /api/v1/pharmacy/pos/voice-parse) + a better STT vendor for noisy shops.

import { useEffect, useRef, useState } from 'react';
import { searchMeds } from '../../../lib/search';

const NUM = {
    এক: 1, একটা: 1, একটি: 1, দুই: 2, দুটো: 2, দুইটা: 2, দুটি: 2, তিন: 3, তিনটা: 3, চার: 4, চারটা: 4, পাঁচ: 5, পাচ: 5, পাঁচটা: 5, ছয়: 6, ছয়টা: 6, সাত: 7, আট: 8, নয়: 9, দশ: 10,
    বারো: 12, পনেরো: 15, বিশ: 20, ত্রিশ: 30, আধা: 0.5, হাফ: 0.5, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10,
};
// short forms from handwritten / typed shop lists too: "5 bx", "2 stp", "10 pcs", "1 pkt"
const UNIT = [
    [/^(পাতা|পাত|স্ট্রিপ|স্টিপ|strips?|stp|pata|pata?s)$/i, 'Strip'],
    [/^(বক্স|বাক্স|প্যাকেট|boxe?s?|bx|bxs|packets?|pkts?)$/i, 'Box'],
    [/^(টা|টি|ট্যাবলেট|বড়ি|পিস|ক্যাপসুল|tablets?|tabs?|capsules?|caps?|pis|pieces?|pcs?)$/i, 'Tablet'],
    [/^(বোতল|শিশি|bottle)$/i, 'Bottle'],
    [/^(স্যাশে|প্যাকেট স্যালাইন|sachet)$/i, 'Sachet'],
];
const BN_D = '০১২৩৪৫৬৭৮৯';
const toNum = (w) => {
    const d = w.replace(/[০-৯]/g, (c) => BN_D.indexOf(c));
    if (/^\d+(\.\d+)?$/.test(d)) return Number(d);
    const stripped = w.replace(/(টা|টি|খানা)$/, '');
    return NUM[w] ?? NUM[stripped] ?? null;
};
const toUnit = (w) => UNIT.find(([re]) => re.test(w))?.[1] || null;

// Spoken / chat filler around an order ("ভাই কাল সকালে … দিয়েন") — dropped before the name is searched.
const FILLER = /^(ভাই|ভাইয়া|ভাইজান|আপা|আপু|কাল|কালকে|আজ|আজকে|আজকেই|এখনই|সকালে|বিকালে|বিকেলে|রাতে|দিয়েন|দিবেন|দেন|দিন|দিও|দাও|পাঠাবেন|পাঠান|পাঠাইয়েন|পাঠিয়ে|লাগবে|রেডি|রাখবেন|এগুলো|এগুলা|আর|ও|please|plz|pls|lagbe|diben|dien)$/i;

const STRENGTH =/^[০-৯\d.]+\s*(mg|ml|mcg|gm|g|মিগ্রা)$/i;
const NUM_RE = /^[০-৯\d]+(\.\d+)?$/;

/**
 * Text → [{ medicineId, med, unit, qty, said, conf }]. Splits on "আর", "এবং", ",", "and", new lines.
 * Also reads a pasted WhatsApp / SMS order: "1. Napa 500 - 2 pata", "Seclo 20mg x1 box", "• Fexo 120 ২ পাতা".
 * A number next to a unit or written "x2" is the quantity; a strength (20mg, or a bare 50+ like "Napa 500") stays
 * part of the name.
 */
export function parseSpoken(text, medicines) {
    const parts = String(text || '')
        .replace(/^\s*(?:[০-৯\d]+[.)]|[-*•])\s+/gm, '') // list markers at line start
        .replace(/[।!?]|\.(?![০-৯\d])/g, ',')
        .split(/\s*[,;\n]\s*|\s+(?:আর|এবং|and|ও)\s+/i) // \b does not work with Bangla letters
        .map((p) => p.trim())
        .filter(Boolean);
    const out = [];
    for (const p of parts) {
        const words = p.replace(/[-–:=]/g, ' ').split(/\s+/).filter(Boolean);
        let qty = null;
        let strong = false;
        let unit = null;
        let unitStrong = false; // a unit right after the quantity ("2 stp") beats a form word in the name ("tab")
        const nameWords = [];
        words.forEach((w, i) => {
            const next = words[i + 1] || '';
            if (FILLER.test(w)) return;
            const xq = w.match(/^[x×]([০-৯\d]+)$/i) || w.match(/^([০-৯\d]+)[x×]$/i);
            if (xq) return (qty = toNum(xq[1])), (strong = true);
            if (/^[x×]$/i.test(w)) return;
            if (STRENGTH.test(w) || (NUM_RE.test(w) && /^(mg|ml|mcg|gm|g)$/i.test(next))) return nameWords.push(w);
            if (/^(mg|ml|mcg|gm|g)$/i.test(w)) return nameWords.push(w);
            const n = toNum(w);
            const u = toUnit(w);
            if (n != null) {
                if (toUnit(next)) return (qty = n), (strong = true), (unit = toUnit(next)), (unitStrong = true);
                if (/^[x×]$/i.test(words[i - 1] || '')) return (qty = n), (strong = true);
                if (!strong && n < 50 && qty == null) return (qty = n);
                // "Monas 10 3": two bare small numbers → the first was the strength, the last is the quantity.
                if (!strong && n < 50 && qty != null) return nameWords.push(String(qty)), (qty = n);
                if (n >= 50 || strong || qty != null) return nameWords.push(w);
            }
            if (u) return void (unit = unitStrong ? unit : unit || u);
            // "২পাতা" / "2strip" written together
            const m = w.match(/^([০-৯\d]+)(.+)$/);
            if (m && toUnit(m[2])) {
                qty = strong ? qty : toNum(m[1]);
                strong = true;
                if (!unitStrong) (unit = toUnit(m[2])), (unitStrong = true);
            } else nameWords.push(w);
        });
        const name = nameWords.join(' ');
        if (!name) continue;
        let hits = searchMeds(medicines, name, { limit: 3 });
        const bare = nameWords.filter((w) => !/[০-৯\d]/.test(w) && !/^(mg|ml|mcg|gm|g)$/i.test(w)).join(' ');
        if (!hits.length && bare && bare !== name) hits = searchMeds(medicines, bare, { limit: 3 });
        const med = hits[0];
        const u = med ? (unit && med.sell.includes(unit) ? unit : unit === 'Tablet' && med.sell.includes('Capsule') ? 'Capsule' : med.sell.includes('Strip') ? 'Strip' : med.sell[0]) : unit;
        // saidUnit = the unit the person really wrote (null = none) — a supplier then uses the shop's usual unit
        // name = the medicine words only (no qty / unit) — what a supplier's "remember this word" is keyed on
        out.push({ said: p, name, med: med || null, medicineId: med?.id ?? null, unit: u, saidUnit: unit, qty:Math.max(1, Math.round(qty || 1)), alts: hits.slice(1), conf: med ? (hits.length === 1 || name.length > 3 ? 'ok' : 'check') : 'none' });
    }
    return out;
}

/** Browser speech-to-text in Bangla. supported=false → the sheet offers typing / sample phrases instead. */
export function useSpeech(lang = 'bn-BD') {
    const Rec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
    const [listening, setListening] = useState(false);
    const [text, setText] = useState('');
    const [error, setError] = useState(null); // 'not-allowed' (mic blocked) | 'network' | 'no-speech' | …
    const ref = useRef(null);
    useEffect(() => () => ref.current?.abort?.(), []);
    const start = () => {
        if (!Rec) return;
        const r = new Rec();
        r.lang = lang;
        r.interimResults = true;
        r.continuous = false;
        r.onresult = (e) => setText(Array.from(e.results).map((x) => x[0].transcript).join(' '));
        r.onend = () => setListening(false);
        r.onerror = (e) => (setError(e?.error || 'error'), setListening(false));
        ref.current = r;
        setText('');
        setError(null);
        setListening(true);
        try {
            r.start();
        } catch {
            setError('error');
            setListening(false);
        }
    };
    const stop = () => ref.current?.stop?.();
    return { supported: !!Rec, listening, text, setText, start, stop, error };
}
