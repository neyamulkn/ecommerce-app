// <ThreadChat threadKey side row context /> — one inbox thread that is NOT a connected trade pair (those use TradeChat):
// market first contact (mk:), another pharmacy (p2p:), team (team:). Same look as TradeChat: contact bar with call /
// WhatsApp / SMS one tap, bubbles with the writer's name, cards ("কিসের মেসেজ" → link to the real page), quick replies,
// photo. `context` ({ title, to }) = the page this thread was opened from → attached as a card to the next message.
// Rules: docs/cross/messaging-inbox.md.

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, MessageCircle, Phone, Send, Smartphone, Users, X, Link2 } from 'lucide-react';
import { useStore } from '../mock/store';
import { QUICK, meName } from '../mock/slices/inbox';
import { cx, fmtDate, fmtTime, isToday } from '../lib/format';
import { shrinkImage } from '../lib/image';

export default function ThreadChat({ threadKey, side, row, context, height = 'max-h-[55vh]' }) {
    const st = useStore();
    const { ib_send, ib_markSeen, L } = st;
    const me = meName(st, side);
    const list = st.ib_msgs?.[threadKey] || [];
    const kind = threadKey.split(':')[0];
    const team = kind === 'team';
    const [text, setText] = useState('');
    const [card, setCard] = useState(context || null);
    const endRef = useRef(null);
    const fileRef = useRef(null);

    useEffect(() => {
        ib_markSeen(threadKey, me);
    }, [threadKey, list.length]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => setCard(context || null), [threadKey, context?.title]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        endRef.current?.scrollIntoView?.({ block: 'end' });
    }, [list.length]);

    const send = (t, extra = {}) => {
        ib_send(threadKey, { by: me, text: t, ...(card ? { card } : {}), ...extra });
        setText('');
        setCard(null);
    };
    const phone = row?.phone;
    const wa = phone ? `https://wa.me/88${String(phone).replace(/\D/g, '')}` : null;
    const mine = (m) => (team ? m.by === me : m.from === 'us');

    return (
        <div className="flex flex-col rounded-2xl bg-white ring-1 ring-line">
            <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
                <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate font-medium">{row?.title}</div>
                    <div className="flex items-center gap-1 text-[11px] text-muted">
                        {team ? (
                            <>
                                <Users className="h-3 w-3" /> {row?.sub} — {L('সবাই দেখেন', 'everyone sees this')}
                            </>
                        ) : (
                            <>
                                <Smartphone className="h-3 w-3" /> {L('অ্যাপে আছে — এখানে লিখলেই পাবে', 'On the app — they get what you write here')}{kind === 'mk' ? L(' · এখনো যুক্ত নন, যুক্ত হলে এই কথা একই জায়গায় থাকবে', ' · not connected yet; this chat stays here once connected') : ''}
                            </>
                        )}
                    </div>
                </div>
                {phone && (
                    <a href={`tel:${phone}`} aria-label={L('কল', 'Call')} className="grid h-11 w-11 place-items-center rounded-xl ring-1 ring-line">
                        <Phone className="h-4 w-4" />
                    </a>
                )}
                {wa && (
                    <a href={wa} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="grid h-11 w-11 place-items-center rounded-xl text-emerald-700 ring-1 ring-line">
                        <MessageCircle className="h-4 w-4" />
                    </a>
                )}
            </div>

            <div className={cx('min-h-40 flex-1 space-y-2 overflow-y-auto bg-slate-50 p-2.5', height)}>
                {!list.length && <p className="p-3 text-center text-xs text-muted">{L('এখনো কিছু নেই — নিচের যেকোনোটা চাপুন বা লিখুন।', 'Nothing yet — tap one below or type.')}</p>}
                {list.map((m, i) => {
                    const newDay = i === 0 || fmtDate(list[i - 1].at) !== fmtDate(m.at);
                    const own = mine(m);
                    return (
                        <div key={m.id}>
                            {newDay && <div className="py-1 text-center text-[11px] text-muted">{isToday(m.at) ? L('আজ', 'Today') : fmtDate(m.at)}</div>}
                            <div className={cx('flex', own ? 'justify-end' : 'justify-start')}>
                                <div className={cx('max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-sm', own ? 'rounded-br-md bg-brand-700 text-white' : 'rounded-bl-md bg-white ring-1 ring-line')}>
                                    {(!own || team) && <div className={cx('text-[11px] font-medium', own ? 'text-white/80' : 'text-brand-800')}>{m.by}</div>}
                                    {m.card && (
                                        <Link to={m.card.to} className={cx('flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium', own ? 'bg-white/15 text-white' : 'bg-brand-50 text-brand-800')}>
                                            <Link2 className="h-3.5 w-3.5 shrink-0" /> {m.card.title}
                                        </Link>
                                    )}
                                    {m.img && <img src={m.img} alt={L('ছবি', 'Photo')} className="max-h-48 rounded-lg" />}
                                    {m.text && <div className="whitespace-pre-line">{m.text}</div>}
                                    <div className={cx('text-right text-[10px]', own ? 'text-white/70' : 'text-muted')}>
                                        {fmtTime(m.at)}
                                        {own && !team && m.seenAt ? L(' · দেখেছে ✓', ' · seen ✓') : ''}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
                <div ref={endRef} />
            </div>

            <div className="space-y-2 border-t border-line p-2">
                <div className="flex flex-wrap gap-1.5">
                    {(QUICK[kind] || []).map((q) => (
                        <button key={q} type="button" onClick={() => send(q)} className="min-h-9 rounded-full bg-white px-3 text-xs ring-1 ring-line hover:bg-slate-50">
                            {q}
                        </button>
                    ))}
                </div>
                {card && (
                    <div className="flex items-center gap-2 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs text-brand-800">
                        <Link2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{L('কিসের কথা', 'About')}: {card.title} — {L('পরের মেসেজের সাথে যাবে', 'goes with the next message')}</span>
                        <button type="button" aria-label={L('বাদ দিন', 'Remove')} onClick={() => setCard(null)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white">
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}
                <form
                    className="flex items-center gap-1 rounded-xl border border-line bg-white p-1"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (text.trim()) send(text);
                    }}
                >
                    <button type="button" onClick={() => fileRef.current?.click()} aria-label={L('ছবি পাঠান', 'Send photo')} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
                        <Camera className="h-5 w-5" />
                    </button>
                    <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) send('', { img: await shrinkImage(f) }); }} />
                    <input className="no-ring h-10 min-w-0 flex-1 bg-transparent px-1 text-[15px] outline-none" value={text} onChange={(e) => setText(e.target.value)} placeholder={L('মেসেজ লিখুন…', 'Type a message…')} aria-label={L('মেসেজ', 'Message')} />
                    <button type="submit" disabled={!text.trim()} aria-label={L('পাঠান', 'Send')} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-600 text-white disabled:opacity-40">
                        <Send className="h-5 w-5" />
                    </button>
                </form>
            </div>
        </div>
    );
}
