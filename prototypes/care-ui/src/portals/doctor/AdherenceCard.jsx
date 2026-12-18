// What happened at home since the last Rx: per medicine — bought, days left, and the doses the patient (or family)
// ticked (lib/medCourse.js, the ONE adherence count — 2026-11-19), plus readings written at home (BP / sugar).
// The doctor sees "খেয়েছেন ৮/১২ · ভুলে বাদ ২" before asking — no guesswork from memory.
// Read-only; nothing is shared beyond the doctor's own patients' Rx.
import { HeartPulse } from 'lucide-react';
import { Card, SectionTitle } from '../../ui/kit';
import { digits, fmtDate } from '../../lib/format';
import { useDoc } from './lib';
import MedCourseList from '../../ui/MedCourseList';
import { courseRows } from '../../lib/medCourse';

function homeReadings(s, patientId) {
    const mine = (s.pat_vitals || []).filter((v) => v.patientId === patientId).sort((a, b) => a.at.localeCompare(b.at));
    const pick = (type) => {
        const xs = mine.filter((v) => v.type === type);
        if (!xs.length) return null;
        const last = xs[xs.length - 1];
        const first = xs[0];
        const val = (v) => (type === 'bp' ? v.sys : v.value);
        const diff = val(last) - val(first);
        return { last, n: xs.length, trend: xs.length < 2 ? '' : diff < 0 ? s.L('↓ কমছে', '↓ falling') : diff > 0 ? s.L('↑ বাড়ছে', '↑ rising') : s.L('→ একই', '→ same'), since: first.at };
    };
    return { bp: pick('bp'), sugar: pick('sugar') };
}

export default function AdherenceCard({ patientId }) {
    const s = useDoc();
    const h = homeReadings(s, patientId);
    const courses = courseRows(s, { patientId });
    if (!h.bp && !h.sugar && !courses.length) return null;
    return (
        <Card className="p-4">
            <SectionTitle>{s.L('বাসায় কেমন চলছে', 'How it is going at home')}</SectionTitle>
            {/* ওষুধের হিসাব — prescribed · bought (where) · days left · ticks; bought ≠ taken (never mixed) */}
            {courses.length > 0 && (
                <div className="mb-3 rounded-xl bg-slate-50 px-3">
                    <MedCourseList rows={courses} who={(r) => (r.doctorId !== s.me.id ? s.L('· অন্য ডাক্তারের', '· other doctor') : '')} />
                    <p className="pb-2 text-[11px] text-muted">{s.L('খাওয়া = রোগী / পরিবারের টিক (রিমাইন্ডার অ্যাপ) — ফোন না থাকলে ফাঁকা থাকে, "জানা নেই" মানে টিক দেননি।', 'Taken = ticks by the patient / family (reminder app) — blank if they have no phone; "Not known" means not ticked.')}</p>
                </div>
            )}
            {(h.bp || h.sugar) && (
                <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    <div className="flex items-center gap-2 font-medium">
                        <HeartPulse className="h-4 w-4 text-rose-600" /> {s.L('বাসার মাপ', 'Home readings')}
                    </div>
                    {h.bp && (
                        <div className="mt-1">
                            BP <b>{digits(`${h.bp.last.sys}/${h.bp.last.dia}`)}</b> <span className="text-xs text-muted">({fmtDate(h.bp.last.at)})</span> <span className="text-xs">{h.bp.trend}</span>
                        </div>
                    )}
                    {h.sugar && (
                        <div className="mt-1">
                            {s.L('সুগার', 'Sugar')} <b>{digits(h.sugar.last.value)}</b> mmol/L{h.sugar.last.fasting ? s.L(' (খালি পেটে)', ' (fasting)') : ''} <span className="text-xs text-muted">({fmtDate(h.sugar.last.at)})</span> <span className="text-xs">{h.sugar.trend}</span>
                        </div>
                    )}
                    <p className="mt-1 text-[11px] text-muted">
                        {s.L(`${digits((h.bp?.n || 0) + (h.sugar?.n || 0))}টা মাপ, ${fmtDate(h.bp?.since || h.sugar?.since)} থেকে — রোগী নিজে লিখেছেন`, `${digits((h.bp?.n || 0) + (h.sugar?.n || 0))} readings since ${fmtDate(h.bp?.since || h.sugar?.since)} — written by the patient`)}
                    </p>
                </div>
            )}
        </Card>
    );
}
