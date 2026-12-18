// care.app/q/:chamberId(?s=7) — the chamber's live serial page, opened from the doctor's public page (or a link the
// desk shares). No login, no app, no SMS: is the doctor in, which serial is inside now, and every waiting serial's time
// window — the patient finds their own number in the list. Updates by itself.
// Shows no names or phone numbers of other patients (privacy) — only numbers.

import { useParams, useSearchParams } from 'react-router-dom';
import { Stethoscope, Clock, CheckCircle2, AlertTriangle, XCircle, MapPin } from 'lucide-react';
import { useStore } from '../mock/store';
import { chamberDayOf, queueOf, isWaiting, etaWindow, paceOf } from '../mock/slices/chamberDay';
import { bnWindow } from '../ui/DayPage';
import { chamberPlan } from '../lib/booking';
import { cx, digits, fmtTime } from '../lib/format';

export default function LiveQueue() {
    const { chamberId } = useParams();
    const [sp] = useSearchParams();
    const st = useStore();
    const mySerial = Number(sp.get('s')) || null;
    const d = (st.doctors || []).find((x) => (x.chambers || []).some((c) => c.id === chamberId));
    const ch = d?.chambers.find((c) => c.id === chamberId);
    if (!d || !ch)
        return (
            <Shell>
                <p className="text-center text-sm text-muted">লিংকটা ঠিক নেই — ডাক্তারের পাতা থেকে আবার খুলুন।</p>
            </Shell>
        );
    const day = chamberDayOf(st, chamberId);
    const q = queueOf(st, d.id, chamberId);
    const inside = q.find((a) => a.status === 'in');
    const me = mySerial ? q.find((a) => a.serial === mySerial) : null;
    const before = me ? q.filter((a) => isWaiting(a) && q.indexOf(a) < q.indexOf(me)).length : null;
    const win = me && isWaiting(me) ? etaWindow(st, d, ch, q, me) : null;
    const pace = paceOf(st, d, ch);
    const plan = chamberPlan(d, ch);
    const ranges = plan.weekly[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()]] || [];
    const status = {
        expected: { icon: Clock, tone: 'bg-slate-100 text-slate-800', text: `ডাক্তার এখনো আসেননি${ranges[0] ? ` — বসবেন ${fmtTime(ranges[0].split('-')[0], 'bn')} থেকে` : ''}` },
        arrived: { icon: CheckCircle2, tone: 'bg-emerald-100 text-emerald-900', text: 'ডাক্তার এসেছেন — রোগী দেখছেন' },
        late: { icon: AlertTriangle, tone: 'bg-amber-100 text-amber-900', text: `ডাক্তার ~${digits(day.lateMin, 'bn')} মিনিট দেরিতে আসবেন` },
        off: { icon: XCircle, tone: 'bg-rose-100 text-rose-900', text: 'আজ ডাক্তার বসবেন না — ফার্মেসি থেকে নতুন সময় নিন বা পুরো টাকা ফেরত পাবেন' },
    }[day.status];
    return (
        <Shell>
            <div className="text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-sky-50 text-sky-700">
                    <Stethoscope className="h-6 w-6" />
                </div>
                <div className="mt-2 text-lg font-semibold">{d.name}</div>
                <div className="flex items-center justify-center gap-1 text-xs text-muted">
                    <MapPin className="h-3.5 w-3.5" /> {ch.name}
                </div>
            </div>
            <div className={cx('mt-4 flex items-start gap-2 rounded-2xl p-3 text-sm font-medium', status.tone)}>
                <status.icon className="mt-0.5 h-5 w-5 shrink-0" /> {status.text}
            </div>
            {day.status !== 'off' && (
                <>
                    <div className="mt-4 rounded-3xl bg-blue-50 p-5 text-center">
                        <div className="text-sm text-blue-900">এখন চলছে সিরিয়াল</div>
                        <div className="text-6xl font-bold tabular-nums text-blue-800">{inside ? digits(inside.serial, 'bn') : '—'}</div>
                        <div className="mt-1 text-xs text-blue-900">লাইনে আছেন {digits(q.filter(isWaiting).length, 'bn')} জন</div>
                        {pace.from !== 'slot' && <div className="mt-0.5 text-[11px] text-blue-900/80">ডাক্তার {pace.from === 'today' ? 'আজ' : 'সাধারণত'} গড়ে ~{digits(pace.min, 'bn')} মিনিটে একজন দেখেন</div>}
                    </div>
                    {me && (
                        <div className="mt-3 rounded-3xl bg-white p-4 text-center ring-2 ring-brand-500">
                            <div className="text-sm text-muted">আপনার সিরিয়াল</div>
                            <div className="text-4xl font-bold tabular-nums text-brand-800">{digits(me.serial, 'bn')}</div>
                            {/* booked together (mother + child) */}
                            {me.groupId && q.some((x) => x.groupId === me.groupId && x.id !== me.id) && (
                                <div className="text-xs text-muted">একসাথে: {q.filter((x) => x.groupId === me.groupId).map((x) => digits(x.serial, 'bn')).join(' ও ')}</div>
                            )}
                            <div className="mt-1 text-base font-semibold">
                                {me.status === 'in' ? 'এখন আপনার পালা — ভেতরে যান' : me.status === 'done' ? 'আপনার দেখা শেষ' : me.status === 'missed' ? 'ডাকার সময় ছিলেন না — এলে কাউন্টারে বলুন, ২ জনের পরে দেখাবেন' : before === 0 ? 'আপনি পরের জন — চলে আসুন' : `আপনার আগে ${digits(before, 'bn')} জন`}
                            </div>
                            {/* a window, not a minute: "আনুমানিক রাত ৮:২০–৮:৪০", from the doctor's real pace today */}
                            {win && isWaiting(me) && before > 0 && (
                                <div className="mt-1 text-sm text-slate-700">
                                    আনুমানিক <b>{bnWindow(win.from, win.to)}</b>
                                </div>
                            )}
                            {/* came back late = already at the chamber — no "রওনা দিন" */}
                            {isWaiting(me) && before > 0 && !me.requeueAt && <div className="mt-1 text-xs text-muted">{before <= 2 ? 'এখন রওনা দিন।' : 'আপনার আগে ২ জন থাকলে রওনা দিলেই হবে — পাতাটা খোলা রাখুন।'}</div>}
                        </div>
                    )}
                    <AllSerials st={st} d={d} ch={ch} q={q} mine={me?.serial} />
                </>
            )}
            <p className="mt-6 text-center text-[11px] text-muted">এই পেজ নিজে থেকে বদলায় — রিফ্রেশ লাগে না। অন্য রোগীর নাম বা ফোন দেখানো হয় না।</p>
        </Shell>
    );
}

