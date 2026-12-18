// "অর্ডার নিন" → লেখা বা মুখে বলা অর্ডার. Most shops not on the app order the way they always did: a WhatsApp list,
// an SMS, or a phone call. The supplier copies the message (or says what the shop said on the phone) and the lines
// fill themselves — the SAME parser the POS uses (pharmacy/auto/voice.js parseSpoken), never a second one.
//   ✓ in my catalog            → added (unit: what the shop wrote, else the unit this shop usually takes)
//   ? two close names          → one tap picks the right one
//   ✗ not in my catalog        → shown in red, with my same-generic brands — never swapped by itself (the shop agrees first)
//   chit-chat ("ভাই রেডি রাখবেন") → left out, counted in one small line
// The WhatsApp header ("[26/11, 10:05] Shifa Pharmacy: …") or a phone number in the text picks the shop.
// Shops send orders four ways (owner, 2026-11-26): typed text · photo of a handwritten list · WhatsApp voice note ·
// phone call. Photo and voice note are read to text by AI (./readOrder.js, metered); the photo / sound stays on
// screen beside the lines so the supplier can check what AI read. Phone call = "বলুন" after hanging up (a phone's
// mic is busy during a call).
// দোকানের নিজের শব্দ: a line the supplier picked by hand ("NE 10" → Napa Extra) is remembered for that shop
// (sup_learnWords, on "অর্ডারে দিন") — next time it is read by itself, tagged "আগে শেখা", one tap to change. Same shop's
// word first, then any shop's. A line not read at all gets a small search right on it (no going back up).
// Nothing reaches the order before the "Nটা অর্ডারে দিন" tap. Real build: POST /api/v1/supplier/orders/parse-text
// (same parser server-side) + Android "Share → NK" from WhatsApp opens this box already filled.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, AlertTriangle, ClipboardPaste, Mic, X, HelpCircle, Store, Loader2, Search, Sparkles } from 'lucide-react';
import { readListPhoto, readVoiceNote } from './readOrder';
import { useAllowance, canRun, FreeLine } from '../../ui/FreeAllowance';
import { Badge, Button } from '../../ui/kit';
import { cx, digits, fmtQty } from '../../lib/format';
import { normalize as _n, searchMeds } from '../../lib/search';
import { parseSpoken, useSpeech } from '../pharmacy/auto/voice';
import { supStockOf } from '../../mock/slices/supplierTrade';
import { unitsOf } from './orderPrice';

const SAMPLE = '[26/11, 10:05] Shifa Pharmacy: ভাই কাল সকালে এগুলো পাঠাবেন\n1. Napa 500 - 5 box\n2. Seclo 20 x2\n3. Fexo 120 ৩ বক্স\n4. Monas 10 ২ বক্স\nধন্যবাদ';

// WhatsApp copy / export headers: "[26/11, 10:05] Name: …" · "26/11/2026, 10:05 - Name: …" (Bangla digits too)
const HEAD = /^\s*\[?[\d০-৯]{1,2}\/[\d০-৯]{1,2}(?:\/[\d০-৯]{2,4})?,?\s+[\d০-৯]{1,2}:[\d০-৯]{2}(?:\s?[AaPp]\.?[Mm]\.?)?\]?\s*(?:-\s*)?([^:\n]{2,40}):\s*/;
const PHONE = /(?:\+?88)?0?1[3-9][\d০-৯]{2}[-\s]?[\d০-৯]{6}/g;
const bnToEn = (t) => String(t || '').replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c));
const last11 = (p) => bnToEn(p).replace(/\D/g, '').slice(-10); // 1XXXXXXXXX — with or without 0 / 88

