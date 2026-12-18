// Booking accounts (CARE_BRIEF_2 §A) — ONE running statement per doctor ↔ partner, read the same way by both sides:
// the doctor ("পেয়েছি", cash received) and the payer (pharmacy / rural provider / referring doctor: "শোধ করুন").
// Kept apart from medicine sales and from the patient → doctor (via platform) consult money.
// Overlays: statement = DetailDrawer; payment confirm = Modal (opened after the drawer closes — overlays never stack).

import { useState } from 'react';
import { Download, HandCoins, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useStore } from '../mock/store';
import { Badge, Button, Card, DetailDrawer, Field, Input, Modal, Segmented } from './kit';
import { cx, lx, shortDate, taka, timeOf } from '../lib/format';
import { BOOKER_BN, CYCLE, bookingTerms, doctorPlanOf, feeSplit, partnerAccount, partnerFee, platformFeeText, ratePct } from '../mock/slices/doctor';
import { AgreementCard } from './PartnerAgreement';

const MODE = { video: 'ভিডিও', audio: 'শুধু অডিও', review: 'কেস রিভিউ', chamber: 'চেম্বার' };
const MODE_EN = { video: 'Video', audio: 'Audio only', review: 'Case review', chamber: 'Chamber' };
// English for the slice labels (UI only)
const CYCLE_EN = { weekly: 'Weekly', monthly: 'Monthly' };
const BOOKER_EN = { patient: 'Patient', pharmacy: 'Pharmacy', provider: 'Healthcare provider', doctor: 'Doctor' };
const cycleText = (c) => lx(CYCLE[c].bn, CYCLE_EN[c] || CYCLE[c].bn);

/** Status chips for an account: বাকি চালু / আগে টাকা / overdue → blocked. */
export function AccountBadges({ acc }) {
    const { L } = useStore();
    return (
        <div className="flex flex-wrap gap-1">
            {!acc.partner?.verified && <Badge tone="amber">{L('ভেরিফায়েড নয়', 'Not verified')}</Badge>}
            {acc.creditOn ? <Badge tone="green">{L('বাকি চালু', 'Credit on')} · {cycleText(acc.cycle)}{acc.unlimited ? L(' · সীমা ছাড়া', ' · no limit') : ''}</Badge> : acc.partner?.paused ? <Badge tone="amber">{L('বাকি থামানো — আগে টাকা', 'Credit paused — pay first')}</Badge> : <Badge>{L('আগে টাকা', 'Pay first')}</Badge>}
            {acc.overdue.amount > 0 && !acc.unlimited && <Badge tone="red">⚠ {taka(acc.overdue.amount)} {L('দেরি — বুকিং আগে টাকায়', 'late — bookings pay first')}</Badge>}
            {acc.pendingConfirm > 0 && <Badge tone="blue">{taka(acc.pendingConfirm)} {L('নিশ্চিত বাকি', 'to confirm')}</Badge>}
        </div>
    );
}

