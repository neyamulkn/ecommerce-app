// Doctor ↔ pharmacy / doctor agreements + basic partner chat (docs/growth-marketplace.md §1–2).
// Same pieces on both sides: doctor "পার্টনার ও বাকি" (side="doctor") and the payer "ডাক্তার হিসাব" (side="partner").
// Overlays: details = DetailDrawer, propose = FormDrawer, chat = Drawer — one at a time (the card swaps them, never stacks).

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Handshake, History, MessageCircle, Pause, Play, Send, ShieldAlert } from 'lucide-react';
import { useStore } from '../mock/store';
import { Badge, Button, DetailDrawer, Drawer, Field, FormDrawer, Input, Segmented } from './kit';
import { cx, digits, fmtDate, fmtTime, taka, localDay, lx } from '../lib/format';
import { AG_STATUS, CREDIT_MODE, CYCLE, RATE_TYPES, activeAgreement, agreementStatus, agreementsOf, partnerAccount, partnerName, pendingAgreement } from '../mock/slices/doctor';
import { patientDataIn } from '../mock/slices/growth';

const RATE_BN = { video: 'ভিডিও', review: 'কেস রিভিউ', chamber: 'চেম্বার' };
// English labels for the slice's Bangla maps (picked at render, so the language switch applies).
const RATE_EN = { video: 'Video', review: 'Case review', chamber: 'Chamber' };
const RATE_TYPE_EN = { video: 'Video / audio', review: 'Case review', chamber: 'Chamber' };
const CREDIT_EN = { prepay: 'Pay first', limit: 'Up to a limit', open: 'No limit' };
const CYCLE_EN = { weekly: 'Weekly', monthly: 'Monthly' };
const STATUS_EN = { proposed: 'Proposed', active: 'Active', expired: 'Expired', closed: 'Closed' };
const creditLabel = (k) => lx(CREDIT_MODE[k], CREDIT_EN[k] || CREDIT_MODE[k]);
const cycleLabel = (k) => lx(CYCLE[k]?.bn || '', CYCLE_EN[k] || CYCLE[k]?.bn || '');
const statusLabel = (key) => lx(AG_STATUS[key]?.bn, STATUS_EN[key] || AG_STATUS[key]?.bn);

/** Names for one relation, seen from `side`. */
function useParties(doctorId, partnerId, side) {
    const st = useStore();
    const doc = (st.doctors || []).find((d) => d.id === doctorId);
    const pName = partnerName(st, partnerId);
    return { st, doc, pName, other: side === 'doctor' ? pName : doc?.name || lx('ডাক্তার', 'Doctor'), nameOf: (by) => (by === 'doctor' ? doc?.name || lx('ডাক্তার', 'Doctor') : pName) };
}

/** "সীমা ছাড়া · মাসিক" */
const termsLine = (a) => `${creditLabel(a.creditMode)}${a.creditMode === 'limit' ? ` ${taka(a.limit)}` : ''} · ${lx('শোধ', 'pay')} ${cycleLabel(a.cycle)}`;

/** Partner rates as "ভিডিও ৳৭০০ → ৳৪০০" chips. */
function Rates({ a, doc }) {
    const list = Object.entries(a.rates || {}).filter(([, v]) => Number(v) > 0);
    if (!list.length) return <span className="text-xs text-muted">{lx('পার্টনার রেট নেই — প্রকাশিত ফি', 'No partner rate — published fee')}</span>;
    return (
        <div className="flex flex-wrap gap-1">
            {list.map(([k, v]) => (
                <span key={k} className="rounded-full bg-white px-2 py-0.5 text-xs ring-1 ring-line">
                    {lx(RATE_BN[k], RATE_EN[k])} <s className="text-muted">{taka(doc?.fees?.[k] ?? 0)}</s> → <b>{taka(v)}</b>
                </span>
            ))}
        </div>
    );
}

