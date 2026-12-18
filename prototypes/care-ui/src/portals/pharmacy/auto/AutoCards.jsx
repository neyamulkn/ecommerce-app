// Home-page automation cards: "আজকের অর্ডার" (auto reorder, one tap per supplier) and "নজরে রাখুন" (leak watch).
// useDailyJobs() runs the once-a-day jobs while the app is open (real build: Laravel scheduler, see jobs-scheduler.md).

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck, Send, ChevronDown, ChevronUp, X, ShieldAlert, Eye, Sparkles } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { SMS_TEMPLATES, fillTemplate } from '../../../mock/slices/pharmacySales';
import { Badge, Button, Card, SectionTitle, LinkButton } from '../../../ui/kit';
import { taka, fmtNum, fmtQty, digits, cx, lx } from '../../../lib/format';
import { autoReorderLevels, todayOrder } from './reorder';
import { leakAlerts } from './leakWatch';
import { menuFeatures } from '../../../lib/shopSize';
import LeakProof from './LeakProof';
import { lossSummary, lossRange } from '../expiryLoss';
import { seasonOutlook, monthBn } from './demandPlan';
import { festivalOutlook } from './festivals';

const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}; // local day (Bangladesh), not UTC

/** Due reminder text with a pay link (bKash / Nagad). */
/** The ONE due reminder text (auto weekly SMS, Customers bulk SMS, Finance → বাকি) — the shop's due template (pharmacySales SMS_TEMPLATES.due). */
export const dueSmsText = (c, shop = 'Shifa Pharmacy', payLink = true) =>
    fillTemplate(SMS_TEMPLATES.due, { name: c.name, shop, due: taka(c.due), bkash: payLink ? ` বিকাশ/নগদে দিন: nkpx.link/p/${c.id}।` : '' });

/** Customers whose reminder goes today under the shop's rule. */
export function dueReminderList(st) {
    const a = st.aw_dueAuto || {};
    if (!a.on) return [];
    const weekly = a.rule === 'weekly' && new Date().getDay() === Number(a.weekday);
    return (st.customers || [])
        .filter((c) => c.phone && c.due >= (a.minDue || 0) && (weekly || (a.rule === 'over_limit' && c.limit && c.due > c.limit)))
        .map((c) => ({ customerId: c.id, name: c.name, phone: c.phone, text: dueSmsText(c, undefined, a.payLink) }));
}

