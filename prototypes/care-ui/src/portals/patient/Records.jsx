// Health Records: history (illness by illness — HealthHistory.jsx), reports (+ AI plain-Bangla explanation), BP & sugar tracker, vaccination, documents.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Sparkles, Plus, Syringe, FolderOpen, Upload, Activity, Droplet, CalendarClock, Check, Send, Stethoscope, CheckCircle2 } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { useStore } from '../../mock/store';
import { reportDoctorOf } from '../../mock/slices/patient';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, SectionTitle, Segmented } from '../../ui/kit';
import { cx, daysUntil, fmtDate, localDay, taka } from '../../lib/format';
import { MemberPicker, PtDetailDrawer, PtFormDrawer, Toggle, bnDigits, usePatient } from './common';
import { BookSheet } from './ConsultBook';
import HealthHistory from './HealthHistory';
import { testTrend } from './historyData';
import { COMMON_TESTS, flagOf, isImaging, readReport } from '../../lib/reportReader';

// [বাংলা, English] — picked with L() at render time
const EXPLAIN = {
    Hemoglobin: { low: ['রক্তে হিমোগ্লোবিন কিছুটা কম — একে রক্তস্বল্পতা (Anemia) বলে। ক্লান্তি, মাথা ঘোরা হতে পারে। আয়রনযুক্ত খাবার (কলিজা, ডিম, শাক, ডাল) খান।', 'Hemoglobin is a bit low — this is called anemia. You may feel tired or dizzy. Eat iron-rich food (liver, eggs, greens, lentils).'], ok: ['হিমোগ্লোবিন স্বাভাবিক।', 'Hemoglobin is normal.'] },
    MCV: { low: ['লোহিত রক্তকণিকা স্বাভাবিকের চেয়ে ছোট — সাধারণত আয়রনের ঘাটতিতে এমন হয়।', 'Red blood cells are smaller than normal — usually from low iron.'], ok: ['রক্তকণিকার আকার স্বাভাবিক।', 'Blood cell size is normal.'] },
    WBC: { ok: ['শ্বেত রক্তকণিকা স্বাভাবিক — বড় কোনো সংক্রমণের লক্ষণ নেই।', 'White blood cells are normal — no sign of a big infection.'], high: ['শ্বেত রক্তকণিকা বেশি — সংক্রমণের ইঙ্গিত হতে পারে।', 'White blood cells are high — may be a sign of infection.'] },
    Platelet: { ok: ['প্লাটিলেট স্বাভাবিক — রক্ত জমাট বাঁধার সমস্যা নেই।', 'Platelets are normal — no blood clotting problem.'], low: ['প্লাটিলেট কম — ডেঙ্গুসহ কিছু অসুখে কমে, দ্রুত ডাক্তারকে দেখান।', 'Platelets are low — this happens in dengue and some other illnesses; see a doctor soon.'] },
    ESR: { high: ['ESR একটু বেশি — শরীরে প্রদাহ বা সংক্রমণের সাধারণ ইঙ্গিত, নির্দিষ্ট কোনো রোগ বোঝায় না।', 'ESR is a little high — a general sign of inflammation or infection, not any one disease.'], ok: ['ESR স্বাভাবিক।', 'ESR is normal.'] },
    HbA1c: { high: ['গত ৩ মাসের গড় সুগার লক্ষ্যমাত্রার (৭%) চেয়ে বেশি — খাবার, হাঁটা ও ওষুধ নিয়ম মেনে চলা দরকার।', 'Your average sugar over the last 3 months is above the target (7%) — keep to your food, walking and medicines.'], ok: ['ডায়াবেটিস ভালো নিয়ন্ত্রণে।', 'Diabetes is well controlled.'] },
    'Total Cholesterol': { high: ['মোট কোলেস্টেরল বেশি — তেল-চর্বি কম খান।', 'Total cholesterol is high — eat less oil and fat.'] },
    LDL: { high: ['“খারাপ” কোলেস্টেরল (LDL) বেশি — হার্টের ঝুঁকি বাড়ায়।', '“Bad” cholesterol (LDL) is high — it raises heart risk.'] },
    HDL: { ok: ['“ভালো” কোলেস্টেরল (HDL) ঠিক আছে।', '“Good” cholesterol (HDL) is fine.'] },
    Triglyceride: { high: ['ট্রাইগ্লিসারাইড বেশি — মিষ্টি, ভাত ও তেল কমালে কমে।', 'Triglycerides are high — less sweets, rice and oil brings them down.'] },
};
const flagTone = { low: 'text-sky-700 bg-sky-50', high: 'text-rose-700 bg-rose-50', ok: 'text-emerald-700 bg-emerald-50' };
const flagBn = { low: 'কম', high: 'বেশি', ok: 'স্বাভাবিক' };
const flagEn = { low: 'Low', high: 'High', ok: 'Normal' };

