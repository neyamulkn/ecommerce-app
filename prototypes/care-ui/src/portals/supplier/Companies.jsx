// কোম্পানির হিসাব — the distributor's account with each company depot (Beximco, Square…), without a paper book:
// কেনা (from "মাল তুলুন") − টাকা দেওয়া − দাবির ক্রেডিট = কোম্পানির পাওনা. Credit notes we already gave pharmacies for a
// company's medicines (returns, expiry) are collected automatically into one claim — one tap "দাবি পাঠান".

import { useState } from 'react';
import { Building2, Send, Wallet, CheckCircle2, FileText } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Segmented, Stat } from '../../ui/kit';
import { taka, fmtDate, fmtNum, cx } from '../../lib/format';
import { companyBook } from '../../mock/slices/supplierTrade';

const KIND = { return: ['ফেরত', 'Return'], expiry: ['মেয়াদ শেষ', 'Expired'], challan: ['চালান', 'Challan'], damage: ['ভাঙা', 'Broken'] };

export default function Companies() {
    const s = useStore();
    const { L } = s;
    const books = s.sup_profile.companies.map((c) => companyBook(s, c));
    const due = books.reduce((a, b) => a + b.due, 0);
    const toClaim = books.reduce((a, b) => a + b.unclaimedAmount, 0);
    const waiting = books.flatMap((b) => b.claims.filter((c) => c.status === 'sent'));
    return (
        <div>
            <PageHeader title="কোম্পানির হিসাব" en="Company accounts" subtitle={L('ডিপো থেকে কেনা, কোম্পানিকে টাকা, আর ফার্মেসির ফেরত/মেয়াদের দাবি — এক জায়গায়', 'Depot buying, payments to companies, and pharmacy return/expiry claims — in one place')} />
            <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                <Stat label={L('কোম্পানির পাওনা', 'Owed to companies')} value={taka(due)} tone="red" icon={Building2} />
                <Stat label={L('দাবি পাঠানো বাকি', 'Claims not sent')} value={taka(toClaim)} tone="amber" hint={L('ফার্মেসিকে ক্রেডিট দিয়েছেন, কোম্পানি থেকে নেননি', 'Credit given to pharmacies, not yet claimed from company')} />
                <Stat label={L('কোম্পানির উত্তরের অপেক্ষায়', 'Waiting for company reply')} value={fmtNum(waiting.length)} className="col-span-2 md:col-span-1" />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                {books.map((b) => <CompanyCard key={b.company} b={b} />)}
            </div>
        </div>
    );
}