/** Due vs limit bar. */
export function LimitBar({ acc }) {
    const { L } = useStore();
    if (!acc.creditOn) return null;
    if (acc.unlimited)
        return (
            <div className="flex justify-between text-xs text-muted">
                <span>{L('বাকি', 'Due')} {taka(acc.due)}</span>
                <span>{L('সীমা ছাড়া (বিশ্বস্ত)', 'No limit (trusted)')}</span>
            </div>
        );
    const pct = acc.limit ? Math.min(100, Math.round((acc.due / acc.limit) * 100)) : 0;
    return (
        <div>
            <div className="flex justify-between text-xs text-muted">
                <span>{L('বাকি', 'Due')} {taka(acc.due)}</span>
                <span>{L('সীমা', 'Limit')} {taka(acc.limit)}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className={cx('h-full rounded-full', acc.overdue.amount ? 'bg-rose-500' : pct > 80 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

/**
 * Statement DetailDrawer. side: 'doctor' (sees "পেয়েছি" + record cash) | 'payer' (sees "শোধ করুন" → onPay, which opens the Modal).
 */
export function StatementDrawer({ doctorId, partnerId, side = 'doctor', onClose, onPay }) {
    const st = useStore();
    const { patients, doctors, doc_partnerReceived, notify, L } = st;
    const [amt, setAmt] = useState('');
    const [method, setMethod] = useState('নগদ');
    if (!doctorId || !partnerId) return null;
    const acc = partnerAccount(st, doctorId, partnerId);
    const doc = doctors.find((d) => d.id === doctorId);
    const terms = bookingTerms(st, { doctorId, bookerType: acc.type, bookerId: partnerId, fee: partnerFee(st, { doctorId, bookerId: partnerId, mode: 'video' }).fee });
    const rows = [...acc.rows].reverse();
    const title = side === 'doctor' ? acc.name : doc?.name;
    // Doctor side only: gross / platform fee (by the doctor's plan, snapshotted per consult) / net. The partner always owes the full fee.
    const plan = doctorPlanOf(st, doctorId);
    const splitOf = (r) => feeSplit((st.doc_consults || []).find((c) => c.apptId && c.apptId === r.apptId) || { fee: r.amount, channel: 'platform', doctorId }, st);
    const refunded = new Set(acc.rows.filter((r) => r.kind === 'refund').map((r) => r.apptId));
    const billed = acc.rows.filter((r) => r.kind === 'consult' && !(r.apptId && refunded.has(r.apptId)));
    const gross = billed.reduce((a, r) => a + r.amount, 0);
    const fees = billed.reduce((a, r) => a + splitOf(r).platform, 0);
    return (
        <DetailDrawer
            open
            onClose={onClose}
            wide
            title={L(`স্টেটমেন্ট — ${title}`, `Statement — ${title}`)}
            subtitle={side === 'doctor' ? `${L(BOOKER_BN[acc.type] || '', BOOKER_EN[acc.type] || '')} · ${L('দুই পক্ষ একই হিসাব দেখে', 'both sides see the same account')}` : `${doc?.specialty || ''} · ${L('দুই পক্ষ একই হিসাব দেখে', 'both sides see the same account')}`}
            badges={[{ tone: acc.due ? 'amber' : 'green', label: acc.due ? L(`বাকি ${taka(acc.due)}`, `Due ${taka(acc.due)}`) : L('মিটে গেছে', 'Settled') }, ...(acc.creditOn ? [{ tone: 'green', label: acc.unlimited ? L('সীমা ছাড়া', 'No limit') : L(`সীমা ${taka(acc.limit)}`, `Limit ${taka(acc.limit)}`) }] : [{ label: L('আগে টাকা', 'Pay first') }])]}
            actions={[
                { label: L('স্টেটমেন্ট ডাউনলোড', 'Download statement'), icon: Download, variant: 'outline', onClick: () => notify(L(`স্টেটমেন্ট PDF/CSV তৈরি হচ্ছে — ${acc.name} ↔ ${doc?.name} (ডেমো)`, `Making the statement PDF/CSV — ${acc.name} ↔ ${doc?.name} (demo)`), 'info') },
                ...(side === 'payer' && acc.due > 0 ? [{ label: L(`শোধ করুন ${taka(acc.due)}`, `Pay ${taka(acc.due)}`), icon: HandCoins, onClick: () => onPay?.() }] : []),
            ]}
        >
            <div className="space-y-4">
                <Card className="space-y-2 p-3">
                    <div className="grid grid-cols-3 gap-2 text-center">
                        <div>
                            <div className="text-xs text-muted">{L('এখন বাকি', 'Due now')}</div>
                            <div className="text-lg font-semibold tabular-nums">{taka(acc.due)}</div>
                        </div>
                        <div>
                            <div className="text-xs text-muted">{L('দেরি', 'Late')}</div>
                            <div className={cx('text-lg font-semibold tabular-nums', acc.overdue.amount && 'text-rose-700')}>{taka(acc.overdue.amount)}</div>
                        </div>
                        <div>
                            <div className="text-xs text-muted">{L('শোধের সময়', 'Pay cycle')}</div>
                            <div className="text-lg font-semibold">{cycleText(acc.cycle)}</div>
                        </div>
                    </div>
                    <LimitBar acc={acc} />
                    <p className={cx('rounded-lg p-2 text-xs', terms.mode === 'account' ? 'bg-emerald-50 text-emerald-900' : terms.blocked ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-700')}>
                        {L('পরের বুকিং:', 'Next booking:')} {terms.mode === 'account' ? L('বাকিতে চলবে', 'on credit') : L('আগে টাকা দিতে হবে', 'must pay first')} — {terms.reason}
                    </p>
                </Card>

                {side === 'doctor' && (
                    <Card data-tour="doc-statement-net" className="p-3">
                        <div className="mb-1 flex items-center justify-between text-sm font-semibold">
                            {L('আমার পাওনা (এই পার্টনার)', 'What I get (this partner)')}
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <div>
                                <div className="text-xs text-muted">{L('মোট ফি', 'Total fee')}</div>
                                <div className="font-semibold tabular-nums">{taka(gross)}</div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">{L('প্ল্যাটফর্ম ফি', 'Platform fee')}</div>
                                <div className={cx('font-semibold tabular-nums', fees ? 'text-amber-700' : 'text-emerald-700')}>{fees ? `−${taka(fees)}` : plan.rate ? taka(0) : L('ফি নেই', 'No fee')}</div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">{L('নেট', 'Net')}</div>
                                <div className="font-semibold tabular-nums">{taka(gross - fees)}</div>
                            </div>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">{L(`${plan.name} প্ল্যান`, `${plan.name} plan`)} — {plan.rate ? L(`${ratePct(plan.rate)} কাটা হয় আপনার payout থেকে`, `${ratePct(plan.rate)} is taken from your payout`) : L('প্ল্যাটফর্ম ফি নেই', 'no platform fee')}{L('; পার্টনার শুধু আপনার ফি দেয়।', '; the partner pays only your fee.')}</p>
                    </Card>
                )}

                {side === 'doctor' && (
                    <Card className="p-3">
                        <div className="mb-2 text-sm font-semibold">{L('টাকা পেয়েছি (নগদ / bKash)', 'Money received (cash / bKash)')}</div>
                        <div className="grid grid-cols-[1fr_auto] gap-2">
                            <Input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, ''))} placeholder={String(acc.due || 0)} aria-label={L('পাওয়া টাকা', 'Amount received')} />
                            <Button
                                data-tour="doc-partner-received"
                                disabled={!(Number(amt) || acc.due)}
                                onClick={() => {
                                    doc_partnerReceived(doctorId, partnerId, { amount: Number(amt) || acc.due, method });
                                    setAmt('');
                                }}
                            >
                                <CheckCircle2 className="h-4 w-4" /> {L('পেয়েছি', 'Received')}
                            </Button>
                        </div>
                        <Segmented className="mt-2" value={method} onChange={setMethod} options={['নগদ', 'bKash', 'Bank'].map((x) => ({ value: x, label: x === 'নগদ' ? L('নগদ', 'Cash') : x }))} />
                    </Card>
                )}

                <div>
                    <div className="mb-2 text-[15px] font-semibold">{L('লেনদেন', 'Transactions')}</div>
                    <div className="divide-y divide-line rounded-xl border border-line text-sm">
                        {rows.map((r) => {
                            const p = patients.find((x) => x.id === r.patientId);
                            const late = acc.overdue.rows.find((o) => o.id === r.id);
                            return (
                                <div key={r.id} className={cx('flex items-start gap-2 px-3 py-2.5', late && 'bg-rose-50/60')}>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">
                                            {r.kind === 'consult' ? `${p?.name || L('রোগী', 'Patient')} · ${L(MODE[r.mode] || 'কনসাল্ট', MODE_EN[r.mode] || 'Consult')}` : r.kind === 'refund' ? L('ফেরত (ক্রেডিট)', 'Refund (credit)') : L(`শোধ — ${r.method || ''}`, `Paid — ${r.method === 'নগদ' ? 'Cash' : r.method || ''}`)}
                                        </div>
                                        <div className="text-xs text-muted">
                                            {shortDate(r.at)} {timeOf(r.at)} · {r.note}
                                            {late ? L(` · ${late.lateDays} দিন দেরি`, ` · ${late.lateDays} days late`) : ''}
                                        </div>
                                        {r.kind === 'payment' && r.status === 'sent' && (
                                            <div className="mt-1 flex items-center gap-2">
                                                <Badge tone="blue">{L('ডাক্তারের নিশ্চিত করা বাকি', 'Waiting for the doctor to confirm')}</Badge>
                                                {side === 'doctor' && (
                                                    <Button size="sm" variant="soft" onClick={() => doc_partnerReceived(doctorId, partnerId, { rowId: r.id })}>
                                                        {L('পেয়েছি', 'Received')}
                                                    </Button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div className="text-right">
                                        <div className={cx('font-semibold tabular-nums', r.amount < 0 && 'text-emerald-700')}>{r.amount < 0 ? `−${taka(-r.amount)}` : taka(r.amount)}</div>
                                        <div className="text-[11px] text-muted">{L('বাকি', 'Due')} {taka(Math.max(0, r.balance))}</div>
                                        {side === 'doctor' && r.kind === 'consult' && <div className={cx('text-[11px]', splitOf(r).rate ? 'text-amber-700' : 'text-emerald-700')}>{platformFeeText(splitOf(r))} · {L('নেট', 'Net')} {taka(splitOf(r).net)}</div>}
                                    </div>
                                </div>
                            );
                        })}
                        {!rows.length && <p className="p-4 text-center text-muted">{L('এখনো কোনো লেনদেন নেই', 'No transactions yet')}</p>}
                    </div>
                </div>
                <p className="text-xs text-muted">
                    {L('এই হিসাব শুধু বুকিংয়ের — ওষুধ বিক্রি বা রোগীর প্ল্যাটফর্ম পেমেন্টের সাথে মেশে না। প্ল্যাটফর্ম ফি (থাকলে) ডাক্তারের দিক থেকে কাটা হয়, ডাক্তারের প্ল্যান অনুযায়ী। ডাক্তার যোগ না দিলে ফেরত এই হিসাবেই আসে।', "This account is for bookings only — it never mixes with medicine sales or the patient's platform payments. The platform fee (if any) is taken from the doctor's side, by the doctor's plan. If the doctor does not join, the refund comes back to this account.")}
                </p>
            </div>
        </DetailDrawer>
    );
}

/** Payer side "শোধ করুন" — Modal (money decision). bKash / bank (demo). */
export function PayDueModal({ doctorId, partnerId, onClose }) {
    const st = useStore();
    const { doctors, doc_partnerPay, L } = st;
    const acc = partnerAccount(st, doctorId, partnerId);
    const [amt, setAmt] = useState(String(acc.overdue.amount || acc.due));
    const [method, setMethod] = useState('bKash');
    const doc = doctors.find((d) => d.id === doctorId);
    const n = Math.min(Number(amt) || 0, acc.due);
    return (
        <Modal
            open
            onClose={onClose}
            title={L('শোধ করুন', 'Pay')}
            subtitle={`${doc?.name} · ${L('বাকি', 'due')} ${taka(acc.due)}`}
            mobile="sheet"
            footer={
                <Button data-tour="pay-due-confirm" size="lg" className="w-full" disabled={!n} onClick={() => (doc_partnerPay(doctorId, partnerId, n, method), onClose())}>
                    {L(`${taka(n)} ${method}-এ পাঠান`, `Send ${taka(n)} by ${method === 'Bank' ? 'bank' : method}`)}
                </Button>
            }
        >
            <div className="space-y-3 text-sm">
                {acc.overdue.amount > 0 && (
                    <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-rose-900">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {taka(acc.overdue.amount)} {L('দেরি — শোধ করলে আবার বাকিতে বুকিং চালু হবে।', 'late — pay it and credit bookings turn back on.')}
                    </div>
                )}
                <Field label={L('টাকা', 'Amount')}>
                    <Input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, ''))} />
                </Field>
                <div className="flex flex-wrap gap-1.5">
                    {[acc.overdue.amount, acc.due].filter((x, i, a) => x > 0 && a.indexOf(x) === i).map((x) => (
                        <button key={x} type="button" onClick={() => setAmt(String(x))} className="min-h-9 rounded-full px-3 text-xs ring-1 ring-line">
                            {x === acc.due ? L('সব বাকি', 'All due') : L('দেরির অংশ', 'Late part')} {taka(x)}
                        </button>
                    ))}
                </div>
                <Segmented value={method} onChange={setMethod} options={[{ value: 'bKash', label: 'bKash' }, { value: 'Nagad', label: 'Nagad' }, { value: 'Bank', label: L('ব্যাংক', 'Bank') }]} />
                <p className="text-xs text-muted">{L('ডেমো — আসল অ্যাপে bKash/ব্যাংক পেজে কনফার্ম। ডাক্তার “পেয়েছি” দিলে দুই পক্ষের স্টেটমেন্টে মিলে যাবে।', 'Demo — the real app confirms on the bKash/bank page. Once the doctor taps “Received”, both statements match.')}</p>
            </div>
        </Modal>
    );
}

/** Payer's list of doctor accounts (pharmacy "ডাক্তার হিসাব", provider "আমার দেনা"). */
export function PayerAccounts({ partnerId }) {
    const st = useStore();
    const { doctors, doc_partners = [], doc_accountRows = [], L } = st;
    const [view, setView] = useState(null);
    const [pay, setPay] = useState(null);
    const docIds = [...new Set([...doc_partners.filter((p) => p.partnerId === partnerId).map((p) => p.doctorId), ...doc_accountRows.filter((r) => r.partnerId === partnerId).map((r) => r.doctorId)])];
    const list = docIds.map((id) => ({ d: doctors.find((x) => x.id === id), acc: partnerAccount(st, id, partnerId) })).filter((x) => x.d);
    const total = list.reduce((a, x) => a + x.acc.due, 0);
    return (
        <div data-tour="payer-accounts" className="space-y-3">
            <Card className="p-3.5 text-sm">
                {L(
                    <>বুকিংয়ের ফি ডাক্তারকে কীভাবে দেবেন: সাধারণত <b>আগে টাকা</b>। ডাক্তার ভেরিফায়েড পার্টনারের জন্য <b>বাকিতে</b> চালু করলে সীমার ভেতরে পরে শোধ — দেরি হলে আবার আগে টাকা। <b>চুক্তি</b> থাকলে তার শর্ত আর পার্টনার রেট চলে — যেকোনো পক্ষ প্রস্তাব দেয়, অন্য পক্ষ গ্রহণ করে।</>,
                    <>How to pay the doctor's booking fee: usually <b>pay first</b>. If the doctor turns on <b>credit</b> for a verified partner, pay later within the limit — late, and it is pay first again. With an <b>agreement</b>, its terms and partner rate apply — either side proposes, the other accepts.</>,
                )}
                <div className="mt-2 font-semibold">{L('মোট বাকি:', 'Total due:')} {taka(total)}</div>
            </Card>
            <div className="grid gap-2 md:grid-cols-2">
                {list.map(({ d, acc }) => (
                    <Card key={d.id} className="space-y-2 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <div className="font-medium">{d.name}</div>
                                <div className="text-xs text-muted">{d.specialty} · BMDC {d.bmdc}</div>
                            </div>
                            <div className={cx('text-lg font-semibold tabular-nums', acc.due ? 'text-amber-700' : 'text-emerald-700')}>{acc.due ? taka(acc.due) : L('মিটে গেছে', 'Settled')}</div>
                        </div>
                        <AccountBadges acc={acc} />
                        <LimitBar acc={acc} />
                        <AgreementCard doctorId={d.id} partnerId={partnerId} side="partner" />
                        <div className="grid grid-cols-2 gap-2">
                            <Button size="sm" variant="outline" onClick={() => setView(d.id)}>
                                {L('স্টেটমেন্ট', 'Statement')}
                            </Button>
                            <Button size="sm" disabled={!acc.due} onClick={() => setPay(d.id)}>
                                <HandCoins className="h-4 w-4" /> {L('শোধ করুন', 'Pay')}
                            </Button>
                        </div>
                    </Card>
                ))}
            </div>
            {!list.length && <p className="text-center text-sm text-muted">{L('কোনো ডাক্তারের সাথে হিসাব নেই', 'No account with any doctor')}</p>}
            {view && <StatementDrawer doctorId={view} partnerId={partnerId} side="payer" onClose={() => setView(null)} onPay={() => (setPay(view), setView(null))} />}
            {pay && <PayDueModal doctorId={pay} partnerId={partnerId} onClose={() => setPay(null)} />}
        </div>
    );
}