const MON_BN = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ReportSheet({ rep: rep0, onClose }) {
    const st = useStore();
    const rep = (st.pat_reports || []).find((r) => r.id === rep0.id) || rep0; // live: "ঠিক আছে" shows at once
    const [ai, setAi] = useState(false);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const toCheck = rep.aiRead && !rep.checked;
    const [draft, setDraft] = useState(() => rep.values.map((v) => ({ ...v })));
    const abnormal = rep.values.filter((v) => v.flag !== 'ok');
    // the same test in an earlier report (same unit) — "আগে ৮.১ · জুলাই"
    const before = (v) => {
        const tr = testTrend(st, rep.patientId, v.k, v.unit).filter((x) => x.date < rep.date);
        const p = tr[tr.length - 1];
        return p ? st.L(`আগে ${bnDigits(p.v)} · ${MON_BN[new Date(p.date).getMonth()]}`, `Before ${bnDigits(p.v)} · ${MON_EN[new Date(p.date).getMonth()]}`) : null;
    };
    return (
        <PtDetailDrawer open onClose={onClose} title={rep.name} subtitle={`${rep.lab} · ${fmtDate(rep.date)}`}>
            <div className="space-y-3 text-sm">
                {toCheck ? (
                    // AI read the photo — the patient checks each number before it counts (a wrong read must not reach a doctor)
                    <div className="space-y-2 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
                        <p className="flex items-start gap-1.5 font-medium text-amber-900"><Sparkles className="mt-0.5 h-4 w-4 shrink-0" /> {st.L('AI ছবি থেকে পড়েছে — কাগজের সাথে মিলিয়ে নিন, ভুল হলে ঠিক করুন', 'AI read this from the photo — check it against the paper and fix anything wrong')}</p>
                        {draft.map((v, i) => (
                            <label key={v.k} className="flex items-center gap-2">
                                <span className="min-w-0 flex-1">{v.k}</span>
                                <span className="w-24 shrink-0">
                                    <Input
                                        inputMode="decimal"
                                        aria-label={v.k}
                                        value={String(v.v)}
                                        onChange={(e) => {
                                            const n = e.target.value.replace(/[^\d.]/g, '');
                                            setDraft(draft.map((x, j) => (j === i ? { ...x, v: n } : x)));
                                        }}
                                        className="text-right"
                                    />
                                </span>
                                <span className="w-16 shrink-0 text-xs text-muted">{v.unit}</span>
                            </label>
                        ))}
                        <Button className="w-full" onClick={() => st.pat_checkReport(rep.id, draft.map((x) => ({ ...x, v: Number(x.v) || 0, flag: x.lo != null || x.hi != null ? flagOf(Number(x.v) || 0, x.lo, x.hi) : x.flag })))}>
                            <Check className="h-4 w-4" /> {st.L('ঠিক আছে', 'Looks right')}
                        </Button>
                    </div>
                ) : rep.values.length === 0 ? (
                    <div className="grid h-40 place-items-center rounded-2xl bg-slate-100 text-muted">{st.L('রিপোর্টের ছবি (ডেমো)', 'Report photo (demo)')}</div>
                ) : (
                    <div className="divide-y divide-line rounded-2xl border border-line">
                        {rep.values.map((v) => (
                            <div key={v.k} className="flex items-center gap-2 px-3 py-2.5">
                                <div className="flex-1">
                                    <div className="font-medium">{v.k}</div>
                                    <div className="text-xs text-muted">{st.L('স্বাভাবিক', 'Normal')}: {v.ref}{before(v) ? <span className="ml-1.5 text-slate-600">· {before(v)}</span> : null}</div>
                                </div>
                                <div className="text-right font-semibold tabular-nums">{bnDigits(v.v)} <span className="text-xs font-normal text-muted">{v.unit}</span></div>
                                <span className={cx('rounded-full px-2 py-0.5 text-xs font-medium', flagTone[v.flag])}>{st.L(flagBn[v.flag], flagEn[v.flag])}</span>
                            </div>
                        ))}
                    </div>
                )}
                {toCheck ? null : !ai ? (
                    <Button
                        className="w-full"
                        variant="amber"
                        disabled={loading}
                        onClick={() => {
                            setLoading(true);
                            setTimeout(() => {
                                setLoading(false);
                                setAi(true);
                            }, 900);
                        }}
                    >
                        <Sparkles className="h-4 w-4" /> {loading ? st.L('AI পড়ছে…', 'AI is reading…') : st.L('AI-তে সহজ বাংলা ব্যাখ্যা', 'Simple explanation by AI')}
                    </Button>
                ) : (
                    <Card className="space-y-2 border-amber-200 bg-amber-50/60 p-3">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-900"><Sparkles className="h-4 w-4" /> {st.L('সহজ বাংলায়', 'In simple words')}</div>
                        <p>{abnormal.length ? st.L(`${bnDigits(rep.values.length)}টি মানের মধ্যে ${bnDigits(abnormal.length)}টি স্বাভাবিক সীমার বাইরে।`, `${bnDigits(abnormal.length)} of ${bnDigits(rep.values.length)} values are outside the normal range.`) : st.L('সব মান স্বাভাবিক সীমার মধ্যে।', 'All values are in the normal range.')}</p>
                        <ul className="list-disc space-y-1 pl-5">
                            {rep.values.map((v) => (
                                <li key={v.k}><b>{v.k}:</b> {(EXPLAIN[v.k]?.[v.flag] && st.L(...EXPLAIN[v.k][v.flag])) || `${st.L(flagBn[v.flag], flagEn[v.flag])} (${v.v} ${v.unit})`}</li>
                            ))}
                        </ul>
                        {abnormal.length > 0 && <p className="font-medium">{st.L('পরামর্শ: রিপোর্টটি আপনার ডাক্তারকে দেখান।', 'Advice: show this report to your doctor.')}</p>}
                        <p className="text-xs text-amber-800">{st.L('AI ব্যাখ্যা — রোগ নির্ণয় বা প্রেসক্রিপশন নয়।', 'AI explanation — not a diagnosis or prescription.')}</p>
                    </Card>
                )}
                {!toCheck && <ReportToDoctor rep={rep} onFind={() => navigate('/patient/doctors?tab=find')} />}
            </div>
        </PtDetailDrawer>
    );
}