/** Pasted chat → { body (headers + phone numbers removed), sender, shop } — pure, moves to the backend as is. */
export function readChat(text, outlets) {
    let sender = null;
    const body = String(text || '')
        .split('\n')
        .map((l) => {
            const m = l.match(HEAD);
            if (!m) return l;
            sender = sender || m[1].trim();
            return l.slice(m[0].length);
        })
        .join('\n');
    const phones = (bnToEn(text).match(PHONE) || []).map(last11);
    if (sender && /\d{6,}/.test(bnToEn(sender))) phones.push(last11(sender));
    const byPhone = outlets.find((o) => o.phone && phones.includes(last11(o.phone)));
    const sn = sender ? _n(sender) : '';
    const byName = sn && sn.length > 2 && outlets.find((o) => _n(o.name).includes(sn) || sn.includes(_n(o.name)));
    return { body: body.replace(PHONE, ' '), sender, shop: byPhone || byName || null };
}

const strengthKey = (m) => _n(m?.strength || '');

/** Pasted into the search box: a list / chat message, not one medicine name → open this box with it. */
export const looksLikeOrder = (t) => {
    const x = String(t || '').trim();
    return /\n/.test(x) || HEAD.test(x) || (x.split(/[,;]|\s+(?:আর|and)\s+/).filter((p) => p.trim()).length >= 2 && /[\d০-৯]/.test(x));
};

/**
 * The search row of "অর্ডার নিন" owns the photo / audio file pickers and the clipboard (they need the tap itself);
 * what they bring arrives here as `incoming` { n, kind: 'text' | 'photo' | 'voice' | 'mic', text?, file? }.
 * More pieces of the same order are added from that row too (one door per job).
 */