function CompanyCard({ b }) {
    const { sup_payCompany, sup_claimCompany, sup_companyAnswer, medicineById, L } = useStore();
    const [pay, setPay] = useState(false);
    const [amount, setAmount] = useState('');
    const [method, setMethod] = useState('Bank');
    const [ref, setRef] = useState('');
    const [answer, setAnswer] = useState({}); // claimId → credit text
    const [showAll, setShowAll] = useState(false);
    return (
        <Card className="p-4">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <div className="text-lg font-semibold">{b.company}</div>
                    <div className="text-xs text-muted">{b.lastBuy ? L(`শেষ কেনা ${fmtDate(b.lastBuy)}`, `Last bought ${fmtDate(b.lastBuy)}`) : L('এখনো কেনা নেই', 'Nothing bought yet')}</div>
                </div>
                <div className="text-right">
                    <div className="text-xs text-muted">{L('কোম্পানির পাওনা', 'Owed to company')}</div>
                    <div className={cx('text-lg font-semibold tabular-nums', b.due > 0 ? 'text-rose-700' : 'text-emerald-700')}>{taka(b.due)}</div>
                </div>
            </div>

            {/* claims: auto-collected from credit notes given to pharmacies */}
            {b.unclaimed.length > 0 && (
                <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
                    <div className="font-medium">{L(`${fmtNum(b.unclaimed.length)}টা ফেরত/মেয়াদের ক্রেডিট দাবি করা হয়নি`, `${fmtNum(b.unclaimed.length)} return/expiry credits not claimed`)} · {taka(b.unclaimedAmount)}</div>
                    <ul className="mt-1 space-y-0.5 text-xs">
                        {b.unclaimed.slice(0, 4).map((n) => (
                            <li key={n.id}>{n.pharmacy} · {medicineById(n.medicineId)?.brand || ''} · {KIND[n.kind] ? L(...KIND[n.kind]) : n.kind} · {taka(n.amount)}</li>
                        ))}
                    </ul>
                    <Button className="mt-2 w-full" onClick={() => sup_claimCompany(b.company)}>
                        <Send className="h-4 w-4" /> {L(`${b.company}-এ দাবি পাঠান`, `Send claim to ${b.company}`)}
                    </Button>
                </div>
            )}
            {b.claims.filter((c) => c.status === 'sent').map((c) => (
                <div key={c.id} className="mt-3 rounded-xl border border-line p-3 text-sm">
                    <div className="flex justify-between gap-2">
                        <span>{L('দাবি', 'Claim')} {c.id} · {fmtDate(c.at)} · {L(`${fmtNum(c.notes.length)}টা`, `${fmtNum(c.notes.length)} items`)}</span>
                        <b className="tabular-nums">{taka(c.amount)}</b>
                    </div>
                    <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-2">
                        <Input inputMode="decimal" value={answer[c.id] ?? String(c.amount)} onChange={(e) => setAnswer({ ...answer, [c.id]: e.target.value })} aria-label={L('কোম্পানি কত ক্রেডিট দিল', 'Credit given by company')} />
                        <Button onClick={() => sup_companyAnswer(c.id, parseFloat(answer[c.id] ?? c.amount) || 0)}><CheckCircle2 className="h-4 w-4" /> {L('ক্রেডিট পেলাম', 'Got credit')}</Button>
                        <Button variant="outline" onClick={() => sup_companyAnswer(c.id, 0)}>{L('বাতিল', 'Rejected')}</Button>
                    </div>
                </div>
            ))}

            {/* pay the company */}
            {pay ? (
                <div className="mt-3 space-y-2 rounded-xl border border-line p-3">
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={L('কত টাকা', 'Amount')}><Input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={L(`পাওনা ${taka(b.due)}`, `Owed ${taka(b.due)}`)} /></Field>
                        <Field label={L('রেফারেন্স (DD / চেক)', 'Reference (DD / cheque)')}><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="DD-55821" /></Field>
                    </div>
                    <Segmented value={method} onChange={setMethod} options={[{ value: 'Bank', label: L('ব্যাংক / DD', 'Bank / DD') }, { value: 'Cash', label: L('নগদ', 'Cash') }, { value: 'bKash', label: 'bKash' }]} />
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" onClick={() => setPay(false)}>{L('বাতিল', 'Cancel')}</Button>
                        <Button disabled={!(parseFloat(amount) > 0)} onClick={() => { sup_payCompany({ company: b.company, amount: parseFloat(amount), method, ref }); setPay(false); setAmount(''); setRef(''); }}>{L('সেভ', 'Save')}</Button>
                    </div>
                </div>
            ) : (
                <Button variant="outline" className="mt-3 w-full" onClick={() => setPay(true)}><Wallet className="h-4 w-4" /> {L('কোম্পানিকে টাকা দিলাম', 'Paid the company')}</Button>
            )}

            {/* ledger */}
            {b.rows.length === 0 ? (
                <EmptyState compact tone="slate" icon={FileText} title={L('এখনো কোনো লেনদেন নেই', 'No entries yet')} text={L('"গুদামের স্টক → মাল তুলুন" দিলে এখানে কেনা উঠবে।', 'Buying shows here after "Godown stock → Stock in".')} />
            ) : (
                <ul className="mt-3 divide-y divide-line rounded-xl border border-line text-sm">
                    {(showAll ? b.rows : b.rows.slice(0, 5)).map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="min-w-0 truncate">{r.text} <span className="text-xs text-muted">· {fmtDate(r.at)}</span></span>
                            <b className={cx('shrink-0 tabular-nums', r.amount > 0 ? 'text-rose-700' : 'text-emerald-700')}>{r.amount > 0 ? '+' : '−'}{taka(Math.abs(r.amount))}</b>
                        </li>
                    ))}
                </ul>
            )}
            {b.rows.length > 5 && <button type="button" onClick={() => setShowAll(!showAll)} className="mt-1 min-h-11 text-sm text-brand-700">{showAll ? L('কম দেখান', 'Show less') : L(`সব ${fmtNum(b.rows.length)}টা দেখুন`, `See all ${fmtNum(b.rows.length)}`)}</button>}
            {b.claims.some((c) => c.status !== 'sent') && (
                <div className="mt-2 flex flex-wrap gap-1">
                    {b.claims.filter((c) => c.status !== 'sent').map((c) => <Badge key={c.id} tone={c.status === 'credited' ? 'green' : 'red'}>{c.id}: {c.status === 'credited' ? L(`ক্রেডিট ${taka(c.credit)}`, `Credit ${taka(c.credit)}`) : L('বাতিল', 'Rejected')}</Badge>)}
                </div>
            )}
        </Card>
    );
}