/** Once-a-day jobs: auto reorder levels, due reminders. */
export function useDailyJobs() {
    const st = useStore();
    const { aw_runs = {}, aw_applyReorder, aw_sendDueReminders, aw_sendDueDigest, stk_settings } = st;
    useEffect(() => {
        if (aw_runs.reorder !== today() && stk_settings?.inventory?.reorderAuto !== false) aw_applyReorder(autoReorderLevels(st));
        if (aw_runs.dueSms !== today()) {
            aw_sendDueReminders(dueReminderList(st));
            // yesterday's বাকি news nobody sent (no day close) → the one SMS per customer goes now (2026-11-27)
            aw_sendDueDigest?.('old');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [aw_runs.reorder, aw_runs.dueSms]);
}

export function LeakCard({ max = 2 }) {
    const st = useStore();
    const { aw_seen = {}, aw_seeAlert, L } = st;
    const [all, setAll] = useState(false);
    const [proof, setProof] = useState(null);
    const list = useMemo(() => {
        // + this month's expiry / damage loss (expiryLoss.js) — one line, opens Expiry Claims; key changes with the amount so "দেখেছি" lasts until it grows.
        const S = lossSummary(st, lossRange('month'));
        const exp = S.lost >= 1 || S.onHand >= 1
            ? [{ key: `expiry_${new Date().getMonth()}_${Math.round(S.lost)}_${Math.round(S.onHand)}`, tone: S.lost >= 1 ? 'red' : 'amber', title: S.lost >= 1 ? lx(`এই মাসে মেয়াদ / নষ্টে লোকসান ${taka(Math.round(S.lost))}`, `Expiry / damage loss this month ${taka(Math.round(S.lost))}`) : lx(`${taka(Math.round(S.onHand))}-এর নষ্ট ওষুধ দোকানে পড়ে আছে`, `${taka(Math.round(S.onHand))} of unsellable stock still in the shop`), text: `${S.onHand >= 1 ? lx(`বিক্রি বন্ধ মাল ${taka(Math.round(S.onHand))} এখনো কোম্পানিকে ফেরত দেওয়া হয়নি। `, `${taka(Math.round(S.onHand))} of unsellable stock not yet returned to the company. `) : ''}${S.recovered + S.lost > 0 ? lx(`যা ফেরত দিয়েছেন তার ${Math.round(S.recoveryPct)}% টাকা ফেরত এসেছে।`, `${Math.round(S.recoveryPct)}% of what you returned came back as money.`) : ''}`, link: '/pharmacy/expiry-claims' }]
            : [];
        // owner alone → no lines about a person (cash short, voids …): it would be the owner watching the owner
        const team = menuFeatures(st).team;
        return [...exp, ...leakAlerts(st).filter((a) => team || !a.who)].filter((a) => !aw_seen[a.key]);
    }, [st.sales_closings, st.sales_voids, st.sales_returns, st.sales_overrides, st.stk_adjustments, st.reg_dispensing, st.sales_quarantine, st.stk_challans, st.stk_claims, st.stk_destruction, aw_seen]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!list.length) return null;
    const shown = all ? list : list.slice(0, max);
    return (
        <Card className="border-rose-200 p-4">
            <SectionTitle action={<span className="text-xs text-muted">{L('শুধু মালিক দেখেন', 'Owner only')}</span>}>
                <span className="flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-rose-600" /> {L('নজরে রাখুন', 'Keep an eye on')}
                </span>
            </SectionTitle>
            <p className="-mt-1 mb-3 text-xs text-muted">{L('গত ৩০ দিনের হিসাব থেকে — শুধু তথ্য, অভিযোগ নয়।', 'Found in the last 30 days. Facts, not accusations.')}</p>
            <ul className="space-y-2">
                {shown.map((a) => (
                    <li key={a.key} className={cx('rounded-xl p-3 ring-1', a.tone === 'red' ? 'bg-rose-50/60 ring-rose-200' : 'bg-amber-50/60 ring-amber-200')}>
                        <div className="text-sm font-semibold">{a.title}</div>
                        <p className="mt-0.5 text-xs text-slate-700">{digits(a.text)}</p>
                        <div className="mt-1 flex gap-1">
                            {a.rows?.length ? (
                                <LinkButton onClick={() => setProof(a)} className="-ml-2 text-xs">
                                    {L(`প্রমাণ দেখুন (${digits(a.rows.length)})`, `See proof (${a.rows.length})`)}
                                </LinkButton>
                            ) : (
                                <LinkButton to={a.link} arrow className="-ml-2 text-xs">
                                    {L('বিস্তারিত', 'Details')}
                                </LinkButton>
                            )}
                            <button type="button" onClick={() => aw_seeAlert(a.key)} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:bg-white">
                                <Eye className="h-3.5 w-3.5" /> {L('দেখেছি', 'Seen')}
                            </button>
                        </div>
                    </li>
                ))}
            </ul>
            {list.length > max && (
                <LinkButton className="mt-1" onClick={() => setAll(!all)}>
                    {all ? L('কম দেখান', 'Show less') : digits(L(`আরও ${list.length - max}টা`, `${list.length - max} more`))}
                </LinkButton>
            )}
            {proof && <LeakProof alert={proof} onClose={() => setProof(null)} />}
        </Card>
    );
}

/** Dashboard line: next month's season (last 20 days of the month) → Stock "বিক্রির গতি". */
export function SeasonHint() {
    const st = useStore();
    const { L } = st;
    const S = useMemo(() => seasonOutlook(st), [st.medicines, st.sales, st.purchaseOrders]); // eslint-disable-line react-hooks/exhaustive-deps
    const F = useMemo(() => festivalOutlook(st).find((x) => x.show), [st.medicines, st.sales, st.purchaseOrders, st.aw_festivalEdits, st.aw_ownFestivals]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!S.show && !F) return null;
    if (!S.show && F)
        return (
            <Link to="/pharmacy/stock?tab=speed" className="flex min-h-12 items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-2 text-sm hover:bg-amber-50">
                <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
                <span className="min-w-0 flex-1">
                    <b>{L(`${F.name} ${F.daysTo <= 0 ? 'চলছে' : `${fmtNum(F.daysTo)} দিন পরে`}`, `${F.name} in ${F.daysTo} days`)}</b> — {F.todo.slice(0, 3).map((x) => `${x.m.brand} +${fmtNum(Math.round(x.lift * 100))}%`).join(', ')}
                    <span className="block text-xs text-muted">{L('আগে থেকে রাখুন — এক চাপে আগাম অর্ডার', 'Stock up — order early in one tap')}</span>
                </span>
                <span className="shrink-0 font-medium text-amber-700">{L('দেখুন →', 'Open →')}</span>
            </Link>
        );
    return (
        <Link to="/pharmacy/stock?tab=speed" className="flex min-h-12 items-center gap-2 rounded-2xl border border-violet-200 bg-violet-50/60 px-4 py-2 text-sm hover:bg-violet-50">
            <Sparkles className="h-4 w-4 shrink-0 text-violet-600" />
            <span className="min-w-0 flex-1">
                <b>{L(`${monthBn(S.month)}-এ চাহিদা বাড়বে`, `Demand rises in ${monthBn(S.month)}`)}</b> — {S.todo.slice(0, 3).map((x) => `${x.m.brand} +${fmtNum(x.upPct)}%`).join(', ')}
                <span className="block text-xs text-muted">{L(`${fmtNum(S.daysToStart)} দিন বাকি — আগে থেকে রাখুন, এক চাপে আগাম অর্ডার`, `${S.daysToStart} days left — order early in one tap`)}</span>
            </span>
            <span className="shrink-0 font-medium text-violet-700">{L('দেখুন →', 'Open →')}</span>
        </Link>
    );
}

/** Small link for pages that want to point at the order. */
export const TodayOrderLink = ({ n }) => (
    <Link to="/pharmacy" className="text-sm font-medium text-brand-700">
        আজকের অর্ডার ({fmtNum(n)})
    </Link>
);