export default function PasteOrder({ s, catalog, book, outletId, unitFor, onAdd, onClose, incoming }) {
    const { L } = s;
    const [text, setText] = useState('');
    const [choice, setChoice] = useState({}); // row index → medicineId | 0 (left out)
    const [media, setMedia] = useState(null); // { kind: 'photo' | 'voice', url } — kept on screen to check AI's reading
    const [reading, setReading] = useState(false);
    const allow = useAllowance('sup:rahman', 'ai:trade_chat');
    const sp = useSpeech('bn-BD');
    useEffect(() => () => media && URL.revokeObjectURL(media.url), [media]);
    const addText = (t) => t && setText((x) => (x.trim() ? `${x.trim()}\n${t}` : t));
    const handled = useRef(0); // each `incoming` once (effects run twice in dev StrictMode — the text came in twice)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (!incoming || incoming.n === handled.current) return;
        handled.current = incoming.n;
        if (incoming.kind === 'text') addText(incoming.text);
        else if (incoming.kind === 'mic') sp.start();
        else if (incoming.file) readFile(incoming.kind, incoming.file);
    }, [incoming?.n]);
    const readFile = async (kind, f) => {
        if (!f) return;
        if (!canRun(allow)) return s.notify(L(`${allow.titleBn} ${allow.nBn}টা ফ্রি AI পড়া শেষ — ${allow.resetBn} আবার পাবেন। ততক্ষণ দেখে লিখে দিন।`, `${allow.nBn} free AI reads used up — more come later. Type it in meanwhile.`), 'info');
        setMedia({ kind, url: URL.createObjectURL(f), demo: true });
        setReading(true);
        const r = await (kind === 'photo' ? readListPhoto(f) : readVoiceNote(f));
        setReading(false);
        addText(r.text);
    };
    // speech ends → what was said is added to the box (a phone order may come in two or three breaths)
    useEffect(() => {
        if (!sp.listening && sp.text) {
            addText(sp.text);
            sp.setText('');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sp.listening]);
    const [asked, setAsked] = useState(() => new Set()); // rows already put on the short list
    useEffect(() => (setChoice({}), setAsked(new Set())), [text]);

    const inCat = useMemo(() => new Map(catalog.map((c) => [c.medicineId, c])), [catalog]);
    const chat = useMemo(() => readChat(text, book), [text, book]);
    // the shop's own words (sup_shopWords, newest first): this shop's first, then any shop's
    const wordShop = chat.shop?.id || outletId;
    const learned = useMemo(() => {
        const same = new Map();
        const other = new Map();
        for (const w of s.sup_shopWords || []) {
            const m = w.outletId === wordShop ? same : other;
            if (!m.has(_n(w.said))) m.set(_n(w.said), w.medicineId);
        }
        return (name) => same.get(_n(name)) ?? other.get(_n(name));
    }, [s.sup_shopWords, wordShop]);
    const rows = useMemo(() => {
        const out = [];
        let chatter = 0;
        for (const x of parseSpoken(chat.body, s.medicines)) {
            const had = x.name && learned(x.name);
            if (had && inCat.has(had)) {
                out.push({ ...x, med: s.medicineById(had), kind: 'ok', learned: true, alts: [] });
                continue;
            }
            if (!x.med) {
                // no medicine name and no number → a greeting / "ধন্যবাদ", not an order line
                if (!/[\d০-৯]/.test(x.said)) chatter++;
                else out.push({ ...x, kind: 'unknown' });
                continue;
            }
            if (inCat.has(x.med.id)) {
                const alts = (x.alts || []).filter((a) => inCat.has(a.id));
                out.push({ ...x, kind: x.conf === 'check' && alts.length ? 'check' : 'ok', alts });
                continue;
            }
            // the shop asked for a brand I do not carry → my brands of the same generic (same strength first)
            const subs = catalog
                .map((c) => c.m)
                .filter((m) => m.generic === x.med.generic)
                .sort((a, b) => Number(strengthKey(b) === strengthKey(x.med)) - Number(strengthKey(a) === strengthKey(x.med)))
                .slice(0, 3);
            out.push({ ...x, kind: 'missing', subs });
        }
        return { list: out, chatter };
    }, [chat.body, s.medicines, inCat, catalog, learned]); // eslint-disable-line react-hooks/exhaustive-deps

    const picked = (r, i) => (choice[i] !== undefined ? choice[i] : r.kind === 'ok' || r.kind === 'check' ? r.med.id : 0);
    const lineOf = (r, i) => {
        const id = picked(r, i);
        const c = id && inCat.get(id);
        if (!c) return null;
        const us = unitsOf(s, c.m);
        // what the shop wrote ("৩ বক্স") wins; a bare number = the unit this shop usually takes from me
        const unit = r.saidUnit && us.includes(r.saidUnit) ? r.saidUnit : r.saidUnit === 'Tablet' && us.includes('Capsule') ? 'Capsule' : unitFor(c);
        return { medicineId: id, unit, qty: r.qty || 1 };
    };
    const lines = rows.list.map(lineOf).filter(Boolean);
    const shopHit = chat.shop && chat.shop.id !== outletId ? chat.shop : null;
    // lines the supplier picked / fixed by hand → remembered for this shop when added (not a same-generic swap: that is
    // this order's deal, not what the word means)
    const toLearn = rows.list
        .map((r, i) => ({ r, id: picked(r, i), set: choice[i] !== undefined }))
        .filter(({ r, id, set }) => set && id && r.name && r.kind !== 'missing' && id !== (r.learned ? r.med.id : null))
        .map(({ r, id }) => ({ said: r.name, medicineId: id }));

    return (
        <div className="space-y-3 rounded-2xl border border-brand-200 bg-white p-3 shadow-card">
            <div className="flex items-center gap-2">
                <ClipboardPaste className="h-5 w-5 text-brand-700" />
                <b className="min-w-0 flex-1 text-sm">{L('WhatsApp / SMS / ফোনের অর্ডার', 'WhatsApp / SMS / phone order')}</b>
                <button type="button" onClick={onClose} aria-label={L('বন্ধ', 'Close')} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
                    <X className="h-4 w-4" />
                </button>
            </div>
            {/* more pieces of the same order (a photo, then "আর Zimax" by voice) come from the search row above —
                one door per job, no second set of buttons here. Only what the row can't show: listening + free AI left. */}
            {sp.listening ? (
                <button type="button" onClick={() => sp.stop()} className="flex min-h-10 w-full animate-pulse items-center justify-center gap-2 rounded-xl bg-rose-600 text-sm font-medium text-white">
                    <Mic className="h-4 w-4" /> {L('শুনছি… বলা শেষ হলে চাপুন', 'Listening… tap when done')}
                </button>
            ) : (
                <FreeLine a={allow} />
            )}

            {/* the photo / sound stays beside the lines — the supplier checks what AI read */}
            {media && (
                <div className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-xl bg-slate-50 p-2.5">
                    {media.kind === 'photo' ? (
                        <a href={media.url} target="_blank" rel="noreferrer" className="shrink-0">
                            <img src={media.url} alt={L('দোকানের লিস্টের ছবি', 'Photo of shop list')} className="h-24 w-28 rounded-lg bg-white object-contain ring-1 ring-line" />
                        </a>
                    ) : (
                        <audio src={media.url} controls className="h-10 w-full" />
                    )}
                    <p className="min-w-0 flex-1 basis-36 text-xs text-muted">
                        {reading ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-brand-700">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> {media.kind === 'photo' ? L('ছবি পড়ছি…', 'Reading photo…') : L('শুনছি…', 'Listening…')}
                            </span>
                        ) : media.kind === 'photo' ? (
                            L('AI ছবি পড়ে নিচে লিখেছে — হাতের লেখা, ছবির সাথে মিলিয়ে নিন।', 'AI read the photo below — handwriting, check against the photo.')
                        ) : (
                            L('AI শুনে নিচে লিখেছে — দরকার হলে আবার শুনে ঠিক করুন।', 'AI wrote below what it heard — listen again and fix if needed.')
                        )}
                        {media.demo && !reading && <span className="mt-1 block text-amber-700">{L('নমুনা: প্রোটোটাইপে ছবি / শব্দ আসলে পড়া হয় না, একটা নমুনা লেখা বসে।', 'Sample: the prototype does not really read the photo / sound; a sample text is filled.')}</span>}
                    </p>
                </div>
            )}
            <textarea
                value={sp.listening && sp.text ? `${text}${text ? '\n' : ''}${sp.text}` : text}
                onChange={(e) => setText(e.target.value)}
                rows={text ? 5 : 3}
                placeholder={L('দোকানের মেসেজ এখানে পেস্ট করুন, বা ফোনে যা বলল লিখুন — যেমন:\nNapa 500 - 5 box, Seclo 20 x2', 'Paste the shop\'s message here, or type what they said on the phone — e.g.:\nNapa 500 - 5 box, Seclo 20 x2')}
                aria-label={L('দোকানের অর্ডারের লেখা', 'Shop order text')}
                className="w-full rounded-xl border border-line p-3 text-sm outline-none focus:ring-2 focus:ring-brand-500"
            />
            {!text && !media && (
                <button type="button" onClick={() => setText(SAMPLE)} className="min-h-10 rounded-full px-3 text-sm ring-1 ring-line hover:bg-slate-50">
                    {L('নমুনা মেসেজ দিয়ে দেখুন', 'Try a sample message')}
                </button>
            )}
            {!sp.supported && !text && !media && <p className="text-xs text-muted">{L('এই ব্রাউজারে মাইক চলে না — লিখে দিন।', 'Mic does not work in this browser — type it.')}</p>}

            {/* which shop — from the WhatsApp name or a phone number in the message */}
            {shopHit && (
                <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                    <Store className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                        {L('মেসেজ এসেছে', 'Message from')} <b>{shopHit.name}</b> {L('থেকে — অর্ডার এই দোকানের নামে হবে', '— the order goes in this shop\'s name')}
                    </span>
                </p>
            )}
            {chat.sender && !chat.shop && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">“{chat.sender}” {L('আপনার দোকানের খাতায় পাওয়া যায়নি — উপরে দোকান বেছে নিন।', 'not found in your shop book — pick the shop above.')}</p>
            )}

            {rows.list.length > 0 && (
                <ul className="space-y-1.5">
                    {rows.list.map((r, i) => (
                        <Row
                            key={i}
                            s={s}
                            r={r}
                            line={lineOf(r, i)}
                            pickedId={picked(r, i)}
                            onPick={(id) => setChoice((c) => ({ ...c, [i]: id }))}
                            catalog={catalog}
                            asked={asked.has(i)}
                            // not mine / not read → short list for this shop, so the ask is not lost with the message
                            onAsk={() => (s.sup_addAsk({ medicineId: r.med?.id || null, name: r.med?.brand || r.said, outletId: (shopHit || chat.shop)?.id || outletId || null, qty: /[\d০-৯]/.test(r.said) ? r.qty : null, unit: r.saidUnit || null }), setAsked((x) => new Set(x).add(i)))}
                        />
                    ))}
                </ul>
            )}
            {rows.chatter > 0 && <p className="text-xs text-muted">{L(`${digits(rows.chatter)} লাইন কথা (সালাম / ধন্যবাদ) — বাদ রাখা হলো।`, `${digits(rows.chatter)} chat lines (greetings / thanks) — left out.`)}</p>}

            {toLearn.length > 0 && (
                <p className="flex items-start gap-1.5 text-xs text-muted">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                    <span>{L('পরের বার নিজে চিনবে: ', 'Next time it reads by itself: ')}{toLearn.map((p) => `“${p.said}” → ${s.medicineById(p.medicineId)?.brand}`).join(', ')}</span>
                </p>
            )}
            {text.trim() && (
                <Button size="lg" className="w-full" disabled={!lines.length} onClick={() => (s.sup_learnWords(wordShop, toLearn), onAdd(lines, shopHit?.id))}>
                    <Check className="h-5 w-5" /> {lines.length ? L(`${digits(lines.length)}টা ওষুধ অর্ডারে দিন`, `Add ${digits(lines.length)} medicines to order`) : L('কোনো ওষুধ চেনা যায়নি', 'No medicine recognised')}
                </Button>
            )}
        </div>
    );
}

