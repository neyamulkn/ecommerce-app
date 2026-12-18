// <ConsultChat apptId role /> — the booking's message thread, same component for doctor, patient, rural provider, pharmacy.
//   · text + photo (reports, rash, wound) from everyone
//   · doctor: one-tap "তথ্য চাই" chips (জ্বর · প্রেশার · সুগার · অক্সিজেন · ওজন · ছবি) → a card the other side fills in place;
//     readings get the স্বাস্থ্য মাপা colour and join the Care Case
//   · open from booking until the follow-up window ends (doctor's free-follow-up days); then read-only
// Video is a separate third-party room; this thread lives in our database.
// <ConsultChat threadId={journeyId} role /> — the same thread for a চলমান চিকিৎসা (lib/journey.js): adds the app's own
//   check-in cards (disease-wise questions, coloured answers), the AI helper's first answers (labelled "ডাক্তার নন"),
//   the doctor's ready replies and "এখনই খোঁজ নিন". Open while the journey is active.
import { useEffect, useRef, useState } from 'react';
import { Send, Camera, ClipboardList, Lock, Bot, HeartPulse } from 'lucide-react';
import { useStore } from '../mock/store';
import { INFO_FIELDS, infoLabel, sideOf } from '../mock/slices/consult';
import { FIELDS, SUGAR_WHEN, VLEVEL, show, filled, RATE } from '../lib/vitals';
import { cx, fmtTime, digits, lx } from '../lib/format';
import { shrinkImage } from '../lib/image';
import { CHECKIN_Q, LEVEL_BN, QUESTION_BANK, qsOf } from '../lib/journey';

// Display only — each role is a getter, so WHO[role] follows the app language.
const WHO = {
    get doctor() { return lx('ডাক্তার', 'Doctor'); },
    get nurse() { return lx('নার্স · ডাক্তারের দল', "Nurse · doctor's team"); },
    get patient() { return lx('রোগী', 'Patient'); },
    get provider() { return lx('পল্লী চিকিৎসক', 'Healthcare provider'); },
    get pharmacy() { return lx('ফার্মাসিস্ট', 'Pharmacist'); },
    get ai() { return lx('AI সহকারী · ডাক্তার নন', 'AI helper · not a doctor'); },
    system: '',
};
// the doctor's one-tap answers in a চলমান চিকিৎসা (typing is still there)
// (the sent text stays Bangla — it is saved in the thread; only the chip label follows the language)
const READY = ['ঠিক আছে, ওষুধ চালিয়ে যান', 'রিপোর্ট নিয়ে চেম্বারে আসুন', 'আবার মেপে জানাবেন', 'আজই হাসপাতালে যান'];
const READY_EN = ['OK, keep taking the medicine', 'Come to the chamber with the reports', 'Measure again and let me know', 'Go to hospital today'];
const LEVEL_TONE = ['bg-emerald-50 ring-emerald-200 text-emerald-900', 'bg-amber-50 ring-amber-200 text-amber-900', 'bg-rose-50 ring-rose-300 text-rose-900'];
const qOf = (j, k) => qsOf(j).find((q) => q.k === k) || [...QUESTION_BANK, ...Object.values(CHECKIN_Q).flat()].find((q) => q.k === k);
const ansText = (q, a) =>
    a == null || a === '' ? '—' : q?.type === 'bp' ? (a.sys ? `${digits(a.sys)}/${digits(a.dia)}` : '—') : q?.type === 'sugar' ? (a.v ? digits(a.v) : '—') : q?.type === 'yesno' ? (a === 'yes' ? lx('হ্যাঁ', 'Yes') : lx('না', 'No')) : q?.opts?.find((o) => o[0] === a)?.[1] || a;

