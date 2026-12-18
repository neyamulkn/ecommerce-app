import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Pencil, RefreshCw, Smartphone, MessageSquare, MessageCircle, Users, Check, X, Plus, SkipForward, AlarmClock, FileText, Bell, CheckCircle2 } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { AddMedSheet, MyMedsList, PrnSection, SkipSheet } from './Care';
import { PacketsTab } from './MyPackets';
import { CarePlanRow, KhataLine } from './CarePlan';
import { AutoTakenCard, CatchUpCard, DoseTimeSheet, PastDoseSheet, RoutineAsk, RxStartAsk } from './DoseTime';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, SectionTitle, Segmented } from '../../ui/kit';
import { cx, fmtDate, taka, doseText } from '../../lib/format';
import { planPrice } from '../../mock/slices/fees';
import { accountByPhone } from '../../lib/account';
import { ME, MemberPicker, Toggle, adherence, bnDigits, dayNameBn, dosesFor, rxDaysLeft, rxEnd, slotOfTime, time12, usePatient, addDays, medLabel, DEFAULT_ROUTINE } from './common';

/** Set once: when you eat and sleep → every "খাবারের আগে / পরে / শোয়ার আগে" dose reminds at the right time for YOU. */
function RoutineCard() {
    const { pat_timePrefs, pat_setRoutine, notify, L } = useStore();
    const r = { ...DEFAULT_ROUTINE, ...(pat_timePrefs?.__routine || {}) };
    return (
        <Card className="p-4">
            <div className="flex min-h-11 items-center gap-3">
                <AlarmClock className="h-5 w-5 shrink-0 text-brand-700" />
                <div className="min-w-0 flex-1 text-[15px] font-medium">{L('আমার দিনের রুটিন ধরে মনে করাও', 'Remind me by my daily routine')}</div>
                <Toggle
                    checked={!!r.on}
                    onChange={(v) => {
                        pat_setRoutine({ on: v });
                        notify(v ? L('রিমাইন্ডার এখন আপনার খাওয়া-ঘুমের সময় ধরে আসবে', 'Reminders will now follow your meal and sleep times') : L('রিমাইন্ডার ডাক্তারের সাধারণ সময়ে আসবে', "Reminders will come at the doctor's usual times"));
                    }}
                    label={L('আমার দিনের রুটিন ধরে মনে করাও', 'Remind me by my daily routine')}
                />
            </div>
            <p className="mt-1 text-xs text-muted">{L('যেমন “খাবারের আগে” = আপনার খাওয়ার ৩০ মিনিট আগে, “খাবারের পরে” = ১৫ মিনিট পরে, “শোয়ার আগে” = ঘুমের ৩০ মিনিট আগে। ডাক্তারের নির্দেশনা বদলায় না।', "For example “before food” = 30 minutes before your meal, “after food” = 15 minutes after, “before sleep” = 30 minutes before bed. The doctor's instructions do not change.")}</p>
            {r.on && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                        ['breakfast', L('সকালের নাস্তা', 'Breakfast')],
                        ['lunch', L('দুপুরের খাবার', 'Lunch')],
                        ['dinner', L('রাতের খাবার', 'Dinner')],
                        ['sleep', L('ঘুমাতে যাই', 'Bedtime')],
                    ].map(([k, l]) => (
                        <Field key={k} label={l}>
                            <Input type="time" value={r[k]} onChange={(e) => e.target.value && pat_setRoutine({ [k]: e.target.value })} />
                        </Field>
                    ))}
                </div>
            )}
        </Card>
    );
}