/**
 * The report goes back to the doctor who ASKED for the test (the test is in that prescription's `tests`):
 *   inside that Rx's follow-up window → "রিপোর্ট পাঠান", free, one tap (lands in the doctor's follow-up queue);
 *   after it → the doctor's paid "রিপোর্ট দেখানো" booking, already set to that doctor and this family member;
 *   no prescription asked for it → the general doctor finder (as before).
 */
function ReportToDoctor({ rep, onFind }) {
    const st = useStore();
    const navigate = useNavigate();
    const [book, setBook] = useState(false);
    const m = reportDoctorOf(st, rep);
    const sent = (st.followups || []).find((f) => f.kind === 'report' && f.reportId === rep.id);
    if (!m)
        return (
            <Button variant="soft" className="w-full" onClick={onFind}>
                <Stethoscope className="h-4 w-4" /> {st.L('ডাক্তারকে রিপোর্ট দেখান', 'Show the report to a doctor')}
            </Button>
        );
    return (
        <div className="rounded-2xl bg-brand-50/60 p-3 ring-1 ring-brand-100">
            <div className="text-xs text-muted">
                {st.L('টেস্টটা দিয়েছিলেন', 'Test asked by')} <b className="text-ink">{m.doctor.name}</b> · {fmtDate(m.rx.issuedAt)}
            </div>
            {sent?.reportVerdict ? (
                // the doctor answered (doc_reviewReport) — the patient knows what to do next
                <div className="mt-2 space-y-2">
                    <p className={cx('flex items-center gap-1.5 font-medium', ['ok', 'rx'].includes(sent.reportVerdict) ? 'text-emerald-800' : 'text-amber-800')}>
                        <Check className="h-4 w-4" /> {st.L('ডাক্তার দেখেছেন', 'Doctor has seen it')} — {{ ok: st.L('ঠিক আছে', 'all fine'), retest: st.L('আবার টেস্ট করাতে বলেছেন', 'asked for a test again'), visit: st.L('দেখা করতে বলেছেন', 'asked you to visit'), rx: st.L('নতুন প্রেসক্রিপশন দিয়েছেন', 'gave a new prescription') }[sent.reportVerdict]}
                    </p>
                    {sent.reportVerdict === 'rx' && sent.reportRxId && (
                        <Button size="lg" className="w-full" onClick={() => navigate(`/patient/rx?open=${sent.reportRxId}`)}>
                            <FileText className="h-4 w-4" /> {st.L('প্রেসক্রিপশন দেখুন', 'See prescription')}
                        </Button>
                    )}
                    {sent.reportVerdict === 'visit' && (
                        <Button size="lg" className="w-full" onClick={() => setBook(true)}>
                            <Stethoscope className="h-4 w-4" /> {st.L(`${m.doctor.name}-এর সিরিয়াল নিন`, `Book ${m.doctor.name}`)}
                        </Button>
                    )}
                </div>
            ) : sent ? (
                <p className="mt-2 flex items-center gap-1.5 font-medium text-emerald-800">
                    <Check className="h-4 w-4" /> {st.L('রিপোর্ট পাঠানো হয়েছে — ডাক্তার দেখে জানাবেন', 'Report sent — the doctor will check and tell you')}
                </p>
            ) : m.free ? (
                <>
                    <Button size="lg" className="mt-2 w-full" onClick={() => st.pat_sendReport(rep.id)}>
                        <Send className="h-4 w-4" /> {st.L('রিপোর্ট পাঠান — ফ্রি', 'Send report — free')}
                    </Button>
                    <p className="mt-1 text-center text-xs text-muted">{st.L(`ফলো-আপের মধ্যে (${bnDigits(m.win)} দিন) — আর ${bnDigits(Math.max(0, m.win - m.days))} দিন ফ্রি`, `Within follow-up (${bnDigits(m.win)} days) — free for ${bnDigits(Math.max(0, m.win - m.days))} more days`)}</p>
                </>
            ) : m.doctor.type === 'provider' ? (
                <Button variant="soft" className="mt-2 w-full" onClick={onFind}>
                    <Stethoscope className="h-4 w-4" /> {st.L('ডাক্তারকে রিপোর্ট দেখান', 'Show the report to a doctor')}
                </Button>
            ) : (
                <>
                    <Button size="lg" className="mt-2 w-full" onClick={() => setBook(true)}>
                        <FileText className="h-4 w-4" /> {st.L(`${m.doctor.name}-কে রিপোর্ট দেখান`, `Show report to ${m.doctor.name}`)}
                    </Button>
                    <p className="mt-1 text-center text-xs text-muted">{st.L(`ফ্রি ফলো-আপের সময় (${bnDigits(m.win)} দিন) পার হয়েছে — “রিপোর্ট দেখানো”`, `Free follow-up time (${bnDigits(m.win)} days) is over — “Report review”`)} {m.doctor.fees?.review ? taka(m.doctor.fees.review) : ''}</p>
                </>
            )}
            {book && <BookSheet doc={m.doctor} online forId={rep.patientId} onClose={() => setBook(false)} onBooked={() => navigate('/patient/doctors?tab=appts')} />}
        </div>
    );
}

