// ✨ AI on the prescription pad — a drawer on the same page (owner 2026-11-18: "AI deye rog, osud, report etc bisoy AI k
// ask kore jante pare same page ay drawer open hobe new page a jate jete na hoy").
//   top    — what goes with the patient (age, sex, allergy, complaint, vitals, the pad's medicines); name / phone never
//   quick  — three answers made from the pad + rules, no AI cost (AI cost rule): ওষুধে সমস্যা? · আর কী টেস্ট? ·
//            রোগীকে বাংলায় বুঝিয়ে লেখা
//   ask    — রোগ / ওষুধ / রিপোর্ট নিয়ে নিজে প্রশ্ন → the portal's AI chat (one engine) opens beside the pad with this
//            patient attached; the pad stays where it is.

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCopy, FlaskConical, History, MessageCircleQuestion, Pill, ShieldAlert, Sparkles, Stethoscope } from 'lucide-react';
import { dentalLine, pendingWork } from './DentalChart';
import { Button, DetailDrawer } from '../../ui/kit';
import { cx, digits } from '../../lib/format';
import { openAi } from '../../ui/ai/openAi';
import { doseLineBn } from '../../mock/slices/patient';
import { aiAnalysis, aiRxDraft, ageSex, isLiquid } from './lib';
import { useStore } from '../../mock/store';

