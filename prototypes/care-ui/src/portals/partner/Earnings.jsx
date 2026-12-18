// Commissions (earned only after paid conversion; pending → approved) and bKash payouts.

import { useState } from 'react';
import { Banknote, Coins, Store, Repeat, Trophy, CheckCircle2, Wallet } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Button, Field, FormPopover, Input, PageHeader, Stat, StatusBadge } from '../../ui/kit';
import { taka, fmtDate, fmtNum, fmtTime } from '../../lib/format';
import { DataTable, Note } from '../admin/common';
import { payoutBalance } from './util';
import { rulesOf, firstCommission, monthlyShare, kindOf, KIND_BN } from '../../lib/partnerEarnings';
import IncomeCard from './IncomeCard';

const CS = { pending: { bn: 'অ্যাডমিনের অনুমোদন বাকি', en: 'Pending', tone: 'amber' }, approved: { bn: 'অনুমোদিত', en: 'Approved', tone: 'green' }, paid: { bn: 'হাতে পেয়েছেন', en: 'Paid', tone: 'brand' } };
const PS = { paid: { bn: 'পাঠানো হয়েছে', en: 'Paid', tone: 'green' }, requested: { bn: 'অনুরোধ করা', en: 'Requested', tone: 'amber' } };

export function Commissions() {
    const s = useStore();
    const { ptn_commissions: rows } = s;
    const r = rulesOf(s);
    const sum = (st) => rows.filter((c) => c.status === st).reduce((a, c) => a + c.amount, 0);
    return (
        <div>
            <PageHeader title="কমিশন" en="Commissions" subtitle="আপনার আনা দোকান টাকা দিলে আপনার আয়" />
            {/* the 3 income parts as pictures; numbers from lib/partnerEarnings (Admin's rates) */}
            <HowItWorks
                id="partner-commissions"
                title="আয়ের ৩ ভাগ"
                steps={[
                    { icon: Store, t: 'নতুন দোকান', sub: `প্রথম মাসের ${fmtNum(r.firstPct)}%` },
                    { icon: Repeat, t: 'মাসিক ভাগ', sub: `${fmtNum(r.monthlyPct)}% · ${fmtNum(r.monthlyMonths)} মাস` },
                    { icon: Trophy, t: 'লক্ষ্য বোনাস', sub: r.slabs.map((x) => `${fmtNum(x.shops)}টায় ${taka(x.bonus)}`).join(' · ') },
                ]}
                note={`যেমন Starter ৳৫০০-এর দোকান: প্রথম মাসে ${taka(firstCommission(500, r))}, এরপর প্রতি মাসে ${taka(monthlyShare(500, r))}`}
            />
            <IncomeCard />
            <Note>
                টাকা জমা হলেই নিজে থেকে অনুমোদিত (ইনভয়েসই প্রমাণ)। ট্রায়ালে কমিশন নেই; রোগী ভিজিট, ডাক্তার বুকিং বা ওষুধ বিক্রিতে কখনো কমিশন নেই।
            </Note>
            <div className="my-3 grid grid-cols-3 gap-3">
                <Stat label="অনুমোদন বাকি" value={taka(sum('pending'))} tone="amber" />
                <Stat label="অনুমোদিত" value={taka(sum('approved'))} tone="green" />
                <Stat label="হাতে পেয়েছেন" value={taka(sum('paid'))} />
            </div>
            <DataTable
                rows={rows}
                empty={{ icon: Coins, title: 'এখনো কোনো কমিশন নেই', text: 'আপনার আনা কোনো ফার্মেসি টাকা দিলে এখানে কমিশন দেখাবে।', actionLabel: 'আমার ফার্মেসি', to: '/partner/pharmacies' }}
                columns={[
                    { key: 'name', label: 'ফার্মেসি', render: (c) => <span className="font-medium">{c.name}</span> },
                    { key: 'kind', label: 'ধরন', render: (c) => <span className="whitespace-nowrap text-sm">{KIND_BN[kindOf(c)]}</span> },
                    { key: 'plan', label: 'প্ল্যান' },
                    { key: 'at', label: 'তারিখ', render: (c) => fmtDate(c.at) },
                    { key: 'amount', label: 'কমিশন', render: (c) => <b>{taka(c.amount)}</b> },
                    { key: 'proof', label: 'প্রমাণ', render: (c) => (c.invoiceId ? <span className="font-mono text-xs">{c.invoiceId}</span> : <span className="text-xs text-muted">—</span>) },
                    { key: 'status', label: 'অবস্থা', render: (c) => <StatusBadge status={c.status} map={CS} /> },
                ]}
            />
        </div>
    );
}