/**
 * Every waiting serial with its time window — the patient just finds their number (no search, no phone, no SMS).
 * Numbers only, so it is safe to show. Tapping a row pins it as "আপনার সিরিয়াল" (?s=N) at the top.
 */
function AllSerials({ st, d, ch, q, mine }) {
    const [, setSp] = useSearchParams();
    const waiting = q.filter(isWaiting);
    if (!waiting.length) return null;
    return (
        <div className="mt-3 rounded-3xl bg-white p-4 ring-1 ring-line">
            <div className="text-sm font-medium">কোন সিরিয়াল কখন — আনুমানিক</div>
            <p className="text-[11px] text-muted">নিজের নম্বর খুঁজে চাপুন — ওপরে আলাদা দেখাবে</p>
            <ul className="mt-2 divide-y divide-line">
                {waiting.map((a, i) => {
                    const w = etaWindow(st, d, ch, q, a); // "আগে N জন" = waiting before (same count as the card above)
                    return (
                        <li key={a.id}>
                            <button type="button" onClick={() => setSp({ s: String(a.serial) })} className={cx('flex w-full items-center gap-3 py-2 text-left', a.serial === mine && 'font-semibold text-brand-800')}>
                                <span className="w-10 text-center text-xl font-bold tabular-nums">{digits(a.serial, 'bn')}</span>
                                <span className="flex-1 text-sm">{bnWindow(w.from, w.to)}</span>
                                <span className="text-xs text-muted">{i ? `আগে ${digits(i, 'bn')} জন` : 'পরের জন'}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

const Shell = ({ children }) => (
    <div className="min-h-screen bg-canvas px-4 py-8">
        <div className="mx-auto max-w-sm">{children}</div>
    </div>
);
