// চলমান চিকিৎসা — the doctor's side (rules: lib/journey.js, data: mock/slices/journey.js).
//   JourneyList   → ফলো-আপ → "চলমান চিকিৎসা": red / amber first, then who has not answered, then the next check-in
//   JourneyRoom   → one patient: the chat (ConsultChat threadId) beside the patient's file (medicines bought/taken,
//                   home readings, last Rx), the week of pregnancy, and the AI helper settings — all on one screen
//   StartJourney  → from the patient page: type · every N days · LMP (pregnancy) · how long · AI helper — one form
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Baby, Bot, CalendarClock, FileText, HeartPulse, MessageCircle } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, FormDrawer, Input, PageHeader, Segmented, SectionTitle } from '../../ui/kit';
import { cx, digits, fmtDate, fmtTime, lx } from '../../lib/format';
import { D, useDoc } from './lib';
import { Toggle } from './common';
import ConsultChat from '../../ui/ConsultChat';
import AdherenceCard from './AdherenceCard';
import { LEVEL_BN, QUESTION_BANK, pregnancyWeek, qsOf, startTypes, typeOf } from '../../lib/journey';
import { openCheckin, unreadFor, visibleToMember } from '../../mock/slices/journey';
import { orgAccess } from '../../mock/slices/orgStaff';

const TONE = ['green', 'amber', 'red'];
const weekLine = (j) => {
    const w = pregnancyWeek(j.lmp);
    return w ? lx(`${digits(w.week)} সপ্তাহ · সম্ভাব্য তারিখ ${fmtDate(w.edd)}`, `Week ${digits(w.week)} · due ${fmtDate(w.edd)}`) : null;
};

/** Ordered for the morning: who needs the doctor first. */
export function journeyRows(st, doctorId) {
    const acc = orgAccess(st, 'doctor'); // doctor: all · nurse: hers (not "শুধু আমি", not another nurse's)
    return (st.cj_journeys || [])
        .filter((j) => j.doctorId === doctorId && j.status === 'active' && visibleToMember(j, acc))
        .map((j) => {
            const t = st.cs_threads?.[j.id] || [];
            const last = t[t.length - 1];
            const said = [...t].reverse().find((m) => m.from === 'patient' && m.kind === 'text'); // what the patient last wrote
            const unread = unreadFor(st, j.id, 'team');
            return { said, j, p: (st.patients || []).find((x) => x.id === j.patientId), waiting: !!openCheckin(st, j.id), unread, last };
        })
        // the doctor sees the nurse's "ডাক্তারকে দেখান" first, then red / amber, then new messages
        .sort((a, b) => (acc.isOwner ? Number(!!b.j.ask) - Number(!!a.j.ask) : 0) || (b.j.flag?.level || 0) - (a.j.flag?.level || 0) || b.unread - a.unread || String(a.j.nextAt).localeCompare(String(b.j.nextAt)));
}

const nurseName = (st, id) => (st.org_members?.doctor || []).find((m) => m.id === id)?.name || lx('নার্স', 'Nurse');