export function Payouts() {
    const s = useStore();
    const { ptn_payouts, ptn_profile, ptn_requestPayout } = s;
    const bal = payoutBalance(s);
    const [amount, setAmount] = useState('');
    const n = parseFloat(amount) || 0;
    // bKash number changed lately → no payout until the 48-hour hold ends (ptn_profile.payoutHoldUntil)
    const hold = ptn_profile.payoutHoldUntil && new Date(ptn_profile.payoutHoldUntil) > new Date() ? ptn_profile.payoutHoldUntil : null;
    return (
        <div>
            <PageHeader
                title="টাকা তোলা"
                en="Payouts"
                subtitle="অনুমোদিত কমিশন bKash-এ তুলুন"
                primary={
                    <FormPopover
                        title="টাকা তোলার অনুরোধ"
                        placement="bottom-end"
                        onOpenChange={(o) => o && setAmount(String(bal))}
                        saveText={`${taka(n)} তোলার অনুরোধ পাঠান`}
                        saveDisabled={n <= 0 || n > bal}
                        onSave={() => ptn_requestPayout(n)}
                        trigger={({ ref, props }) => <Button ref={ref} {...props} disabled={bal <= 0 || !!hold}><Banknote className="h-4 w-4" /> bKash-এ তুলুন</Button>}
                    >
                        <div className="space-y-3">
                            <Field label="টাকা" hint={`সর্বোচ্চ ${taka(bal)}`}><Input autoFocus data-autofocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
                            <p className="text-xs text-muted">bKash {ptn_profile.bkash}-এ পাঠানো হবে। হিসাব বিভাগ যাচাইয়ের পর সাধারণত ২ কর্মদিবস।</p>
                        </div>
                    </FormPopover>
                }
            />
            <HowItWorks
                id="partner-payouts"
                steps={[
                    { icon: CheckCircle2, t: 'কমিশন অনুমোদিত' },
                    { icon: Banknote, t: 'তোলার অনুরোধ' },
                    { icon: Wallet, t: 'bKash-এ টাকা', sub: 'সাধারণত ২ কর্মদিবস' },
                ]}
                note="bKash নম্বর বদলালে ৪৮ ঘণ্টা টাকা তোলা বন্ধ থাকে — আপনার টাকা নিরাপদ রাখতে"
            />
            {hold && (
                <Note tone="amber">
                    bKash নম্বর বদলানো হয়েছে — নিরাপত্তার জন্য <b>{fmtDate(hold)} {fmtTime(hold)}</b> পর্যন্ত টাকা তোলা বন্ধ। নম্বর আপনি না বদলে থাকলে এখনই সাপোর্টে ফোন করুন।
                </Note>
            )}
            <div className="mb-3 grid grid-cols-2 gap-3">
                <Stat label="তোলা যাবে" value={taka(bal)} tone="green" />
                <Stat label="bKash নম্বর" value={ptn_profile.bkash} hint="প্রোফাইল থেকে বদলান" />
            </div>
            <DataTable
                rows={ptn_payouts}
                empty={{ icon: Banknote, title: 'এখনো টাকা তোলা হয়নি', text: 'কমিশন অনুমোদিত হলে উপরের “bKash-এ তুলুন” চাপুন।' }}
                columns={[
                    { key: 'id', label: 'নম্বর', render: (p) => <span className="font-mono text-xs">{p.id}</span> },
                    { key: 'amount', label: 'টাকা', render: (p) => <b>{taka(p.amount)}</b> },
                    { key: 'to', label: 'কোথায়', render: (p) => `${p.method} ${p.to}` },
                    { key: 'trx', label: 'TrxID', render: (p) => (p.trx ? <span className="font-mono text-xs">{p.trx}</span> : <span className="text-xs text-muted">—</span>) },
                    { key: 'at', label: 'তারিখ', render: (p) => fmtDate(p.at) },
                    { key: 'status', label: 'অবস্থা', render: (p) => <StatusBadge status={p.status === 'paid' ? 'paid' : 'requested'} map={PS} /> },
                ]}
            />
        </div>
    );
}