/** The patient's check-in card: chips (one tap each), BP / sugar boxes optional. */
function CheckinForm({ journey, keys, onSend }) {
    const { L } = useStore();
    const qs = keys.map((k) => qOf(journey, k)).filter(Boolean);
    const [a, setA] = useState({});
    const set = (k, v) => setA((x) => ({ ...x, [k]: v }));
    const ready = qs.every((q) => q.optional || (a[q.k] != null && a[q.k] !== ''));
    const chip = (on) => cx('min-h-10 rounded-full px-3 text-sm ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line');
    return (
        <div className="mt-2 space-y-2.5 rounded-xl bg-white p-2.5 text-ink ring-1 ring-line">
            {qs.map((q) => (
                <div key={q.k}>
                    <div className="mb-1 text-[13px] font-medium">{q.q}</div>
                    {q.type === 'bp' ? (
                        <div className="flex items-center gap-1.5">
                            <input inputMode="numeric" aria-label={L('উপরের সংখ্যা', 'Top number')} value={a.bp?.sys || ''} onChange={(e) => set('bp', { ...(a.bp || {}), sys: num(e.target.value) })} className="h-11 w-full rounded-lg border border-line px-2 text-center" placeholder={L('১২০', '120')} />
                            <span>/</span>
                            <input inputMode="numeric" aria-label={L('নিচের সংখ্যা', 'Bottom number')} value={a.bp?.dia || ''} onChange={(e) => set('bp', { ...(a.bp || {}), dia: num(e.target.value) })} className="h-11 w-full rounded-lg border border-line px-2 text-center" placeholder={L('৮০', '80')} />
                        </div>
                    ) : q.type === 'sugar' ? (
                        <input inputMode="decimal" aria-label={L('সুগার', 'Sugar')} value={a.sugar?.v || ''} onChange={(e) => set('sugar', { v: num(e.target.value, true), when: 'random' })} className="h-11 w-full rounded-lg border border-line px-2 text-center" placeholder={L('mmol/L, যেমন ৭.৫', 'mmol/L, e.g. 7.5')} />
                    ) : (
                        <div className="flex flex-wrap gap-1.5">
                            {(q.type === 'yesno' ? [['yes', L('হ্যাঁ', 'Yes')], ['no', L('না', 'No')]] : q.opts).map(([v, l]) => (
                                <button key={v} type="button" aria-pressed={a[q.k] === v} onClick={() => set(q.k, v)} className={chip(a[q.k] === v)}>
                                    {l}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            ))}
            <button type="button" disabled={!ready} onClick={() => onSend(a)} className="min-h-11 w-full rounded-xl bg-brand-700 text-sm font-semibold text-white disabled:opacity-40">
                {L('পাঠান', 'Send')}
            </button>
        </div>
    );
}

/** The answers, coloured by what they mean (green fine · amber the doctor looks · red hospital now). */
function CheckinReply({ journey, m }) {
    return (
        <div className={cx('rounded-xl px-2.5 py-2 ring-1', LEVEL_TONE[m.level || 0])}>
            <div className="flex items-center gap-1 text-[12px] font-semibold">
                <HeartPulse className="h-3.5 w-3.5" /> {LEVEL_BN[m.level || 0]}
                {m.why?.length > 0 && <span className="font-normal">· {m.why.join(', ')}</span>}
            </div>
            <div className="mt-1 grid gap-0.5 text-[12px]">
                {Object.entries(m.answers || {}).map(([k, v]) => {
                    const q = qOf(journey, k);
                    return (
                        <div key={k} className="flex justify-between gap-2">
                            <span className="opacity-80">{q?.q?.replace(/\s*\(.*\)$/, '') || k}</span>
                            <b>{ansText(q, v)}</b>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
const num = (v, dec) => (dec ? v.replace(/[^\d.]/g, '') : v.replace(/\D/g, '')).slice(0, 5);

/** The fill-in card for one request (shown to whoever is with the patient). */
function InfoForm({ req, onSend }) {
    const [v, setV] = useState({ bp: { sys: '', dia: '' }, sugar: { v: '', when: 'random' }, temp: { v: '' }, spo2: { v: '' }, pulse: { v: '' }, weight: { v: '' } });
    const { L } = useStore();
    const [img, setImg] = useState(null);
    const fileRef = useRef(null);
    const fields = req.fields.filter((f) => f !== 'photo' && f !== 'question');
    const set = (k, patch) => setV((x) => ({ ...x, [k]: { ...x[k], ...patch } }));
    const values = Object.fromEntries(fields.map((k) => [k, v[k]]));
    const ready = filled(values).length === fields.length && (!req.fields.includes('photo') || img);
    return (
        <div className="mt-2 space-y-2 rounded-xl bg-white p-2.5 text-ink ring-1 ring-line">
            {fields.map((k) => {
                const f = FIELDS.find((x) => x.key === k);
                const r = RATE[k]?.(v[k]);
                return (
                    <div key={k}>
                        <div className="mb-1 flex justify-between text-xs"><b>{f.label}</b><span className="text-muted">{f.unit}</span></div>
                        {k === 'bp' ? (
                            <div className="flex items-center gap-1.5">
                                <input inputMode="numeric" aria-label={L('উপরের সংখ্যা', 'Top number')} value={v.bp.sys} onChange={(e) => set('bp', { sys: num(e.target.value) })} className="h-11 w-full rounded-lg border border-line px-2 text-center" placeholder={L('১২০', '120')} />
                                <span>/</span>
                                <input inputMode="numeric" aria-label={L('নিচের সংখ্যা', 'Bottom number')} value={v.bp.dia} onChange={(e) => set('bp', { dia: num(e.target.value) })} className="h-11 w-full rounded-lg border border-line px-2 text-center" placeholder={L('৮০', '80')} />
                            </div>
                        ) : (
                            <input inputMode="decimal" aria-label={f.label} value={v[k].v} onChange={(e) => set(k, { v: num(e.target.value, true) })} className="h-11 w-full rounded-lg border border-line px-2 text-center" />
                        )}
                        {k === 'sugar' && (
                            <div className="mt-1 flex flex-wrap gap-1">{SUGAR_WHEN.map((w) => <button key={w.id} type="button" onClick={() => set('sugar', { when: w.id })} aria-pressed={v.sugar.when === w.id} className={cx('min-h-9 rounded-full px-2 text-[11px] ring-1', v.sugar.when === w.id ? 'bg-ink text-white ring-ink' : 'ring-line')}>{w.label}</button>)}</div>
                        )}
                        {r && <div className="mt-0.5 flex items-center gap-1 text-[11px]"><span className={cx('h-2 w-2 rounded-full', VLEVEL[r.n].dot)} /> {VLEVEL[r.n].label}</div>}
                    </div>
                );
            })}
            {req.fields.includes('photo') && (
                <div>
                    <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setImg(await shrinkImage(f)); }} />
                    {img ? <img src={img} alt={L('পাঠানোর ছবি', 'Photo to send')} className="max-h-40 rounded-lg" /> : <button type="button" onClick={() => fileRef.current?.click()} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg ring-1 ring-line"><Camera className="h-4 w-4" /> {L('ছবি তুলুন', 'Take a photo')}</button>}
                </div>
            )}
            <button type="button" disabled={!ready} onClick={() => onSend(values, img)} className="h-11 w-full rounded-lg bg-brand-700 text-sm font-medium text-white disabled:opacity-40">{L('ডাক্তারকে পাঠান', 'Send to the doctor')}</button>
        </div>
    );
}

function Reading({ values }) {
    const keys = filled(values || {});
    return (
        <div className="mt-1 flex flex-wrap gap-1">
            {keys.map((k) => {
                const r = RATE[k]?.(values[k]);
                return (
                    <span key={k} className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] ring-1', r ? VLEVEL[r.n].box : 'bg-slate-50 ring-line')}>
                        {FIELDS.find((f) => f.key === k)?.label.split(' (')[0]} <b>{show(k, values)}</b>
                    </span>
                );
            })}
        </div>
    );
}

// role: doctor | nurse (the doctor's team, চলমান চিকিৎসা only) | patient | provider | pharmacy · by: the writer's name (nurse)
export default function ConsultChat({ apptId, threadId, role, by, className, height = 'max-h-80' }) {
    const st = useStore();
    const { L } = st;
    const key = threadId || apptId; // a booking, or a চলমান চিকিৎসা
    const appt = apptId ? st.appointments.find((a) => a.id === apptId) : null;
    const journey = threadId ? (st.cj_journeys || []).find((j) => j.id === threadId) : null;
    const visit = apptId ? (st.doc_visits || []).find((v) => v.apptId === apptId) : null;
    const doc = st.doctors.find((d) => d.id === (appt?.doctorId || journey?.doctorId));
    const thread = st.cs_threads?.[key] || [];
    // Older demo messages written by the doctor workspace stay visible at the top.
    const legacy = (visit?.chat || []).map((c, i) => ({ id: `v${i}`, at: c.at, from: c.from, text: c.text, kind: c.from === 'system' ? 'system' : 'text' }));
    const msgs = [...legacy, ...thread].sort((a, b) => (a.at || '').localeCompare(b.at || ''));
    const answered = new Set(thread.filter((m) => ['info_reply', 'checkin_reply'].includes(m.kind)).map((m) => m.replyTo));
    const side = journey ? 'patient' : sideOf(st, apptId); // who answers requests
    const [text, setText] = useState('');
    const [pick, setPick] = useState([]);
    const fileRef = useRef(null);
    const endRef = useRef(null);
    useEffect(() => {
        endRef.current?.scrollIntoView({ block: 'nearest' });
    }, [msgs.length]);
    // চলমান চিকিৎসা: opening the chat = seen by this side (the bell and the unread badges clear)
    const team = role === 'doctor' || role === 'nurse';
    useEffect(() => {
        if (threadId && st.cj_markSeen) st.cj_markSeen(threadId, team ? 'team' : 'patient');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [threadId, msgs.length]);

    // Open until the doctor's free follow-up window ends after the visit.
    const windowDays = doc?.fees?.freeWindowDays ?? 7;
    const closed = journey ? journey.status === 'done' : appt?.status === 'cancelled' || (appt?.status === 'done' && Date.now() - new Date(appt.at) > windowDays * 864e5);
    const send = (t = text) => {
        if (!t.trim()) return;
        st.cs_send(key, { from: role, text: t, by });
        if (journey && role === 'patient') st.cj_autoReply?.(journey.id, t); // AI helper: only from the patient's own file
        setText('');
    };
    const onPhoto = async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const img = await shrinkImage(f);
        if (img) st.cs_send(key, { from: role, img, by });
    };
    const ask = () => {
        if (!pick.length) return;
        st.cs_requestInfo(key, pick);
        setPick([]);
    };

    if (!appt && !journey) return null;
    return (
        <div className={cx('flex flex-col rounded-2xl bg-white ring-1 ring-line', className)}>
            <div className={cx('min-h-32 flex-1 space-y-2 overflow-y-auto rounded-t-2xl bg-slate-50 p-2.5', height)}>
                {!msgs.length && <p className="p-3 text-center text-xs text-muted">{L('এখনো মেসেজ নেই। কলের আগে-পরে এখানে লিখুন, ছবি বা রিপোর্ট পাঠান।', 'No messages yet. Write here before or after the call, send photos or reports.')}</p>}
                {msgs.map((m) => {
                    if (m.kind === 'system' || (m.from === 'system' && !String(m.kind).startsWith('checkin'))) return <div key={m.id} className="text-center text-[11px] text-muted">— {m.text} · {fmtTime(m.at)} —</div>;
                    const mine = m.from === role;
                    if (m.kind === 'checkin_request') {
                        const open = !answered.has(m.id);
                        return (
                            <div key={m.id} className="flex justify-start">
                                <div className="max-w-[92%] rounded-2xl bg-sky-50 px-3 py-2 text-sm ring-1 ring-sky-200">
                                    <div className="flex items-center gap-1 font-semibold text-sky-900">{m.from === 'ai' ? <Bot className="h-4 w-4" /> : <ClipboardList className="h-4 w-4" />} {m.from === 'ai' ? L('নিয়মিত খোঁজ (অ্যাপ নিজে)', 'Regular check-in (by the app)') : L('ডাক্তার জানতে চান', 'The doctor asks')}</div>
                                    {!open && <div className="text-[11px] text-emerald-700">✓ {L('উত্তর এসেছে', 'Answered')}</div>}
                                    {open && role === 'patient' && <CheckinForm journey={journey} keys={m.questions || []} onSend={(ans) => st.cj_checkinAnswer(key, m.id, ans)} />}
                                    {open && role !== 'patient' && <div className="text-[11px] text-muted">{L('রোগী উত্তর দেবেন…', 'The patient will answer…')}</div>}
                                    <div className="mt-0.5 text-right text-[11px] text-muted">{fmtTime(m.at)}</div>
                                </div>
                            </div>
                        );
                    }
                    if (m.kind === 'checkin_reply')
                        return (
                            <div key={m.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                                <div className="max-w-[92%] text-sm">
                                    <CheckinReply journey={journey} m={m} />
                                    <div className="mt-0.5 text-right text-[11px] text-muted">{fmtTime(m.at)}</div>
                                </div>
                            </div>
                        );
                    const req = m.kind === 'info_request';
                    const open = req && !answered.has(m.id);
                    return (
                        <div key={m.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                            <div className={cx('max-w-[88%] rounded-2xl px-3 py-2 text-sm', req ? 'bg-amber-50 ring-1 ring-amber-200' : m.urgent ? 'bg-rose-50 text-rose-900 ring-1 ring-rose-300' : m.from === 'ai' ? 'bg-violet-50 ring-1 ring-violet-200' : mine ? 'bg-brand-700 text-white' : 'bg-white ring-1 ring-line')}>
                                {!mine && <div className="text-[11px] font-medium opacity-75">{m.by ? `${m.by} · ${WHO[m.from] || m.from}` : WHO[m.from] || m.from}</div>}
                                {req ? (
                                    <>
                                        <div className="flex items-center gap-1 font-semibold text-amber-900"><ClipboardList className="h-4 w-4" /> {L('ডাক্তার জানতে চান', 'The doctor asks')}</div>
                                        <div className="text-amber-900">{m.fields.map(infoLabel).join(' · ')}</div>
                                        {!open && <div className="mt-0.5 text-[11px] text-emerald-700">✓ {L('উত্তর এসেছে', 'Answered')}</div>}
                                        {open && role === side && <InfoForm req={m} onSend={(values, img) => st.cs_answerInfo(key, m.id, role, values, img)} />}
                                        {open && role !== side && <div className="mt-0.5 text-[11px] text-muted">{L(`${WHO[side]} মেপে জানাবেন…`, `${WHO[side]} will measure and reply…`)}</div>}
                                    </>
                                ) : m.kind === 'info_reply' ? (
                                    <>
                                        <div className="text-[12px] font-medium">{L('মেপে জানালাম', 'Measured and sent')}</div>
                                        <Reading values={m.values} />
                                        {m.img && <img src={m.img} alt={L('পাঠানো ছবি', 'Sent photo')} className="mt-1 max-h-48 rounded-lg" />}
                                    </>
                                ) : (
                                    <>
                                        {m.img && <img src={m.img} alt={L('পাঠানো ছবি', 'Sent photo')} className="mb-1 max-h-56 rounded-lg" />}
                                        {m.broadcast && <div className="text-[11px] font-medium opacity-75">📢 {L('সবার জন্য খবর', 'News for everyone')}</div>}
                                        {m.text}
                                    </>
                                )}
                                <div className={cx('mt-0.5 text-right text-[11px]', mine && !req ? 'text-white/70' : 'text-muted')}>{fmtTime(m.at)}</div>
                            </div>
                        </div>
                    );
                })}
                <div ref={endRef} />
            </div>

            {closed ? (
                <p className="flex items-center gap-1.5 border-t border-line p-3 text-xs text-muted"><Lock className="h-3.5 w-3.5" /> {journey ? L('চলমান চিকিৎসা শেষ — নতুন প্রশ্ন থাকলে নতুন সিরিয়াল নিন। আগের সব মেসেজ রেকর্ডে থাকবে।', 'Ongoing care is over — for a new question, take a new serial. All earlier messages stay on record.') : L(`ফলো-আপের সময় (${digits(windowDays)} দিন) শেষ — নতুন প্রশ্ন থাকলে নতুন সিরিয়াল নিন। আগের সব মেসেজ রেকর্ডে থাকবে।`, `Follow-up time (${windowDays} days) is over — for a new question, take a new serial. All earlier messages stay on record.`)}</p>
            ) : (
                <div className="space-y-2 border-t border-line p-2">
                    {journey && team && (
                        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                            <button type="button" onClick={() => st.cj_checkinSend(journey.id)} className="min-h-9 shrink-0 rounded-full bg-sky-600 px-3 text-xs font-medium text-white">{L('এখনই খোঁজ নিন', 'Check in now')}</button>
                            {READY.map((r, i) => (
                                <button key={r} type="button" onClick={() => send(r)} className="min-h-9 shrink-0 rounded-full bg-white px-3 text-xs ring-1 ring-line">{L(r, READY_EN[i])}</button>
                            ))}
                        </div>
                    )}
                    {team && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-medium text-muted">{L('তথ্য চাই:', 'Ask for:')}</span>
                            {INFO_FIELDS.map((f) => (
                                <button key={f.key} type="button" onClick={() => setPick((p) => (p.includes(f.key) ? p.filter((x) => x !== f.key) : [...p, f.key]))} aria-pressed={pick.includes(f.key)} className={cx('min-h-9 rounded-full px-2.5 text-xs ring-1', pick.includes(f.key) ? 'bg-amber-500 text-white ring-amber-500' : 'bg-white ring-line')}>
                                    {f.label.split(' (')[0]}
                                </button>
                            ))}
                            {pick.length > 0 && <button type="button" onClick={ask} className="min-h-9 rounded-full bg-amber-600 px-3 text-xs font-medium text-white">{L('চাই', 'Ask')} ({digits(pick.length)})</button>}
                        </div>
                    )}
                    <div className="flex items-end gap-2">
                        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
                        <button type="button" onClick={() => fileRef.current?.click()} aria-label={L('ছবি / রিপোর্ট পাঠান', 'Send photo / report')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700"><Camera className="h-5 w-5" /></button>
                        <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder={L('মেসেজ লিখুন', 'Write a message')} aria-label={L('মেসেজ', 'Message')} className="max-h-24 min-h-11 flex-1 resize-none rounded-xl bg-slate-100 px-3 py-2.5 text-[15px] outline-none focus:bg-white focus:ring-2 focus:ring-brand-200" />
                        <button type="button" onClick={() => send()} disabled={!text.trim()} aria-label={L('পাঠান', 'Send')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white disabled:opacity-40"><Send className="h-5 w-5" /></button>
                    </div>
                </div>
            )}
        </div>
    );
}