export function JourneyList() {
    const st = useDoc();
    const { L } = st;
    const rows = journeyRows(st, st.me.id);
    if (!rows.length)
        return <EmptyState icon={HeartPulse} title={L('এখনো কেউ চলমান চিকিৎসায় নেই', 'Nobody in ongoing care yet')} text={L('রোগীর পাতা → “চলমান চিকিৎসা শুরু” — গর্ভকালীন, ডায়াবেটিস, প্রেশার বা কয়েক মাসের চিকিৎসা। অ্যাপ নিজে খোঁজ নেবে, রোগী সরাসরি মেসেজ করবেন।', 'Patient page → “Start ongoing care” — pregnancy, diabetes, BP or a few months of treatment. The app checks in by itself; the patient messages you directly.')} actionLabel={L('রোগীর লিস্ট', 'Patient list')} to={`${D}/patients`} />;
    return (
        <div className="space-y-2">
            {orgAccess(st, 'doctor').isOwner && <BroadcastButton rows={rows} />}
            {rows.map(({ j, p, waiting, unread, said }) => (
                <Link key={j.id} to={`${D}/followups/j/${j.id}`} className="block">
                    <Card className={cx('flex items-center gap-3 p-3.5 hover:ring-brand-300', j.flag?.level === 2 && 'ring-2 ring-rose-300')}>
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-50 text-xl">{typeOf(j).icon}</span>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <b>{p?.name || L('রোগী', 'Patient')}</b>
                                <span className="text-xs text-muted">{j.postnatal ? L('প্রসবের পরে', 'Postnatal') : typeOf(j).bn}</span>
                                {j.flag && <Badge tone={TONE[j.flag.level]}>{LEVEL_BN[j.flag.level]}{j.flag.why?.length ? ` · ${j.flag.why[0]}` : ''}</Badge>}
                                {j.ask && <Badge tone="violet">{L('নার্স পাঠালেন', 'Sent by nurse')}</Badge>}
                                {unread > 0 && <Badge tone="brand">{L('নতুন', 'New')} {digits(unread)}</Badge>}
                                {j.nurseId && j.nurseId !== 'doctor' && <span className="text-[11px] text-muted">· {nurseName(st, j.nurseId)}</span>}
                            </div>
                            <div className="truncate text-xs text-muted">
                                {weekLine(j) || L(`প্রতি ${digits(j.everyDays)} দিনে খোঁজ`, `Check-in every ${digits(j.everyDays)} days`)} · {waiting ? L('উত্তরের অপেক্ষা', 'Awaiting reply') : L(`পরের খোঁজ ${fmtDate(j.nextAt)}`, `Next check-in ${fmtDate(j.nextAt)}`)}
                            </div>
                            {said && <div className="truncate text-xs text-slate-600">{L('রোগী', 'Patient')}: “{said.text}”</div>}
                        </div>
                        <MessageCircle className="h-5 w-5 shrink-0 text-brand-700" />
                    </Card>
                </Link>
            ))}
        </div>
    );
}

