// রেকর্ড → "ইতিহাস": one person's health history, newest illness first (data: ./historyData.js).
// Layout from the owner's references (Tendo care journey, Bankmed health record): year headings, a date on the left,
// one short card per illness; tap → the whole story in a drawer. Cards ≤3 lines (progressive-detail rule).
// Deliberately not here: day / week views, health graphs, a monthly pill calendar (doc: docs/patient/history.md).

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, FileText, Pill, Stethoscope, ChevronRight, AlertTriangle, ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState } from '../../ui/kit';
import { cx, lx } from '../../lib/format';
import { PtDetailDrawer, bnDigits } from './common';
import { healthHistory, testTrend } from './historyData';

const MON = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monName = (i) => lx(MON[i], MON_EN[i]);
const d = (iso) => new Date(iso || 0);
const dateBn = (iso) => `${bnDigits(d(iso).getDate())} ${monName(d(iso).getMonth())} ${bnDigits(d(iso).getFullYear())}`;
// functions, so the words follow the language switch
const flagBn = () => ({ low: lx('কম', 'low'), high: lx('বেশি', 'high') });
const SOURCE = () => ({ doctor: lx('ডাক্তারের লেখা', 'Written by doctor'), patient: lx('আপনার দেওয়া', 'Added by you'), ai: lx('AI চেক — রোগ নির্ণয় নয়', 'AI check — not a diagnosis') });
const ICON = { case: Stethoscope, rx: Stethoscope, paper: FileText, report: FileText, ai: Bot };
const TONE = { green: 'green', amber: 'amber', red: 'red', blue: 'blue' };

/** "১০.৮ → ১১.৯ ↑" — the same test in earlier reports (same unit only). */
function Trend({ st, patientId, v }) {
    const tr = testTrend(st, patientId, v.k, v.unit);
    if (tr.length < 2) return null;
    const [a, b] = [tr[tr.length - 2], tr[tr.length - 1]];
    const Icon = b.v > a.v ? ArrowUp : b.v < a.v ? ArrowDown : Minus;
    return (
        <span className="inline-flex items-center gap-0.5 text-[11px] text-muted">
            {lx('আগে', 'Before')} {bnDigits(a.v)} <Icon className="h-3 w-3" aria-hidden="true" /> {lx('এখন', 'Now')} {bnDigits(b.v)}
        </span>
    );
}

