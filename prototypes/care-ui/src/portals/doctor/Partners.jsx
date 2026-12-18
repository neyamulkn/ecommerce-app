// পার্টনার ও বাকি (CARE_BRIEF_2 §A) — who may book me on account.
// Doctor sets per partner: বাকিতে বুকিং চালু/বন্ধ, সীমা (৳), শোধের সময় (সাপ্তাহিক/মাসিক). New / unverified partners can't be enabled.
// Over limit or overdue → their next booking falls back to "আগে টাকা দিন". Statement (DetailDrawer) is the same one the partner sees.
// "আমি যাদের দেব" = the payer side (a provider or a referring doctor booking other doctors).
// Each partner row also carries the agreement card (ui/PartnerAgreement.jsx): terms, partner rate, proposals, "কথা বলুন" chat.

import { useState } from 'react';
import { Handshake, Store, UserRound, Stethoscope, Settings2, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, CheckRow, ChipTabs, EmptyState, Field, FormPopover, Input, PageHeader, Segmented, Stat } from '../../ui/kit';
import { cx, digits, taka } from '../../lib/format';
import { useDoc } from './lib';
import { BOOKER_BN, activeAgreement, doctorPlanOf, partnerAccount, ratePct } from '../../mock/slices/doctor';
import { AccountBadges, LimitBar, PayerAccounts, StatementDrawer } from '../../ui/BookingAccount';
import { AgreementCard } from '../../ui/PartnerAgreement';

const ICON = { pharmacy: Store, provider: UserRound, doctor: Stethoscope };

export default function Partners() {
    const st = useDoc();
    const { me, isProvider, doc_partners = [], L } = st;
    const [tab, setTab] = useState(isProvider ? 'payable' : 'partners');
    const [view, setView] = useState(null);
    const mine = doc_partners.filter((p) => p.doctorId === me.id);
    const accs = mine.map((p) => partnerAccount(st, me.id, p.partnerId));
    const due = accs.reduce((a, x) => a + x.due, 0);
    const overdue = accs.reduce((a, x) => a + x.overdue.amount, 0);
    const toConfirm = accs.reduce((a, x) => a + x.pendingConfirm, 0);
    const plan = doctorPlanOf(st, me.id);

    return (
        <div>
            <PageHeader title={isProvider ? 'ডাক্তারের হিসাব' : 'পার্টনার ও বাকি'} en={isProvider ? 'Doctor accounts' : 'Partners & credit'} subtitle={isProvider ? L('যেসব ডাক্তারকে বুক করেন — তাদের হিসাব, বাকি আর শোধ', 'Doctors you book — their accounts, dues and payments') : L('কে আপনাকে বাকিতে বুক করতে পারবে — চুক্তি, পার্টনার রেট, সীমা, স্টেটমেন্ট', 'Who can book you on credit — agreement, partner rate, limit, statement')} />
            {!isProvider && (
                <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
                    <Stat label={L('পার্টনারদের কাছে পাবো', 'Due from partners')} value={taka(due)} tone="amber" />
                    <Stat label={L('দেরি (ব্লকড)', 'Overdue (blocked)')} value={taka(overdue)} tone={overdue ? 'red' : 'default'} />
                    <Stat label={L('“পেয়েছি” বাকি', '“Received” pending')} value={taka(toConfirm)} tone="brand" />
                    <Stat label={L('প্ল্যাটফর্ম ফি', 'Platform fee')} value={plan.rate ? ratePct(plan.rate) : L('ফি নেই', 'No fee')} hint={plan.name} />
                </div>
            )}
            {!isProvider && (
                <ChipTabs
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: 'partners', label: L('আমার পার্টনার (পাবো)', 'My partners (receivable)'), count: digits(mine.length) },
                        { value: 'payable', label: L('আমি যাদের দেব', 'I pay') },
                    ]}
                />
            )}

            {tab === 'partners' && (
                <div data-tour="doc-partners" className="grid gap-2 md:grid-cols-2">
                    {accs.map((acc) => {
                        const I = ICON[acc.type] || Handshake;
                        return (
                            <Card key={acc.partner.id} className="space-y-2 p-3.5">
                                <div className="flex items-start gap-3">
                                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                        <I className="h-5 w-5" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1 font-medium">
                                            {acc.name} {acc.partner.verified && <ShieldCheck className="h-4 w-4 text-sky-600" aria-label={L('ভেরিফায়েড', 'Verified')} />}
                                        </div>
                                        <div className="text-xs text-muted">
                                            {BOOKER_BN[acc.type]} {acc.partner.note ? `· ${acc.partner.note}` : ''}
                                        </div>
                                    </div>
                                    <div className={cx('text-right text-lg font-semibold tabular-nums', acc.due ? 'text-amber-700' : 'text-emerald-700')}>{taka(acc.due || 0)}</div>
                                </div>
                                <AccountBadges acc={acc} />
                                <LimitBar acc={acc} />
                                <AgreementCard doctorId={me.id} partnerId={acc.partner.partnerId} side="doctor" />
                                {/* An agreement in force sets the credit terms — then "বাকি সেটিং" is replaced by the agreement card above. */}
                                <div className={cx('grid gap-2', !activeAgreement(st, me.id, acc.partner.partnerId) && 'grid-cols-2')}>
                                    {!activeAgreement(st, me.id, acc.partner.partnerId) && <CreditSetting acc={acc} doctorId={me.id} />}
                                    <Button data-tour="doc-partner-statement" variant="outline" onClick={() => setView(acc.partner.partnerId)}>
                                        {L('স্টেটমেন্ট', 'Statement')}
                                    </Button>
                                </div>
                            </Card>
                        );
                    })}
                    {!accs.length && (
                        <div className="md:col-span-2">
                            <EmptyState icon={Handshake} title={L('এখনো কোনো পার্টনার নেই', 'No partners yet')} text={L('ফার্মেসি বা পল্লী চিকিৎসক আপনার সাথে যুক্ত হলে এখানে আসবে।', 'Pharmacies or village doctors appear here once they connect with you.')} />
                        </div>
                    )}
                </div>
            )}

            {tab === 'payable' && <PayerAccounts partnerId={me.id} />}

            <p className="mt-4 text-center text-xs text-muted">{L('রোগী কখনো বাকিতে নয় — বুকিংয়ের সময়ই টাকা দেন। পার্টনারের হিসাব ওষুধ বিক্রির সাথে মেশে না।', 'Patients never get credit — they pay when booking. Partner accounts never mix with medicine sales.')} {plan.rate ? L(`প্ল্যাটফর্ম ফি আপনার পাওনা থেকে কাটা হয় — ${plan.name} প্ল্যানে ${ratePct(plan.rate)}; পার্টনার শুধু আপনার ফি দেয়।`, `The platform fee is taken from your earnings — ${ratePct(plan.rate)} on the ${plan.name} plan; the partner pays only your fee.`) : L(`${plan.name} প্ল্যানে আপনার প্ল্যাটফর্ম ফি নেই।`, `No platform fee on the ${plan.name} plan.`)}</p>

            {view && <StatementDrawer doctorId={me.id} partnerId={view} side="doctor" onClose={() => setView(null)} />}
        </div>
    );
}

