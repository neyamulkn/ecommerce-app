// Verified reviews for facilities — shared by the facility portal, Find and the patient app.
//   ReviewSummary — "★ ৪.৭ · ৬টি যাচাইকৃত" or "নতুন" (until MIN_REVIEWS), plus aspect bars
//   ReviewList    — reviews with the facility's official reply (reply form only when `canReply`)
//   ReviewButton  — "রিভিউ দিন" → one-tap stars + 4 yes/no questions + optional text (Modal)
import { useState } from 'react';
import { Star, BadgeCheck, MessageSquareReply } from 'lucide-react';
import { useStore } from '../mock/store';
import { Button, FormPopover, Modal } from './kit';
import { cx, digits, fmtDate } from '../lib/format';
import { aspectsFor, facilityById, reviewStats, MIN_REVIEWS } from '../lib/facilities';

// English for the review questions (lib keeps the Bangla text; a lib `en` wins when added)
const ASPECT_EN = {
    'পরিষ্কার ছিল?': 'Was it clean?',
    'অপেক্ষা কম ছিল?': 'Short wait?',
    'ব্যবহার ভালো?': 'Good behaviour?',
    'রিপোর্ট সময়মতো?': 'Report on time?',
    'সময়মতো এসেছে?': 'Came on time?',
    'যে ভাড়া বলেছিল, তাই নিয়েছে?': 'Charged the fare it said?',
    'গাড়ি পরিষ্কার?': 'Vehicle clean?',
};