/** The 30-day alert for "সীমা ছাড়া" + one-tap pause (doctor) / pay hint (partner). */
function OldDueAlert({ acc, ag, side, onPause }) {
    const { L } = useStore();
    if (!ag || ag.creditMode !== 'open') return null;
    if (ag.paused)
        return (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 ring-1 ring-amber-200">
                <Pause className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">{L('বাকি থামানো — নতুন বুকিং আগে টাকায়', 'Credit paused — new bookings pay first')}{acc.old30.amount ? L(`। পুরনো বাকি ${taka(acc.old30.amount)}`, `. Old due ${taka(acc.old30.amount)}`) : ''}</span>
                {side === 'doctor' && (
                    <Button size="sm" variant="soft" onClick={() => onPause(false)}>
                        <Play className="h-4 w-4" /> {L('আবার চালু', 'Resume')}
                    </Button>
                )}
            </div>
        );
    if (!acc.old30.amount) return null;
    return (
        <div data-tour="agreement-old-due" className="flex flex-wrap items-center gap-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-900 ring-1 ring-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">
                <b>{taka(acc.old30.amount)}</b> {L(`বাকি ৩০ দিনের বেশি (${digits(acc.old30.days)} দিন) — দুই পক্ষকে জানানো হয়েছে।`, `due for over 30 days (${acc.old30.days} days) — both sides were told.`)} {side === 'doctor' ? L('চাইলে এক ট্যাপে বাকি থামান।', 'Pause credit in one tap if you want.') : L('শোধ করুন, নইলে ডাক্তার বাকি থামাতে পারেন।', 'Please pay, or the doctor may pause credit.')}
            </span>
            {side === 'doctor' && (
                <Button size="sm" variant="danger" onClick={() => onPause(true)}>
                    <Pause className="h-4 w-4" /> {L('বাকি থামান', 'Pause credit')}
                </Button>
            )}
        </div>
    );
}

/** A pending proposal: accept in one tap (other side) or withdraw (own). */
function ProposalBox({ ag, side, nameOf, doc, compact }) {
    const { gr_acceptAgreement, gr_declineAgreement, L } = useStore();
    const mine = ag.proposedBy === side;
    return (
        <div className="space-y-1.5 rounded-lg bg-sky-50 p-2.5 text-xs text-sky-950 ring-1 ring-sky-200">
            <div className="font-semibold">
                {mine ? L('আপনার প্রস্তাব', 'Your proposal') : L(`${nameOf(ag.proposedBy)}-এর প্রস্তাব`, `${nameOf(ag.proposedBy)}'s proposal`)} v{ag.version} · {fmtDate(ag.proposedAt)}
            </div>
            <div>{termsLine(ag)}</div>
            <Rates a={ag} doc={doc} />
            {!compact && ag.note && <p className="text-sky-900/80">“{ag.note}”</p>}
            {mine ? (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="flex-1">{L('অপেক্ষায় — অন্য পক্ষ গ্রহণ করলে চালু হবে', 'Waiting — starts when the other side accepts')}</span>
                    <Button size="sm" variant="ghost" onClick={() => gr_declineAgreement(ag.id, side)}>
                        {L('ফিরিয়ে নিন', 'Withdraw')}
                    </Button>
                </div>
            ) : (
                <div className="grid grid-cols-[1fr_auto] gap-2">
                    <Button data-tour="agreement-accept" size="sm" onClick={() => gr_acceptAgreement(ag.id, side)}>
                        <CheckCircle2 className="h-4 w-4" /> {L('মেনে নিন', 'Accept')}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => gr_declineAgreement(ag.id, side)}>
                        {L('না', 'No')}
                    </Button>
                </div>
            )}
        </div>
    );
}