function VitalsChart({ rows, type }) {
    const { L } = useStore();
    const last = rows.slice(-7);
    const max = type === 'bp' ? 180 : 15;
    return (
        <div className="flex h-40 items-end gap-2 rounded-2xl bg-white p-3 ring-1 ring-line">
            {last.map((r) => {
                const v = type === 'bp' ? r.sys : r.value;
                const high = type === 'bp' ? r.sys >= 140 || r.dia >= 90 : r.value >= 7;
                return (
                    <div key={r.id} className="flex flex-1 flex-col items-center gap-1">
                        <div className="text-[10px] font-semibold tabular-nums">{bnDigits(type === 'bp' ? `${r.sys}/${r.dia}` : r.value)}</div>
                        <div className="relative w-full flex-1">
                            <div className={cx('absolute bottom-0 w-full rounded-t-md', high ? 'bg-rose-400' : 'bg-emerald-500')} style={{ height: `${Math.min(100, (v / max) * 100)}%` }} />
                            {type === 'bp' && <div className="absolute w-full border-t-2 border-dashed border-white" style={{ bottom: `${(r.dia / max) * 100}%` }} />}
                        </div>
                        <div className="text-[10px] text-muted">{bnDigits(`${new Date(r.at).getDate()}/${new Date(r.at).getMonth() + 1}`)}</div>
                    </div>
                );
            })}
            {last.length === 0 && <div className="m-auto text-sm text-muted">{L('কোনো রিডিং নেই', 'No readings')}</div>}
        </div>
    );
}

