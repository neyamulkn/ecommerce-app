import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { JourneyList, journeyRows } from './Journeys';
import { Phone, CalendarPlus, CheckCircle2, Bot, BellRing, FileText, RefreshCw, HeartPulse, AlertTriangle, Stethoscope } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Field, FormDrawer, FormPopover, Input, PageHeader, Segmented, SectionTitle } from '../../ui/kit';
import { daysUntil, digits, fmtDate, taka } from '../../lib/format';
import { D, useDoc, PRIORITY, FU_METHODS, ASK_OPTIONS, ESCALATE_OPTIONS, OPTION_BN } from './lib';
import { CheckGroup } from './common';
import { OUTCOME } from '../../lib/outcome';
import { feeFor } from '../../mock/slices/doctor';
import { firstChamber, firstOnline, isOnline, takesOnline, whenText } from '../../lib/booking';

// read at render time (labels are language getters — a map built once at import would freeze the first language)
const METHOD = new Proxy({}, { get: (_, k) => FU_METHODS.find((m) => m.value === k)?.label });
const askText = (list = []) => list.map((a) => OPTION_BN[a] || a).join(', ');

export default function Followups() {
    const st = useDoc();
    const { me, followups, patientOf, prescriptions, doc_setFollowup, doc_simulateAnswer, bookAppointment, saveRx, notify, L } = st;
    const prLabel = (p) => (PRIORITY[p] ? L(PRIORITY[p].label, PRIORITY[p].en) : '');
    const [sp] = useSearchParams();
    const nav = useNavigate();
    const [tab, setTab] = useState(sp.get('tab') || 'queue');
    const [report, setReport] = useState(null);
    const [sched, setSched] = useState(null);
    const [slot, setSlot] = useState({ day: 1, time: '20:00', mode: 'video' });
    const [proto, setProto] = useState(null);

    const mine = followups.filter((f) => f.doctorId === me.id);
    const answered = mine.filter((f) => f.status === 'answered');
    const upcoming = mine.filter((f) => f.status === 'scheduled').sort((a, b) => a.due.localeCompare(b.due));
    const done = mine.filter((f) => ['reviewed', 'consult_booked'].includes(f.status));
    const group = (p) => answered.filter((f) => f.priority === p);
    const myRx = prescriptions.filter((r) => r.doctorId === me.id && r.status === 'issued');

    // Where this patient comes: online → the online chamber; chamber → the place they last saw the doctor (a patient of
    // Hasan Clinic is not sent to the pharmacy chamber), else the first real chamber. The fee follows that place.
    const placeFor = (patientId, mode) => {
        if (mode !== 'chamber') return me.chambers.find((c) => isOnline(c)) || me.chambers[0];
        const last = st.appointments
            .filter((a) => a.doctorId === me.id && a.patientId === patientId && a.mode === 'chamber' && a.chamberId)
            .sort((a, b) => b.at.localeCompare(a.at))[0];
        return me.chambers.find((c) => c.id === last?.chamberId) || me.chambers.find((c) => !isOnline(c)) || me.chambers[0];
    };

    const book = () => {
        const d = new Date();
        d.setDate(d.getDate() + Number(slot.day));
        const [h, m] = slot.time.split(':').map(Number);
        d.setHours(h, m, 0, 0);
        const ch = placeFor(sched.patientId, slot.mode);
        const rule = feeFor(st, me, sched.patientId, slot.mode, ch?.id);
        bookAppointment({ doctorId: me.id, patientId: sched.patientId, mode: slot.mode, chamberId: ch?.id, at: d.toISOString(), fee: rule.fee, feeRule: rule.rule === 'free_followup' ? 'free_followup' : 'followup', feeNote: rule.label, paid: rule.fee === 0, followupId: sched.id });
        doc_setFollowup(sched.id, { status: 'consult_booked' });
        setSched(null);
    };

    const markReviewed = (f) => doc_setFollowup(f.id, { status: 'reviewed', reviewedAt: new Date().toISOString() }, L('দেখা হয়েছে বলে রাখা হলো', 'Marked as reviewed'));

    // 🟡 one tap: the doctor's own next free time (online if they see online, else the chamber) — same booking engine.
    const nextSlot = takesOnline(me) ? firstOnline(me, st.appointments) : firstChamber(me, st.appointments);
    const quickBook = (f) => {
        if (!nextSlot) return notify(L('সামনে খালি সময় নেই — “সময় দিন” থেকে বেছে নিন', 'No free time ahead — pick one from “Give time”'), 'error');
        const mode = takesOnline(me) ? 'video' : 'chamber';
        const chId = nextSlot.ch?.id || placeFor(f.patientId, mode)?.id;
        const rule = feeFor(st, me, f.patientId, mode, chId);
        bookAppointment({ doctorId: me.id, patientId: f.patientId, mode, chamberId: chId, at: nextSlot.iso, fee: rule.fee, feeRule: rule.rule === 'free_followup' ? 'free_followup' : 'followup', feeNote: rule.label, paid: rule.fee === 0, followupId: f.id });
        doc_setFollowup(f.id, { status: 'consult_booked' });
        notify(L(`${patientOf(f.patientId)?.name} — ${whenText(nextSlot.iso)} বুক হয়েছে, রোগী SMS পাবেন`, `${patientOf(f.patientId)?.name} — booked ${whenText(nextSlot.iso)}, patient gets an SMS`));
    };

    // plain render function (not a nested component) so the Schedule popover keeps its state across re-renders
    const item = (f) => {
        const p = patientOf(f.patientId);
        const pr = PRIORITY[f.priority];
        return (
            <Card key={f.id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <div className="truncate font-medium">{p?.name}</div>
                        <div className="text-xs text-muted">
                            {METHOD[f.method] || f.method} · {f.rxId || L('প্রেসক্রিপশন ছাড়া', 'No prescription')} · {L('উত্তর', 'Answer')}: <b>{f.answer}</b>
                        </div>
                    </div>
                    {pr && (
                        <Badge tone={pr.tone}>
                            {pr.dot} {prLabel(f.priority)}
                        </Badge>
                    )}
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">{f.report}</p>
                {/* The rules suggest ONE next step by priority — the doctor taps it or picks another below. */}
                {f.priority === 'red' ? (
                    <a href={`tel:${p?.phone?.replace(/\D/g, '')}`} onClick={() => notify(L(`${p?.name}-কে কল করা হচ্ছে (${digits(p?.phone || '')})`, `Calling ${p?.name} (${digits(p?.phone || '')})`))} className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-600 text-[15px] font-semibold text-white">
                        <Phone className="h-5 w-5" /> {L('পরামর্শ: এখনই কল করুন', 'Suggested: call now')}
                    </a>
                ) : f.priority === 'yellow' ? (
                    <Button size="lg" className="mt-2 w-full" onClick={() => quickBook(f)} disabled={!nextSlot}>
                        <CalendarPlus className="h-5 w-5" /> {L('পরামর্শ: আবার দেখুন', 'Suggested: see again')} — {nextSlot ? L(`${whenText(nextSlot.iso)} বুক করুন`, `book ${whenText(nextSlot.iso)}`) : L('খালি সময় নেই', 'no free time')}
                    </Button>
                ) : (
                    <Button size="lg" className="mt-2 w-full" onClick={() => (f.kind === 'report' ? st.doc_reviewReport(f.id, 'ok') : markReviewed(f))}>
                        <CheckCircle2 className="h-5 w-5" /> {f.kind === 'report' ? L('রিপোর্ট ঠিক আছে — রোগীকে জানান', 'Report OK — tell the patient') : L('পরামর্শ: ভালো আছেন — দেখা হলো', 'Suggested: doing well — mark reviewed')}
                    </Button>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setReport(f)}>
                        <Bot className="h-4 w-4" /> {L('AI রিপোর্ট', 'AI report')}
                    </Button>
                    <a href={`tel:${p?.phone?.replace(/\D/g, '')}`} onClick={() => notify(L(`${p?.name}-কে কল করা হচ্ছে (${digits(p?.phone || '')})`, `Calling ${p?.name} (${digits(p?.phone || '')})`))} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[15px] font-medium">
                        <Phone className="h-4 w-4" /> {L('কল', 'Call')}
                    </a>
                    <FormPopover
                        title={L('আবার দেখার সময় দিন', 'Give a time to see again')}
                        saveText={L('বুক করুন — রোগী SMS পাবে', 'Book — patient gets an SMS')}
                        onOpenChange={(o) => setSched(o ? f : null)}
                        onSave={book}
                        trigger={({ ref, props }) => (
                            <Button ref={ref} {...props} variant="outline">
                                <CalendarPlus className="h-4 w-4" /> {L('সময় দিন', 'Give time')}
                            </Button>
                        )}
                    >
                        <div className="space-y-3">
                            <Field label={L('কবে', 'When')}>
                                <Segmented options={[{ value: 0, label: L('আজ', 'Today') }, { value: 1, label: L('আগামীকাল', 'Tomorrow') }, { value: 2, label: L('২ দিন পর', 'In 2 days') }]} value={slot.day} onChange={(v) => setSlot({ ...slot, day: v })} />
                            </Field>
                            <Field label={L('সময়', 'Time')}>
                                <Input type="time" value={slot.time} onChange={(e) => setSlot({ ...slot, time: e.target.value })} />
                            </Field>
                            <Field label={L('কীভাবে', 'How')}>
                                <Segmented options={[{ value: 'video', label: L('ভিডিও', 'Video') }, { value: 'chamber', label: L('চেম্বার', 'Chamber') }]} value={slot.mode} onChange={(v) => setSlot({ ...slot, mode: v })} />
                            </Field>
                            {(() => {
                                const r = feeFor(st, me, f.patientId, slot.mode);
                                return (
                                    <div className={r.fee === 0 ? 'rounded-xl bg-emerald-50 p-2.5 text-sm text-emerald-800' : 'rounded-xl bg-slate-50 p-2.5 text-sm'}>
                                        {L('ফি', 'Fee')}: <b>{r.fee === 0 ? L(`ফ্রি (${taka(0)})`, `Free (${taka(0)})`) : taka(r.fee)}</b> — {r.label}
                                        <div className="mt-0.5 text-xs text-muted">{L(`ফ্রি ফলো-আপ: ${digits(me.fees.freeWindowDays ?? 0)} দিনের মধ্যে — নিজে থেকেই হিসাব হয়।`, `Free follow-up: within ${digits(me.fees.freeWindowDays ?? 0)} days — worked out automatically.`)}</div>
                                    </div>
                                );
                            })()}
                        </div>
                    </FormPopover>
                    {f.kind !== 'report' && (
                        <Button onClick={() => markReviewed(f)}>
                            <CheckCircle2 className="h-4 w-4" /> {L('দেখা হলো', 'Reviewed')}
                        </Button>
                    )}
                </div>
                {/* optional: how it ended — only when it really ended; a chronic patient just gets "দেখা হলো" */}
                {f.kind !== 'report' && f.status === 'answered' && f.priority !== 'red' && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
                        <span className="text-xs text-muted">{L('চিকিৎসা শেষ?', 'Treatment ended?')}</span>
                        {Object.entries(OUTCOME).map(([v, o]) => (
                            <button key={v} type="button" onClick={() => st.doc_setOutcome(f.id, v)} className="min-h-10 rounded-full px-3 font-medium text-slate-700 ring-1 ring-line hover:bg-slate-50">{o.label}</button>
                        ))}
                    </div>
                )}
                {/* a report the patient sent: one tap answers them (app notice / SMS) — the loop closes */}
                {f.kind === 'report' && f.status !== 'reviewed' && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
                        <span className="text-xs text-muted">{L('রোগীকে জানান:', 'Tell the patient:')}</span>
                        {[['ok', L('ঠিক আছে', 'All OK')], ['retest', L('আবার টেস্ট', 'Retest')], ['visit', L('দেখা করুন', 'Come and see me')]].map(([v, l]) => (
                            <button key={v} type="button" onClick={() => st.doc_reviewReport(f.id, v)} className="min-h-10 rounded-full px-3 font-medium text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50">{l}</button>
                        ))}
                        {/* report seen → medicines without a second trip; the pad shows the report on top (আজ দেখবেন) */}
                        <button type="button" onClick={() => nav(`${D}/rx/new?patient=${f.patientId}&fu=${f.id}`)} className="min-h-10 rounded-full bg-brand-700 px-3 font-medium text-white">{L('প্রেসক্রিপশন দিন', 'Give prescription')}</button>
                    </div>
                )}
            </Card>
        );
    };

    return (
        <div>
            <PageHeader title="ফলো-আপ" en="Follow-ups" subtitle={L('লাল/হলুদ/সবুজ মানে কাকে আগে দেখবেন — রোগনির্ণয় নয়', 'Red/yellow/green means who to see first — not a diagnosis')} />
            <HowItWorks
                id="doctor-followups"
                steps={[
                    { icon: HeartPulse, t: L('রোগী উত্তর দেন', 'Patient replies'), sub: L('“কেমন আছেন?”', '“How are you?”') },
                    { icon: AlertTriangle, t: L('লাল / হলুদ / সবুজ', 'Red / yellow / green') },
                    { icon: Stethoscope, t: L('আপনি ব্যবস্থা নিন', 'You act') },
                ]}
                note={L('লাল = এখনই কল · হলুদ = আবার দেখুন · সবুজ = দেখা হলো। রোগীর পাঠানো রিপোর্টও এখানে আসে।', 'Red = call now · Yellow = see again · Green = reviewed. Reports sent by patients also come here.')}
            />
            <div className="mb-4 grid grid-cols-3 gap-2">
                {['red', 'yellow', 'green'].map((p) => (
                    <Card key={p} className="p-3 text-center">
                        <div className="text-2xl">{PRIORITY[p].dot}</div>
                        <div className="text-xl font-semibold">{digits(group(p).length)}</div>
                        <div className="text-xs text-muted">{prLabel(p)}</div>
                    </Card>
                ))}
            </div>
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'journey', label: L('চলমান চিকিৎসা', 'Ongoing care'), count: digits(journeyRows(st, me.id).length) },
                    { value: 'queue', label: L('রোগীর উত্তর', 'Patient replies'), count: digits(answered.length) },
                    { value: 'due', label: L('সামনে', 'Upcoming'), count: digits(upcoming.length) },
                    { value: 'protocol', label: L('কী জিজ্ঞেস করবে', 'What to ask'), count: digits(myRx.length) },
                    { value: 'done', label: L('দেখা হয়েছে', 'Reviewed'), count: digits(done.length) },
                ]}
            />

            {tab === 'journey' && <JourneyList />}

            {tab === 'queue' && (
                <div data-tour="fu-queue" className="space-y-4">
                    {['red', 'yellow', 'green'].map((p) =>
                        group(p).length ? (
                            <div key={p}>
                                <SectionTitle>
                                    {PRIORITY[p].dot} {prLabel(p)}
                                </SectionTitle>
                                <div className="grid gap-2 lg:grid-cols-2">
                                    {group(p).map(item)}
                                </div>
                            </div>
                        ) : null,
                    )}
                    {!answered.length && <EmptyState icon={BellRing} title={L('নতুন উত্তর নেই', 'No new replies')} text={L('রোগী ফলো-আপের উত্তর দিলে এখানে লাল/হলুদ/সবুজ করে দেখাবে।', 'When patients reply to a follow-up, it shows here as red/yellow/green.')} />}
                </div>
            )}

            {tab === 'due' && (
                <div className="space-y-2">
                    {upcoming.map((f) => {
                        const left = daysUntil(f.due);
                        const p = patientOf(f.patientId);
                        return (
                        <Card key={f.id} className="flex flex-wrap items-center gap-3 p-3">
                            {/* phone: text on its own line, buttons below (they squeezed the name into a thin column) */}
                            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                                <div className="font-medium">{p?.name}</div>
                                <div className="text-xs text-muted">
                                    {fmtDate(f.due)} ({left === 0 ? L('আজ', 'today') : left > 0 ? L(`${digits(left)} দিন পর`, `in ${digits(left)} days`) : L(`${digits(-left)} দিন আগে`, `${digits(-left)} days ago`)}) · {METHOD[f.method] || f.method} · {L('জিজ্ঞেস', 'Ask')}: {askText(f.ask)}
                                </div>
                                {/* no answer is not "treatment failed" — someone just has to ask */}
                                {left < 0 && <div className="mt-1"><Badge tone="amber">{L('উত্তর আসেনি — খোঁজ নেওয়া বাকি', 'No reply — needs a check-in')}</Badge></div>}
                            </div>
                            {left < 0 && (
                                <a href={`tel:${p?.phone?.replace(/\D/g, '')}`} onClick={() => notify(L(`${p?.name}-কে কল করা হচ্ছে (${digits(p?.phone || '')})`, `Calling ${p?.name} (${digits(p?.phone || '')})`))} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[15px] font-medium">
                                    <Phone className="h-4 w-4" /> {L('কল', 'Call')}
                                </a>
                            )}
                            <Button variant="outline" onClick={() => doc_simulateAnswer(f.id)}>
                                <RefreshCw className="h-4 w-4" /> {L('ডেমো: রোগীর উত্তর', 'Demo: patient reply')}
                            </Button>
                        </Card>
                        );
                    })}
                    {!upcoming.length && <EmptyState icon={BellRing} tone="slate" title={L('সামনে কোনো ফলো-আপ নেই', 'No upcoming follow-ups')} text={L('প্রেসক্রিপশনে “আবার দেখাবেন” দিলে এখানে আসবে।', 'Set “See again” on a prescription and it comes here.')} />}
                    <p className="text-xs text-muted">{L('খোঁজ নেওয়ার ক্রম: অ্যাপ → WhatsApp/SMS → AI চ্যাট → AI কল (বাছাই করা রোগী) → ডাক্তারের কল। সবাইকে AI কল করা হয় না।', 'Check-in order: app → WhatsApp/SMS → AI chat → AI call (selected patients) → doctor’s call. Not everyone gets an AI call.')}</p>
                </div>
            )}

            {tab === 'protocol' && (
                <div className="grid gap-2 lg:grid-cols-2">
                    {myRx.map((r) => (
                        <Card key={r.id} className="p-3">
                            <div className="flex items-center justify-between gap-2">
                                <Link to={`${D}/rx/${r.id}`} className="flex min-h-11 min-w-0 items-center truncate font-medium hover:text-brand-700">
                                    {patientOf(r.patientId)?.name} · <span className="ml-1 font-mono text-xs">{r.code}</span>
                                </Link>
                                <Button variant="soft" className="shrink-0" onClick={() => setProto({ rx: r, fu: { method: 'ai', reminder: true, ask: ['Symptoms'], escalate: ['Symptoms worsening'], ...(r.followUp || {}) }, days: r.followUpDays || 5 })}>
                                    {L('বদলান', 'Edit')}
                                </Button>
                            </div>
                            <div className="mt-1 text-xs text-muted">
                                <FileText className="inline h-3 w-3" /> {r.followUpDays ? L(`${digits(r.followUpDays)} দিন পর`, `after ${digits(r.followUpDays)} days`) : L('ফলো-আপ নেই', 'No follow-up')} · {METHOD[r.followUp?.method] || METHOD.notification} · {L('জিজ্ঞেস', 'Ask')}: {askText(r.followUp?.ask || ['Symptoms'])}
                            </div>
                        </Card>
                    ))}
                    {!myRx.length && <EmptyState icon={FileText} tone="slate" title={L('দেওয়া প্রেসক্রিপশন নেই', 'No issued prescriptions')} text={L('প্রেসক্রিপশন দিলে এখানে তার ফলো-আপ প্রশ্ন ঠিক করতে পারবেন।', 'Once you issue a prescription, set its follow-up questions here.')} />}
                </div>
            )}

            {tab === 'done' && (
                <div className="space-y-2">
                    {done.map((f) => (
                        <Card key={f.id} className="flex min-h-14 items-center justify-between gap-2 p-3 text-sm">
                            <span className="min-w-0 truncate">
                                {patientOf(f.patientId)?.name} — {f.answer}
                            </span>
                            <Badge tone={f.status === 'consult_booked' ? 'blue' : OUTCOME[f.outcome] ? OUTCOME[f.outcome].tone : 'green'}>{f.status === 'consult_booked' ? L('দেখার সময় দেওয়া', 'Visit booked') : OUTCOME[f.outcome]?.done || L('দেখা হয়েছে', 'Reviewed')}</Badge>
                        </Card>
                    ))}
                    {!done.length && <EmptyState icon={CheckCircle2} tone="slate" title={L('এখনো কিছু নেই', 'Nothing yet')} text={L('রিপোর্ট দেখে “দেখা হলো” চাপলে এখানে আসবে।', 'Tap “Reviewed” after seeing a report and it comes here.')} />}
                </div>
            )}

            <DetailDrawer
                open={!!report}
                onClose={() => setReport(null)}
                title={L('AI ফলো-আপ রিপোর্ট', 'AI follow-up report')}
                subtitle={report ? `${patientOf(report.patientId)?.name || ''} · ${fmtDate(report.due)}` : undefined}
                badges={report && PRIORITY[report.priority] ? [{ tone: PRIORITY[report.priority].tone, label: `${PRIORITY[report.priority].dot} ${prLabel(report.priority)}` }] : undefined}
                actions={
                    report && report.status === 'answered'
                        ? [
                              { label: L('রোগীকে কল', 'Call patient'), icon: Phone, variant: 'outline', onClick: () => notify(L(`${patientOf(report.patientId)?.name}-কে কল করা হচ্ছে (${digits(patientOf(report.patientId)?.phone || '')})`, `Calling ${patientOf(report.patientId)?.name} (${digits(patientOf(report.patientId)?.phone || '')})`)) },
                              { label: L('দেখা হলো', 'Reviewed'), icon: CheckCircle2, onClick: () => (markReviewed(report), setReport(null)) },
                          ]
                        : undefined
                }
            >
                {report && (
                    <div className="space-y-2 text-sm">
                        <div>
                            <b>{L('রোগী', 'Patient')}:</b> {patientOf(report.patientId)?.name}
                        </div>
                        <div>
                            <b>{L('প্রেসক্রিপশন', 'Prescription')}:</b> {report.rxId || '—'} · <b>{L('ফলো-আপ', 'Follow-up')}:</b> {fmtDate(report.due)}
                        </div>
                        <div>
                            <b>{L('কীভাবে', 'How')}:</b> {METHOD[report.method] || report.method} · <b>{L('উত্তর', 'Answer')}:</b> {report.answer}
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">{report.report}</div>
                        <div>
                            <b>{L('AI-এর মত', 'AI view')}:</b> {PRIORITY[report.priority]?.dot} {report.priority === 'green' ? L('ভালো আছেন', 'Doing well') : L('ডাক্তারের দেখা দরকার', 'Needs the doctor')}
                        </div>
                        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{L('AI শুধু আপনার ঠিক করা প্রশ্ন করেছে; কোনো নতুন ওষুধ বলেনি।', 'AI only asked your set questions; it suggested no new medicine.')}</p>
                    </div>
                )}
            </DetailDrawer>

            <FormDrawer
                open={!!proto}
                onClose={() => setProto(null)}
                title={L('ফলো-আপে কী জিজ্ঞেস করবে', 'What to ask at follow-up')}
                subtitle={proto ? `${patientOf(proto.rx.patientId)?.name || ''} · ${proto.rx.code}` : undefined}
                saveText={L('সেভ', 'Save')}
                onSave={() => {
                    saveRx({ ...proto.rx, followUp: proto.fu, followUpDays: Number(proto.days) || null });
                    notify(L('ফলো-আপ বদলানো হয়েছে', 'Follow-up updated'));
                }}
            >
                {proto && (
                    <div className="space-y-3">
                        <Field label={L('কত দিন পর', 'After how many days')}>
                            <Input inputMode="numeric" value={proto.days} onChange={(e) => setProto({ ...proto, days: e.target.value.replace(/\D/g, '') })} />
                        </Field>
                        <Field label={L('কীভাবে খোঁজ নেবেন', 'How to check in')}>
                            <Segmented options={FU_METHODS} value={proto.fu.method} onChange={(v) => setProto({ ...proto, fu: { ...proto.fu, method: v } })} />
                        </Field>
                        <div>
                            <div className="mb-1 text-[13px] font-medium">{L('কী জিজ্ঞেস করবে', 'What to ask')}</div>
                            <CheckGroup options={ASK_OPTIONS} value={proto.fu.ask} onChange={(v) => setProto({ ...proto, fu: { ...proto.fu, ask: v } })} />
                        </div>
                        <div>
                            <div className="mb-1 text-[13px] font-medium">{L('কখন আপনাকে জানাবে', 'When to alert you')}</div>
                            <CheckGroup options={ESCALATE_OPTIONS} value={proto.fu.escalate} onChange={(v) => setProto({ ...proto, fu: { ...proto.fu, escalate: v } })} />
                        </div>
                    </div>
                )}
            </FormDrawer>
        </div>
    );
}
