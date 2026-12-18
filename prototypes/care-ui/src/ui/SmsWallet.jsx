// SMS wallet UI (rules: lib/smsWallet.js) — the same three pieces for the shop and the doctor:
//   <SmsWalletCard>   "এ মাসে প্ল্যানের SMS ৬২/১৫০ · কেনা বাকি ৪১২" + 3 packs (bKash, owner's tap) + re-send what got stuck
//   <SmsLowBanner>    one line on the home page when ≤ 20% of the plan is left (or empty) → buy
//   <SmsCallList>     urgent chamber news that could not go (SMS শেষ) → call these people now, tick "ফোন করেছি"

import { Link } from 'react-router-dom';
import { MessageSquareWarning, Phone, ShoppingCart } from 'lucide-react';
import { useStore } from '../mock/store';
import { SMS_PACKS, SMS_RATE, walletOf, blockedUrgent } from '../lib/smsWallet';
import { Button, Card, confirmAsk } from './kit';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(Number(v || 0).toLocaleString('en-US')); // ১,০০০ / 1,000 — follows the language

export function SmsWalletCard({ payer, className }) {
    const st = useStore();
    const w = walletOf(st, payer);
    const { L } = st;
    const rate = (st.adm_addons || []).find((a) => a.id === 'sms')?.price || SMS_RATE;
    const stuck = (st.sales_smsLog || []).filter((r) => r.status === 'blocked' && !r.calledAt && !r.retried && new Date(r.at).toDateString() === new Date().toDateString()).length;
    const buy = async (qty) => {
        const amount = Math.round(qty * rate);
        if (await confirmAsk({ title: L(`${n(qty)}টা SMS — ${taka(amount)}`, `${n(qty)} SMS — ${taka(amount)}`), body: L('bKash দিয়ে টাকা দেবেন। কেনা SMS-এর মেয়াদ শেষ হয় না — প্ল্যানের ফ্রি SMS শেষ হলে এগুলো থেকে যাবে।', 'Pay with bKash. Bought SMS never expire — they are used after the plan\'s free SMS run out.'), confirmText: L(`${taka(amount)} bKash-এ দিন`, `Pay ${taka(amount)} by bKash`) })) st.sms_buyPack(payer, qty);
    };
    return (
        <Card className={cx('p-4', className)} data-tour="sms-wallet">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <div className="font-semibold">SMS</div>
                    <div className="text-xs text-muted">{L('প্ল্যানের ফ্রি SMS আগে খরচ হয় (মাস শেষে নতুন), তারপর কেনা SMS (মেয়াদ নেই)', 'Plan free SMS are used first (new each month), then bought SMS (no expiry)')}</div>
                </div>
                <div className={cx('text-right text-lg font-semibold tabular-nums', w.empty ? 'text-rose-700' : w.low ? 'text-amber-700' : 'text-emerald-700')}>{L(`${n(w.left)}টা বাকি`, `${n(w.left)} left`)}</div>
            </div>
            <div className="mt-3 text-sm">
                {L('এ মাসে প্ল্যানের SMS:', 'Plan SMS this month:')} <b>{n(w.planUsed)}/{n(w.included)}</b> · {L('কেনা বাকি', 'Bought left')} <b>{n(w.boughtLeft)}</b>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={w.included} aria-valuenow={w.planUsed} aria-label={L('প্ল্যানের SMS কতটা খরচ', 'Plan SMS used')}>
                <div className={cx('h-full rounded-full', w.pct >= 100 ? 'bg-rose-500' : w.pct >= 80 ? 'bg-amber-500' : 'bg-brand-600')} style={{ width: `${w.pct}%` }} />
            </div>
            {w.empty && <p className="mt-2 text-xs font-medium text-rose-700">{L('SMS শেষ — রুটিন SMS থেমে আছে। জরুরি খবর (ডাক্তার দেরি / আসবেন না) কাউন্টারে ফোনের লিস্টে আসছে।', 'SMS used up — routine SMS are paused. Urgent news (doctor late / not coming) goes to the counter call list.')}</p>}
            <div className="mt-3 text-[13px] font-medium text-slate-700">{L('SMS কিনুন', 'Buy SMS')}</div>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
                {SMS_PACKS.map((q) => (
                    <button key={q} type="button" onClick={() => buy(q)} className="press rounded-xl p-2 text-center ring-1 ring-line hover:bg-slate-50">
                        <span className="block font-semibold tabular-nums">{L(`${n(q)}টা`, n(q))}</span>
                        <span className="block text-xs text-muted">{taka(Math.round(q * rate))}</span>
                    </button>
                ))}
            </div>
            {stuck > 0 && w.left > 0 && (
                <Button variant="outline" className="mt-3 w-full" onClick={() => st.sms_retryBlocked(payer)}>
                    {L(`আজ আটকে থাকা ${n(stuck)}টা SMS আবার পাঠান`, `Resend today's ${n(stuck)} stuck SMS`)}
                </Button>
            )}
        </Card>
    );
}

