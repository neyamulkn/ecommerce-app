// "আগেরবার থেকে এখন পর্যন্ত" — on top of the visit page when the patient has been seen before (owner 2026-11-17:
// "next follow up a patient gele doctor easily jante parbe ki problem chilo, next ki korte hobe").
// Built from data + fixed rules only — no AI model call, so it costs nothing however many patients a day (owner's AI
// cost rule). "AI-কে জিজ্ঞেস করুন" is there for the hard case, on demand.
//
//   আগেরবার        — the last prescription by THIS doctor: what it was, medicines, tests, when to come back
//   মাঝে যা হয়েছে   — since then: other doctors' Rx, AI talks (patient app / pharmacy), pharmacy cases, follow-up
//                    replies, new lab reports, whether the medicines were bought
//   আজ দেখবেন      — up to 4 checks from rules (worse? report out of range? BP / sugar for chronic, tests asked last time)
// Real build: GET /doctor/patients/{id}/brief?since=last_visit → the same three lists (one query set, cached per visit).

import { useMemo, useState } from 'react';
import { History, ChevronDown, ChevronUp, Sparkles, FileText, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card } from '../../ui/kit';
import { cx, fmtDate, lx } from '../../lib/format';
import { complaintLabel } from '../../lib/careEngine';
import { openAi } from '../../ui/ai/openAi';
import { courseRows } from '../../lib/medCourse';
import MedCourseList from '../../ui/MedCourseList';

const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);
const daysBetween = (a, b = Date.now()) => Math.round((new Date(b) - new Date(a)) / 864e5);
const PORTAL_BN = { patient: 'রোগীর অ্যাপে AI', pharmacy: 'ফার্মেসিতে AI', doctor: 'ডাক্তারের AI' };
const PORTAL_EN = { patient: 'AI in patient app', pharmacy: 'AI at pharmacy', doctor: 'Doctor AI' };
const LEVEL_BN = { red: 'জরুরি', yellow: 'ডাক্তার দেখাতে বলেছে', review: 'ফার্মাসিস্ট দেখবেন', green: 'ঘরে যত্ন' };
const LEVEL_EN = { red: 'Urgent', yellow: 'Advised to see a doctor', review: 'Pharmacist to check', green: 'Home care' };
const TONE = { red: 'text-rose-700', yellow: 'text-amber-800', review: 'text-amber-800', green: 'text-emerald-700' };