/** Agreement block inside a partner row: status, terms, alerts, pending proposal, "কথা বলুন" + "চুক্তি". */
export function AgreementCard({ doctorId, partnerId, side }) {
    const { st, doc, nameOf } = useParties(doctorId, partnerId, side);
    const { L } = st;
    const [open, setOpen] = useState(null); // 'detail' | 'form' | 'chat'
    const ag = activeAgreement(st, doctorId, partnerId);
    const pend = pendingAgreement(st, doctorId, partnerId);
    const any = agreementsOf(st, doctorId, partnerId).length > 0;
    const acc = partnerAccount(st, doctorId, partnerId);
    const unread = pend && pend.proposedBy !== side;
    // accepted but starting later (future start date)
    const upcoming = !ag && agreementsOf(st, doctorId, partnerId).find((a) => agreementStatus(a) === 'active');
    return (
        <div data-tour="partner-agreement" className="space-y-2 rounded-xl border border-line bg-slate-50/60 p-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-1.5">
                <Handshake className="h-4 w-4 text-brand-700" />
                <span className="font-medium">{L('চুক্তি', 'Agreement')}</span>
                {ag ? <Badge tone="green">{L('চালু', 'Active')} · v{ag.version}</Badge> : upcoming ? <Badge tone="blue">v{upcoming.version} {L('শুরু', 'starts')} {fmtDate(upcoming.startsAt)}</Badge> : <Badge>{L('চুক্তি নেই', 'No agreement')}</Badge>}
                {ag?.paused && <Badge tone="amber">{L('বাকি থামানো', 'Credit paused')}</Badge>}
                {pend && <Badge tone="blue">{L('নতুন প্রস্তাব', 'New proposal')}</Badge>}
            </div>
            {ag && (
                <div className="space-y-1">
                    <div className="text-xs text-slate-700">{termsLine(ag)}{ag.endsAt ? L(` · ${fmtDate(ag.endsAt)} পর্যন্ত`, ` · until ${fmtDate(ag.endsAt)}`) : ''}</div>
                    <Rates a={ag} doc={doc} />
                </div>
            )}
            <OldDueAlert acc={acc} ag={ag} side={side} onPause={(p) => st.gr_pauseAgreement(ag.id, p)} />
            {pend && <ProposalBox ag={pend} side={side} nameOf={nameOf} doc={doc} compact />}
            <div className="grid grid-cols-2 gap-2">
                <Button data-tour="partner-chat-open" size="sm" variant="outline" onClick={() => setOpen('chat')}>
                    <MessageCircle className="h-4 w-4" /> {L('কথা বলুন', 'Chat')}
                </Button>
                <Button data-tour="agreement-open" size="sm" variant={unread ? 'primary' : 'soft'} onClick={() => setOpen(any ? 'detail' : 'form')}>
                    {any ? L('চুক্তি দেখুন', 'View agreement') : L('চুক্তির প্রস্তাব', 'Propose agreement')}
                </Button>
            </div>
            {open === 'detail' && <AgreementDrawer doctorId={doctorId} partnerId={partnerId} side={side} onClose={() => setOpen(null)} onPropose={() => setOpen('form')} />}
            {open === 'form' && <AgreementForm doctorId={doctorId} partnerId={partnerId} side={side} onClose={() => setOpen(null)} />}
            {open === 'chat' && <PartnerChat doctorId={doctorId} partnerId={partnerId} side={side} onClose={() => setOpen(null)} />}
        </div>
    );
}