export function JourneyRoom() {
    const { id } = useParams();
    const nav = useNavigate();
    const st = useDoc();
    const { me, cj_set, cj_end, cj_delivered, doc_updateDoctor, prescriptions = [], L } = st;
    const acc = orgAccess(st, 'doctor');
    const j = (st.cj_journeys || []).find((x) => x.id === id && x.doctorId === me.id && visibleToMember(x, acc));
    const isDoctor = acc.isOwner || acc.can('rx');
    const [baby, setBaby] = useState(null);
    const [askNote, setAskNote] = useState(null);
    const [hours, setHours] = useState(me.replyHours || '');
    if (!j) return <EmptyState icon={HeartPulse} title={L('পাওয়া যায়নি', 'Not found')} text={L('হয়তো অন্য ডাক্তারের রোগী, বা লিংক ভুল।', 'Maybe another doctor’s patient, or the link is wrong.')} actionLabel={L('চলমান চিকিৎসা', 'Ongoing care')} to={`${D}/followups?tab=journey`} />;
    const p = (st.patients || []).find((x) => x.id === j.patientId);
    const t = typeOf(j);
    const rx = prescriptions.filter((r) => r.doctorId === me.id && r.patientId === j.patientId && r.status !== 'draft').sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)))[0];
    const ai = j.ai || {};
    const setAi = (k) => (v) => cj_set(j.id, { ai: { ...ai, [k]: v } });
    const qs = qsOf(j);
    const active = j.status === 'active';
    return (
        <div className="space-y-4">
            <PageHeader
                title={p?.name || L('রোগী', 'Patient')}
                subtitle={`${t.icon} ${j.postnatal ? L('প্রসবের পরের ফলো-আপ', 'Postnatal follow-up') : t.bn} · ${L('শুরু', 'started')} ${fmtDate(j.startAt)}${j.until ? L(` · চলবে ${fmtDate(j.until)} পর্যন্ত`, ` · runs until ${fmtDate(j.until)}`) : ''}${j.invitedVia === 'sms' && !j.joinedAt ? L(' · SMS-এ লিংক গেছে', ' · link sent by SMS') : ''}`}
                actions={
                    <Button variant="ghost" onClick={() => nav(`${D}/followups?tab=journey`)}>
                        <ArrowLeft className="h-4 w-4" /> {L('সব', 'All')}
                    </Button>
                }
                primary={{ label: L('রোগীর পাতা', 'Patient page'), icon: FileText, onClick: () => nav(`${D}/patients/${j.patientId}`) }}
            />
            {j.flag?.level === 2 && (
                <Card className="border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
                    <b>{L('জরুরি', 'Urgent')}:</b> {j.flag.why?.join(', ')} ({fmtDate(j.flag.at)} {fmtTime(j.flag.at)}) — {L('রোগীকে হাসপাতালে যেতে বলা হয়েছে। ফোন করে খোঁজ নিন।', 'the patient was told to go to hospital. Call to check.')}
                    <a href={`tel:${p?.phone || ''}`} className="ml-2 font-semibold underline">{L('ফোন', 'Call')}</a>
                </Card>
            )}
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-2">
                    {j.ask && (
                        <Card className="border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">
                            <b>{j.ask.by}</b> {L('ডাক্তারকে দেখাতে পাঠিয়েছেন', 'sent this for the doctor')}{j.ask.note ? ` — "${j.ask.note}"` : ''} · {fmtTime(j.ask.at)}{isDoctor ? L(' — আপনি লিখলেই এটা সরে যাবে।', ' — it clears once you reply.') : ''}
                        </Card>
                    )}
                    <ConsultChat threadId={j.id} role={isDoctor ? 'doctor' : 'nurse'} by={isDoctor ? undefined : acc.member?.name} height="max-h-[32rem]" />
                    {/* nurse: medical question → one tap to the doctor (top of the list + bell); never changes medicines */}
                    {!isDoctor && active && !j.ask && (
                        askNote == null ? (
                            <Button variant="outline" className="w-full" onClick={() => setAskNote('')}>
                                {L('ডাক্তারকে দেখান', 'Show the doctor')}
                            </Button>
                        ) : (
                            <div className="flex gap-2">
                                <Input value={askNote} onChange={(e) => setAskNote(e.target.value)} placeholder={L('এক লাইনে কেন — যেমন: ওষুধ বদলাতে চান', 'Why, in one line — e.g. wants to change medicine')} />
                                <Button onClick={() => (st.cj_escalate(j.id, acc.member?.name || 'নার্স', askNote.trim()), setAskNote(null))}>{L('পাঠান', 'Send')}</Button>
                            </div>
                        )
                    )}
                </div>
                <div className="space-y-3">
                    {j.type === 'pregnancy' && j.lmp && (
                        <Card className="p-4">
                            <SectionTitle>{L('গর্ভের সময়', 'Pregnancy')}</SectionTitle>
                            <div className="text-2xl font-semibold">{L(`${digits(pregnancyWeek(j.lmp).week)} সপ্তাহ`, `Week ${digits(pregnancyWeek(j.lmp).week)}`)}</div>
                            <div className="text-sm text-muted">{L('শেষ মাসিক', 'LMP')} {fmtDate(j.lmp)} · {L('সম্ভাব্য তারিখ', 'due date')} {fmtDate(pregnancyWeek(j.lmp).edd)}</div>
                            {active && isDoctor && (
                                <Button variant="soft" className="mt-3 w-full" onClick={() => setBaby({ name: '', sex: 'F' })}>
                                    <Baby className="h-4 w-4" /> {L('ডেলিভারি হয়েছে', 'Delivered')}
                                </Button>
                            )}
                        </Card>
                    )}
                    {rx && (
                        <Link to={`${D}/rx/${rx.id}`} className="block">
                            <Card className="p-3 text-sm hover:ring-brand-300">
                                <div className="text-xs text-muted">{L('শেষ প্রেসক্রিপশন', 'Last prescription')} · {fmtDate(rx.issuedAt)}</div>
                                <div className="truncate">{(rx.items || []).map((i) => i.name).join(' · ')}</div>
                            </Card>
                        </Link>
                    )}
                    <AdherenceCard patientId={j.patientId} />
                    {active && isDoctor && <WhoHandles j={j} />}
                    {active && isDoctor && (
                        <Card className="space-y-3 p-4">
                            <SectionTitle>
                                <span className="inline-flex items-center gap-1.5"><Bot className="h-4 w-4 text-violet-600" /> {L('AI সহকারী', 'AI assistant')}</span>
                            </SectionTitle>
                            <Toggle checked={!!ai.checkin} onChange={setAi('checkin')} label={L('নিজে থেকে খোঁজ নেবে', 'Checks in by itself')} hint={L(`প্রতি ${digits(j.everyDays)} দিনে রোগের প্রশ্ন — উত্তরে রং: সবুজ ভালো, হলুদ আপনি দেখবেন, লাল এখনই হাসপাতাল`, `Questions every ${digits(j.everyDays)} days — answer colour: green fine, yellow you review, red hospital now`)} />
                            <Field label={L('কত দিন পরপর', 'How often')}>
                                <Segmented value={String(j.everyDays)} onChange={(v) => cj_set(j.id, { everyDays: Number(v) })} options={['3', '7', '14', '30'].map((v) => ({ value: v, label: L(`${digits(v)} দিন`, `${digits(v)} days`) }))} />
                            </Field>
                            <div>
                                <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কী জিজ্ঞেস করবে', 'What to ask')}</div>
                                <div className="flex flex-wrap gap-1.5">
                                    {qs.map((q) => {
                                        const on = !j.off?.includes(q.k);
                                        return (
                                            <button key={q.k} type="button" aria-pressed={on} onClick={() => cj_set(j.id, { off: on ? [...(j.off || []), q.k] : (j.off || []).filter((x) => x !== q.k) })} className={cx('min-h-9 rounded-full px-2.5 text-xs ring-1', on ? 'bg-brand-50 text-brand-800 ring-brand-300' : 'bg-white text-slate-400 line-through ring-line')}>
                                                {q.q.replace(/\s*\(.*\)$/, '').replace(/\?$/, '')}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <Toggle checked={!!ai.answer} onChange={setAi('answer')} label={L('রোগীর খাতা থেকে প্রথম উত্তর', 'First reply from the patient file')} hint={L('পরের চেকআপ, ওষুধের সময় — শুধু খাতা থেকে। পরামর্শ দেয় না; বিপদের কথায় হাসপাতালে পাঠায়।', 'Next check-up, medicine times — from the file only. Gives no advice; sends danger signs to hospital.')} />
                            <Toggle checked={!!ai.sms} onChange={setAi('sms')} label={L('অ্যাপ নেই — SMS-এ জিজ্ঞেস', 'No app — ask by SMS')} hint={L('আপনার SMS থেকে কাটবে; অ্যাপে থাকলে সবসময় ফ্রি', 'Uses your SMS; always free on the app')} />
                            <Field label={L('আপনি সাধারণত কখন উত্তর দেন', 'When you usually reply')} hint={L('রোগী মেসেজ দিলে AI এটা জানিয়ে দেবে', 'AI tells the patient this when they message')}>
                                <div className="flex gap-2">
                                    <Input value={hours} onChange={(e) => setHours(e.target.value)} placeholder={L('যেমন রাত ৯টার পর', 'e.g. after 9 pm')} />
                                    <Button variant="outline" onClick={() => doc_updateDoctor(me.id, { replyHours: hours.trim() || undefined }, L('সেভ হয়েছে', 'Saved'))}>{L('সেভ', 'Save')}</Button>
                                </div>
                            </Field>
                            <Button variant="ghost" className="w-full" onClick={() => cj_end(j.id)}>
                                {L('চলমান চিকিৎসা শেষ করুন', 'End ongoing care')}
                            </Button>
                        </Card>
                    )}
                </div>
            </div>
            <FormDrawer open={!!baby} onClose={() => setBaby(null)} title={L('ডেলিভারি হয়েছে', 'Delivered')} saveText={L('লিখে রাখুন', 'Record')} onSave={() => (cj_delivered(j.id, { babyName: baby.name.trim() || 'নবজাতক', sex: baby.sex }), setBaby(null))}>
                {baby && (
                    <div className="space-y-4">
                        <Field label={L('বাচ্চার নাম (পরে বদলানো যাবে)', 'Baby’s name (can change later)')}>
                            <Input value={baby.name} onChange={(e) => setBaby({ ...baby, name: e.target.value })} placeholder={L('নবজাতক', 'Newborn')} />
                        </Field>
                        <Field label={L('ছেলে / মেয়ে', 'Boy / girl')}>
                            <Segmented value={baby.sex} onChange={(v) => setBaby({ ...baby, sex: v })} options={[{ value: 'F', label: L('মেয়ে', 'Girl') }, { value: 'M', label: L('ছেলে', 'Boy') }]} />
                        </Field>
                        <p className="text-xs text-muted">{L('মায়ের প্রসবের পরের ফলো-আপ ৬ সপ্তাহ চলবে। বাচ্চা মায়ের পরিবারে যোগ হবে — টিকার মনে করানো সেখানে।', 'The mother’s postnatal follow-up runs 6 weeks. The baby joins the mother’s family — vaccine reminders are there.')}</p>
                    </div>
                )}
            </FormDrawer>
        </div>
    );
}

/**
 * "চলমান চিকিৎসা শুরু" — one short form on the patient page. The list: the doctor's own types → ready types of their
 * departments → সাধারণ → "আরও" (the rest, one tap away) → "+ নতুন ধরন" (made once, saved for every later patient).
 */
export function StartJourney({ patient, open, onClose }) {
    const st = useDoc();
    const { L } = st;
    const nav = useNavigate();
    const own = (st.cj_types || []).filter((t) => t.doctorId === st.me.id);
    const list = startTypes(st.me, own);
    const male = patient?.sex === 'M';
    const guess = patient?.pregnant ? 'pregnancy' : (patient?.chronic || []).some((c) => /diab/i.test(c)) ? 'diabetes' : (patient?.chronic || []).some((c) => /hypert|bp/i.test(c)) ? 'bp' : 'general';
    const [pick, setPick] = useState({ type: guess });
    const [more, setMore] = useState(![...list.first].some((t) => t.k === guess) && guess !== 'general');
    const [making, setMaking] = useState(false);
    const [every, setEvery] = useState('7');
    const [lmp, setLmp] = useState('');
    const [months, setMonths] = useState('3');
    const preg = pick.type === 'pregnancy';
    const moreList = list.more.filter((t) => !(male && t.k === 'pregnancy'));
    const save = () => {
        if (making) return (st.notify(L('আগে নতুন ধরনটা সেভ করুন', 'Save the new type first'), 'info'), false);
        if (preg && !lmp) return (st.notify(L('শেষ মাসিকের তারিখ দিন — সপ্তাহ নিজে থেকে গুনবে', 'Give the LMP date — weeks are counted automatically'), 'error'), false);
        const id = st.cj_start({ doctorId: st.me.id, patientId: patient.id, type: pick.type || 'general', typeId: pick.typeId, everyDays: Number(every), lmp: lmp || undefined, months: preg ? undefined : Number(months) || undefined });
        if (id) nav(`${D}/followups/j/${id}`);
    };
    const tile = (key, on, icon, label, onClick) => (
        <button key={key} type="button" aria-pressed={on} onClick={onClick} className={cx('flex min-h-12 items-center gap-2 rounded-xl px-3 text-left text-sm ring-1', on ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-white ring-line')}>
            <span className="text-lg">{icon}</span> {label}
        </button>
    );
    const readyTile = (t) => (male && t.k === 'pregnancy' ? null : tile(t.k, pick.type === t.k && !pick.typeId, t.icon, t.bn, () => setPick({ type: t.k })));
    return (
        <FormDrawer open={open} onClose={onClose} title={L('চলমান চিকিৎসা শুরু', 'Start ongoing care')} subtitle={patient?.name} saveText={L('শুরু করুন — রোগীকে জানাবে', 'Start — the patient will be told')} onSave={save}>
            <div className="space-y-4">
                <Field label={L('কোন ধরনের', 'Type')}>
                    <div className="grid grid-cols-2 gap-2">
                        {list.own.map((t) => tile(t.id, pick.typeId === t.id, t.icon, t.name, () => setPick({ typeId: t.id })))}
                        {list.first.map(readyTile)}
                        {more && list.more.map(readyTile)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-sm">
                        {!more && moreList.length > 0 && (
                            <button type="button" onClick={() => setMore(true)} className="font-medium text-brand-700">
                                {L('আরও', 'More')} ({digits(moreList.length)})
                            </button>
                        )}
                        {!making && (
                            <button type="button" onClick={() => setMaking(true)} className="font-medium text-brand-700">
                                {L('+ নতুন ধরন (নিজের প্রশ্ন)', '+ New type (own questions)')}
                            </button>
                        )}
                    </div>
                </Field>
                {making && (
                    <TypeMaker
                        onCancel={() => setMaking(false)}
                        onSaved={(id) => {
                            setMaking(false);
                            setPick({ typeId: id });
                        }}
                    />
                )}
                {preg ? (
                    <Field label={L('শেষ মাসিকের প্রথম দিন (LMP)', 'First day of last period (LMP)')} hint={L('সপ্তাহ আর সম্ভাব্য তারিখ অ্যাপ নিজে গুনবে', 'The app counts the week and due date itself')}>
                        <Input type="date" value={lmp} onChange={(e) => setLmp(e.target.value)} />
                    </Field>
                ) : (
                    <Field label={L('কত দিন চলবে', 'How long')}>
                        <Segmented value={months} onChange={setMonths} options={[['1', L('১ মাস', '1 month')], ['2', L('২ মাস', '2 months')], ['3', L('৩ মাস', '3 months')], ['6', L('৬ মাস', '6 months')], ['', L('শেষ না করা পর্যন্ত', 'Until ended')]].map(([value, label]) => ({ value, label }))} />
                    </Field>
                )}
                <Field label={L('অ্যাপ কত দিন পরপর খোঁজ নেবে', 'How often the app checks in')}>
                    <Segmented value={every} onChange={setEvery} options={['3', '7', '14', '30'].map((v) => ({ value: v, label: L(`${digits(v)} দিন`, `${digits(v)} days`) }))} />
                </Field>
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                    <div className="mb-1 flex items-center gap-1 font-semibold text-slate-800"><CalendarClock className="h-3.5 w-3.5" /> {L('রোগী যা পাবেন', 'What the patient gets')}</div>
                    {L('অ্যাপে থাকলে ফ্রি নোটিশ; না থাকলে একটা SMS লিংক (OTP দিয়ে ব্রাউজারেই খোলে)। সরাসরি আপনাকে মেসেজ, রিপোর্ট পাঠানো, পরের তারিখ — আপনার WhatsApp নম্বর দিতে হবে না।', 'A free notice on the app; otherwise one SMS link (opens in the browser with an OTP). Direct messages to you, sending reports, next date — no need to give your WhatsApp number.')}
                </div>
            </div>
        </FormDrawer>
    );
}

const ICONS = ['📋', '🫘', '🫁', '🦴', '🧠', '💊', '🩹', '👶'];
const LEVEL_CHIP = [['0', 'সমস্যা নয়', 'Not a problem'], ['1', 'হলুদ — আমি দেখব', 'Yellow — I review'], ['2', 'লাল — এখনই হাসপাতাল', 'Red — hospital now']];

/** Make a type once: name, icon, tap ready questions (colour rule included), add own yes/no questions. */
function TypeMaker({ onCancel, onSaved }) {
    const st = useDoc();
    const { L } = st;
    const [name, setName] = useState('');
    const [icon, setIcon] = useState('📋');
    const [keys, setKeys] = useState(['feel', 'meds', 'newp']);
    const [mine, setMine] = useState([]); // own questions { q, lvl }
    const [q, setQ] = useState('');
    const [lvl, setLvl] = useState('1');
    const toggle = (k) => setKeys((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]));
    const addMine = () => {
        if (!q.trim()) return;
        setMine((x) => [...x, { q: q.trim().replace(/\?*$/, '?'), lvl: Number(lvl) }]);
        setQ('');
    };
    const save = () => {
        if (!name.trim()) return st.notify(L('ধরনের একটা নাম দিন — যেমন কিডনি ফলো-আপ', 'Give the type a name — e.g. kidney follow-up'), 'error');
        const qs = [...QUESTION_BANK.filter((x) => keys.includes(x.k)), ...mine.map((m, i) => ({ k: `own${i + 1}`, q: m.q, type: 'yesno', flag: m.lvl ? { yes: m.lvl } : undefined, why: m.q.replace(/\?$/, '') }))];
        if (!qs.length) return st.notify(L('অন্তত একটা প্রশ্ন বাছুন', 'Pick at least one question'), 'error');
        onSaved(st.cj_saveType({ doctorId: st.me.id, name, icon, qs }));
    };
    const chip = (on) => cx('min-h-9 rounded-full px-2.5 text-xs ring-1', on ? 'bg-brand-50 text-brand-800 ring-brand-400' : 'bg-white text-slate-600 ring-line');
    return (
        <div className="space-y-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-line">
            <div className="text-sm font-semibold">{L('নতুন ধরন — একবার বানালে সব রোগীর জন্য', 'New type — make once, use for every patient')}</div>
            <div className="flex gap-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={L('নাম, যেমন কিডনি ফলো-আপ', 'Name, e.g. kidney follow-up')} />
            </div>
            <div className="flex flex-wrap gap-1.5">
                {ICONS.map((x) => (
                    <button key={x} type="button" aria-pressed={icon === x} onClick={() => setIcon(x)} className={cx('grid h-9 w-9 place-items-center rounded-lg text-lg ring-1', icon === x ? 'bg-white ring-2 ring-brand-600' : 'bg-white ring-line')}>
                        {x}
                    </button>
                ))}
            </div>
            <div>
                <div className="mb-1 text-[13px] font-medium text-slate-700">{L('প্রশ্ন বাছুন (চাপ দিলে যোগ / বাদ)', 'Pick questions (tap to add / remove)')}</div>
                <div className="flex flex-wrap gap-1.5">
                    {QUESTION_BANK.map((x) => (
                        <button key={x.k} type="button" aria-pressed={keys.includes(x.k)} onClick={() => toggle(x.k)} className={chip(keys.includes(x.k))}>
                            {x.q.replace(/\s*\(.*\)$/, '').replace(/\?$/, '')}
                            {Object.values(x.flag || {}).includes(2) ? ' 🔴' : ''}
                        </button>
                    ))}
                </div>
                <p className="mt-1 text-[11px] text-muted">{L('🔴 = এই উত্তরে রোগীকে সাথে সাথে হাসপাতালে যেতে বলবে। বিপদের কথা ("বুকে ব্যথা", "রক্ত") সব ধরনে নিজে থেকেই ধরা হয়।', '🔴 = this answer tells the patient to go to hospital at once. Danger words ("chest pain", "blood") are caught in every type automatically.')}</p>
            </div>
            <div className="space-y-2">
                <div className="text-[13px] font-medium text-slate-700">{L('নিজের প্রশ্ন (উত্তর হ্যাঁ / না)', 'Own questions (yes / no answer)')}</div>
                {mine.map((m, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs ring-1 ring-line">
                        <span>{m.q}</span>
                        <span className="shrink-0 text-muted">{L('হ্যাঁ হলে', 'If yes')} {[L('—', '—'), L('হলুদ', 'yellow'), L('লাল', 'red')][m.lvl]}</span>
                    </div>
                ))}
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('যেমন: কাশির সাথে রক্ত আসে?', 'e.g. Blood with cough?')} />
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-muted">{L('"হ্যাঁ" হলে:', 'If "yes":')}</span>
                    {LEVEL_CHIP.map(([v, l, en]) => (
                        <button key={v} type="button" aria-pressed={lvl === v} onClick={() => setLvl(v)} className={chip(lvl === v)}>
                            {L(l, en)}
                        </button>
                    ))}
                    <button type="button" onClick={addMine} disabled={!q.trim()} className="min-h-9 rounded-full bg-slate-800 px-3 text-xs font-medium text-white disabled:opacity-40">
                        {L('যোগ', 'Add')}
                    </button>
                </div>
            </div>
            <div className="flex gap-2">
                <Button className="flex-1" onClick={save}>{L('সেভ করুন', 'Save')}</Button>
                <Button variant="ghost" onClick={onCancel}>{L('বাতিল', 'Cancel')}</Button>
            </div>
        </div>
    );
}

const NEWS = ['আগামী শুক্রবার চেম্বার বন্ধ থাকবে', 'আমি এই সপ্তাহে ছুটিতে — জরুরি হলে কাছের হাসপাতালে যান', 'নতুন চেম্বারের ঠিকানা প্রোফাইলে দেখুন', 'চেকআপের সময় আগের রিপোর্ট সাথে আনবেন'];

/** "সবাইকে একটা খবর" — one message into every chosen patient's own chat (private replies; no group). */
function BroadcastButton({ rows }) {
    const st = useDoc();
    const { L } = st;
    const [open, setOpen] = useState(false);
    const [text, setText] = useState('');
    const [type, setType] = useState('all');
    const [sms, setSms] = useState(false);
    const types = [...new Set(rows.map((r) => r.j.type))];
    const count = rows.filter((r) => type === 'all' || r.j.type === type).length;
    const offApp = rows.filter((r) => (type === 'all' || r.j.type === type) && r.j.invitedVia === 'sms' && !r.j.joinedAt).length;
    const save = () => {
        if (!text.trim()) return (st.notify(L('খবরটা লিখুন', 'Write the message'), 'error'), false);
        st.cj_broadcast({ doctorId: st.me.id, text, type, sms });
        setText('');
    };
    return (
        <>
            <Button variant="soft" className="w-full" onClick={() => setOpen(true)}>
                <MessageCircle className="h-4 w-4" /> {L('সবাইকে একটা খবর', 'Message everyone')} ({L(`${digits(rows.length)} জন`, `${digits(rows.length)}`)})
            </Button>
            <FormDrawer open={open} onClose={() => setOpen(false)} title={L('সবাইকে একটা খবর', 'Message everyone')} subtitle={L('প্রত্যেকের নিজের কথায় যাবে — কেউ অন্যকে দেখবেন না, উত্তর আপনার কাছে আলাদা আসবে', 'Goes into each patient’s own chat — nobody sees others; replies come to you separately')} saveText={L(`পাঠান — ${digits(count)} জন`, `Send — ${digits(count)} patients`)} onSave={save}>
                <div className="space-y-4">
                    {types.length > 1 && (
                        <Field label={L('কাদের', 'To whom')}>
                            <div className="flex flex-wrap gap-1.5">
                                {['all', ...types].map((k) => (
                                    <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)} className={cx('min-h-9 rounded-full px-3 text-sm ring-1', type === k ? 'bg-brand-50 text-brand-800 ring-brand-400' : 'bg-white ring-line')}>
                                        {k === 'all' ? L('সবাই', 'Everyone') : typeOf({ type: k }).bn}
                                    </button>
                                ))}
                            </div>
                        </Field>
                    )}
                    <Field label={L('খবর', 'Message')}>
                        <textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-24 w-full rounded-xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-500" placeholder={L('যেমন: আগামী শুক্রবার চেম্বার বন্ধ থাকবে', 'e.g. Chamber closed next Friday')} />
                    </Field>
                    <div className="flex flex-wrap gap-1.5">
                        {NEWS.map((n) => (
                            <button key={n} type="button" onClick={() => setText(n)} className="min-h-9 rounded-full bg-white px-3 text-xs ring-1 ring-line">
                                {n}
                            </button>
                        ))}
                    </div>
                    {offApp > 0 && (
                        <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                            <input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} className="mt-1 h-4 w-4" />
                            <span>
                                {L(`অ্যাপ নেই এমন ${digits(offApp)} জনকে SMS-এও পাঠান`, `Also SMS the ${digits(offApp)} without the app`)}
                                <span className="block text-xs text-muted">{L('আপনার SMS থেকে কাটবে — অ্যাপে যাঁরা আছেন তাঁরা সবসময় ফ্রি পান', 'Uses your SMS — those on the app always get it free')}</span>
                            </span>
                        </label>
                    )}
                </div>
            </FormDrawer>
        </>
    );
}

/** "কে দেখবেন" — the doctor decides who answers this patient's messages (nurses with the "journey" permission). */
function WhoHandles({ j }) {
    const st = useDoc();
    const { L } = st;
    const team = (st.org_members?.doctor || []).filter((m) => m.active && m.role !== 'owner' && orgAccessFor(st, m).can('journey'));
    const pick = j.nurseId || 'all';
    const opts = [['all', team.length ? L('আমি + নার্স', 'Me + nurse') : L('আমি', 'Me')], ...team.map((m) => [m.id, m.name.split(' ')[0]]), ['doctor', L('শুধু আমি', 'Only me')]];
    return (
        <Card className="p-4">
            <SectionTitle>{L('কে দেখবেন', 'Who handles')}</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
                {opts.map(([v, l]) => (
                    <button key={v} type="button" aria-pressed={pick === v} onClick={() => st.cj_set(j.id, { nurseId: v === 'all' ? undefined : v }, L('সেভ হয়েছে', 'Saved'))} className={cx('min-h-9 rounded-full px-3 text-sm ring-1', pick === v ? 'bg-brand-50 text-brand-800 ring-brand-400' : 'bg-white ring-line')}>
                        {l}
                    </button>
                ))}
            </div>
            <p className="mt-2 text-xs text-muted">{team.length ? L('নার্স সাধারণ প্রশ্নের উত্তর দেবেন; চিকিৎসার কথা "ডাক্তারকে দেখান" দিয়ে আপনার কাছে আসবে। লাল চিহ্ন সবসময় আপনার কাছেও।', 'The nurse answers general questions; treatment matters come to you via "Show the doctor". Red marks always reach you too.') : L('দলে নার্স যোগ করলে (সহকারী ও অনুমতি) মেসেজ ভাগ করে নিতে পারবেন।', 'Add a nurse to the team (Assistants & permissions) to share messages.')}</p>
        </Card>
    );
}
// a member's access (orgAccess reads the logged-in one; here any member — same role rules + the doctor's switches)
const orgAccessFor = (st, m) => orgAccess({ ...st, org_active: { ...(st.org_active || {}), doctor: m.id } }, 'doctor');