/** Pure: the three lists for one patient and one doctor (null = nothing before → no card). */
export function briefFor(st, { patientId, doctorId, apptId }) {
    const p = (st.patients || []).find((x) => x.id === patientId);
    if (!p) return null;
    const med = (id) => (st.medicines || []).find((m) => m.id === id)?.brand || (st.adm_globalMedicines || []).find((m) => m.id === id)?.brand;
    const docName = (id) => (st.doctors || []).find((d) => d.id === id)?.name || lx('অন্য ডাক্তার', 'Other doctor');
    const rxAll = (st.prescriptions || []).filter((r) => r.patientId === patientId && r.issuedAt && ['issued', 'dispensed'].includes(r.status) && (!apptId || r.apptId !== apptId)).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
    const last = rxAll.find((r) => r.doctorId === doctorId) || null;
    const since = last?.issuedAt || new Date(Date.now() - 60 * 864e5).toISOString();
    const after = (iso) => iso && iso > since;

    const between = [];
    rxAll.filter((r) => r !== last && after(r.issuedAt)).forEach((r) => between.push({ at: r.issuedAt, tone: 'slate', text: lx(`${docName(r.doctorId)}-এর প্রেসক্রিপশন: ${r.diagnosis || r.complaint}`, `${docName(r.doctorId)}'s prescription: ${r.diagnosis || r.complaint}`) }));
    (st.ai_sessions || []).filter((s) => s.patientId === patientId && s.topic === 'health' && s.complaints?.length && after(s.updatedAt)).forEach((s) => between.push({ at: s.updatedAt, tone: s.level, text: `${lx(PORTAL_BN[s.portal], PORTAL_EN[s.portal]) || 'AI'}: ${complaintLabel(s.complaints)}${s.result?.reasons?.[0] ? ` — ${s.result.reasons[0]}` : ''}${s.level ? ` (${lx(LEVEL_BN[s.level], LEVEL_EN[s.level])})` : ''}` }));
    (st.careCases || []).filter((c) => c.patientId === patientId && !c.aiSessionId && after(c.openedAt) && c.openedBy !== doctorId).forEach((c) => between.push({ at: c.openedAt, tone: c.urgency, text: `${c.openedBy === 'patient-ai' ? lx('রোগীর AI চেক', 'Patient AI check') : lx('ফার্মেসি কাউন্টার', 'Pharmacy counter')}: ${c.complaint || complaintLabel(c.complaints || [])}` }));
    (st.followups || []).filter((f) => f.patientId === patientId && f.doctorId === doctorId && f.status === 'answered').forEach((f) => between.push({ at: f.answeredAt || f.due || since, tone: f.priority, text: `${lx('ফলো-আপের উত্তর', 'Follow-up reply')}: "${f.answer}"${f.report ? ` — ${f.report}` : ''}` }));
    // numbers the AI read from a photo count only once the patient checked them (pat_checkReport)
    const reports = (st.pat_reports || []).filter((r) => r.patientId === patientId && !(r.aiRead && !r.checked) && after(`${r.date}T23:59:59`));
    reports.forEach((r) => {
        const off = (r.values || []).filter((v) => v.flag && v.flag !== 'ok');
        between.push({ at: `${r.date}T12:00:00`, tone: off.length ? 'review' : 'green', text: `${lx('রিপোর্ট', 'Report')} ${r.name}: ${off.length ? off.map((v) => `${v.k} ${v.v} (${v.flag === 'low' ? lx('কম', 'low') : lx('বেশি', 'high')})`).join(', ') : lx('সব স্বাভাবিক', 'all normal')}` });
    });
    if (last) {
        const bought = last.status === 'dispensed' || (last.items || []).some((i) => i.dispensed);
        between.push({ at: last.issuedAt, tone: bought ? 'green' : 'review', text: bought ? lx('ওষুধ ফার্মেসি থেকে নিয়েছেন', 'Got the medicines from a pharmacy') : lx('ফার্মেসি থেকে ওষুধ নেওয়ার খবর নেই — কিনেছেন কিনা জিজ্ঞেস করুন', 'No record of buying from a pharmacy — ask if they bought them') });
    }
    between.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    if (!last && !between.length && !courseRows(st, { patientId }).length) return null;

    // আজ দেখবেন — fixed rules, most important first, at most 4
    const checks = [];
    const worse = between.find((x) => x.tone === 'red' || x.tone === 'yellow');
    if (worse) checks.push({ warn: true, text: `${lx('আগে জিজ্ঞেস করুন', 'Ask first')} — ${worse.text.split(': ').slice(1).join(': ') || worse.text}` });
    reports.forEach((r) => (r.values || []).filter((v) => v.flag && v.flag !== 'ok').slice(0, 2).forEach((v) => checks.push({ warn: true, text: lx(`রিপোর্টে ${v.k} ${v.flag === 'low' ? 'কম' : 'বেশি'} (${v.v} ${v.unit || ''}) — কারণ দেখুন`, `Report: ${v.k} ${v.flag === 'low' ? 'low' : 'high'} (${v.v} ${v.unit || ''}) — look for the cause`) })));
    const chronic = (p.chronic || []).join(' ');
    if (/Hypertension|রক্তচাপ/.test(chronic)) checks.push({ text: lx(`প্রেশার মাপুন${last?.vitals?.bp ? ` — আগেরবার ${last.vitals.bp}` : ''}`, `Check BP${last?.vitals?.bp ? ` — last time ${last.vitals.bp}` : ''}`) });
    if (/Diabetes|ডায়াবেটিস/.test(chronic)) checks.push({ text: lx(`সুগার দেখুন${last?.vitals?.sugar ? ` — আগেরবার ${last.vitals.sugar}` : ''}`, `Check sugar${last?.vitals?.sugar ? ` — last time ${last.vitals.sugar}` : ''}`) });
    const pendingTests = (last?.tests || []).filter((t) => !reports.some((r) => r.name.toLowerCase().includes(t.toLowerCase().split(' ')[0])));
    if (pendingTests.length) checks.push({ text: lx(`আগেরবার দেওয়া টেস্ট (${pendingTests.join(', ')}) — রিপোর্ট এনেছেন কিনা`, `Tests given last time (${pendingTests.join(', ')}) — did they bring the report`) });
    // ওষুধের হিসাব (lib/medCourse.js): not bought / ran out / skipped for a side effect — ask first
    const courses = courseRows(st, { patientId });
    const notBought = courses.filter((r) => r.state === 'not_bought' && r.doctorId === doctorId);
    if (notBought.length) checks.push({ warn: true, text: lx(`ওষুধ কেনেননি — ${notBought.map((r) => r.name).join(', ')}। কেন জিজ্ঞেস করুন (দাম? পাওয়া যায়নি?)`, `Did not buy — ${notBought.map((r) => r.name).join(', ')}. Ask why (price? not available?)`) });
    const ranOut = courses.filter((r) => r.state === 'out');
    if (ranOut.length) checks.push({ warn: true, text: lx(`ওষুধ শেষ হয়ে বাদ পড়েছে — ${ranOut.map((r) => r.name).join(', ')}`, `Ran out and stopped — ${ranOut.map((r) => r.name).join(', ')}`) });
    const side = courses.filter((r) => r.taken.reasons?.['পার্শ্বপ্রতিক্রিয়া হচ্ছে']);
    if (side.length) checks.push({ warn: true, text: lx(`পার্শ্বপ্রতিক্রিয়ার জন্য বাদ দিয়েছেন — ${side.map((r) => r.name).join(', ')}`, `Stopped due to side effects — ${side.map((r) => r.name).join(', ')}`) });
    if (last) checks.push({ text: lx('আগের ওষুধে কাজ হয়েছে কিনা — চালাবেন, বদলাবেন, না বন্ধ করবেন', 'Did the last medicines work — continue, change, or stop') });

    let due = null;
    if (last?.followUpDays) {
        const dueAt = new Date(new Date(last.issuedAt).getTime() + last.followUpDays * 864e5);
        const diff = daysBetween(dueAt);
        due = diff === 0 ? lx('আজই ফলো-আপের দিন', 'Follow-up due today') : diff > 0 ? lx(`ফলো-আপের দিন ছিল ${bn(diff)} দিন আগে`, `Follow-up was due ${diff} days ago`) : lx(`ফলো-আপের দিন আরও ${bn(-diff)} দিন পরে — আগেই এসেছেন`, `Follow-up due in ${-diff} days — came early`);
    }
    return {
        p, last, due, checks: checks.slice(0, 5), between: between.slice(0, 6), courses,
        lastMeds: (last?.items || []).map((i) => i.name || med(i.medicineId)).filter(Boolean),
        ago: last ? daysBetween(last.issuedAt) : null,
    };
}