// onDraft: the pad's "খসড়া" (possible Dx, tests, advice — shown on the pad); draftFree = the free-count line
export default function PadAi({ onDraft, draftOk = true, draftFree = null, open, onClose, patient, complaint, hpi, vitals, items, medOf, checks, tests, onAddTests, notify, dentalHistory = null, dentalPrevDue = 0 }) {
    const { L } = useStore();
    const [show, setShow] = useState(null); // 'meds' | 'tests' | 'explain'
    if (!patient) return null;
    const vit = Object.entries(vitals || {}).filter(([, v]) => v).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(', ');
    const goes = [ageSex(patient), ...(patient.allergies || []).map((a) => L(`অ্যালার্জি: ${a}`, `Allergy: ${a}`)), complaint && L(`অভিযোগ: ${complaint}`, `Complaint: ${complaint}`), vit && `Vitals: ${vit}`, items.length && L(`প্যাডে ${digits(items.length)}টা ওষুধ`, `${digits(items.length)} medicines on the pad`)].filter(Boolean);
    const ana = show === 'tests' ? aiAnalysis({ complaint, history: hpi, vitals, patient }) : null;
    const sugg = show === 'tests' ? aiRxDraft({ complaint, hpi, vitals, patient }).tests.filter((t) => !tests.includes(t)) : [];
    const lines = items.map((it) => {
        const m = medOf(it.medicineId);
        return `${m?.brand || 'ওষুধ'} — ${doseLineBn({ ...it, dose: `${it.doseQty} ${isLiquid(m) ? 'ml' : ''}`.trim() })}`;
    });
    const explain = [`${patient.name}, আপনার ওষুধ:`, ...lines.map((l, i) => `${digits(i + 1)}. ${l}`), 'ওষুধ নিজে থেকে বন্ধ করবেন না। সমস্যা বাড়লে বা নতুন কিছু হলে আগেই আসবেন।'].join('\n');
    const ask = (topic) => {
        onClose();
        openAi({ topic, patientId: patient.id });
    };
    const quick = [
        { k: 'meds', icon: ShieldAlert, bn: 'ওষুধে সমস্যা আছে কি?', en: 'Any problem with the medicines?' },
        { k: 'tests', icon: FlaskConical, bn: 'আর কী টেস্ট / প্রশ্ন লাগতে পারে?', en: 'What other tests / questions may be needed?' },
        { k: 'explain', icon: MessageCircleQuestion, bn: 'রোগীকে বাংলায় বুঝিয়ে লিখে দাও', en: 'Explain it to the patient in Bangla' },
        ...(dentalHistory ? [{ k: 'teeth', icon: History, bn: 'দাঁতের ইতিহাস, বাকি চিকিৎসা ও টাকা', en: 'Dental history, pending work & dues' }] : []),
    ];
    return (
        <DetailDrawer open={open} onClose={onClose} title={L('AI সহকারী', 'AI assistant')} subtitle={L(`${patient.name} · ${ageSex(patient)} — প্যাড খোলা থাকে`, `${patient.name} · ${ageSex(patient)} — the pad stays open`)}>
            <div className="rounded-xl bg-violet-50 p-3 text-xs text-violet-900 ring-1 ring-violet-200">
                <div className="font-medium">{L('রোগীর যা সঙ্গে যায়', 'What is sent about the patient')}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                    {goes.map((g) => (
                        <span key={g} className="rounded-full bg-white px-2 py-0.5 ring-1 ring-violet-200">
                            {g}
                        </span>
                    ))}
                </div>
                <div className="mt-1 text-violet-700">{L('নাম আর ফোন নম্বর যায় না।', 'Name and phone number are not sent.')}</div>
            </div>

            {onDraft && (
                <div>
                    <button type="button" disabled={!draftOk} onClick={() => (onClose(), onDraft())} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-violet-700 px-3 text-left text-sm font-medium text-white disabled:opacity-40">
                        <Sparkles className="h-4 w-4 shrink-0" />
                        <span className="flex-1">{L('খসড়া বানাও — সম্ভাব্য রোগ, টেস্ট, উপদেশ', 'Make a draft — likely diagnosis, tests, advice')}</span>
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {draftOk ? L('প্যাডের ওপরে খুলবে, চাপলে বসবে — সিদ্ধান্ত আপনার', 'Opens over the pad, tap to add — your decision') : L('আগে অভিযোগ লিখুন বা বলুন', 'Write or say the complaint first')}
                        {draftFree}
                    </div>
                </div>
            )}
            <div>
                <div className="mb-1 text-xs text-muted">{L('এক চাপে — প্যাডের তথ্য আর নিয়ম থেকে, AI খরচ নেই', 'One tap — from pad data and rules, no AI cost')}</div>
                <div className="grid gap-1.5">
                    {quick.map((q) => (
                        <button key={q.k} type="button" aria-pressed={show === q.k} onClick={() => setShow(show === q.k ? null : q.k)} className={cx('flex min-h-11 items-center gap-2 rounded-xl px-3 text-left text-sm ring-1', show === q.k ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                            <q.icon className="h-4 w-4 shrink-0" /> {L(q.bn, q.en)}
                        </button>
                    ))}
                </div>
            </div>

            {show === 'meds' && (
                <div className="space-y-1.5 text-sm">
                    {!items.length && <p className="text-muted">{L('প্যাডে এখনো ওষুধ নেই।', 'No medicines on the pad yet.')}</p>}
                    {items.length > 0 && !checks.length && (
                        <p className="flex items-start gap-1.5 text-emerald-700">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {L('কিছু পাওয়া যায়নি — অ্যালার্জি, একই ওষুধ দুবার, একসাথে খেলে সমস্যা, রোগ / বয়সের সাথে মিল দেখা হয়েছে।', 'Nothing found — checked allergy, duplicate medicine, interactions, and fit with disease / age.')}
                        </p>
                    )}
                    {checks.map((c, i) => (
                        <p key={i} className={cx('flex items-start gap-1.5', c.level === 'critical' ? 'text-rose-700' : c.level === 'warn' ? 'text-amber-800' : 'text-sky-700')}>
                            {c.level === 'critical' ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />} {c.text}
                        </p>
                    ))}
                </div>
            )}

            {show === 'tests' && ana && (
                <div className="space-y-2 text-sm">
                    {ana.redFlags.length > 0 && (
                        <div className="rounded-xl bg-rose-50 p-2 text-rose-800">
                            <b>{L('বিপদচিহ্ন', 'Red flags')}:</b> {ana.redFlags.join(' · ')}
                        </div>
                    )}
                    {sugg.length > 0 && (
                        <div>
                            <div className="text-xs text-muted">{L('টেস্ট — চাপলে প্যাডে বসে', 'Tests — tap to add to the pad')}</div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                                {sugg.map((t) => (
                                    <button key={t} type="button" onClick={() => (onAddTests([t]), notify(L(`${t} — টেস্টে বসল`, `${t} — added to tests`)))} className="min-h-10 rounded-full bg-white px-3 text-sm ring-1 ring-violet-200 hover:bg-violet-50">
                                        + {t}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {ana.missing.length > 0 && (
                        <div>
                            <div className="text-xs text-muted">{L('রোগীকে জিজ্ঞেস করুন', 'Ask the patient')}</div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-5">
                                {ana.missing.map((m) => (
                                    <li key={m}>{m}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {ana.considerations.length > 0 && <p className="text-xs text-muted">{L('ভাবতে পারেন', 'Consider')}: {ana.considerations.join(' · ')}</p>}
                    {!sugg.length && !ana.missing.length && !ana.redFlags.length && <p className="text-muted">{L('নতুন কিছু বলার নেই — অভিযোগ বা Vitals দিলে আরও বলা যাবে।', 'Nothing new to add — give a complaint or vitals for more.')}</p>}
                </div>
            )}

            {show === 'teeth' && dentalHistory && (
                <div className="space-y-2 text-sm">
                    {dentalHistory.length ? (
                        <ul className="space-y-0.5">
                            {dentalHistory.map((h, i) => (
                                <li key={i}>• {h.at ? new Date(h.at).toLocaleDateString('bn-BD') : ''} — {dentalLine(h)}{h.by ? <span className="text-xs text-muted"> · {h.by}</span> : null}</li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-muted">{L('এই রোগীর আগে কোনো দাঁতের চিকিৎসা লেখা নেই।', 'No earlier dental treatment recorded for this patient.')}</p>
                    )}
                    {pendingWork(dentalHistory).length > 0 && <p className="rounded-lg bg-amber-50 px-2 py-1 text-amber-900">{L('বাকি', 'Pending')}: {pendingWork(dentalHistory).map((p) => dentalLine(p)).join('; ')}</p>}
                    {dentalPrevDue > 0 && <p className="text-amber-900">{L('আপনার কাছে আগের বাকি', 'Earlier due to you')}: ৳{digits(dentalPrevDue.toLocaleString('en-IN'))}</p>}
                </div>
            )}

            {show === 'explain' && (
                <div className="space-y-2">
                    {items.length ? (
                        <>
                            <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-sm leading-relaxed">{explain}</pre>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    try {
                                        navigator.clipboard?.writeText(explain);
                                    } catch {
                                        /* clipboard blocked — the text is on screen */
                                    }
                                    notify(L('কপি হয়েছে — রোগীকে পাঠাতে / পড়ে শোনাতে পারেন', 'Copied — you can send it to the patient / read it aloud'));
                                }}
                            >
                                <ClipboardCopy className="h-4 w-4" /> {L('কপি করুন', 'Copy')}
                            </Button>
                        </>
                    ) : (
                        <p className="text-sm text-muted">{L('প্যাডে ওষুধ বসালে এখানে সহজ বাংলায় লেখা আসবে।', 'Add medicines to the pad and plain Bangla text appears here.')}</p>
                    )}
                </div>
            )}

            <div className="border-t border-line pt-3">
                <div className="mb-1 flex items-center gap-1 text-xs text-muted">
                    <Sparkles className="h-3.5 w-3.5" /> {L('নিজে প্রশ্ন করুন — AI চ্যাট পাশে খোলে, এই রোগী সঙ্গে থাকে', 'Ask your own question — AI chat opens alongside with this patient')}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                    <Button variant="soft" size="sm" onClick={() => ask('health')}>
                        <Stethoscope className="h-4 w-4" /> {L('রোগ', 'Disease')}
                    </Button>
                    <Button variant="soft" size="sm" onClick={() => ask('medicine')}>
                        <Pill className="h-4 w-4" /> {L('ওষুধ', 'Medicine')}
                    </Button>
                    <Button variant="soft" size="sm" onClick={() => ask('health')}>
                        <FlaskConical className="h-4 w-4" /> {L('রিপোর্ট', 'Report')}
                    </Button>
                </div>
                <p className="mt-2 text-[11px] text-muted">{L('Decision support — সিদ্ধান্ত ডাক্তারের।', 'Decision support — the doctor decides.')}</p>
            </div>
        </DetailDrawer>
    );
}