/** One line of the message: what the shop wrote → what goes on the order. */
function Row({ s, r, line, pickedId, onPick, asked, onAsk, catalog }) {
    const { L } = s;
    const [fixing, setFixing] = useState(false); // "বদলান" on a learned / hand-picked line
    const m = line ? s.medicineById(line.medicineId) : null;
    const stock = m ? supStockOf(s.sup_stock || [], m.id) : 0;
    const need = line && m ? line.qty * (m.pack.find((p) => p.unit === line.unit)?.base || 1) : 0;
    const chip = (on) => cx('min-h-9 rounded-full px-3 text-xs ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50');
    const Icon = line ? Check : r.kind === 'check' ? HelpCircle : AlertTriangle;
    return (
        <li className={cx('rounded-xl border p-2.5', line ? 'border-emerald-200' : r.kind === 'missing' ? 'border-rose-200 bg-rose-50/40' : 'border-amber-200 bg-amber-50/40')}>
            <div className="flex items-start gap-2">
                <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', line ? 'text-emerald-600' : r.kind === 'missing' ? 'text-rose-600' : 'text-amber-600')} />
                <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">
                        {line ? m.brand : r.kind === 'missing' ? L(`${r.med.brand} — আপনার ক্যাটালগে নেই`, `${r.med.brand} — not in your catalog`) : r.kind === 'unknown' ? L('চেনা যায়নি', 'Not recognised') : r.med.brand}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span className="truncate">“{r.said}”</span>
                        {r.learned && pickedId === r.med.id && <Badge tone="brand"><Sparkles className="h-3 w-3" /> {L('আগে শেখা', 'Learned')}</Badge>}
                        {line && (r.learned || r.kind === 'unknown') && !fixing && (
                            <button type="button" onClick={() => setFixing(true)} className="min-h-7 font-medium text-brand-700 underline">{L('বদলান', 'Change')}</button>
                        )}
                    </div>
                    {line && stock < need && <Badge tone={stock ? 'amber' : 'red'} className="mt-1">{stock ? L(`স্টকে ${fmtQty(stock, m.pack)} — যতটা আছে ততটা যাবে`, `In stock ${fmtQty(stock, m.pack)} — only that much goes`) : L('স্টকে নেই', 'Out of stock')}</Badge>}
                </div>
                {line && <span className="shrink-0 text-sm tabular-nums">{fmtQty(line.qty, line.unit)}</span>}
            </div>
            {/* two close names → pick one */}
            {(r.kind === 'check' || (r.kind === 'ok' && r.alts?.length > 0 && pickedId !== r.med.id)) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                    {[r.med, ...r.alts].map((a) => (
                        <button key={a.id} type="button" aria-pressed={pickedId === a.id} onClick={() => onPick(a.id)} className={chip(pickedId === a.id)}>
                            {a.brand}
                        </button>
                    ))}
                    <button type="button" aria-pressed={pickedId === 0} onClick={() => onPick(0)} className={chip(pickedId === 0)}>{L('বাদ', 'Skip')}</button>
                </div>
            )}
            {/* not mine → my brand of the same generic, only if the shop agrees (one tap) */}
            {r.kind === 'missing' && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {r.subs.length ? (
                        <>
                            <span className="text-xs text-muted">{L('একই জেনেরিক আপনার কাছে (দোকান রাজি হলে):', 'Same generic you have (if the shop agrees):')}</span>
                            {r.subs.map((a) => (
                                <button key={a.id} type="button" aria-pressed={pickedId === a.id} onClick={() => onPick(pickedId === a.id ? 0 : a.id)} className={chip(pickedId === a.id)}>
                                    {a.brand}
                                </button>
                            ))}
                        </>
                    ) : (
                        <span className="text-xs text-rose-700">{L('একই জেনেরিকের কিছু আপনার কাছে নেই — দোকানকে জানিয়ে দিন।', 'You have nothing of the same generic — tell the shop.')}</span>
                    )}
                </div>
            )}
            {/* not read, or a remembered word that is wrong this time → pick right here; it is remembered for this shop */}
            {((r.kind === 'unknown' && !line) || fixing) && <PickHere s={s} catalog={catalog} start={r.name} onPick={(id) => (onPick(id), setFixing(false))} />}
            {/* not given now → keep the ask (short list): it comes back in "মাল তুলুন" / the catalog page */}
            {!line && (r.kind === 'missing' || r.kind === 'unknown') && (
                <button type="button" disabled={asked} onClick={onAsk} className="mt-2 inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 disabled:text-emerald-700 disabled:ring-emerald-200">
                    {asked ? L('✓ শর্ট লিস্টে আছে', '✓ On short list') : L('শর্ট লিস্টে রাখুন', 'Add to short list')}
                </button>
            )}
        </li>
    );
}

/** A small search on the line itself — a word the app could not read ("NE 10") is picked here, then remembered. */
function PickHere({ s, catalog, start, onPick }) {
    const { L } = s;
    const [q, setQ] = useState('');
    const meds = catalog.map((c) => c.m);
    const hits = q.trim() ? searchMeds(meds, q, { limit: 4 }) : [];
    return (
        <div className="mt-2 space-y-1.5">
            <label className="flex min-h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:ring-2 focus-within:ring-brand-500">
                <Search className="h-4 w-4 shrink-0 text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L(`“${start || ''}” কোন ওষুধ? নাম লিখুন`, `Which medicine is “${start || ''}”? Type the name`)} aria-label={L('কোন ওষুধ', 'Which medicine')} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
            </label>
            {hits.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {hits.map((m) => (
                        <button key={m.id} type="button" onClick={() => onPick(m.id)} className="min-h-9 rounded-full bg-white px-3 text-xs ring-1 ring-line hover:bg-slate-50">
                            {m.brand} {m.strength && <span className="text-muted">{m.strength}</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