/** Home page line: plan SMS almost used up / all gone → buy (link to where the card is). */
export function SmsLowBanner({ payer, to }) {
    const st = useStore();
    const w = walletOf(st, payer);
    const { L } = st;
    if (!w.low && !w.empty) return null;
    return (
        <Link to={to} className={cx('mb-3 flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm ring-1', w.empty ? 'bg-rose-50 text-rose-900 ring-rose-200' : 'bg-amber-50 text-amber-900 ring-amber-200')}>
            <MessageSquareWarning className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">{w.empty ? L('SMS শেষ — বাকির রিমাইন্ডার ইত্যাদি থেমে আছে', 'SMS used up — due reminders etc. are paused') : L(`এ মাসের SMS প্রায় শেষ — আর ${n(w.left)}টা`, `This month's SMS almost used up — ${n(w.left)} left`)}</span>
            <span className="inline-flex items-center gap-1 font-medium">
                <ShoppingCart className="h-4 w-4" /> {L('কিনুন', 'Buy')}
            </span>
        </Link>
    );
}

/** Urgent chamber news that could not go because SMS ran out — phone them now (no patient makes a wasted trip). */
export function SmsCallList({ payer, buyTo }) {
    const st = useStore();
    const rows = blockedUrgent(st, payer);
    const { L } = st;
    if (!rows.length) return null;
    return (
        <Card className="border-rose-200 bg-rose-50/60 p-4" data-tour="sms-call-list">
            <div className="font-semibold text-rose-900">{L(`SMS শেষ — এই ${n(rows.length)} জনকে ফোন করে জানান`, `SMS used up — call these ${n(rows.length)} people`)}</div>
            <p className="text-xs text-rose-900/80">{L('খবরটা SMS-এ যায়নি। ফোন করে বলুন, তারপর “ফোন করেছি” চাপুন।', 'The news did not go by SMS. Call and tell them, then tap “Called”.')}</p>
            <ul className="mt-2 space-y-2">
                {rows.map((r) => (
                    <li key={r.id} className="rounded-xl bg-white p-3 ring-1 ring-rose-100">
                        <div className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 font-medium">{r.to}</span>
                            <a href={`tel:${r.phone}`} className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-brand-700 px-3 text-sm font-medium text-white">
                                <Phone className="h-4 w-4" /> {digits(r.phone)}
                            </a>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{r.text}</p>
                        <button type="button" onClick={() => st.sms_markCalled(r.id)} className="mt-1 text-xs font-medium text-emerald-700 underline">
                            {L('ফোন করেছি', 'Called')}
                        </button>
                    </li>
                ))}
            </ul>
            {buyTo && (
                <Link to={buyTo} className="mt-2 inline-block text-sm font-medium text-brand-700 underline">
                    {L('SMS প্যাক কিনুন →', 'Buy SMS pack →')}
                </Link>
            )}
        </Card>
    );
}