// bare = only the three lists in one column, for a drawer (the pad's "আগেরবার" drawer) — no card, no header
export default function FollowUpBrief({ patientId, doctorId, apptId, onRx, rxLabel, defaultOpen = true, bare = false }) {
    const st = useStore();
    const b = useMemo(() => briefFor(st, { patientId, doctorId, apptId }), [st, patientId, doctorId, apptId]);
    const { L } = st;
    const [open, setOpen] = useState(defaultOpen); // on the pad it starts as one line (tap to open)
    if (!b) return null;
    if (bare) return <BriefBody b={b} onRx={onRx} rxLabel={rxLabel} patientId={patientId} one />;
    return (
        <Card className="mb-4 overflow-hidden border-violet-200">
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-3 bg-violet-50/70 px-4 py-3 text-left">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-violet-700 ring-1 ring-violet-200"><History className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{L('আগেরবার থেকে এখন পর্যন্ত', 'Since the last visit')}</span>
                    <span className="block truncate text-xs text-muted">{b.last ? (b.ago ? L(`${bn(b.ago)} দিন আগে আপনার কাছে এসেছিলেন`, `Saw you ${b.ago} days ago`) : L('আজই আগে একবার আপনার কাছে এসেছিলেন', 'Saw you once earlier today')) : L('আপনার কাছে প্রথমবার — অন্য জায়গার খবর নিচে', 'First visit to you — news from elsewhere below')}{b.due ? ` · ${b.due}` : ''}</span>
                </span>
                {open ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
            </button>
            {open && <BriefBody b={b} onRx={onRx} rxLabel={rxLabel} patientId={patientId} />}
        </Card>
    );
}

function BriefBody({ b, onRx, rxLabel, patientId, one = false }) {
    return (
                <div className={cx('grid gap-4', one ? '' : 'p-4 md:grid-cols-3')}>
                    <section>
                        <h3 className="text-xs font-semibold text-slate-500">{lx('আগেরবার', 'Last time')}</h3>
                        {b.last ? (
                            <div className="mt-1 space-y-1 text-sm">
                                <div className="font-medium">{b.last.diagnosis || b.last.complaint}</div>
                                <div className="text-xs text-muted">{fmtDate(b.last.issuedAt)}{b.last.vitals?.bp ? ` · BP ${b.last.vitals.bp}` : ''}{b.last.vitals?.sugar ? lx(` · সুগার ${b.last.vitals.sugar}`, ` · Sugar ${b.last.vitals.sugar}`) : ''}</div>
                                {b.lastMeds.length > 0 && <div className="flex flex-wrap gap-1">{b.lastMeds.map((m) => <Badge key={m}>{m}</Badge>)}</div>}
                                {b.last.tests?.length > 0 && <div className="text-xs">{lx('টেস্ট দিয়েছিলেন', 'Tests given')}: {b.last.tests.join(', ')}</div>}
                                {b.last.advice && <div className="text-xs text-slate-600">{b.last.advice}</div>}
                            </div>
                        ) : (
                            <p className="mt-1 text-sm text-muted">{lx('আপনার আগের প্রেসক্রিপশন নেই।', 'No earlier prescription from you.')}</p>
                        )}
                    </section>
                    <section>
                        <h3 className="text-xs font-semibold text-slate-500">{lx('মাঝে যা হয়েছে', 'In between')}</h3>
                        <ul className="mt-1 space-y-1.5 text-sm">
                            {b.between.map((x, i) => (
                                <li key={i} className="flex gap-1.5">
                                    <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', { red: 'bg-rose-500', yellow: 'bg-orange-500', review: 'bg-amber-400', green: 'bg-emerald-500' }[x.tone] || 'bg-slate-300')} aria-hidden="true" />
                                    <span className={cx('min-w-0', TONE[x.tone])}>{x.text} <span className="text-xs text-muted">· {fmtDate(x.at)}</span></span>
                                </li>
                            ))}
                            {!b.between.length && <li className="text-muted">{lx('নতুন কিছু জানা নেই', 'Nothing new known')}</li>}
                        </ul>
                    </section>
                    {b.courses.length > 0 && (
                        <section className={one ? '' : 'md:col-span-3'}>
                            <h3 className="text-xs font-semibold text-slate-500">{lx('ওষুধ — কেনা আর খাওয়া', 'Medicines — bought and taken')}</h3>
                            <MedCourseList rows={b.courses} />
                            <p className="text-[11px] text-muted">{lx('কেনা = ফার্মেসির বিক্রি বা রোগীর যোগ করা কেনা · খাওয়া = রোগী / পরিবারের টিক (নিশ্চিত প্রমাণ নয়)', 'Bought = pharmacy sale or purchase added by the patient · Taken = patient / family ticks (not proof)')}</p>
                        </section>
                    )}
                    <section className="rounded-xl bg-amber-50/70 p-3 ring-1 ring-amber-200">
                        <h3 className="text-xs font-semibold text-amber-900">{lx('আজ দেখবেন', 'Check today')}</h3>
                        <ol className="mt-1 space-y-1.5 text-sm">
                            {b.checks.map((c, i) => (
                                <li key={i} className="flex gap-1.5">
                                    {c.warn ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                                    <span>{c.text}</span>
                                </li>
                            ))}
                        </ol>
                    </section>
                    <div className={cx('flex flex-wrap gap-2', !one && 'md:col-span-3')}>
                        {onRx && <Button size="sm" onClick={onRx}><FileText className="h-4 w-4" /> {rxLabel || lx(`প্রেসক্রিপশন লিখুন${b.last ? ' — "আগের মতো" এক চাপে' : ''}`, `Write prescription${b.last ? ' — "same as last" in one tap' : ''}`)}</Button>}
                        <Button size="sm" variant="soft" onClick={() => openAi({ topic: 'health', patientId })}><Sparkles className="h-4 w-4" /> {lx('জটিল মনে হলে AI-কে জিজ্ঞেস করুন', 'Ask AI if it seems complex')}</Button>
                        {b.p.allergies?.length > 0 && <Badge tone="red">{lx('অ্যালার্জি', 'Allergy')}: {b.p.allergies.join(', ')}</Badge>}
                    </div>
                </div>
    );
}