export default function Records() {
    const st = useStore();
    const { pat_reports, pat_vitals, pat_vaccines, pat_documents, pat_addReport, pat_addVital, pat_setVaccine, pat_addDocument, pat_setMember, notify } = st;
    const { active, memberName } = usePatient();
    // ?tab=vitals — opened from a BP / diabetes medicine's "BP লিখুন / সুগার লিখুন" on Home.
    // ?tab=vitals / reports / … opens that tab; otherwise the history first (what a new doctor asks for)
    const [tab, setTab] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab') || 'history');
    const [rep, setRep] = useState(null);
    const [vType, setVType] = useState('bp');
    const [sheet, setSheet] = useState(null); // 'report' | 'vital' | 'doc'
    const [form, setForm] = useState({});

    const reports = pat_reports.filter((r) => r.patientId === active.id);
    // Own readings + readings taken at a network pharmacy ("স্বাস্থ্য মাপা") in one chart — nothing to copy by hand.
    const atPharmacy = (st.vitals || [])
        .filter((v) => v.patientId === active.id && (vType === 'bp' ? v.bp : v.sugar))
        .map((v) => (vType === 'bp' ? { id: v.id, at: v.at, sys: v.bp.sys, dia: v.bp.dia, src: 'pharmacy' } : { id: v.id, at: v.at, value: v.sugar.v, fasting: v.sugar.when === 'fasting', src: 'pharmacy' }));
    const vitals = [...pat_vitals.filter((v) => v.patientId === active.id && v.type === vType), ...atPharmacy].sort((a, b) => a.at.localeCompare(b.at));
    const vaccines = pat_vaccines.filter((v) => v.patientId === active.id);
    const docs = pat_documents.filter((d) => d.patientId === active.id);
    const latest = vitals[vitals.length - 1];

    const open = (k, init) => {
        setForm(init);
        setSheet(k);
    };
    const save = () => {
        if (sheet === 'report') {
            if (!form.name) return (notify(st.L('রিপোর্টের নাম দিন', 'Give the report name'), 'error'), false);
            // photo → AI reads the numbers (demo reader); the report opens at once so the patient can check them
            const read = form.photo ? readReport(form.name) : { name: form.name, values: [] };
            const rec = { patientId: active.id, name: read.name, lab: form.lab || '—', date: form.date, values: read.values, aiRead: read.values.length > 0, checked: false };
            const id = pat_addReport(rec);
            setSheet(null);
            if (rec.aiRead) setRep({ id, ...rec });
            return;
        }
        if (sheet === 'vital') {
            if (vType === 'bp' && (!form.sys || !form.dia)) return (notify(st.L('দুটি মানই দিন', 'Give both numbers'), 'error'), false);
            if (vType === 'sugar' && !form.value) return (notify(st.L('সুগারের মান দিন', 'Give the sugar number'), 'error'), false);
            pat_addVital(vType === 'bp' ? { patientId: active.id, type: 'bp', sys: Number(form.sys), dia: Number(form.dia) } : { patientId: active.id, type: 'sugar', value: Number(form.value), fasting: !!form.fasting });
        }
        if (sheet === 'doc') {
            if (!form.name) return (notify(st.L('ডকুমেন্টের নাম দিন', 'Give the document name'), 'error'), false);
            pat_addDocument({ patientId: active.id, name: form.name, kind: form.kind || 'Image' });
        }
        setSheet(null);
    };

    return (
        <div className="space-y-3">
            <MemberPicker value={active.id} onChange={pat_setMember} />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'history', label: st.L('ইতিহাস', 'History') },
                    { value: 'reports', label: st.L('রিপোর্ট', 'Reports'), count: bnDigits(reports.length) },
                    { value: 'vitals', label: st.L('প্রেশার ও সুগার', 'BP & sugar') },
                    { value: 'vaccine', label: st.L('টিকা', 'Vaccines'), count: vaccines.filter((v) => v.status === 'due').length ? bnDigits(vaccines.filter((v) => v.status === 'due').length) : null },
                    { value: 'docs', label: st.L('ডকুমেন্ট', 'Documents') },
                ]}
            />

            {tab === 'history' && <HealthHistory patientId={active.id} />}

            {tab === 'reports' && (
                <>
                    <HowItWorks
                        id="patient-records"
                        steps={[
                            { icon: FileText, t: st.L('রিপোর্ট যোগ করুন', 'Add a report') },
                            { icon: Stethoscope, t: st.L('“রিপোর্ট পাঠান”', '“Send report”'), sub: st.L('যে ডাক্তার টেস্ট দিয়েছেন', 'to the doctor who asked for the test') },
                            { icon: CheckCircle2, t: st.L('ডাক্তার দেখে জানান', 'Doctor checks and tells you') },
                        ]}
                        note={st.L('ফলো-আপের দিনের মধ্যে পাঠানো ফ্রি · পরে “রিপোর্ট দেখানো” ফি লাগে', 'Free to send within follow-up days · after that a “Report review” fee applies')}
                    />
                    <Button variant="soft" className="w-full" onClick={() => open('report', { date: localDay() })}><Upload className="h-4 w-4" /> {st.L('রিপোর্টের ছবি আপলোড', 'Upload report photo')}</Button>
                    {reports.length === 0 && <EmptyState icon={FileText} tone="slate" title={st.L(`${memberName(active.id)}-এর কোনো রিপোর্ট নেই`, `No reports for ${memberName(active.id)}`)} text={st.L('ল্যাব রিপোর্টের ছবি দিন — AI সহজ বাংলায় বুঝিয়ে দেবে।', 'Add a lab report photo — AI will explain it in simple words.')} />}
                    <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
                    {reports.map((r) => {
                        const bad = r.values.filter((v) => v.flag !== 'ok').length;
                        return (
                            <Card key={r.id} className="p-3">
                                <button className="flex min-h-11 w-full items-center gap-3 text-left" onClick={() => setRep(r)}>
                                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700"><FileText className="h-5 w-5" /></div>
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-medium">{r.name}</div>
                                        <div className="truncate text-xs text-muted">{r.lab} · {fmtDate(r.date)}</div>
                                    </div>
                                    {r.values.length > 0 && (bad ? <Badge tone="amber">{st.L(`${bnDigits(bad)}টি অস্বাভাবিক`, `${bnDigits(bad)} not normal`)}</Badge> : <Badge tone="green">{st.L('স্বাভাবিক', 'Normal')}</Badge>)}
                                </button>
                                <Button variant="link" className="mt-1 text-amber-700" onClick={() => setRep(r)}><Sparkles className="h-4 w-4" /> {st.L('AI-তে সহজ বাংলা ব্যাখ্যা', 'Simple explanation by AI')}</Button>
                            </Card>
                        );
                    })}
                    </div>
                </>
            )}

            {tab === 'vitals' && (
                <>
                    <Segmented value={vType} onChange={setVType} options={[{ value: 'bp', label: st.L('❤️ প্রেশার', '❤️ Blood pressure') }, { value: 'sugar', label: st.L('🩸 সুগার', '🩸 Sugar') }]} />
                    {latest && (
                        <Card className="flex items-center gap-3 p-3">
                            {vType === 'bp' ? <Activity className="h-8 w-8 text-rose-500" /> : <Droplet className="h-8 w-8 text-rose-500" />}
                            <div className="flex-1">
                                <div className="text-xs text-muted">{st.L('সর্বশেষ', 'Latest')} · {fmtDate(latest.at)}</div>
                                <div className="text-2xl font-bold tabular-nums">{bnDigits(vType === 'bp' ? `${latest.sys}/${latest.dia}` : latest.value)} <span className="text-sm font-normal text-muted">{vType === 'bp' ? 'mmHg' : 'mmol/L'}</span></div>
                            </div>
                            {vType === 'bp' ? (latest.sys >= 140 || latest.dia >= 90 ? <Badge tone="red">{st.L('বেশি', 'High')}</Badge> : <Badge tone="green">{st.L('নিয়ন্ত্রণে', 'Under control')}</Badge>) : latest.value >= 7 ? <Badge tone="red">{st.L('বেশি', 'High')}</Badge> : <Badge tone="green">{st.L('নিয়ন্ত্রণে', 'Under control')}</Badge>}
                        </Card>
                    )}
                    <VitalsChart rows={vitals} type={vType} />
                    <p className="text-xs text-muted">{vType === 'bp' ? st.L('লক্ষ্য: ১৪০/৯০-এর নিচে। সাদা দাগ = নিচের মান (diastolic)।', 'Target: below 140/90. White line = lower number (diastolic).') : st.L('খালি পেটে লক্ষ্য: ৭ mmol/L-এর নিচে।', 'Fasting target: below 7 mmol/L.')}</p>
                    <Button className="w-full" onClick={() => open('vital', { fasting: true })}><Plus className="h-4 w-4" /> {st.L('রিডিং যোগ করুন', 'Add a reading')}</Button>
                    <div className="space-y-1.5">
                        {[...vitals].reverse().map((v) => (
                            <div key={v.id} className="flex justify-between rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line">
                                <span>{fmtDate(v.at)}{v.src === 'pharmacy' && <span className="ml-1.5 text-xs text-muted">· {st.L('ফার্মেসিতে', 'at pharmacy')}</span>}</span>
                                <span className="font-medium tabular-nums">{vType === 'bp' ? `${bnDigits(`${v.sys}/${v.dia}`)} mmHg` : `${bnDigits(v.value)} mmol/L ${v.fasting ? st.L('(খালি পেটে)', '(fasting)') : ''}`}</span>
                            </div>
                        ))}
                    </div>
                </>
            )}

            {tab === 'vaccine' && (
                <>
                    {vaccines.length === 0 ? (
                        <EmptyState icon={Syringe} tone="slate" title={st.L(`${memberName(active.id)}-এর টিকার লিস্ট নেই`, `No vaccine list for ${memberName(active.id)}`)} text={st.L('শিশুর টিকার তারিখ এখানে মনে করিয়ে দেওয়া হয়।', "A child's vaccine dates are reminded here.")} action={<Button variant="outline" onClick={() => pat_setMember('pt4')}>{st.L('Ayaan-এর টিকা দেখুন', "See Ayaan's vaccines")}</Button>} />
                    ) : (
                        <>
                            <SectionTitle>{st.L('আসন্ন টিকা', 'Upcoming vaccines')}</SectionTitle>
                            {vaccines.filter((v) => v.status === 'due').sort((a, b) => a.due.localeCompare(b.due)).map((v) => {
                                const d = daysUntil(v.due);
                                return (
                                    <Card key={v.id} className={cx('p-3', d <= 14 && 'border-amber-300 bg-amber-50/50')}>
                                        <div className="flex items-start gap-3">
                                            <Syringe className="mt-0.5 h-5 w-5 text-brand-700" />
                                            <div className="flex-1">
                                                <div className="font-medium">{v.name}</div>
                                                <div className="text-xs text-muted">{v.dose} · {fmtDate(v.due)}</div>
                                            </div>
                                            <Badge tone={d <= 14 ? 'amber' : 'slate'}><CalendarClock className="h-3 w-3" /> {d > 365 ? st.L(`${bnDigits(Math.round(d / 365))} বছর পরে`, `in ${bnDigits(Math.round(d / 365))} years`) : st.L(`${bnDigits(d)} দিন পরে`, `in ${bnDigits(d)} days`)}</Badge>
                                        </div>
                                        <div className="mt-2 grid grid-cols-2 gap-2">
                                            <Button variant="outline" onClick={() => notify(st.L(`${v.name}-এর ৩ দিন আগে রিমাইন্ডার যাবে`, `A reminder will go 3 days before ${v.name}`))}>{st.L('মনে করাবেন', 'Remind me')}</Button>
                                            <Button variant="soft" onClick={() => pat_setVaccine(v.id, { status: 'given', givenAt: localDay() })}><Check className="h-4 w-4" /> {st.L('দেওয়া হয়েছে', 'Given')}</Button>
                                        </div>
                                    </Card>
                                );
                            })}
                            <SectionTitle>{st.L('দেওয়া হয়েছে', 'Given')}</SectionTitle>
                            {vaccines.filter((v) => v.status === 'given').map((v) => (
                                <div key={v.id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm ring-1 ring-line">
                                    <Check className="h-4 w-4 text-emerald-600" />
                                    <span className="flex-1">{v.name} <span className="text-xs text-muted">· {v.dose}</span></span>
                                    <span className="text-xs text-muted">{v.place || fmtDate(v.givenAt || v.due)}</span>
                                </div>
                            ))}
                        </>
                    )}
                </>
            )}

            {tab === 'docs' && (
                <>
                    <Button variant="soft" className="w-full" onClick={() => open('doc', { kind: 'Image' })}><Upload className="h-4 w-4" /> {st.L('ডকুমেন্ট আপলোড', 'Upload document')}</Button>
                    {docs.length === 0 && <EmptyState icon={FolderOpen} tone="slate" title={st.L('কোনো ডকুমেন্ট নেই', 'No documents')} text={st.L('এক্স-রে, ডিসচার্জ পেপার বা পুরনো ফাইলের ছবি রেখে দিন।', 'Keep photos of X-rays, discharge papers or old files.')} />}
                    {docs.map((d) => (
                        <button key={d.id} onClick={() => notify(st.L(`${d.name} খুলবে (ডেমো)`, `${d.name} will open (demo)`))} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-line">
                            <FolderOpen className="h-6 w-6 shrink-0 text-sky-600" />
                            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.name}</span><span className="text-xs text-muted">{d.kind === 'Image' ? st.L('ছবি', 'Photo') : d.kind} · {fmtDate(d.date)}</span></span>
                        </button>
                    ))}
                </>
            )}

            {rep && <ReportSheet rep={rep} onClose={() => setRep(null)} />}

            <PtFormDrawer
                open={!!sheet}
                onClose={() => setSheet(null)}
                title={sheet === 'report' ? st.L('রিপোর্ট যোগ', 'Add report') : sheet === 'vital' ? (vType === 'bp' ? st.L('প্রেশার মাপা', 'BP reading') : st.L('সুগার মাপা', 'Sugar reading')) : st.L('ডকুমেন্ট যোগ', 'Add document')}
                subtitle={memberName(active.id)}
                saveText={st.L('সেভ করুন', 'Save')}
                onSave={save}
            >
                <div className="space-y-3">
                    {sheet === 'report' && (
                        <>
                            <button type="button" onClick={() => setForm({ ...form, photo: true })} className={cx('grid h-28 w-full place-items-center rounded-2xl border-2 border-dashed', form.photo ? 'border-brand-500 bg-brand-50' : 'border-line')}>
                                {form.photo ? st.L('✓ ছবি নেওয়া হয়েছে', '✓ Photo taken') : st.L('ছবি তুলুন / গ্যালারি', 'Take photo / gallery')}
                            </button>
                            <div className="flex flex-wrap gap-1.5" aria-label={st.L('সাধারণ টেস্ট', 'Common tests')}>
                                {COMMON_TESTS.map((n) => (
                                    <button key={n} type="button" onClick={() => setForm({ ...form, name: n })} className={cx('min-h-9 rounded-full px-3 text-sm ring-1', form.name === n ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>{n}</button>
                                ))}
                            </div>
                            {isImaging(form.name) && <p className="rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">{st.L('রেডিওলজিস্টের লেখা রিপোর্টের ছবি দিন — ফিল্ম লাগলে ডাক্তার বলবেন। (ফিল্মের ছবি জানালার আলোয় ধরে তুলতে পারেন।)', "Add a photo of the radiologist's written report — the doctor will say if the film is needed. (You can photograph the film held up to window light.)")}</p>}
                            <Field label={st.L('রিপোর্টের নাম', 'Report name')}><Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={st.L('যেমন Urine R/E', 'e.g. Urine R/E')} /></Field>
                            <Field label={st.L('ল্যাব', 'Lab')}><Input value={form.lab || ''} onChange={(e) => setForm({ ...form, lab: e.target.value })} placeholder={st.L('যেমন: পপুলার ডায়াগনস্টিক', 'e.g. Popular Diagnostic')} /></Field>
                            <Field label={st.L('তারিখ', 'Date')}><Input type="date" value={form.date || ''} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
                        </>
                    )}
                    {sheet === 'vital' && vType === 'bp' && (
                        <div className="grid grid-cols-2 gap-2">
                            <Field label={st.L('উপরের (Systolic)', 'Upper (Systolic)')}><Input inputMode="numeric" value={form.sys || ''} onChange={(e) => setForm({ ...form, sys: e.target.value.replace(/\D/g, '') })} placeholder="120" /></Field>
                            <Field label={st.L('নিচের (Diastolic)', 'Lower (Diastolic)')}><Input inputMode="numeric" value={form.dia || ''} onChange={(e) => setForm({ ...form, dia: e.target.value.replace(/\D/g, '') })} placeholder="80" /></Field>
                        </div>
                    )}
                    {sheet === 'vital' && vType === 'sugar' && (
                        <>
                            <Field label={st.L('সুগার (mmol/L)', 'Sugar (mmol/L)')}><Input inputMode="decimal" value={form.value || ''} onChange={(e) => setForm({ ...form, value: e.target.value.replace(/[^\d.]/g, '') })} placeholder="6.5" /></Field>
                            <div className="flex min-h-11 items-center justify-between text-sm">{st.L('খালি পেটে', 'Fasting')} <Toggle checked={!!form.fasting} onChange={(v) => setForm({ ...form, fasting: v })} label={st.L('খালি পেটে', 'Fasting')} /></div>
                        </>
                    )}
                    {sheet === 'doc' && (
                        <>
                            <Field label={st.L('নাম', 'Name')}><Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={st.L('যেমন: বুকের এক্স-রে', 'e.g. Chest X-ray')} /></Field>
                            <Segmented value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={[{ value: 'Image', label: st.L('ছবি', 'Photo') }, { value: 'PDF', label: 'PDF' }]} />
                        </>
                    )}
                </div>
            </PtFormDrawer>
        </div>
    );
}