/** DetailDrawer: terms in force, 30-day rule + pause, pending proposal, immutable version history. */
export function AgreementDrawer({ doctorId, partnerId, side, onClose, onPropose }) {
    const { st, doc, other, nameOf } = useParties(doctorId, partnerId, side);
    const { L } = st;
    const ag = activeAgreement(st, doctorId, partnerId);
    const pend = pendingAgreement(st, doctorId, partnerId);
    const all = agreementsOf(st, doctorId, partnerId);
    const acc = partnerAccount(st, doctorId, partnerId);
    return (
        <DetailDrawer
            open
            onClose={onClose}
            wide
            title={`${L('চুক্তি', 'Agreement')} — ${other}`}
            subtitle={L('দুই পক্ষ একই চুক্তি দেখে · ইতিহাস বদলানো যায় না', 'Both sides see the same agreement · history cannot be changed')}
            badges={[ag ? { tone: 'green', label: `${L('চালু', 'Active')} v${ag.version}` } : { label: L('চালু চুক্তি নেই', 'No active agreement') }, ...(pend ? [{ tone: 'blue', label: `${L('প্রস্তাব', 'Proposal')} v${pend.version}` }] : [])]}
            actions={[
                { label: ag ? L('বদলের প্রস্তাব দিন', 'Propose a change') : L('চুক্তির প্রস্তাব দিন', 'Propose an agreement'), icon: Handshake, onClick: () => (onClose(), onPropose()) },
                ...(ag ? [{ label: L('চুক্তি বন্ধ', 'Close agreement'), variant: 'outline', danger: true, confirm: { title: L('চুক্তি বন্ধ করবেন?', 'Close the agreement?'), body: L('পার্টনার রেট ও বাকি বন্ধ হবে — নতুন বুকিং প্রকাশিত ফি-তে, আগে টাকায়। পুরনো বাকি স্টেটমেন্টে থাকবে।', 'Partner rates and credit stop — new bookings at the published fee, paid first. Old dues stay in the statement.'), confirmText: L('হ্যাঁ, বন্ধ করুন', 'Yes, close it') }, onClick: () => st.gr_closeAgreement(ag.id, side) }] : []),
            ]}
        >
            <div className="space-y-4 text-sm">
                {ag ? (
                    <div className="space-y-2 rounded-xl border border-line p-3">
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <div className="text-xs text-muted">{L('বাকির ধরন', 'Credit type')}</div>
                                <div className="font-semibold">{creditLabel(ag.creditMode)}{ag.creditMode === 'limit' ? ` · ${taka(ag.limit)}` : ''}</div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">{L('শোধের সময়', 'Payment cycle')}</div>
                                <div className="font-semibold">{cycleLabel(ag.cycle)}</div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">{L('মেয়াদ', 'Term')}</div>
                                <div className="font-semibold">{L(`${fmtDate(ag.startsAt)} থেকে ${ag.endsAt ? fmtDate(ag.endsAt) : 'চলবে'}`, `${fmtDate(ag.startsAt)} to ${ag.endsAt ? fmtDate(ag.endsAt) : 'ongoing'}`)}</div>
                            </div>
                            <div>
                                <div className="text-xs text-muted">{L('এখন বাকি', 'Due now')}</div>
                                <div className="font-semibold tabular-nums">{taka(acc.due)}</div>
                            </div>
                        </div>
                        <div>
                            <div className="mb-1 text-xs text-muted">{L('পার্টনার রেট (রোগীর দাম কমে)', 'Partner rate (patient pays less)')}</div>
                            <Rates a={ag} doc={doc} />
                        </div>
                        <OldDueAlert acc={acc} ag={ag} side={side} onPause={(p) => st.gr_pauseAgreement(ag.id, p)} />
                        {ag.creditMode === 'open' && !acc.old30.amount && !ag.paused && (
                            <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900">
                                <CheckCircle2 className="h-4 w-4 shrink-0" /> {L(`৩০ দিনের বেশি পুরনো বাকি নেই। থাকলে দুই পক্ষকে জানানো হবে${side === 'doctor' ? ', আপনি এক ট্যাপে থামাতে পারবেন' : ''}।`, `No dues older than 30 days. If any, both sides are told${side === 'doctor' ? ' and you can pause in one tap' : ''}.`)}
                                {side === 'doctor' && (
                                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => st.gr_pauseAgreement(ag.id, true)}>
                                        <Pause className="h-4 w-4" /> {L('থামান', 'Pause')}
                                    </Button>
                                )}
                            </p>
                        )}
                    </div>
                ) : (
                    <p className="rounded-xl bg-slate-50 p-3 text-slate-700">{L('এখনো চালু চুক্তি নেই — বুকিং প্রকাশিত ফি-তে, ডাক্তারের বাকি সেটিং অনুযায়ী।', 'No active agreement yet — bookings at the published fee, by the doctor’s credit setting.')}</p>
                )}

                {pend && <ProposalBox ag={pend} side={side} nameOf={nameOf} doc={doc} />}

                <div>
                    <div className="mb-2 flex items-center gap-1.5 text-[15px] font-semibold">
                        <History className="h-4 w-4" /> {L('ইতিহাস (সব ভার্সন)', 'History (all versions)')}
                    </div>
                    <ol className="space-y-2">
                        {all.map((a) => {
                            const sKey = agreementStatus(a);
                            const stt = AG_STATUS[sKey];
                            return (
                                <li key={a.id} className="rounded-xl border border-line p-3">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <b>v{a.version}</b>
                                        <Badge tone={stt.tone}>{statusLabel(sKey)}</Badge>
                                        <span className="text-xs text-muted">{L('প্রস্তাব', 'Proposed by')}: {nameOf(a.proposedBy)}</span>
                                    </div>
                                    <div className="mt-1 text-xs text-slate-700">{termsLine(a)}</div>
                                    <div className="mt-1">
                                        <Rates a={a} doc={doc} />
                                    </div>
                                    <ul className="mt-2 space-y-0.5 border-l-2 border-line pl-2 text-[11px] text-muted">
                                        {(a.log || []).map((l, i) => (
                                            <li key={i}>
                                                {fmtDate(l.at)} {fmtTime(l.at)} · {l.by}: {l.text}
                                            </li>
                                        ))}
                                    </ul>
                                </li>
                            );
                        })}
                        {!all.length && <li className="text-muted">{L('কোনো ভার্সন নেই', 'No versions')}</li>}
                    </ol>
                </div>
                <p className="text-xs text-muted">{L('পার্টনার রেটের ছাড় যায় রোগীর দামে — রোগী পাঠানোর জন্য কোনো কমিশন নেই। প্ল্যাটফর্ম ফির নিয়ম বদলায় না।', 'The partner-rate discount goes to the patient’s price — no commission for sending patients. Platform fee rules do not change.')}</p>
            </div>
        </DetailDrawer>
    );
}