export function ReviewSummary({ facilityId, compact }) {
    const st = useStore();
    const fac = facilityById(st, facilityId);
    const r = reviewStats(st, facilityId);
    const { L } = st;
    if (compact) {
        return r.show ? (
            <span className="inline-flex items-center gap-1 text-xs"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> <b>{digits(r.avg)}</b> <span className="text-muted">({digits(r.count)})</span></span>
        ) : (
            <span className="text-xs text-muted">{L('নতুন', 'New')}{r.count ? ` · ${L(`${digits(r.count)}টি রিভিউ`, `${r.count} reviews`)}` : ''}</span>
        );
    }
    return (
        <div>
            {r.show ? (
                <div className="flex items-end gap-2">
                    <span className="text-3xl font-bold tabular-nums">{digits(r.avg)}</span>
                    <span className="mb-1 flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cx('h-4 w-4', n <= Math.round(r.avg) ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />)}</span>
                    <span className="mb-1 text-xs text-muted">{L(`${digits(r.count)}টি যাচাইকৃত রিভিউ`, `${r.count} verified reviews`)}</span>
                </div>
            ) : (
                <p className="text-sm text-muted">{L(`নতুন — ${digits(MIN_REVIEWS)}টি যাচাইকৃত রিভিউ হলে গড় দেখাবে${r.count ? ` (এখন ${digits(r.count)}টি)` : ''}।`, `New — the average shows after ${MIN_REVIEWS} verified reviews${r.count ? ` (now ${r.count})` : ''}.`)}</p>
            )}
            {r.show && (
                <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                    {aspectsFor(fac).map((a) => {
                        const x = r.aspects[a.k];
                        const pct = x?.total ? Math.round((x.yes / x.total) * 100) : 0;
                        return (
                            <div key={a.k} className="text-xs">
                                <div className="flex justify-between"><span>{L(a.q, a.en || ASPECT_EN[a.q]).replace('?', '')}</span><span className="tabular-nums">{digits(pct)}%</span></div>
                                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function ReplyButton({ review }) {
    const st = useStore();
    const [t, setT] = useState('');
    const { L } = st;
    return (
        <FormPopover
            title={L('অফিসিয়াল জবাব', 'Official reply')}
            width={320}
            saveText={L('প্রকাশ করুন', 'Publish')}
            saveDisabled={t.trim().length < 3}
            onOpenChange={(o) => o && setT(review.reply?.text || '')}
            onSave={() => st.fc_reply(review.id, t)}
            trigger={({ ref, props }) => (
                <button ref={ref} {...props} type="button" className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                    <MessageSquareReply className="h-4 w-4" /> {review.reply ? L('জবাব বদলান', 'Change reply') : L('জবাব দিন', 'Reply')}
                </button>
            )}
        >
            <textarea autoFocus value={t} onChange={(e) => setT(e.target.value)} className="min-h-28 w-full rounded-xl border border-line p-3 text-sm" placeholder={L('ধন্যবাদ দিন বা সমস্যা কীভাবে ঠিক করছেন লিখুন', 'Say thanks or how you are fixing the problem')} />
            <p className="mt-1 text-[11px] text-muted">{L('রিভিউ মুছতে বা বদলাতে বলা যাবে না, কিছু দেওয়ার প্রস্তাবও নয়।', 'You cannot ask to delete or change a review, nor offer anything for it.')}</p>
        </FormPopover>
    );
}

export function ReviewList({ facilityId, canReply, limit }) {
    const st = useStore();
    const fac = facilityById(st, facilityId);
    const rows = reviewStats(st, facilityId).rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit || 99);
    const { L } = st;
    if (!rows.length) return <p className="text-sm text-muted">{L('এখনো রিভিউ নেই। সেবা নেওয়ার পর রোগীরা রিভিউ দিতে পারেন।', 'No reviews yet. Patients can review after using the service.')}</p>;
    return (
        <ul className="divide-y divide-line">
            {rows.map((r) => (
                <li key={r.id} className="py-3">
                    <div className="flex items-center gap-2">
                        <span className="flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cx('h-3.5 w-3.5', n <= r.stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />)}</span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-700"><BadgeCheck className="h-3 w-3" /> {L('সেবা নিয়েছেন', 'Used the service')}</span>
                        <span className="ml-auto text-[11px] text-muted">{fmtDate(r.at)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                        {aspectsFor(fac).map((a) => r.answers?.[a.k] != null && (
                            <span key={a.k} className={cx('rounded-full px-2 py-0.5 text-[11px]', r.answers[a.k] ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700')}>{r.answers[a.k] ? '✓' : '✗'} {L(a.q, a.en || ASPECT_EN[a.q]).replace('?', '')}</span>
                        ))}
                    </div>
                    {r.text && <p className="mt-1.5 text-sm text-slate-700">{r.text}</p>}
                    {r.reply && (
                        <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-sm">
                            <div className="text-[11px] font-semibold text-brand-800">{L('অফিসিয়াল জবাব', 'Official reply')} · {L(fac?.nameBn || fac?.name, fac?.name)}</div>
                            <p className="mt-0.5 text-slate-700">{r.reply.text}</p>
                        </div>
                    )}
                    {canReply && <ReplyButton review={r} />}
                </li>
            ))}
        </ul>
    );
}

/** "রিভিউ দিন" for one finished booking / logged call. */
export function ReviewButton({ facilityId, bookingId, patientId, label }) {
    const st = useStore();
    const { L } = st;
    label = label || L('রিভিউ দিন', 'Write a review');
    const fac = facilityById(st, facilityId);
    const [open, setOpen] = useState(false);
    const [stars, setStars] = useState(0);
    const [ans, setAns] = useState({});
    const [text, setText] = useState('');
    const done = (st.fc_reviews || []).some((r) => r.bookingId === bookingId);
    if (done) return <span className="inline-flex h-11 items-center text-sm text-emerald-700">✓ {L('রিভিউ দিয়েছেন', 'Reviewed')}</span>;
    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)}><Star className="h-4 w-4" /> {label}</Button>
            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title={`${L('রিভিউ', 'Review')} — ${L(fac?.nameBn || fac?.name, fac?.name) || ''}`}
                footer={<Button className="w-full" size="lg" disabled={!stars} onClick={() => { st.fc_review({ facilityId, bookingId, patientId, stars, answers: ans, text }); setOpen(false); }}>{L('রিভিউ দিন', 'Write a review')}</Button>}
            >
                <div className="space-y-4">
                    <div className="flex justify-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                            <button key={n} type="button" onClick={() => setStars(n)} aria-label={L(`${n} তারকা`, `${n} stars`)} className="grid h-12 w-12 place-items-center">
                                <Star className={cx('h-9 w-9', n <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
                            </button>
                        ))}
                    </div>
                    {aspectsFor(fac).map((a) => (
                        <div key={a.k} className="flex items-center gap-2">
                            <span className="flex-1 text-sm">{L(a.q, a.en || ASPECT_EN[a.q])}</span>
                            {[true, false].map((v) => (
                                <button key={String(v)} type="button" onClick={() => setAns((x) => ({ ...x, [a.k]: v }))} aria-pressed={ans[a.k] === v} className={cx('h-10 min-w-14 rounded-xl px-3 text-sm ring-1', ans[a.k] === v ? (v ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-rose-600 text-white ring-rose-600') : 'bg-white ring-line')}>{v ? L('হ্যাঁ', 'Yes') : L('না', 'No')}</button>
                            ))}
                        </div>
                    ))}
                    <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={L('কিছু লিখতে চাইলে (ঐচ্ছিক)', 'Anything to add (optional)')} className="min-h-20 w-full rounded-xl border border-line p-3 text-sm" />
                    <p className="text-[11px] text-muted">{L('শুধু সেবা নেওয়ার পর রিভিউ দেওয়া যায় — তাই সবাই ভরসা করতে পারেন।', 'Only people who used the service can review — so everyone can trust them.')}</p>
                </div>
            </Modal>
        </>
    );
}
