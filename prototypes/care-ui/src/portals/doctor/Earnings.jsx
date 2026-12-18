// Earnings — consultation ledger (PAID → COMPLETED → SETTLED + exceptions), platform fee, refunds, payouts.
// Doctor Earnings ≠ patient wallet; doctor never earns from medicine sales.

import { useState } from 'react';
import { Wallet, ArrowDownToLine, Banknote, Receipt, RotateCcw, AlertTriangle, Building2, Store, Video, Stethoscope } from 'lucide-react';
import { HowItWorks, MoneySplit } from '../../ui/Motion';
import { isOnline, dueAtChamber } from '../../lib/booking';
import { appPaid, dayKey } from '../../mock/slices/chamberDay';
import { ActionMenu, Button, Card, ChipTabs, EmptyState, Field, FormPopover, InfoButton, Input, PageHeader, Segmented, Stat, StatusBadge, SectionTitle, confirmAsk } from '../../ui/kit';
import { cx, digits, fmtDate, fmtTime, isToday, taka, lx } from '../../lib/format';
import { useDoc, KIND_LABEL, STATE_MAP } from './lib';
import { bnNum, doctorNoShows, doctorPlanOf, feeSplit, noShowWarnOf, platformFeeText, ratePct } from '../../mock/slices/doctor';
import { refundRules, tk } from '../../mock/slices/fees';
import PlanCard from '../../ui/PlanCard';
import { planDiff } from '../../lib/planMenus';
import { usePlanBack } from '../../ui/planBack';
import PlanCards from '../../ui/PlanCards';
import { planCardsFor } from '../../ui/planCardData';
import { menuFor } from './routes';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';