function EpisodeDrawer({ ep, patientId, onClose }) {
    const st = useStore();
    const navigate = useNavigate();
    return (
        <PtDetailDrawer open onClose={onClose} title={ep.title} subtitle={`${dateBn(ep.at)}${ep.doctor ? ` · ${ep.doctor}` : ''}`}>
            <div className="space-y-4 text-sm">
                {ep.outcome && (
                    <div className="flex items-center gap-2">
                        <span className="text-muted">{st.L('ফল', 'Result')}:</span>
                        <Badge tone={TONE[ep.outcome.tone]}>{ep.outcome.text}</Badge>
                    </div>
                )}
                {ep.where && <p className="text-muted">{st.L('শুরু', 'Started')}: {ep.where}{ep.open ? st.L(' · এখনো চলছে', ' · still going on') : ''}</p>}

                {(ep.tests.length > 0 || ep.reports.length > 0) && (
                    <section>
                        <h3 className="mb-1.5 font-semibold">{st.L('টেস্ট ও রিপোর্ট', 'Tests & reports')}</h3>
                        {ep.tests.length > 0 && <p className="mb-2 text-muted">{st.L('ডাক্তার দিয়েছিলেন', 'Doctor asked for')}: {ep.tests.join(', ')}</p>}
                        <ul className="space-y-2">
                            {ep.reports.map((r) => {
                                const off = (r.values || []).filter((v) => v.flag && v.flag !== 'ok');
                                return (
                                    <li key={r.id} className="rounded-xl bg-slate-50 p-2.5">
                                        <div className="flex items-baseline justify-between gap-2">
                                            <span className="font-medium">{r.name}</span>
                                            <span className="shrink-0 text-xs text-muted">{dateBn(r.date)}</span>
                                        </div>
                                        {off.length ? (
                                            <ul className="mt-1 space-y-0.5">
                                                {off.map((v) => (
                                                    <li key={v.k} className="flex flex-wrap items-center gap-x-2">
                                                        <span>
                                                            {v.k} {bnDigits(v.v)} {v.unit} <b className={v.flag === 'high' ? 'text-rose-700' : 'text-sky-700'}>({flagBn()[v.flag] || v.flag})</b>
                                                        </span>
                                                        <Trend st={st} patientId={patientId} v={v} />
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <p className="mt-1 text-xs text-emerald-700">{st.L('সব মান স্বাভাবিক', 'All values normal')}</p>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                {ep.meds.length > 0 && (
                    <section>
                        <h3 className="mb-1.5 font-semibold">{st.L('ওষুধ', 'Medicines')}</h3>
                        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                            {ep.meds.map((m, i) => (
                                <li key={i} className="flex items-center justify-between gap-2 px-2.5 py-2">
                                    <span className={cx('min-w-0 truncate', m.stopped && 'text-muted line-through')}>{m.name}{m.days ? <span className="text-muted"> · {st.L(`${bnDigits(m.days)} দিন`, `${bnDigits(m.days)} days`)}</span> : null}</span>
                                    <span className="shrink-0 text-xs text-muted">{m.stopped ? st.L('বন্ধ', 'Stopped') : m.taken || ''}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                <div className="flex flex-wrap gap-2">
                    {ep.rx && <Button variant="outline" onClick={() => navigate(`/patient/rx?open=${ep.rx.id}`)}>{st.L('প্রেসক্রিপশন দেখুন', 'See prescription')}</Button>}
                    {ep.kind === 'report' && <Button variant="outline" onClick={() => (onClose(), navigate('/patient/records?tab=reports'))}>{st.L('রিপোর্ট দেখুন', 'See report')}</Button>}
                </div>
                <p className="text-[11px] text-muted">{st.L('উৎস', 'Source')}: {SOURCE()[ep.source]} — {st.L('নতুন ডাক্তার দেখালে এই ইতিহাস তাঁকে দেখাতে পারেন।', 'You can show this history to a new doctor.')}</p>
            </div>
        </PtDetailDrawer>
    );
}

export default function HealthHistory({ patientId }) {
    const st = useStore();
    const [filter, setFilter] = useState('all');
    const [open, setOpen] = useState(null);
    const { glance, episodes } = useMemo(() => healthHistory(st, patientId), [st, patientId]);
    const sawDoctor = (e) => e.kind === 'paper' || !!e.rx || (e.kind === 'case' && !!e.doctor);
    const shown = episodes.filter((e) => filter === 'all' || (filter === 'doctor' ? sawDoctor(e) : e.reports.length > 0));
    const years = [...new Set(shown.map((e) => d(e.at).getFullYear()))];
    const empty = !glance.allergies.length && !glance.chronic.length && !glance.meds.length && !glance.abnormal.length;

    return (
        <div className="space-y-3">
            {/* at a glance — what any doctor asks first */}
            {!empty && (
                <Card className="space-y-2 p-3 text-sm">
                    <div className="text-xs font-semibold text-muted">{st.L('এক নজরে', 'At a glance')}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted">{st.L('অ্যালার্জি', 'Allergies')}:</span>
                        {glance.allergies.length ? glance.allergies.map((a) => <Badge key={a} tone="red">{a}</Badge>) : <span>{st.L('জানা নেই', 'Not known')}</span>}
                    </div>
                    {glance.chronic.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-muted">{st.L('চলমান রোগ', 'Ongoing illness')}:</span>
                            {glance.chronic.map((c) => <Badge key={c}>{c}</Badge>)}
                        </div>
                    )}
                    {glance.meds.length > 0 && (
                        <p className="flex gap-1.5"><Pill className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" /><span><span className="text-muted">{st.L('এখন চলছে', 'Taking now')}:</span> {glance.meds.slice(0, 4).join(', ')}{glance.meds.length > 4 ? ` +${bnDigits(glance.meds.length - 4)}` : ''}</span></p>
                    )}
                    {glance.abnormal.length > 0 && (
                        <p className="flex gap-1.5">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                            <span>
                                <span className="text-muted">{st.L('রিপোর্টে যা স্বাভাবিক নয়', 'Not normal in reports')}:</span>{' '}
                                {glance.abnormal.slice(0, 3).map((a) => `${a.k} ${bnDigits(a.v)} (${flagBn()[a.flag] || a.flag})`).join(' · ')}
                            </span>
                        </p>
                    )}
                </Card>
            )}

            <ChipTabs
                value={filter}
                onChange={setFilter}
                items={[
                    { value: 'all', label: st.L('সব', 'All'), count: bnDigits(episodes.length) },
                    { value: 'doctor', label: st.L('ডাক্তার দেখানো', 'Doctor visits') },
                    { value: 'report', label: st.L('রিপোর্ট', 'Reports') },
                ]}
            />

            {!shown.length && <EmptyState icon={FileText} tone="slate" title={st.L('এখনো কিছু নেই', 'Nothing yet')} text={st.L('ডাক্তার দেখালে, রিপোর্ট দিলে বা AI-কে জিজ্ঞেস করলে এখানে নিজে থেকে জমা হবে।', 'When you see a doctor, add a report or ask the AI, it is saved here by itself.')} />}

            {years.map((y) => (
                <section key={y}>
                    <h3 className="mb-2 text-sm font-semibold text-slate-700">{bnDigits(y)}</h3>
                    <ol className="relative space-y-2 border-l-2 border-line pl-3">
                        {shown
                            .filter((e) => d(e.at).getFullYear() === y)
                            .map((e) => {
                                const Icon = ICON[e.kind] || Stethoscope;
                                const parts = e.kind === 'report' ? [e.reports[0]?.lab] : [e.doctor, e.meds.length ? st.L(`${bnDigits(e.meds.length)}টা ওষুধ`, `${bnDigits(e.meds.length)} medicines`) : null, e.reports.length ? e.reports.map((r) => r.name.split(' (')[0]).join(', ') : e.tests[0] || null].filter(Boolean);
                                return (
                                    <li key={e.id} className="relative">
                                        <span className="absolute -left-[19px] top-4 h-2.5 w-2.5 rounded-full bg-brand-600 ring-2 ring-white" aria-hidden="true" />
                                        <button type="button" onClick={() => setOpen(e)} className="flex w-full items-start gap-2.5 rounded-2xl bg-white p-3 text-left ring-1 ring-line hover:ring-brand-300">
                                            <span className="w-12 shrink-0 text-center leading-tight">
                                                <span className="block text-lg font-semibold">{bnDigits(d(e.at).getDate())}</span>
                                                <span className="block text-[11px] text-muted">{monName(d(e.at).getMonth())}</span>
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-start justify-between gap-2">
                                                    <span className="flex min-w-0 items-center gap-1.5 font-medium"><Icon className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" /><span className="truncate">{e.title}</span></span>
                                                    {e.outcome ? <Badge tone={TONE[e.outcome.tone]}>{e.outcome.short || (e.outcome.key === 'good' ? st.L('ভালো হয়েছে', 'Got better') : e.outcome.key === 'same' ? st.L('একই', 'Same') : st.L('খারাপ', 'Worse'))}</Badge> : e.open ? <Badge tone="blue">{st.L('চলছে', 'Ongoing')}</Badge> : null}
                                                </span>
                                                {parts.length > 0 && <span className="mt-0.5 block truncate text-xs text-muted">{parts.join(' · ')}</span>}
                                                <span className="mt-0.5 block text-[11px] text-muted">{SOURCE()[e.source]}</span>
                                            </span>
                                            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                        </button>
                                    </li>
                                );
                            })}
                    </ol>
                </section>
            ))}
            {open && <EpisodeDrawer ep={open} patientId={patientId} onClose={() => setOpen(null)} />}
        </div>
    );
}