/** FormPopover: বাকিতে বুকিং চালু/বন্ধ · সীমা · শোধের সময়. Disabled credit for unverified / unconnected partners. */
function CreditSetting({ acc, doctorId }) {
    const { doc_setPartner, L } = useDoc();
    const p = acc.partner;
    const [f, setF] = useState({ credit: p.credit, limit: String(p.limit || 0), cycle: p.cycle || 'weekly' });
    const can = p.verified && p.connected;
    return (
        <FormPopover
            title={L(`বাকি — ${acc.name}`, `Credit — ${acc.name}`)}
            placement="bottom-start"
            width={320}
            onOpenChange={(o) => o && setF({ credit: p.credit, limit: String(p.limit || 0), cycle: p.cycle || 'weekly' })}
            onSave={() => doc_setPartner(doctorId, p.partnerId, { credit: can && f.credit, limit: Number(f.limit) || 0, cycle: f.cycle })}
            footerNote={!can ? <p className="text-[11px] text-amber-800">{L('নতুন / ভেরিফায়েড নয় এমন পার্টনারের জন্য বাকি চালু করা যায় না — আগে টাকা।', 'Credit cannot be turned on for new / unverified partners — pay first.')}</p> : <p className="text-[11px] text-muted">{L('সীমা পার হলে বা দেরি হলে পরের বুকিং নিজে থেকে আগে টাকায় যাবে।', 'Over the limit or overdue, the next booking switches to pay-first by itself.')}</p>}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} data-tour="doc-partner-credit" variant="soft">
                    <Settings2 className="h-4 w-4" /> {L('বাকি সেটিং', 'Credit settings')}
                </Button>
            )}
        >
            <div className="space-y-3">
                <CheckRow className="-mx-3" label={L('বাকিতে বুকিং চালু', 'Booking on credit on')} disabled={!can} checked={!!f.credit && can} onChange={(on) => setF({ ...f, credit: on })} />
                <Field label={L('সীমা (৳)', 'Limit (৳)')}>
                    <Input inputMode="numeric" disabled={!can || !f.credit} value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value.replace(/\D/g, '') })} />
                </Field>
                <div className={cx((!can || !f.credit) && 'pointer-events-none opacity-50')}>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('শোধের সময়', 'Payment cycle')}</div>
                    <Segmented value={f.cycle} onChange={(v) => setF({ ...f, cycle: v })} options={[{ value: 'weekly', label: L('সাপ্তাহিক', 'Weekly') }, { value: 'monthly', label: L('মাসিক', 'Monthly') }]} />
                </div>
                {!p.verified && <Badge tone="amber">{L('ভেরিফায়েড নয়', 'Not verified')}</Badge>}
            </div>
        </FormPopover>
    );
}