const NEXT = { PAID: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED', COMPLETED: 'SETTLEMENT_PENDING', SETTLEMENT_PENDING: 'SETTLED' };

/**
 * One account, every place split out — and WHO HOLDS THE MONEY (that is the নিকাশ):
 *   own chamber → the doctor's hand · pharmacy chamber → the shop until the day-end settlement · online → the platform until payout.
 * Pure (state in, rows out) so the real backend can return the same shape: GET /doctor/earnings/places?from&to.
 */
export function placeEarnings(s, d, inRange = () => true) {
    const sum = (xs, f) => xs.reduce((a, x) => a + (Number(f(x)) || 0), 0);
    const done = (s.appointments || []).filter((a) => a.doctorId === d.id && a.status === 'done' && inRange(a.at));
    const physicalIds = new Set((d.chambers || []).filter((c) => !isOnline(c)).map((c) => c.id));
    // Paid in the app at a chamber: the platform pays it (consult row channel 'platform'); still "due" until SETTLED.
    const appRows = (list) => list.filter(appPaid);
    const appAmt = (a) => (appPaid(a) ? a.fee || 0 : Number(a.advance) || 0); // full app payment, or the chamber advance
    const appDue = (list) => sum(list.filter((a) => appAmt(a) > 0 && (s.doc_consults || []).find((c) => c.apptId === a.id)?.state !== 'SETTLED'), appAmt);
    const inHand = (a) => (a.fee || 0) - (Number(a.advance) || 0);
    return (d.chambers || []).map((ch) => {
        if (isOnline(ch)) {
            const cs = (s.doc_consults || []).filter((c) => c.doctorId === d.id && c.channel === 'platform' && !physicalIds.has(c.chamberId) && inRange(c.at) && ['COMPLETED', 'SETTLEMENT_PENDING', 'SETTLED'].includes(c.state));
            const toCome = sum(cs.filter((c) => c.state !== 'SETTLED'), (c) => feeSplit(c, s).net);
            const got = sum(cs.filter((c) => c.state === 'SETTLED'), (c) => feeSplit(c, s).net);
            const cut = sum(cs, (c) => feeSplit(c, s).platform);
            return { ch, kind: 'online', seen: cs.length, total: sum(cs, (c) => c.fee), lines: [[lx('পেয়েছেন', 'Received'), got], [lx('প্ল্যাটফর্ম ফি', 'Platform fee'), -cut]], due: toCome, dueText: toCome ? lx(`প্ল্যাটফর্ম দেবে ${tk(toCome)}`, `Platform will pay ${tk(toCome)}`) : lx('সব পেয়েছেন ✓', 'All received ✓') };
        }
        const list = done.filter((a) => a.mode === 'chamber' && a.chamberId === ch.id);
        // "আসেননি" serials whose advance the doctor kept (ch_keepMissedAdvance) — platform money, not a seen patient
        const kept = (s.appointments || []).filter((a) => a.doctorId === d.id && a.chamberId === ch.id && a.advanceKept && inRange(a.at));
        const total = sum(list, (a) => a.fee) + sum(kept, (a) => a.advance);
        const appOwed = appDue([...list, ...kept]);
        const appAll = sum(list, appAmt); // kept advances are their own line below (never twice)
        if (!ch.pharmacyId) {
            const hand = list.filter((a) => a.paid && !appPaid(a));
            const unpaid = sum(list.filter((a) => !a.paid), dueAtChamber);
            const parts = [unpaid ? lx(`রোগীর বাকি ${tk(unpaid)}`, `Patients owe ${tk(unpaid)}`) : '', appOwed ? lx(`প্ল্যাটফর্ম দেবে ${tk(appOwed)} (অ্যাপে আগে দেওয়া)`, `Platform will pay ${tk(appOwed)} (paid ahead in app)`) : ''].filter(Boolean);
            return {
                ch, kind: 'own', seen: list.length, total,
                lines: [[lx('ক্যাশ', 'Cash'), sum(hand.filter((a) => a.paidMethod !== 'bkash'), inHand)], ['bKash', sum(hand.filter((a) => a.paidMethod === 'bkash'), inHand)], [lx('অ্যাপে আগে দেওয়া', 'Paid ahead in app'), appAll], ...(kept.length ? [[lx('আসেননি — অগ্রিম', 'No-show — advance'), sum(kept, (a) => a.advance)]] : [])],
                due: appOwed, dueText: parts.length ? `${lx('আপনার হাতে ✓', 'In your hand ✓')} · ${parts.join(' · ')}` : lx('আপনার হাতে ✓', 'In your hand ✓'),
            };
        }
        const ids = new Set(list.map((a) => a.id));
        const shopRows = (s.pc_doctorFees || []).filter((f) => ids.has(f.apptId));
        const setts = (s.ch_settlements || []).filter((x) => x.chamberId === ch.id && x.doctorId === d.id && inRange(x.at));
        const settled = new Set(setts.map((x) => x.date));
        const pending = sum(shopRows.filter((f) => !settled.has(dayKey(list.find((a) => a.id === f.apptId)?.at))), (f) => f.docFee ?? f.fee);
        // a settled day shows exactly what the shop settled (its counter money, incl. a patient still inside at the
        // time) — the same number on both sides; an open day counts the seen patients' fees
        const taken = sum(setts, (x) => x.collected || 0) + pending;
        return {
            ch, kind: 'shop', seen: list.length, total,
            lines: [[lx('দোকানে নেওয়া', 'Taken at pharmacy'), taken], [lx('অ্যাপে আগে দেওয়া (প্ল্যাটফর্ম দেবে)', 'Paid ahead in app (platform pays)'), appAll], ...(kept.length ? [[lx('আসেননি — অগ্রিম', 'No-show — advance'), sum(kept, (a) => a.advance)]] : []), [lx('দোকানের ভাগ', 'Pharmacy share'), -sum(setts, (x) => x.keep)], [lx('দোকান আপনাকে দিয়েছে', 'Pharmacy paid you'), sum(setts, (x) => Math.max(0, x.toDoctor))]],
            due: pending + appOwed,
            dueText: [pending ? lx(`দোকান দেবে ${tk(pending)} — দিনশেষের হিসাব বাকি (দোকানের ভাগ বাদ যাবে)`, `Pharmacy will pay ${tk(pending)} — day-end settlement pending (pharmacy share deducted)`) : '', appOwed ? lx(`প্ল্যাটফর্ম দেবে ${tk(appOwed)} (অ্যাপে আগে দেওয়া)`, `Platform will pay ${tk(appOwed)} (paid ahead in app)`) : ''].filter(Boolean).join(' · ') || lx('হিসাব মিটেছে ✓', 'Settled ✓'),
        };
    });
}

// "কীভাবে কাজ করে" — who holds the fee until it reaches the doctor (same for doctor and rural provider)
const earnSteps = () => [
    { icon: Stethoscope, t: lx('রোগী দেখলেন', 'You see the patient') },
    { icon: Store, t: lx('দোকান / প্ল্যাটফর্ম রাখে', 'Pharmacy / platform holds it'), sub: lx('নিজের চেম্বারে সরাসরি আপনার', 'Own chamber: straight to you') },
    { icon: Wallet, t: lx('হিসাব মিটিয়ে আপনার', 'Settled to you') },
];

const KIND_BN = { own: 'নিজের চেম্বার', shop: 'ফার্মেসি চেম্বার', online: 'অনলাইন' };
const KIND_EN = { own: 'Own chamber', shop: 'Pharmacy chamber', online: 'Online' };
const KIND_ICON = { own: Building2, shop: Store, online: Video };

/** "জায়গা অনুযায়ী" — one card per place; the right-hand line says who holds the money. */
export function PlaceMoneyCard() {
    const st = useDoc();
    const { L } = st;
    const [range, setRange] = useState('month');
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const inRange = (iso) => (range === 'today' ? isToday(iso) : new Date(iso).getTime() >= monthStart);
    const rows = placeEarnings(st, st.me, inRange).filter((r) => r.seen || r.due || r.kind !== 'online' || st.me.chambers.length === 1);
    const seen = rows.reduce((a, r) => a + r.seen, 0);
    const total = rows.reduce((a, r) => a + r.total, 0);
    const due = rows.reduce((a, r) => a + r.due, 0);
    return (
        <Card data-tour="doc-place-money" className="p-4">
            <SectionTitle action={<Segmented options={[{ value: 'today', label: L('আজ', 'Today') }, { value: 'month', label: L('এই মাস', 'This month') }]} value={range} onChange={setRange} />}>{L('জায়গা অনুযায়ী হিসাব', 'By place')}</SectionTitle>
            <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span>
                    {L('মোট', 'Total')} <b>{digits(seen)}</b> {L('জন রোগী', 'patients')} · <b>{taka(total)}</b>
                </span>
                {due > 0 && <span className="font-semibold text-amber-800">{L('পাওনা আছে', 'Due to you')} {taka(due)}</span>}
            </div>
            <div className="space-y-2">
                {rows.map((r) => {
                    const Icon = KIND_ICON[r.kind];
                    return (
                        <div key={r.ch.id} className="lift rounded-xl border border-line p-3">
                            <div className="flex items-start gap-3">
                                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50">
                                    <Icon className="h-5 w-5 text-brand-700" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                        <span className="font-semibold">{r.kind === 'online' ? L('অনলাইন', 'Online') : r.ch.name}</span>
                                        <span className="text-sm tabular-nums">
                                            {digits(r.seen)} {L('জন', 'patients')} · <b>{taka(r.total)}</b>
                                        </span>
                                    </div>
                                    {/* this place's share of the period's total — which chamber brings the most, at a glance */}
                                    {total > 0 && (
                                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                                            <div className="h-full rounded-full bg-brand-500 transition-all duration-700" style={{ width: `${Math.round((r.total / total) * 100)}%` }} />
                                        </div>
                                    )}
                                    <div className="text-xs text-muted">{L(KIND_BN[r.kind], KIND_EN[r.kind])}</div>
                                    {r.lines.some(([, v]) => v) && (
                                        <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-600">
                                            {r.lines.filter(([, v]) => v).map(([k, v]) => (
                                                <span key={k}>
                                                    {k} {v < 0 ? `−${taka(-v)}` : taka(v)}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                    <div className={cx('mt-1.5 text-sm font-medium', r.due ? 'text-amber-800' : 'text-emerald-700')}>{r.dueText}</div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
            <p className="mt-2 text-xs text-muted">{L('নিজের চেম্বারের টাকা আপনার হাতে (অ্যাপ শুধু লিখে রাখে, কোনো কাটা নেই)। দোকানের চেম্বারের টাকা দোকান দিনশেষে দেয় — SMS আসে। অনলাইনের টাকা প্ল্যাটফর্ম দেয় — “টাকা তুলুন”।', 'Own chamber money is in your hand (the app only records it, nothing is cut). Pharmacy chamber money is paid by the pharmacy at day end — an SMS comes. Online money is paid by the platform — “Withdraw”.')}</p>
        </Card>
    );
}

/**
 * "আপনার প্ল্যান" for doctors (ডাক্তার প্রো) and rural providers (প্রোভাইডার প্লাস) — one line, what they'd save, one tap.
 * Savings: doctor = commission paid in 30 days; provider = referral booking fees paid in 30 days.
 */
/** compact (home): the small "আপনার প্ল্যান" card · full (আয় page): every plan side by side. */
export function DoctorPlanCard({ className, full = false }) {
    const st = useDoc();
    const { me, doc_setPlan, isProvider, appointments = [], doc_consults = [], L } = st;
    const cur = doctorPlanOf(st, me.id);
    const since = Date.now() - 30 * 864e5;
    const paid = isProvider
        ? appointments.filter((a) => a.bookingFee?.bookerId === me.id && new Date(a.at).getTime() >= since && !a.bookingFee.refunded).reduce((x, a) => x + (a.bookingFee.amount || 0), 0)
        : doc_consults.filter((c) => c.doctorId === me.id && c.channel === 'platform' && new Date(c.at).getTime() >= since && new Date(c.at).getTime() <= Date.now() && !['DOCTOR_NO_SHOW', 'REFUNDED', 'CANCELLED'].includes(c.state)).reduce((x, c) => x + feeSplit(c, st).platform, 0);
    const savings = cur.paid ? (isProvider ? L('রেফার করা বুকিংয়ে আপনার কোনো ফি নেই।', 'No fee on your referred bookings.') : L('অনলাইন কনসাল্টে পুরো ফি আপনার।', 'You keep the full online consult fee.')) : paid ? L(`গত ৩০ দিনে ফি দিয়েছেন ${tk(paid)} — প্ল্যান নিলে ৳০`, `Fees paid in the last 30 days: ${tk(paid)} — ৳0 with a plan`) : null;
    const goBack = usePlanBack();
    const audience = isProvider ? 'provider' : 'doctor';
    const choose = async (p) => {
        const d = planDiff(st, audience, menuFor(isProvider ? 'provider' : 'general'), cur.id, p.id);
        const ok = await confirmAsk(
            d.up
                ? { title: L(`${p.name} নেবেন — ${tk(p.price)}/মাস?`, `Take ${p.name} — ${tk(p.price)}/month?`), body: L(`${p.line}।${d.opens.length ? ` খুলবে: ${d.opens.join(', ')}।` : ''} নতুন বুকিং থেকে কার্যকর, আগেরগুলো আগের হিসাবেই। (ডেমো — আসল অ্যাপে পেমেন্টের পর চালু)`, `${p.line}.${d.opens.length ? ` Opens: ${d.opens.join(', ')}.` : ''} Applies from new bookings; earlier ones stay as they were. (Demo — in the real app it starts after payment)`), confirmText: L('হ্যাঁ, নিন', 'Yes, take it') }
                : { title: L(`${p.name}-এ যাবেন?`, `Switch to ${p.name}?`), body: L(`${d.closes.length ? `বন্ধ হবে: ${d.closes.join(', ')}। ` : ''}${p.line}। রোগী, Rx, আয়ের হিসাব কিছুই মুছবে না; আবার প্ল্যান নিলে সব ফিরে আসবে।`, `${d.closes.length ? `Closes: ${d.closes.join(', ')}. ` : ''}${p.line}. Patients, Rx and earnings records are not deleted; taking a plan again brings everything back.`), confirmText: L(`${p.name}-এ যান`, `Switch to ${p.name}`) },
        );
        if (!ok) return;
        doc_setPlan(me.id, p.id);
        if (d.up && goBack) goBack();
    };
    if (!full) return <PlanCard data-tour="doc-plan" className={className} audience={isProvider ? 'provider' : 'doctor'} currentId={cur.id} savings={savings} onUpgrade={choose} />;
    return (
        <div data-tour="doc-plan" className={cx('space-y-2', className)}>
            <p className="text-sm text-muted">{savings}</p>
            {/* the plans side by side — same cards in every portal (ui/PlanCards.jsx; text from Admin) */}
            <PlanCards
                plans={planCardsFor(st, isProvider ? 'provider' : 'doctor', { menu: menuFor(isProvider ? 'provider' : 'general') })}
                currentId={cur.id}
                onChoose={choose}
            />
        </div>
    );
}

export default function Earnings() {
    const st = useDoc();
    const { me, doc_consults, doc_payouts, patientOf, doc_setConsultState, doc_requestPayout, doc_noShow, isProvider, L } = st;
    const stateLabel = (k) => (STATE_MAP[k] ? L(STATE_MAP[k].bn, STATE_MAP[k].en) : undefined);
    const plan = doctorPlanOf(st, me.id);
    const noShows = doctorNoShows(st, me.id).length;
    const split = (c) => feeSplit(c, st);
    const [tab, setTab] = useState('all');
    const EF0 = { search: '', period: '', kind: '', channel: '' };
    const [ef, setEf] = useState(EF0);
    const [po, setPo] = useState({ method: 'bKash', account: '', amount: '' });
    const mine = doc_consults.filter((c) => c.doctorId === me.id);
    const sum = (f) => mine.filter(f).reduce((a, c) => a + c.fee, 0);
    const okStates = ['COMPLETED', 'SETTLEMENT_PENDING', 'SETTLED'];
    const consults = sum((c) => okStates.includes(c.state) && c.kind !== 'second_opinion');
    const second = sum((c) => okStates.includes(c.state) && c.kind === 'second_opinion');
    const refunds = sum((c) => ['REFUNDED', 'REFUND_PENDING'].includes(c.state) || c.refundState === 'REFUNDED');
    const platformFee = mine.filter((c) => okStates.includes(c.state)).reduce((a, c) => a + split(c).platform, 0);
    const cash = mine.filter((c) => c.channel === 'cash' && okStates.includes(c.state)).reduce((a, c) => a + c.fee, 0);
    const noShowNet = mine.filter((c) => c.state === 'PATIENT_NO_SHOW').reduce((a, c) => a + Math.round(((c.fee * (c.noShowPct ?? 50)) / 100) * (1 - split(c).rate)), 0); // the doctor's own no-show %
    const settledNet = mine.filter((c) => c.state === 'SETTLED' && c.channel === 'platform').reduce((a, c) => a + split(c).net, 0) + noShowNet;
    const pending = mine.filter((c) => ['COMPLETED', 'SETTLEMENT_PENDING', 'PAID', 'IN_PROGRESS'].includes(c.state) && c.channel === 'platform').reduce((a, c) => a + split(c).net, 0);
    const paidOut = doc_payouts.filter((p) => p.doctorId === me.id).reduce((a, p) => a + p.amount, 0);
    const available = Math.max(0, settledNet - paidOut);
    const list = mine
        .filter((c) => tab === 'all' || (tab === 'open' ? ['PAID', 'IN_PROGRESS', 'COMPLETED', 'SETTLEMENT_PENDING'].includes(c.state) : tab === 'settled' ? c.state === 'SETTLED' : ['PATIENT_NO_SHOW', 'DOCTOR_NO_SHOW', 'REFUNDED', 'REFUND_PENDING', 'CANCELLED'].includes(c.state)))
        .sort((a, b) => b.at.localeCompare(a.at));
    // the fee list: card header filters + paging (core DataTableFilters / useLocalTable) — hooks before any return
    const shown = list
        .filter((c) => !ef.kind || c.kind === ef.kind)
        .filter((c) => !ef.channel || c.channel === ef.channel)
        .filter((c) => !ef.period || Date.now() - new Date(c.at).getTime() <= Number(ef.period) * 864e5)
        .filter((c) => !ef.search.trim() || `${patientOf(c.patientId)?.name || ''} ${c.id} ${c.note || ''}`.toLowerCase().includes(ef.search.trim().toLowerCase()));
    const etbl = useLocalTable(shown, { perPage: 25, resetOn: [ef, tab] });
    const feeFilters = (title) => (
        <DataTableFilters
            variant="dropdown"
            title={title}
            className="mb-3"
            manual={false}
            debounceMs={200}
            filters={ef}
            setFilters={setEf}
            onReset={() => setEf(EF0)}
            fields={[
                { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('রোগী / নম্বর', 'Patient / number') },
                { name: 'period', type: 'select', showInToolbar: true, label: L('সময়', 'Period'), placeholder: L('সব সময়', 'All time'), options: [{ value: '7', label: L('গত ৭ দিন', 'Last 7 days') }, { value: '30', label: L('গত ৩০ দিন', 'Last 30 days') }, { value: '365', label: L('এই বছর', 'This year') }] },
                { name: 'kind', type: 'select', label: L('ধরন', 'Type'), placeholder: L('সব ধরন', 'All types'), options: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })) },
                ...(isProvider ? [] : [{ name: 'channel', type: 'select', label: L('টাকা', 'Payment'), placeholder: L('সব', 'All'), options: [{ value: 'cash', label: L('চেম্বারে নগদ', 'Cash at chamber') }, { value: 'platform', label: L('অ্যাপে', 'In app') }] }]),
            ]}
        />
    );
    const pager = <DataTablePagination type={etbl.type} meta={etbl.meta} page={etbl.page} setPage={etbl.setPage} perPage={etbl.perPage} onPerPageChange={etbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={etbl.loadMore} />;

    /* Rural provider (পল্লী চিকিৎসক): chamber cash only — keep it to what they need. */
    if (isProvider) {
        const okP = mine.filter((c) => okStates.includes(c.state));
        const todayTotal = okP.filter((c) => isToday(c.at)).reduce((a, c) => a + c.fee, 0);
        const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
        const monthList = okP.filter((c) => new Date(c.at).getTime() >= monthStart);
        return (
            <div className="space-y-4">
                <PageHeader title="আয়" en="Earnings" subtitle={L('চেম্বারের নগদ ফি — অনলাইন টাকা তোলার দরকার নেই', 'Chamber cash fees — no online withdrawal needed')} />
                <HowItWorks id="doctor-earnings" steps={earnSteps()} note={L('নিজের চেম্বারের ফি পুরোটা আপনার · ফার্মেসির চেম্বারে দোকান নিজের ভাগ রেখে দিনশেষে দেয়', 'Own chamber fee is all yours · at a pharmacy chamber the pharmacy keeps its share and pays at day end')} />
                <div className="grid grid-cols-2 gap-3">
                    <Stat label={L('আজ', 'Today')} value={taka(todayTotal)} hint={L(`${digits(okP.filter((c) => isToday(c.at)).length)} জন রোগী`, `${digits(okP.filter((c) => isToday(c.at)).length)} patients`)} icon={Wallet} tone="green" />
                    <Stat label={L('এই মাসে', 'This month')} value={taka(monthList.reduce((a, c) => a + c.fee, 0))} hint={L(`${digits(monthList.length)} জন রোগী`, `${digits(monthList.length)} patients`)} icon={Receipt} />
                </div>
                <PlaceMoneyCard />
                <DoctorPlanCard full />
                {/* every fee, not just the last 15: the same card header + full-width table + paging as every list */}
                {!list.length ? (
                    <EmptyState compact icon={Wallet} title={L('এখনো কোনো ফি নেই', 'No fees yet')} text={L('রোগী দেখে ফি নিলে এখানে হিসাব থাকবে।', 'Fees you take after seeing patients are recorded here.')} />
                ) : (
                    <div>
                        {feeFilters(L('ফির খাতা', 'Fee ledger'))}
                        <DataTable
                            columns={[
                                { label: L('রোগী', 'Patient'), width: '220px' },
                                { label: L('কবে', 'When'), width: '160px' },
                                { label: L('ধরন', 'Type'), width: '160px' },
                                { label: L('ফি', 'Fee'), width: '110px', className: 'text-right' },
                            ]}
                            data={etbl.data}
                            rowKey={(c) => c.id}
                            notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filters above.')}
                            renderRow={(c) => (
                                <DataTableRow key={c.id}>
                                    <DataTableCell truncate className="font-medium">{patientOf(c.patientId)?.name}</DataTableCell>
                                    <DataTableCell className="text-xs text-muted">
                                        {fmtDate(c.at)} {fmtTime(c.at)}
                                    </DataTableCell>
                                    <DataTableCell className="text-xs">{KIND_LABEL[c.kind] || ''}</DataTableCell>
                                    <DataTableCell className="text-right font-semibold tabular-nums">{taka(c.fee)}</DataTableCell>
                                </DataTableRow>
                            )}
                            mobileCard={(c) => (
                                <Card className="flex min-h-14 items-center gap-3 p-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-medium">{patientOf(c.patientId)?.name}</div>
                                        <div className="text-xs text-muted">
                                            {fmtDate(c.at)} {fmtTime(c.at)} · {KIND_LABEL[c.kind] || ''}
                                        </div>
                                    </div>
                                    <div className="font-semibold tabular-nums">{taka(c.fee)}</div>
                                </Card>
                            )}
                            footer={pager}
                        />
                    </div>
                )}
            </div>
        );
    }

    // the per-call extra jobs (⋮ on the table, ActionMenu on the phone card) and the phone card itself
    const moreOf = (c) => {
        const live = ['PAID', 'IN_PROGRESS'].includes(c.state) && c.channel === 'platform';
        return [
        live && { key: 'pns', label: L('রোগী আসেননি', 'Patient no-show'), onSelect: () => (c.apptId ? doc_noShow(c.apptId, 'patient') : doc_setConsultState(c.id, 'PATIENT_NO_SHOW', 'Cancellation policy: 50% charged')) },
        live && c.apptId && { key: 'dns', label: L('আমি যোগ দিতে পারিনি (ফেরত)', 'I could not join (refund)'), danger: true, confirm: { title: L('রোগীকে টাকা ফেরত দেবেন?', 'Refund the patient?'), body: L('আপনি যোগ দিতে পারেননি — রোগী পুরো টাকা যেভাবে দিয়েছিলেন সেভাবেই ফেরত পাবেন। চাইলে রোগী নিজের অ্যাপে এক চাপে ক্রেডিট নিতে পারবেন (সাথে সাথে)।', 'You could not join — the patient gets the full amount back the way they paid. The patient can also take instant credit in their app with one tap.'), confirmText: L('হ্যাঁ, ফেরত দিন', 'Yes, refund') }, onSelect: () => doc_noShow(c.apptId, 'doctor', { refundTo: 'source' }) },
        live && c.apptId && { key: 'auto', label: L(`ডেমো: ${bnNum(refundRules(st).autoCancelMin)} মিনিটে কেউ আসেনি`, `Demo: nobody joined in ${refundRules(st).autoCancelMin} min`), onSelect: () => doc_noShow(c.apptId, 'auto') },
        live && { key: 'ref', label: L('টাকা ফেরত দিন', 'Refund'), danger: true, confirm: { title: L('টাকা ফেরত দেবেন?', 'Give a refund?'), confirmText: L('হ্যাঁ, ফেরত', 'Yes, refund') }, onSelect: () => doc_setConsultState(c.id, 'REFUND_PENDING', 'Doctor/technical issue — refund') },
        c.state === 'REFUND_PENDING' && { key: 'refd', label: L('ফেরত দেওয়া হয়েছে', 'Refunded'), onSelect: () => doc_setConsultState(c.id, 'REFUNDED') },
        ].filter(Boolean);
    };
    const feeCard = (c) => {
        const sp = split(c);
        const more = moreOf(c);
        return (
        <Card className="flex flex-wrap items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
                <div className="font-medium">
                    {patientOf(c.patientId)?.name} · {KIND_LABEL[c.kind]}
                </div>
                <div className="text-xs text-muted">
                    {c.id} · {fmtDate(c.at)} {fmtTime(c.at)} · {c.channel === 'cash' ? L('চেম্বারে নগদ', 'Cash at chamber') : `${c.method || ''} · ${L('দিয়েছেন', 'paid by')} ${c.paidBy === 'patient' || !c.paidBy ? L('রোগী', 'patient') : c.paidBy}`}
                    {c.note ? ` · ${c.note}` : ''}
                </div>
            </div>
            <div className="text-right text-sm">
                <div className="font-semibold">{taka(c.fee)}</div>
                {c.channel === 'platform' && !['DOCTOR_NO_SHOW', 'PATIENT_NO_SHOW', 'REFUNDED', 'REFUND_PENDING', 'CANCELLED'].includes(c.state) && (
                    <div className="text-[11px] leading-tight text-muted">
                        <div className={sp.rate ? 'text-amber-700' : 'text-emerald-700'}>{platformFeeText(sp)}</div>
                        <div>{L('নেট', 'Net')} {taka(sp.net)}</div>
                    </div>
                )}
            </div>
            <StatusBadge status={c.state} map={STATE_MAP} />
            {(NEXT[c.state] && c.channel === 'platform') || more.length ? (
                <div className="flex items-center gap-1">
                    {NEXT[c.state] && c.channel === 'platform' && (
                        <Button variant="soft" onClick={() => doc_setConsultState(c.id, NEXT[c.state])}>
                            → {stateLabel(NEXT[c.state].toLowerCase()) || NEXT[c.state]}
                        </Button>
                    )}
                    {more.length > 0 && <ActionMenu items={more} label={L('আরও কাজ', 'More actions')} />}
                </div>
            ) : null}
        </Card>
        );
    };
    return (
        <div className="space-y-4">
            <PageHeader
                title="আয়"
                en="Earnings"
                subtitle={L(`${plan.name} প্ল্যান · প্ল্যাটফর্ম ফি ${ratePct(plan.rate)} · পার্টনারের বাকি “পার্টনার ও বাকি”-তে`, `${plan.name} plan · platform fee ${ratePct(plan.rate)} · partner credit is under “Partners & credit”`)}
                primary={
                    <FormPopover
                            title={L('টাকা তুলুন', 'Withdraw')}
                            placement="bottom-end"
                            saveText={L(`${taka(Number(po.amount) || 0)} তুলুন`, `Withdraw ${taka(Number(po.amount) || 0)}`)}
                            saveDisabled={!Number(po.amount) || Number(po.amount) > available || !po.account}
                            onOpenChange={(o) => o && setPo((x) => ({ ...x, amount: String(available) }))}
                            onSave={() => doc_requestPayout(me.id, Number(po.amount), po.method, po.account)}
                            footerNote={<p className="text-xs text-muted">{L('হিসাব বদলানো যায় না — সাধারণত ১–২ কার্যদিবসে টাকা পৌঁছায়।', 'The account cannot be changed — money usually arrives in 1–2 working days.')}</p>}
                            trigger={({ ref, props }) => (
                                <Button ref={ref} {...props} disabled={!available}>
                                    <ArrowDownToLine className="h-4 w-4" /> {L('টাকা তুলুন', 'Withdraw')}
                                </Button>
                            )}
                        >
                            <div className="space-y-3">
                                <p className="text-sm">{L('তোলা যাবে', 'Available')}: <b>{taka(available)}</b></p>
                                <Segmented options={[{ value: 'bKash', label: 'bKash' }, { value: 'Nagad', label: 'Nagad' }, { value: 'Bank', label: L('ব্যাংক', 'Bank') }]} value={po.method} onChange={(v) => setPo({ ...po, method: v })} />
                                <Field label={po.method === 'Bank' ? L('ব্যাংক হিসাব (ব্যাংক, শাখা, নম্বর)', 'Bank account (bank, branch, number)') : L(`${po.method} নম্বর`, `${po.method} number`)}>
                                    <Input inputMode={po.method === 'Bank' ? 'text' : 'tel'} value={po.account} onChange={(e) => setPo({ ...po, account: e.target.value })} placeholder={po.method === 'Bank' ? 'DBBL, Mirpur, 123…' : '01XXXXXXXXX'} />
                                </Field>
                                <Field label={L('টাকা', 'Amount')}>
                                    <Input inputMode="numeric" value={po.amount} onChange={(e) => setPo({ ...po, amount: e.target.value.replace(/\D/g, '') })} />
                                </Field>
                            </div>
                        </FormPopover>
                }
            />
            <HowItWorks id="doctor-earnings" steps={earnSteps()} note={L('নিজের চেম্বার: পুরো ফি আপনার · ফার্মেসি চেম্বার: দোকান ভাগ রেখে দিনশেষে দেয় · অনলাইন: প্ল্যাটফর্ম ফি বাদে “টাকা তুলুন”', 'Own chamber: full fee is yours · pharmacy chamber: the pharmacy keeps its share and pays at day end · online: “Withdraw” after the platform fee')} />
            {noShows > 0 && (
                <div className={cx('flex items-start gap-2 rounded-xl p-3 text-sm', noShows >= noShowWarnOf(st) ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-900')}>
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                        {L(`৩০ দিনে ${bnNum(noShows)} বার কলে যোগ দেননি — রোগী পুরো টাকা ফেরত পেয়েছেন।`, `Missed ${noShows} calls in 30 days — patients got full refunds.`)}{noShows >= noShowWarnOf(st) ? L(' অ্যাডমিনকে জানানো হয়েছে — আবার হলে প্রোফাইল যাচাই হবে।', ' Admin has been told — another one means a profile review.') : ''}
                    </span>
                </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label={L('রোগী দেখার আয়', 'Consultation income')} value={taka(consults)} hint={L(`নিজের চেম্বারে নগদ ${taka(cash)}`, `Cash at own chamber ${taka(cash)}`)} icon={Receipt} />
                <Stat label={L('দ্বিতীয় মতামত', 'Second opinion')} value={taka(second)} icon={Receipt} />
                <Stat label={L('প্ল্যাটফর্ম ফি', 'Platform fee')} value={platformFee ? `−${taka(platformFee)}` : taka(0)} tone="amber" hint={plan.rate ? `${plan.name} · ${ratePct(plan.rate)} · ${L('ফেরত', 'refunds')} −${taka(refunds)}` : `${L('ফি নেই', 'No fee')} · ${L('ফেরত', 'refunds')} −${taka(refunds)}`} icon={RotateCcw} />
                <Stat label={L('তোলা যাবে', 'Available')} value={taka(available)} tone="green" hint={L(`আসছে ${taka(pending)}`, `Coming ${taka(pending)}`)} icon={Wallet} />
            </div>
            {/* where the money of every finished call went — same numbers as the tiles above; only when it is really
                split (a one-part bar explains nothing — e.g. a Pro doctor pays no platform fee) */}
            {consults + second > 0 && platformFee > 0 && (
                <MoneySplit
                    caption={L(`রোগী দেখার ${taka(consults + second)} — কোথায় গেল`, `Where the ${taka(consults + second)} from consultations went`)}
                    format={taka}
                    parts={[
                        { label: L('আপনার', 'Yours'), amount: consults + second - platformFee, tone: 'emerald' },
                        { label: L('প্ল্যাটফর্ম ফি', 'Platform fee'), amount: platformFee, tone: 'amber' },
                    ].filter((p) => p.amount > 0)}
                />
            )}

            <PlaceMoneyCard />

            <DoctorPlanCard full />

            <Card className="p-4">
                <SectionTitle
                    action={
                        <InfoButton title={L('টাকা কীভাবে আসে?', 'How does the money come?')}>
                            {L('রোগী টাকা দেন → কল চলে → শেষ হয় → টাকা আসছে → আপনার হিসাবে জমা। রোগী না এলে অর্ধেক ফি পান; আপনি যোগ না দিলে রোগী পুরো টাকা ফেরত পান।', 'Patient pays → call runs → ends → money on the way → credited to you. If the patient does not come you get half the fee; if you do not join, the patient gets a full refund.')}
                        </InfoButton>
                    }
                >
                    {L('প্রতিটি কলের হিসাব', 'Every call')}
                </SectionTitle>
                <ChipTabs
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: 'all', label: L('সব', 'All'), count: digits(mine.length) },
                        { value: 'open', label: L('চলমান', 'Open') },
                        { value: 'settled', label: L('জমা হয়েছে', 'Settled') },
                        { value: 'exception', label: L('না-আসা / ফেরত', 'No-show / refund') },
                    ]}
                />
                {list.length > 0 && feeFilters(L('কলের লিস্ট', 'Call list'))}
                {list.length > 0 && (
                    <DataTable
                        columns={[
                            { label: L('রোগী', 'Patient'), width: '210px' },
                            { label: L('কবে · কীভাবে', 'When · how'), width: '230px' },
                            { label: L('ফি', 'Fee'), width: '150px', className: 'text-right' },
                            { label: L('অবস্থা', 'Status'), width: '140px' },
                            { label: L('কাজ', 'Actions'), width: '190px', className: 'text-right' },
                        ]}
                        data={etbl.data}
                        rowKey={(c) => c.id}
                        notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filters above.')}
                        renderRow={(c) => {
                            const sp = split(c);
                            const more = moreOf(c);
                            const next = NEXT[c.state] && c.channel === 'platform';
                            return (
                                <DataTableRow key={c.id}>
                                    <DataTableCell>
                                        <div className="truncate font-medium">{patientOf(c.patientId)?.name}</div>
                                        <div className="text-xs text-muted">{KIND_LABEL[c.kind]}</div>
                                    </DataTableCell>
                                    <DataTableCell className="text-xs text-muted">
                                        {fmtDate(c.at)} {fmtTime(c.at)}
                                        <div className="truncate">{c.channel === 'cash' ? L('চেম্বারে নগদ', 'Cash at chamber') : `${c.method || ''} · ${c.paidBy === 'patient' || !c.paidBy ? L('রোগী', 'patient') : c.paidBy}`}</div>
                                    </DataTableCell>
                                    <DataTableCell className="text-right">
                                        <div className="font-semibold">{taka(c.fee)}</div>
                                        {c.channel === 'platform' && !['DOCTOR_NO_SHOW', 'PATIENT_NO_SHOW', 'REFUNDED', 'REFUND_PENDING', 'CANCELLED'].includes(c.state) && <div className="text-[11px] text-muted">{L('নেট', 'Net')} {taka(sp.net)}</div>}
                                    </DataTableCell>
                                    <DataTableCell>
                                        <StatusBadge status={c.state} map={STATE_MAP} />
                                    </DataTableCell>
                                    <DataTableCell>
                                        {next || more.length ? (
                                            <RowActions
                                                onView={next ? () => doc_setConsultState(c.id, NEXT[c.state]) : undefined}
                                                viewLabel={next ? `→ ${stateLabel(NEXT[c.state].toLowerCase()) || NEXT[c.state]}` : undefined}
                                                viewIcon={() => null}
                                                items={more.map((it) => ({ ...it, onSelect: async () => (!it.confirm || (await confirmAsk({ ...it.confirm, tone: it.danger ? 'danger' : undefined }))) && it.onSelect() }))}
                                            />
                                        ) : null}
                                    </DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        mobileCard={(c) => feeCard(c)}
                        footer={pager}
                    />
                )}
                {!list.length && <EmptyState compact icon={Receipt} tone="slate" title={L('এখানে কিছু নেই', 'Nothing here')} text={L('অন্য ট্যাব দেখুন।', 'Try another tab.')} />}
            </Card>

            <Card className="p-4">
                <SectionTitle>{L('টাকা তোলার হিসাব', 'Withdrawals')}</SectionTitle>
                {doc_payouts
                    .filter((p) => p.doctorId === me.id)
                    .map((p) => (
                        <div key={p.id} className="flex min-h-11 items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                            <span className="min-w-0 truncate">
                                <Banknote className="mr-1 inline h-4 w-4" />
                                {p.method} {p.account} · {fmtDate(p.at)}
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                                {taka(p.amount)} <StatusBadge status={p.status} />
                            </span>
                        </div>
                    ))}
                {!doc_payouts.some((p) => p.doctorId === me.id) && <p className="text-sm text-muted">{L('এখনো টাকা তোলেননি', 'No withdrawals yet')}</p>}
            </Card>

        </div>
    );
}