export default function Reminders() {
    const st = useStore();
    const { medicineById, pat_setMember, pat_setPrefs, pat_reminderPrefs: prefs, pat_doseLog, pat_timePrefs, pat_logDose, notify } = st;
    // SMS / WhatsApp reminders cost money → Plus and Care; the app notification is free for everyone (SMS cost rule)
    const paid = (st.pat_membership || 'free') !== 'free';
    const { active, rxList, doseList, memberName } = usePatient();
    const navigate = useNavigate();
    const [tab, setTab] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab') || 'today');
    const [pastDose, setPastDose] = useState(null); // a dose of an earlier day tapped → change it
    const [timeDose, setTimeDose] = useState(null); // ✎ on a dose → "কখন মনে করাবো" (chips, whole part of day)
    const [addMed, setAddMed] = useState(false);
    const [skip, setSkip] = useState(null);

    // from a prescription's "রিমাইন্ডার" button: only that prescription's doses
    const [sp, setSp] = useSearchParams();
    const onlyRx = sp.get('rx');
    const onlyRxRow = onlyRx && rxList.find((r) => r.id === onlyRx);
    useEffect(() => {
        if (onlyRxRow && onlyRxRow.patientId !== active.id) pat_setMember?.(onlyRxRow.patientId);
    }, [onlyRx]); // eslint-disable-line react-hooks/exhaustive-deps
    const doses = dosesFor(doseList, active.id, new Date(), pat_doseLog, pat_timePrefs).filter((d) => !onlyRx || d.rx.id === onlyRx);
    const adh = adherence(doseList, active.id, pat_doseLog, pat_timePrefs, 7);
    const slots = ['morning', 'noon', 'evening', 'night'].map((k) => ({ k, items: doses.filter((d) => slotOfTime(d.time).key === k) })).filter((s) => s.items.length);
    const memberRx = rxList.filter((r) => r.patientId === active.id);

    return (
        <div className="space-y-4">
            <HowItWorks
                id="patient-reminders"
                steps={[
                    { icon: FileText, t: st.L('প্রেসক্রিপশন / নিজে যোগ', 'Prescription / add yourself') },
                    { icon: Bell, t: st.L('সময়মতো মনে করাই', 'We remind you on time') },
                    { icon: CheckCircle2, t: st.L('“খেয়েছি” চাপুন', 'Tap “Taken”') },
                ]}
                note={st.L('অ্যাপে রিমাইন্ডার ফ্রি · SMS/WhatsApp Plus প্ল্যানে · সদস্যের নিজের ফোন থাকলে ওঁর ফোনেও যায়', "App reminders are free · SMS/WhatsApp on the Plus plan · also goes to the member's own phone if they have one")}
            />
            <MemberPicker value={active.id} onChange={pat_setMember} />

            {/* Adherence */}
            <Card className="p-4">
                <div className="flex items-center gap-4">
                    <div className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#10b981 ${(adh.pct ?? 0) * 3.6}deg, #e2e8f0 0)` }}>
                        <div className="grid h-16 w-16 place-items-center rounded-full bg-white text-lg font-bold tabular-nums">{adh.pct == null ? '—' : `${bnDigits(adh.pct)}%`}</div>
                    </div>
                    <div className="text-sm">
                        <div className="font-semibold">{st.L('৭ দিনে কতটা নিয়মমতো খেয়েছেন', 'How regularly you took medicines in 7 days')}</div>
                        <div className="text-muted">{st.L('খেয়েছেন', 'Taken')} {bnDigits(adh.taken)}{adh.assumed ? st.L(` · ধরে নেওয়া ${bnDigits(adh.assumed)}`, ` · assumed ${bnDigits(adh.assumed)}`) : ''} · {st.L('খাননি', 'Missed')} {bnDigits(adh.missed)}</div>
                        {adh.pct != null && adh.pct < 80 && <div className="mt-1 text-amber-700">{st.L('কিছু ডোজ বাদ যাচ্ছে — রিমাইন্ডারের সময় বদলে দেখুন', 'Some doses are being missed — try changing the reminder time')}</div>}
                    </div>
                </div>
                <div className="mt-4 grid grid-cols-7 gap-1.5">
                    {adh.days.map((d) => {
                        const total = Math.max(1, d.total);
                        return (
                            <div key={d.d.toISOString()} className="text-center">
                                <div className="flex h-16 flex-col-reverse overflow-hidden rounded-md bg-slate-100">
                                    <div className="bg-emerald-500" style={{ height: `${(d.taken / total) * 100}%` }} />
                                    <div className="bg-rose-400" style={{ height: `${(d.missed / total) * 100}%` }} />
                                </div>
                                <div className="mt-1 text-[11px] text-muted">{dayNameBn(d.d)}</div>
                            </div>
                        );
                    })}
                </div>
                <div className="mt-2 flex gap-3 text-[11px] text-muted">
                    <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> {st.L('খেয়েছেন', 'Taken')}</span>
                    <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-rose-400" /> {st.L('খাননি', 'Missed')}</span>
                    <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-slate-200" /> {st.L('নিশ্চিত না', 'Not sure')}</span>
                </div>
            </Card>

            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'today', label: st.L('আজকের সময়সূচি', "Today's schedule") },
                    { value: 'meds', label: st.L('আমার ওষুধ', 'My medicines') },
                    { value: 'sos', label: st.L('দরকার হলে (SOS)', 'When needed (SOS)') },
                    { value: 'refill', label: st.L('আবার কেনা', 'Buy again') },
                    { value: 'history', label: st.L('আগের দিনগুলো', 'Past days') },
                    { value: 'settings', label: st.L('সেটিং', 'Settings') },
                ]}
            />
            {['today', 'meds', 'sos'].includes(tab) && (
                <Button variant="soft" className="w-full" onClick={() => setAddMed(true)}>
                    <Plus className="h-4 w-4" /> {st.L('ওষুধ / রিমাইন্ডার নিজে যোগ করুন', 'Add a medicine / reminder yourself')}
                </Button>
            )}
            {tab === 'sos' && <PrnSection memberId={active.id} />}
            {tab === 'refill' && <PacketsTab />}

            {tab === 'today' && onlyRxRow && (
                <div className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900 ring-1 ring-brand-200">
                    <FileText className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">{st.L(`শুধু প্রেসক্রিপশন ${onlyRxRow.code}-এর ওষুধ`, `Only medicines of prescription ${onlyRxRow.code}`)}</span>
                    <Button size="sm" variant="ghost" onClick={() => setSp({})}>
                        {st.L('সব দেখুন', 'See all')}
                    </Button>
                </div>
            )}
            {tab === 'today' && onlyRxRow && <RxStartAsk rxId={onlyRxRow.id} />}
            {tab === 'today' && <CatchUpCard memberId={active.id} />}
            {tab === 'today' && <RoutineAsk />}
            {tab === 'today' &&
                (slots.length === 0 ? (
                    <Card>
                        <EmptyState compact icon={AlarmClock} tone="slate" title={st.L(`${memberName(active.id)}-এর আজ কোনো ওষুধ নেই`, `No medicines for ${memberName(active.id)} today`)} text={st.L('প্রেসক্রিপশন যোগ করলে, বা নিজে ওষুধ যোগ করলে সময়মতো মনে করাবো।', "Add a prescription or a medicine yourself and we'll remind you on time.")} />
                    </Card>
                ) : (
                    slots.map((s) => {
                        const meta = slotOfTime(s.items[0].time);
                        return (
                            <section key={s.k}>
                                <SectionTitle>{meta.icon} {meta.bn}</SectionTitle>
                                <div data-tour="pt-doses" className="space-y-2">
                                    {s.items.map((d) => {
                                        const before = /আগে/.test(d.item.timing);
                                        const open = !d.log || d.log.status === 'snoozed' || d.log.status === 'assumed';
                                        return (
                                            <Card key={d.key} className="p-3">
                                              <div className="flex items-center gap-3">
                                                <div className="w-16 shrink-0 text-center text-sm font-semibold tabular-nums">{time12(d.time)}</div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate font-medium">{medLabel(d.item, medicineById)}</div>
                                                    <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
                                                        {doseText(d.item.dose)}
                                                        <Badge tone={before ? 'amber' : 'blue'}>{d.item.timing}</Badge>
                                                        {d.time !== d.orig && <span>({st.L('ডাক্তার', 'Doctor')}: {time12(d.orig)})</span>}
                                                        {d.own && <span className="text-brand-700">· {st.L('আপনার সময়', 'Your time')}</span>}
                                                    </div>
                                                </div>
                                                {d.log?.status === 'taken' && <Badge tone="green"><Check className="h-3 w-3" /> {st.L('খেয়েছেন', 'Taken')}</Badge>}
                                                {d.log?.status === 'missed' && <Badge tone="red"><X className="h-3 w-3" /> {st.L('খাননি', 'Missed')}</Badge>}
                                                {d.log?.status === 'skipped' && <Badge>{st.L('বাদ', 'Skipped')}</Badge>}
                                                {d.log?.status === 'assumed' && <Badge tone="green">✓ {st.L('ধরে নেওয়া', 'Assumed')}</Badge>}
                                                <button type="button" onClick={() => setTimeDose(d)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100" aria-label={st.L('রিমাইন্ডারের সময় বদলান', 'Change reminder time')}>
                                                    <Pencil className="h-4 w-4" />
                                                </button>
                                              </div>
                                                {open && (
                                                    <div className="mt-2 flex gap-2">
                                                        <Button className="flex-1" onClick={() => pat_logDose(d.key, 'taken')}>
                                                            <Check className="h-4 w-4" /> {st.L('খেয়েছি', 'Taken')}
                                                        </Button>
                                                        <Button variant="outline" onClick={() => pat_logDose(d.key, 'snoozed')} aria-label={st.L('৩০ মিনিট পরে মনে করাও', 'Remind me in 30 minutes')}>
                                                            <AlarmClock className="h-4 w-4" /> {st.L('৩০ মি. পরে', 'In 30 min')}
                                                        </Button>
                                                        <Button variant="outline" onClick={() => setSkip({ key: d.key, name: medLabel(d.item, medicineById) })}>
                                                            <SkipForward className="h-4 w-4" /> {st.L('বাদ দেব', 'Skip')}
                                                        </Button>
                                                    </div>
                                                )}
                                            </Card>
                                        );
                                    })}
                                </div>
                            </section>
                        );
                    })
                ))}

            {tab === 'meds' && (
                <div className="space-y-2">
                    {memberRx.length === 0 && <p className="py-2 text-center text-sm text-muted">{st.L('প্রেসক্রিপশনের চলমান কোনো ওষুধ নেই', 'No ongoing prescription medicines')}</p>}
                    {memberRx.flatMap((rx) =>
                        rx.items.filter((it) => it.days).map((it, i) => {
                            const start = new Date(rx.issuedAt);
                            start.setHours(0, 0, 0, 0);
                            const done = Math.min(it.days, Math.max(0, Math.round((Date.now() - start) / 864e5)));
                            const complete = done >= it.days;
                            return (
                                <Card key={`${rx.id}-${i}`} className="p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="truncate font-medium">{medLabel(it, medicineById)}</div>
                                            <div className="text-xs text-muted">{doseText(it.dose)} · {st.L(`দিনে ${bnDigits(it.perDay)} বার`, `${bnDigits(it.perDay)} times a day`)} · {it.timing}</div>
                                        </div>
                                        {complete ? <Badge tone="green">{st.L('কোর্স শেষ', 'Course done')}</Badge> : <Badge tone="brand">{st.L(`${bnDigits(it.days - done)} দিন বাকি`, `${bnDigits(it.days - done)} days left`)}</Badge>}
                                    </div>
                                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                                        <div className="h-full bg-brand-500" style={{ width: `${(done / it.days) * 100}%` }} />
                                    </div>
                                    <div className="mt-1 text-[11px] text-muted">{st.L('প্রেসক্রিপশন', 'Prescription')} {rx.code} · {bnDigits(done)}/{bnDigits(it.days)} {st.L('দিন', 'days')}</div>
                                </Card>
                            );
                        }),
                    )}
                    <MyMedsList memberId={active.id} />
                </div>
            )}

            {tab === 'history' && (
                <div className="space-y-2">
                    <p className="text-sm text-slate-600">{st.L('টিক দিতে ভুলে গেলে বা ভুল হলে — যেকোনো ওষুধে চাপুন, বদলান। ? = নিশ্চিত না', 'Forgot to tick or ticked wrong? Tap any medicine to change it. ? = not sure')}</p>
                    {[...Array(7)].map((_, i) => {
                        const d = addDays(new Date(), -i);
                        const list = dosesFor(doseList, active.id, d, pat_doseLog, pat_timePrefs);
                        if (!list.length) return null;
                        return (
                            <Card key={i} className="p-3">
                                <div className="mb-2 text-sm font-semibold">{i === 0 ? st.L('আজ', 'Today') : i === 1 ? st.L('গতকাল', 'Yesterday') : `${dayNameBn(d)}, ${fmtDate(d)}`}</div>
                                {/* tap any dose to change it later ("পরে দেওয়া") — forgot to tick, or ticked wrong */}
                                <div className="flex flex-wrap gap-1.5">
                                    {list.map((x) => {
                                        const s = x.log?.status;
                                        return (
                                            <button
                                                type="button"
                                                key={x.key}
                                                onClick={() => setPastDose({ dose: x, day: d })}
                                                className={cx('min-h-11 rounded-lg px-2.5 py-1.5 text-left text-sm', s === 'taken' ? 'bg-emerald-50 text-emerald-800' : s === 'assumed' ? 'border border-dashed border-emerald-400 bg-emerald-50/60 text-emerald-700' : s === 'missed' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600')}
                                            >
                                                {s === 'taken' || s === 'assumed' ? '✓' : s === 'missed' ? '✗' : s === 'skipped' ? '⏭' : '?'} {time12(x.time)} {medLabel(x.item, medicineById)}
                                                {s === 'assumed' && <span className="text-xs"> · {st.L('ধরে নেওয়া', 'assumed')}</span>}
                                                {x.log?.late && <span className="text-xs"> · {st.L('পরে দেওয়া', 'marked later')}</span>}
                                            </button>
                                        );
                                    })}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {tab === 'settings' && <RoutineCard />}
            {tab === 'settings' && <AutoTakenCard memberId={active.id} />}
            {tab === 'settings' && <CarePlanRow memberId={active.id} />}
            {tab === 'settings' && <KhataLine />}
            {tab === 'settings' && (
                <Card className="divide-y divide-line">
                    {[
                        ['app', st.L('অ্যাপ নোটিফিকেশন', 'App notification'), Smartphone, st.L('ফোনে অ্যালার্ম ও নোটিফিকেশন', 'Alarm and notification on your phone')],
                        ['sms', 'SMS', MessageSquare, st.L('ইন্টারনেট না থাকলেও পাবেন', 'Works even without internet')],
                        ['whatsapp', 'WhatsApp', MessageCircle, st.L('ছবিসহ রিমাইন্ডার', 'Reminder with a picture')],
                        ['caregiver', st.L('পরিবারকে জানানো', 'Tell the family'), Users, st.L('বাবা/ছেলের ওষুধ বাদ গেলে আমাকে জানাবে', "Tells me if father/son misses a medicine")],
                    ].map(([k, l, I, t]) => {
                        const needPlan = !paid && (k === 'sms' || k === 'whatsapp');
                        return (
                        <div key={k} className="flex min-h-14 items-center gap-3 px-4 py-3">
                            <I className="h-5 w-5 shrink-0 text-brand-700" />
                            <div className="min-w-0 flex-1">
                                <div className="text-[15px] font-medium">{l}</div>
                                <div className="text-xs text-muted">{needPlan ? st.L(`Plus (${taka(planPrice(st, 'patient_plus'))}/মাস) থেকে — অ্যাপের নোটিফিকেশন ফ্রি`, `From Plus (${taka(planPrice(st, 'patient_plus'))}/month) — app notifications are free`) : t}</div>
                            </div>
                            {needPlan ? (
                                <button type="button" className="min-h-9 rounded-full bg-brand-50 px-3 text-xs font-medium text-brand-800" onClick={() => navigate('/patient/me')}>
                                    {st.L('Plus দেখুন', 'See Plus')}
                                </button>
                            ) : (
                            <Toggle
                                checked={!!prefs[k]}
                                onChange={(v) => {
                                    pat_setPrefs({ [k]: v });
                                    notify(`${l} ${v ? st.L('চালু', 'on') : st.L('বন্ধ', 'off')}`);
                                }}
                                label={l}
                            />
                            )}
                        </div>
                        );
                    })}
                    {/* the member has their own phone but no app (old father, basic phone) → the SMS goes to THEIR phone */}
                    {active.id !== ME && active.ownPhone && (() => {
                        const onApp = !!accountByPhone(st, active.ownPhone);
                        const l = st.L('ওষুধের সময় ওঁর ফোনে SMS', 'SMS to their phone at medicine time');
                        return (
                            <div className="flex min-h-14 items-center gap-3 px-4 py-3">
                                <MessageSquare className="h-5 w-5 shrink-0 text-brand-700" />
                                <div className="min-w-0 flex-1">
                                    <div className="text-[15px] font-medium">{l}</div>
                                    <div className="text-xs text-muted">
                                        {onApp ? st.L(`${active.name} নিজে অ্যাপে আছেন — ওঁর ফোনে নোটিফিকেশন যায়, SMS লাগবে না`, `${active.name} is on the app — notifications go to their phone, no SMS needed`) : !paid ? st.L(`Plus (${taka(planPrice(st, 'patient_plus'))}/মাস) থেকে — ${bnDigits(active.ownPhone)}`, `From Plus (${taka(planPrice(st, 'patient_plus'))}/month) — ${bnDigits(active.ownPhone)}`) : st.L(`${bnDigits(active.ownPhone)} — অ্যাপ ছাড়া সাধারণ ফোনেও পাবেন`, `${bnDigits(active.ownPhone)} — works on a basic phone without the app`)}
                                    </div>
                                </div>
                                {onApp ? null : !paid ? (
                                    <button type="button" className="min-h-9 rounded-full bg-brand-50 px-3 text-xs font-medium text-brand-800" onClick={() => navigate('/patient/me')}>
                                        {st.L('Plus দেখুন', 'See Plus')}
                                    </button>
                                ) : (
                                    <Toggle checked={!!prefs.memberSms?.[active.id]} onChange={(v) => st.pat_setMemberSms(active.id, v)} label={l} />
                                )}
                            </div>
                        );
                    })()}
                </Card>
            )}

            <AddMedSheet key={`${active.id}-${String(addMed)}`} open={addMed} onClose={() => setAddMed(false)} />
            <SkipSheet dose={skip} onClose={() => setSkip(null)} />
            {pastDose && <PastDoseSheet key={pastDose.dose.key} dose={pastDose.dose} day={pastDose.day} onClose={() => setPastDose(null)} />}
            {timeDose && <DoseTimeSheet key={timeDose.key} dose={timeDose} onClose={() => setTimeDose(null)} />}

            {active.id !== ME && <p className="text-center text-xs text-muted">{st.L(`${active.name}-এর রিমাইন্ডার আপনার ফোনেও আসবে (পরিবারের দেখাশোনা)।`, `${active.name}'s reminders will also come to your phone (family care).`)}</p>}
        </div>
    );
}