/** FormDrawer: propose a new version (either side). */
export function AgreementForm({ doctorId, partnerId, side, onClose }) {
    const { st, doc, other } = useParties(doctorId, partnerId, side);
    const { L } = st;
    const base = activeAgreement(st, doctorId, partnerId) || pendingAgreement(st, doctorId, partnerId);
    const rel = (st.doc_partners || []).find((x) => x.doctorId === doctorId && x.partnerId === partnerId);
    const canCredit = !!rel?.verified && !!rel?.connected;
    const hasChamber = (doc?.chambers || []).some((c) => c.pharmacyId === partnerId);
    const types = RATE_TYPES.filter((t) => t.key !== 'chamber' || hasChamber).filter((t) => doc?.fees?.[t.key]);
    const today = localDay();
    const [f, setF] = useState(() => ({
        creditMode: canCredit ? base?.creditMode || 'limit' : 'prepay',
        limit: String(base?.limit || 5000),
        cycle: base?.cycle || 'monthly',
        rates: Object.fromEntries(types.map((t) => [t.key, String(base?.rates?.[t.key] || '')])),
        startsAt: today,
        endsAt: '',
        note: '',
    }));
    const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
    const badRate = types.some((t) => Number(f.rates[t.key]) > (doc?.fees?.[t.key] || 0));
    const save = () => {
        const id = st.gr_proposeAgreement({
            doctorId, partnerId, by: side,
            terms: {
                creditMode: f.creditMode, limit: f.creditMode === 'limit' ? Number(f.limit) || 0 : 0, cycle: f.cycle,
                rates: Object.fromEntries(Object.entries(f.rates).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])),
                startsAt: f.startsAt || today, endsAt: f.endsAt || null, note: f.note.trim(),
            },
        });
        return id ? undefined : false;
    };
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={`${L('চুক্তির প্রস্তাব', 'Agreement proposal')} — ${other}`}
            subtitle={base ? L(`নতুন ভার্সন — এখন v${base.version}`, `New version — now v${base.version}`) : L('প্রথম চুক্তি', 'First agreement')}
            saveText={L('প্রস্তাব পাঠান', 'Send proposal')}
            saveDisabled={(f.creditMode === 'limit' && !(Number(f.limit) > 0)) || badRate}
            onSave={save}
        >
            <div data-tour="agreement-form" className="space-y-4">
                <div>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('বাকির ধরন', 'Credit type')}</div>
                    <Segmented
                        value={f.creditMode}
                        onChange={(v) => (canCredit || v === 'prepay') && set('creditMode')(v)}
                        options={[
                            { value: 'prepay', label: creditLabel('prepay') },
                            { value: 'limit', label: creditLabel('limit') },
                            { value: 'open', label: creditLabel('open') },
                        ]}
                    />
                    <p className={cx('mt-1 text-xs', canCredit ? 'text-muted' : 'text-amber-800')}>
                        {!canCredit
                            ? L('ভেরিফায়েড ও কানেক্টেড না হওয়া পর্যন্ত শুধু “আগে টাকা” — পার্টনার রেট দেওয়া যায়।', 'Until verified and connected, only “Pay first” — partner rates are allowed.')
                            : f.creditMode === 'open'
                              ? L('বিশ্বস্ত পার্টনার — সীমা নেই। ৩০ দিনের বেশি বাকি থাকলে দুই পক্ষ সতর্কতা পাবে, ডাক্তার এক ট্যাপে থামাতে পারবেন।', 'Trusted partner — no limit. Dues older than 30 days alert both sides; the doctor can pause in one tap.')
                              : f.creditMode === 'limit'
                                ? L('সীমা পার হলে বা দেরি হলে পরের বুকিং নিজে থেকে আগে টাকায়।', 'Over the limit or late, the next booking switches to pay-first by itself.')
                                : L('প্রতি বুকিংয়ে আগে টাকা দিতে হবে।', 'Every booking is paid first.')}
                    </p>
                </div>
                {f.creditMode === 'limit' && (
                    <Field label={L('সীমা (৳)', 'Limit (৳)')}>
                        <Input inputMode="numeric" value={f.limit} onChange={(e) => set('limit')(e.target.value.replace(/\D/g, ''))} />
                    </Field>
                )}
                {f.creditMode !== 'prepay' && (
                    <div>
                        <div className="mb-1 text-[13px] font-medium text-slate-700">{L('শোধের সময়', 'Payment cycle')}</div>
                        <Segmented value={f.cycle} onChange={set('cycle')} options={[{ value: 'weekly', label: cycleLabel('weekly') }, { value: 'monthly', label: cycleLabel('monthly') }]} />
                    </div>
                )}
                <div>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('পার্টনার রেট (খালি = প্রকাশিত ফি)', 'Partner rate (blank = published fee)')}</div>
                    <div className="space-y-2">
                        {types.map((t) => {
                            const pub = doc?.fees?.[t.key] || 0;
                            const v = Number(f.rates[t.key]);
                            const tName = L(t.bn, RATE_TYPE_EN[t.key] || t.bn);
                            return (
                                <div key={t.key} className="grid grid-cols-[1fr_7rem] items-center gap-2">
                                    <div className="text-sm">
                                        {tName} <span className="text-xs text-muted">· {L('প্রকাশিত', 'published')} {taka(pub)}</span>
                                        {v > pub && <div className="text-xs text-rose-700">{L('প্রকাশিত ফি-র বেশি হতে পারে না', 'Cannot be more than the published fee')}</div>}
                                    </div>
                                    <Input inputMode="numeric" aria-label={`${tName} ${L('পার্টনার রেট', 'partner rate')}`} placeholder={String(pub)} value={f.rates[t.key]} onChange={(e) => setF((x) => ({ ...x, rates: { ...x.rates, [t.key]: e.target.value.replace(/\D/g, '') } }))} />
                                </div>
                            );
                        })}
                    </div>
                    <p className="mt-1 text-xs text-muted">{L('ছাড় যায় এই পার্টনারের রোগীর দামে — কারো কমিশন নয়।', 'The discount goes to this partner’s patients’ price — no one’s commission.')}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <Field label={L('শুরু', 'Start')}>
                        <Input type="date" value={f.startsAt} onChange={(e) => set('startsAt')(e.target.value)} />
                    </Field>
                    <Field label={L('শেষ (ঐচ্ছিক)', 'End (optional)')}>
                        <Input type="date" value={f.endsAt} min={f.startsAt} onChange={(e) => set('endsAt')(e.target.value)} />
                    </Field>
                </div>
                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                    <Input value={f.note} onChange={(e) => set('note')(e.target.value)} placeholder={L('যেমন: সন্ধ্যার চেম্বারের রোগীদের জন্য', 'e.g. For evening chamber patients')} />
                </Field>
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{L(`${other} এক ট্যাপে গ্রহণ করলে চালু হবে। আগের ভার্সন ইতিহাসে থাকবে — মুছে যায় না।`, `Starts when ${other} accepts in one tap. Earlier versions stay in history — nothing is deleted.`)}</p>
            </div>
        </FormDrawer>
    );
}

