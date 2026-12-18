// <TradeChat supplierId outletId side /> — "কথা" between a pharmacy and a supplier (same component on both portals).
//   · text, photo (order list, damaged box…), voice (kept as Bangla text so a busy owner can read it)
//   · quick replies, "দেখেছে ✓", call / WhatsApp / SMS always one tap away
//   · order / delivery / payment cards come from the books themselves (pairEvents) — proof, never a copy
//   · supplier side: a photo or voice list → "অর্ডার বানান" (AI draft → MR checks → the shop confirms)
//   · shop not on the app: the supplier's message also goes as SMS with a reply link
import { useEffect, useRef, useState } from 'react';
import { Send, Camera, Mic, Phone, MessageCircle, Smartphone, ClipboardPen, Package, Truck, Wallet, CheckCircle2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../mock/store';
import { pairKey, onAppPair, pairEvents, draftFromThread } from '../mock/slices/tradeChat';
import { etaText } from '../mock/slices/supplierOps';
import { cx, fmtTime, fmtDate, isToday, digits } from '../lib/format';
import { shrinkImage } from '../lib/image';
import { useTakeOrder } from '../portals/supplier/NewOrder';
import { meter } from '../lib/usage';
import { canRun, useAllowance } from './FreeAllowance';

const QUICK = {
    pharmacy: ['কখন আসবে?', 'মাল পেয়েছি', 'রেট কত?', 'কাল সকালে পাঠান', 'MR-কে পাঠান'],
    supplier: ['আজ বিকেলে পৌঁছাবে', 'স্টকে নেই, কাল আসবে', 'অর্ডার নিয়েছি', 'বাকির টাকাটা দিয়েন', 'নতুন অফার আছে'],
};
// Demo voice (no recording in the prototype): what each side typically says.
const VOICE_SAMPLE = {
    pharmacy: 'ভাই, Seclo 20 ৩ বক্স আর Napa 500 ৫ বক্স আজকেই লাগবে।',
    supplier: 'আপা, আপনার মাল গাড়িতে উঠেছে, এক ঘণ্টার মধ্যে পৌঁছাবে।',
};
// quick replies are sent (saved) in Bangla; English is only the chip label
const QUICK_EN = {
    'কখন আসবে?': 'When will it come?',
    'মাল পেয়েছি': 'Goods received',
    'রেট কত?': 'What is the rate?',
    'কাল সকালে পাঠান': 'Send tomorrow morning',
    'MR-কে পাঠান': 'Send the MR',
    'আজ বিকেলে পৌঁছাবে': 'Arrives this afternoon',
    'স্টকে নেই, কাল আসবে': 'Out of stock, comes tomorrow',
    'অর্ডার নিয়েছি': 'Order taken',
    'বাকির টাকাটা দিয়েন': 'Please pay the due',
    'নতুন অফার আছে': 'New offer available',
};
const EV_ICON = { order: Package, truck: Truck, money: Wallet, check: CheckCircle2 };

/**
 * Field book (MR whose employer is not on the app) reuses this exact chat: `meName` / `other` override the names,
 * `catalog` feeds the AI draft and `onMakeOrder(draft)` opens its own memo form instead of the company's.
 */
export default function TradeChat({ supplierId, outletId, side, height = 'max-h-96', className, meName, other: otherOverride, catalog, onMakeOrder }) {
    const st = useStore();
    const { L } = st;
    const key = pairKey(supplierId, outletId);
    const thread = st.tc_threads?.[key] || [];
    const supplier = st.suppliers.find((x) => x.id === Number(supplierId));
    const outlet = (st.supplierOutletBook || []).find((o) => o.id === (outletId || 'o1'));
    const onApp = onAppPair(supplierId, key.split(':')[1], outlet); // pharmacy side passes no outlet → resolved by pairKey
    const other = otherOverride || (side === 'pharmacy' ? { name: supplier?.name, phone: supplier?.phone } : { name: outlet?.name, phone: outlet?.phone });
    const me = meName || (side === 'pharmacy' ? st.session?.userName || 'Hasan Ali' : 'Rahman Medicine');
    const events = pairEvents(st, supplierId, outletId || (side === 'pharmacy' ? undefined : 'o1'), side);
    const items = [...thread.map((m) => ({ ...m, t: 'msg' })), ...events.map((e) => ({ ...e, t: 'ev' }))].sort((a, b) => (a.at || '').localeCompare(b.at || ''));

    const [text, setText] = useState('');
    const [rec, setRec] = useState(false);
    // supplier side: the order page (অর্ডার নিন) with the draft lines; once sent, these messages are marked with the order
    const takeOrder = useTakeOrder();
    const takeDraft = (d) => takeOrder({ shop: outletId || 'o1', lines: d.lines, note: d.note, after: { kind: 'chat', key, msgIds: d.msgIds || [] } });
    const fileRef = useRef(null);
    const endRef = useRef(null);
    useEffect(() => {
        endRef.current?.scrollIntoView({ block: 'nearest' });
    }, [items.length]);
    useEffect(() => {
        st.tc_markSeen(key, side);
    }, [key, side, thread.length]); // eslint-disable-line react-hooks/exhaustive-deps

    const send = (t = text) => {
        if (!t.trim()) return;
        st.tc_send(key, { from: side, by: me, text: t.trim() });
        setText('');
    };
    const onPhoto = async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const img = await shrinkImage(f);
        if (img) st.tc_send(key, { from: side, by: me, img, text: text.trim() });
        setText('');
    };
    const voice = () => {
        setRec(true);
        setTimeout(() => {
            setRec(false);
            st.tc_send(key, { from: side, by: me, secs: 7, transcript: VOICE_SAMPLE[side] });
        }, 1300);
    };
    // One running AI draft for the whole conversation since the last order (later messages win, "বাদ" removes).
    // Supplier side only; nothing is sent until the MR opens it, checks, and sends.
    const aiDraft = side === 'supplier' ? draftFromThread(thread, catalog || st.sup_catalog || [], st.tc_cut?.[key]) : { lines: [], from: [] };
    const missing = aiDraft.lines.filter((l) => l.qtyMissing);
    const nameOf = (id) => st.medicineById(id)?.brand || '';
    // one AI read of the chat (lib/usage.js) — the field book's own account, else the company's; a small free plan gets a
    // few a day (lib/allowance.js), then it waits until tomorrow
    const aiAcc = onMakeOrder ? 'field:fw1' : 'sup:rahman';
    const tcAllow = useAllowance(aiAcc, 'ai:trade_chat');
    const openDraft = () =>
        !canRun(tcAllow)
            ? st.notify(L(`${tcAllow.titleBn} ${tcAllow.nBn}টা ফ্রি AI অর্ডার শেষ — ${tcAllow.resetBn} আবার পাবেন। ততক্ষণ হাতে অর্ডার লিখুন।`, `${tcAllow.titleEn || "Today's"} ${tcAllow.n} free AI orders are over — more ${tcAllow.resetEn || 'tomorrow'}. Until then write the order by hand.`), 'info')
            : meter(aiAcc, 'ai:trade_chat') ||
        (onMakeOrder ? (d) => onMakeOrder({ ...d, link: (id) => st.tc_linkOrder(key, d.msgIds, id) }) : takeDraft)({
            msgIds: aiDraft.from,
            lines: aiDraft.lines.map(({ qtyMissing, ...l }) => l),
            note: `AI কথোপকথন থেকে ${digits(aiDraft.from.length)}টা মেসেজ পড়ে ${digits(aiDraft.lines.length)}টা ওষুধ বসিয়েছে${missing.length ? ` — ${missing.map((l) => nameOf(l.medicineId)).join(', ')}-এর পরিমাণ বলেনি (১ ধরা হয়েছে)` : ''}। মিলিয়ে নিন, তারপর পাঠান।`,
        });
    const wa = other.phone ? `https://wa.me/88${other.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`${me}: `)}` : null;

    return (
        <div className={cx('flex flex-col rounded-2xl bg-white ring-1 ring-line', className)}>
            {/* contact bar: in-app first, call / WhatsApp / SMS always one tap away */}
            <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
                <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate font-medium">{other.name}</div>
                    <div className="flex items-center gap-1 text-[11px] text-muted">{onApp ? <><Smartphone className="h-3 w-3" /> {L('অ্যাপে আছে — এখানে লিখলেই পাবে', 'On the app — they get what you write here')}</> : L('অ্যাপে নেই — মেসেজ SMS-এ লিংক হয়ে যাবে', 'Not on the app — messages go as an SMS link')}</div>
                    {Number(supplierId) === 1 && st.sup_cutoff && <div className="text-[11px] font-medium text-emerald-700">{L('এখন অর্ডার দিলে', 'Order now')}: {etaText(st.sup_cutoff)}</div>}
                </div>
                {other.phone && <a href={`tel:${other.phone}`} aria-label={L('কল', 'Call')} className="grid h-11 w-11 place-items-center rounded-xl ring-1 ring-line"><Phone className="h-4 w-4" /></a>}
                {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="grid h-11 w-11 place-items-center rounded-xl text-emerald-700 ring-1 ring-line"><MessageCircle className="h-4 w-4" /></a>}
                {other.phone && <a href={`sms:${other.phone}`} className="flex h-11 items-center rounded-xl px-3 text-xs ring-1 ring-line">SMS</a>}
            </div>

            <div className={cx('min-h-40 flex-1 space-y-2 overflow-y-auto bg-slate-50 p-2.5', height)}>
                {!items.length && <p className="p-3 text-center text-xs text-muted">{L('এখনো কিছু নেই। লিস্টের ছবি, ভয়েস বা লেখা পাঠান — অর্ডার আর টাকার খবরও এখানে নিজে থেকে আসবে।', 'Nothing yet. Send a list photo, voice or text — order and payment news also comes here by itself.')}</p>}
                {items.map((m, i) => {
                    const day = fmtDate(m.at);
                    const newDay = i === 0 || fmtDate(items[i - 1].at) !== day;
                    const head = newDay && <div className="py-1 text-center text-[11px] text-muted">{isToday(m.at) ? L('আজ', 'Today') : day}</div>;
                    if (m.t === 'ev') {
                        const Icon = EV_ICON[m.kind] || Package;
                        return (
                            <div key={m.id}>
                                {head}
                                <Link to={m.to} className="mx-auto flex max-w-[92%] items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs text-slate-700 ring-1 ring-line">
                                    <Icon className="h-4 w-4 shrink-0 text-brand-700" /> <span className="min-w-0 flex-1">{m.text}</span> <span className="shrink-0 text-muted">{fmtTime(m.at)}</span>
                                </Link>
                            </div>
                        );
                    }
                    const mine = m.from === side;
                    // Messages the current AI draft was read from get a small marker (no button on every message).
                    const listy = side === 'supplier' && !mine && aiDraft.from.includes(m.id);
                    return (
                        <div key={m.id}>
                            {head}
                            <div className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                                <div className={cx('max-w-[86%] rounded-2xl px-3 py-2 text-sm', mine ? 'bg-brand-700 text-white' : 'bg-white ring-1 ring-line')}>
                                    {!mine && <div className="text-[10px] opacity-70">{m.by}</div>}
                                    {/* "কিসের কথা" card (e.g. carried over from the first-contact thread) → the real page */}
                                    {m.card && (
                                        <Link to={m.card.to} className={cx('mb-1 block rounded-lg px-2 py-1.5 text-xs font-medium', mine ? 'bg-white/15 text-white' : 'bg-brand-50 text-brand-800')}>
                                            🔗 {m.card.title}
                                        </Link>
                                    )}
                                    {m.img && <img src={m.img} alt={L('পাঠানো ছবি', 'Sent photo')} className="mb-1 max-h-56 rounded-lg" />}
                                    {m.kind === 'voice' && (
                                        <div className={cx('mb-1 flex items-center gap-1.5 text-xs', mine ? 'text-white/80' : 'text-muted')}>
                                            <Mic className="h-3.5 w-3.5" /> {L(`ভয়েস · ${digits(m.secs || 0)} সেকেন্ড — লেখায়:`, `Voice · ${m.secs || 0} sec — as text:`)}
                                        </div>
                                    )}
                                    {m.transcript && <div className="italic">“{m.transcript}”</div>}
                                    {m.text && <div>{m.text}</div>}
                                    {m.orderId && <div className={cx('mt-1 text-[11px]', mine ? 'text-white/80' : 'text-emerald-700')}>✓ {L(`অর্ডার ${m.orderId} বানানো হয়েছে`, `Order ${m.orderId} made`)}</div>}
                                    {listy && !m.orderId && <div className="mt-1 flex items-center gap-1 text-[11px] text-violet-700"><Sparkles className="h-3 w-3" /> {L('খসড়ায় নেওয়া হয়েছে', 'Taken into draft')}</div>}
                                    <div className={cx('mt-0.5 text-right text-[10px]', mine ? 'text-white/70' : 'text-muted')}>
                                        {fmtTime(m.at)}
                                        {mine && (m.via === 'sms' ? L(' · SMS-এ গেছে', ' · Sent by SMS') : m.seenAt ? L(' · দেখেছে ✓', ' · Seen ✓') : L(' · পাঠানো', ' · Sent'))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
                <div ref={endRef} />
            </div>

            {aiDraft.lines.length > 0 && (
                <div className="border-t border-violet-200 bg-violet-50 p-2.5 text-sm text-violet-950">
                    <div className="flex items-center gap-1.5 font-medium"><Sparkles className="h-4 w-4" /> {L(`AI অর্ডারের খসড়া · ${digits(aiDraft.lines.length)}টা ওষুধ`, `AI order draft · ${aiDraft.lines.length} medicines`)}</div>
                    <div className="mt-0.5 text-xs">
                        {aiDraft.lines.map((l) => `${nameOf(l.medicineId)} ${l.qtyMissing ? '?' : digits(l.qty)}`).join(' · ')}
                    </div>
                    {missing.length > 0 && (
                        <button type="button" onClick={() => send(`${missing.map((l) => nameOf(l.medicineId)).join(', ')} — কয় বক্স লাগবে?`)} className="mt-1.5 min-h-9 rounded-full bg-white px-3 text-xs ring-1 ring-violet-200">
                            {L('পরিমাণ জিজ্ঞেস করুন', 'Ask the quantity')}
                        </button>
                    )}
                    <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                        <button type="button" onClick={openDraft} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-violet-700 text-sm font-medium text-white"><ClipboardPen className="h-4 w-4" /> {L('দেখে অর্ডার বানান', 'Check and make order')}</button>
                        <button type="button" onClick={() => st.tc_clearDraft(key)} className="h-11 rounded-xl px-3 text-xs text-violet-800 ring-1 ring-violet-200">{L('এটা অর্ডার না', 'Not an order')}</button>
                    </div>
                </div>
            )}
            <div className="space-y-2 border-t border-line p-2">
                <div className="no-scrollbar -mx-2 flex gap-1.5 overflow-x-auto px-2">
                    {QUICK[side].map((q) => (
                        <button key={q} type="button" onClick={() => send(q)} className="min-h-9 shrink-0 rounded-full bg-white px-3 text-xs ring-1 ring-line">{L(q, QUICK_EN[q])}</button>
                    ))}
                </div>
                <div className="flex items-end gap-2">
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
                    <button type="button" onClick={() => fileRef.current?.click()} aria-label={L('ছবি পাঠান (লিস্ট, ভাঙা মাল…)', 'Send photo (list, damaged goods…)')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700"><Camera className="h-5 w-5" /></button>
                    <button type="button" onClick={voice} aria-label={L('ভয়েস পাঠান', 'Send voice')} className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', rec ? 'animate-pulse bg-rose-600 text-white' : 'bg-slate-100 text-slate-700')}><Mic className="h-5 w-5" /></button>
                    <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder={rec ? L('শুনছি…', 'Listening…') : L('লিখুন বা লিস্টের ছবি দিন', 'Write or send a list photo')} aria-label={L('মেসেজ', 'Message')} className="max-h-24 min-h-11 flex-1 resize-none rounded-xl bg-slate-100 px-3 py-2.5 text-[15px] outline-none focus:bg-white focus:ring-2 focus:ring-brand-200" />
                    <button type="button" onClick={() => send()} disabled={!text.trim()} aria-label={L('পাঠান', 'Send')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white disabled:opacity-40"><Send className="h-5 w-5" /></button>
                </div>
                {side === 'supplier' && (
                    <button type="button" onClick={() => (onMakeOrder ? onMakeOrder({ lines: [], msgIds: [], link: () => {} }) : takeDraft({ lines: [], msgIds: [] }))} className="flex min-h-11 items-center gap-1.5 text-xs font-medium text-brand-700">
                        <ClipboardPen className="h-4 w-4" /> {L('এই দোকানের অর্ডার নিন', 'Take this shop\'s order')}
                    </button>
                )}
            </div>

        </div>
    );
}