/** Basic partner chat (Drawer). Agreement proposals show as cards with inline accept. Patient data is blocked. */
export function PartnerChat({ doctorId, partnerId, side, onClose }) {
    const { st, doc, other, nameOf } = useParties(doctorId, partnerId, side);
    const { gr_sendMessage, gr_chats = [], gr_agreements = [], patients = [], L } = st;
    const [text, setText] = useState('');
    const end = useRef(null);
    const th = gr_chats.find((c) => c.doctorId === doctorId && c.partnerId === partnerId);
    const msgs = [...(th?.messages || [])].sort((a, b) => a.at.localeCompare(b.at));
    const warn = patientDataIn(text, patients);
    useEffect(() => {
        end.current?.scrollIntoView({ block: 'end' });
    }, [msgs.length]);
    const send = () => {
        if (!text.trim() || warn) return;
        gr_sendMessage(doctorId, partnerId, side, text);
        setText('');
    };
    return (
        <Drawer
            open
            onClose={onClose}
            title={`${L('কথা বলুন', 'Chat')} — ${other}`}
            subtitle={L('পার্টনার চ্যাট · চুক্তি, চেম্বারের সময়, হিসাব', 'Partner chat · agreement, chamber hours, accounts')}
            footer={
                <div className="space-y-2">
                    {warn && (
                        <div data-tour="chat-patient-warning" role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-900 ring-1 ring-rose-200">
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                <b>{L('রোগীর তথ্য এখানে নয় — কেস চ্যাটে দিন।', 'No patient details here — use the case chat.')}</b> ({L(`${warn} পাওয়া গেছে`, `${warn} found`)}) {L('কেস চ্যাট রোগীর সম্মতিসহ, পুরো অডিটসহ।', 'Case chat has patient consent and a full audit.')}
                            </span>
                        </div>
                    )}
                    <form
                        className="grid grid-cols-[1fr_auto] gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            send();
                        }}
                    >
                        <Input data-tour="partner-chat-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={L('মেসেজ লিখুন…', 'Write a message…')} aria-label={L('মেসেজ', 'Message')} />
                        <Button type="submit" disabled={!text.trim() || !!warn} aria-label={L('পাঠান', 'Send')}>
                            <Send className="h-4 w-4" />
                        </Button>
                    </form>
                </div>
            }
        >
            <div className="space-y-2">
                <p className="rounded-lg bg-slate-50 p-2 text-center text-[11px] text-muted">{L('রোগীর নাম, ফোন বা প্রেসক্রিপশন এখানে পাঠানো যায় না — সেগুলো Care Case-এর কেস চ্যাটে।', 'Patient names, phones or prescriptions cannot be sent here — use the Care Case chat.')}</p>
                {msgs.map((m) => {
                    const mine = m.from === side;
                    if (m.kind === 'agreement') {
                        const a = gr_agreements.find((x) => x.id === m.agreementId);
                        if (!a) return null;
                        const sKey = agreementStatus(a);
                        const stt = AG_STATUS[sKey];
                        return (
                            <div key={m.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                                <div className="w-[88%] space-y-1">
                                    {a.status === 'proposed' ? (
                                        <ProposalBox ag={a} side={side} nameOf={nameOf} doc={doc} />
                                    ) : (
                                        <div className="space-y-1 rounded-lg bg-white p-2.5 text-xs ring-1 ring-line">
                                            <div className="flex items-center gap-1.5 font-semibold">
                                                <Handshake className="h-4 w-4 text-brand-700" /> {L('চুক্তির প্রস্তাব', 'Agreement proposal')} v{a.version} <Badge tone={stt.tone}>{statusLabel(sKey)}</Badge>
                                            </div>
                                            <div>{termsLine(a)}</div>
                                            <Rates a={a} doc={doc} />
                                        </div>
                                    )}
                                    <div className={cx('text-[10px] text-muted', mine && 'text-right')}>{nameOf(m.from)} · {fmtDate(m.at)} {fmtTime(m.at)}</div>
                                </div>
                            </div>
                        );
                    }
                    return (
                        <div key={m.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                            <div className={cx('max-w-[80%] rounded-2xl px-3 py-2 text-sm', mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-slate-100 text-ink')}>
                                <div className="whitespace-pre-wrap">{m.text}</div>
                                <div className={cx('mt-0.5 text-[10px]', mine ? 'text-white/75' : 'text-muted')}>{fmtDate(m.at)} {fmtTime(m.at)}</div>
                            </div>
                        </div>
                    );
                })}
                {!msgs.length && <p className="py-6 text-center text-sm text-muted">{L('এখনো কোনো কথা হয়নি — প্রথম মেসেজ পাঠান।', 'No messages yet — send the first one.')}</p>}
                <div ref={end} />
            </div>
        </Drawer>
    );
}
