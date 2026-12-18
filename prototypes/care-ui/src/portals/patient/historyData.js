// "আমার স্বাস্থ্যের ইতিহাস" — one patient's history, built ONLY from records that already exist (no new store; owner rule
// "one record per concept"). Grouped by illness (an episode), newest first — the doctor's three questions: what was it,
// what was given, did it work. Decided 2026-11-23 after the owner's ChatGPT "My Health Journey" talk (docs/patient/history.md).
//
// Sources → episode:
//   care case (AI check / pharmacy / doctor)  → one episode; its Rx, AI talk and follow-up answer join it
//   Rx without a case                         → its own episode ("ডাক্তার দেখানো")
//   paper Rx the patient photographed         → episode, marked "রোগীর দেওয়া"
//   report                                    → joins the episode it falls in (0–30 days after its start), else its own
//   patient's own AI talk without a case      → small episode "AI-কে জিজ্ঞেস"
// Outcome ("ফল") comes from what people already answered: follow-up / check-in reply, case closed, "ভালো হয়েছে" in AI.
// Real build: GET /patients/{id}/history — the same grouping server-side (a query over these tables; add an index table
// only if it gets slow).

import { complaintLabel } from '../../lib/careEngine';
import { courseRows } from '../../lib/medCourse';
import { OUTCOME } from '../../lib/outcome';
import { lx } from '../../lib/format';

const DAY = 864e5;
/** numbers the AI read from a photo count only after the patient checked them ("ঠিক আছে") */
const trusted = (r) => !(r.aiRead && !r.checked);
const t = (iso) => new Date(iso || 0).getTime();

// same everyday words the AI uses for long-term illness (lib/ai/engine.js contextFor)
const CHRONIC_BN = { 'Type 2 Diabetes': 'ডায়াবেটিস', Hypertension: 'উচ্চ রক্তচাপ', Asthma: 'হাঁপানি' };
const OUT_BN = () => ({ good: lx('ভালো হয়েছে', 'Got better'), same: lx('একই ছিল', 'Stayed the same'), worse: lx('খারাপ হয়েছিল', 'Got worse'), danger: lx('বিপদচিহ্ন এসেছিল', 'Danger signs came') });
const ANSWER_OUT = { ভালো: 'good', একই: 'same', খারাপ: 'worse' };

/** Plain outcome word + tone for a card. */
const outcome = (key, text) => (key ? { key, text: text || OUT_BN()[key] || key, tone: key === 'good' ? 'green' : key === 'same' ? 'amber' : 'red' } : null);

export function healthHistory(st, patientId) {
    const p = (st.patients || []).find((x) => x.id === patientId) || {};
    const docName = (id) => (st.doctors || []).find((d) => d.id === id)?.name || null;
    const medName = (id) => [...(st.medicines || []), ...(st.adm_globalMedicines || [])].find((m) => m.id === id)?.brand || null;
    const cases = (st.careCases || []).filter((c) => c.patientId === patientId && c.status !== 'draft');
    const rxs = (st.prescriptions || []).filter((r) => r.patientId === patientId && ['issued', 'dispensed'].includes(r.status) && r.issuedAt);
    const courses = courseRows(st, { patientId, all: true });
    const eps = [];

    // medicines of one Rx with days and what the patient marked (bought ≠ taken — taken only from ticks)
    const medsOf = (rx) =>
        (rx.items || []).map((it, idx) => {
            const c = courses.find((r) => r.rx.id === rx.id && r.idx === idx);
            const tk = c?.taken;
            return {
                name: it.name || c?.name || medName(it.medicineId) || lx('ওষুধ', 'Medicine'), days: it.days, stopped: !!it.stoppedAt,
                taken: tk && tk.taken + tk.skipped + tk.missed > 0 ? `${lx('খেয়েছেন', 'Taken')} ${tk.taken}/${tk.expected || tk.taken + tk.skipped + tk.missed}` : null,
            };
        });
    const rxOutcome = (rx) => {
        // the doctor's own word on how it ended beats any guess from check-ins
        const d = OUTCOME[rx.outcome?.kind];
        if (d) return { key: rx.outcome.kind, text: d.patient, short: rx.outcome.kind === 'cured' ? lx('শেষ', 'Done') : lx('রেফার', 'Referred'), tone: d.tone };
        const ck = (st.pat_checkins || []).filter((c) => c.rxId === rx.id).sort((a, b) => t(b.at) - t(a.at))[0];
        if (ck) return outcome(ANSWER_OUT[ck.answer] || 'same', `${ck.answer === 'ভালো' ? lx('ভালো হয়েছে', 'Got better') : ck.answer === 'একই' ? lx('একই ছিল', 'Stayed the same') : lx('খারাপ হয়েছিল', 'Got worse')} ${lx('(রোগীর উত্তর)', '(patient’s answer)')}`);
        const fu = (st.followups || []).filter((f) => f.rxId === rx.id && f.status === 'answered').sort((a, b) => t(b.answeredAt) - t(a.answeredAt))[0];
        if (fu) return outcome(fu.priority === 'green' ? 'good' : fu.priority === 'yellow' ? 'same' : 'worse', `${fu.answer || (fu.priority === 'green' ? lx('ভালো', 'Good') : lx('সমস্যা', 'Problem'))} ${lx('(ফলো-আপের উত্তর)', '(follow-up answer)')}`);
        return null;
    };

    // 1. care cases — the illness as people lived it
    for (const c of cases) {
        const rx = rxs.find((r) => r.id === c.rxId || r.caseId === c.id);
        const doctor = docName(c.doctorId || rx?.doctorId);
        const out = rx?.outcome ? rxOutcome(rx) : c.followUp?.reply ? outcome(c.followUp.reply) : c.status === 'closed' ? outcome('good', c.outcome === 'referred' ? lx('হাসপাতালে পাঠানো হয়েছিল', 'Was sent to hospital') : lx('শেষ', 'Done')) : rx ? rxOutcome(rx) : null;
        eps.push({
            id: c.id, kind: 'case', at: c.openedAt, title: c.complaint || complaintLabel(c.complaints || []), doctor, doctorId: c.doctorId || rx?.doctorId,
            where: c.openedBy === 'patient-ai' ? lx('নিজের AI চেক', 'Own AI check') : /^p\d|^d\d/.test(c.openedBy || '') ? lx('ডাক্তার', 'Doctor') : lx('ফার্মেসি', 'Pharmacy'),
            level: c.urgency, rx: rx || null, tests: rx?.tests || [], meds: rx ? medsOf(rx) : [], reports: [], outcome: out,
            open: !['closed', 'referred'].includes(c.status), source: 'doctor',
        });
    }
    // 2. Rx without a case
    for (const rx of rxs) {
        if (eps.some((e) => e.rx?.id === rx.id)) continue;
        eps.push({
            id: rx.id, kind: 'rx', at: rx.issuedAt, title: rx.diagnosis || rx.complaint || lx('ডাক্তার দেখানো', 'Doctor visit'), doctor: docName(rx.doctorId), doctorId: rx.doctorId,
            rx, tests: rx.tests || [], meds: medsOf(rx), reports: [], outcome: rxOutcome(rx), source: 'doctor',
            open: (rx.items || []).some((it, idx) => ['running', 'ending', 'not_bought'].includes(courses.find((r) => r.rx.id === rx.id && r.idx === idx)?.state)),
        });
    }
    // 3. paper Rx the patient photographed and checked
    for (const u of (st.pat_uploads || []).filter((x) => x.patientId === patientId && x.review === 'verified')) {
        eps.push({
            id: u.id, kind: 'paper', at: u.date || u.reviewedAt || u.at, title: u.note || lx('কাগজের প্রেসক্রিপশন', 'Paper prescription'), doctor: u.doctorName || null,
            tests: [], meds: (u.items || []).map((it) => ({ name: it.name, days: it.days })), reports: [], outcome: null, source: 'patient',
        });
    }
    // 4. own AI talks that never became a case (the patient asked, nothing more)
    for (const s of (st.ai_sessions || []).filter((x) => x.patientId === patientId && x.portal === 'patient' && x.topic === 'health' && x.complaints?.length && !x.caseId)) {
        eps.push({
            id: s.id, kind: 'ai', at: s.at, title: s.firstText || complaintLabel(s.complaints), doctor: null, level: s.level,
            tests: [], meds: [], reports: [], outcome: s.status === 'done' ? outcome('good') : null, source: 'ai',
        });
    }
    eps.sort((a, b) => t(b.at) - t(a.at));

    // 5. a report joins the illness whose doctor ORDERED that test (0–30 days before it) — a date alone puts it on the
    //    wrong illness (browser check 2026-11-23); no match → its own card
    const word = (s) => String(s || '').toLowerCase().split(/[\s(,/]+/)[0];
    for (const r of (st.pat_reports || []).filter((x) => x.patientId === patientId)) {
        const rt = t(r.date);
        const host = eps
            .filter((e) => e.kind !== 'ai' && rt >= t(e.at) - DAY && rt - t(e.at) <= 30 * DAY && (e.tests || []).some((x) => word(x) === word(r.name) || String(r.name).toLowerCase().includes(String(x).toLowerCase())))
            .sort((a, b) => t(b.at) - t(a.at))[0];
        if (host) host.reports.push(r);
        else eps.push({ id: r.id, kind: 'report', at: r.date, title: r.name, doctor: null, tests: [], meds: [], reports: [r], outcome: null, source: 'patient' });
    }
    eps.sort((a, b) => t(b.at) - t(a.at));

    // at a glance — what any doctor wants first
    const running = courses.filter((r) => ['running', 'ending'].includes(r.state) && !r.superseded).map((r) => r.item.name || r.med?.brand).filter(Boolean);
    const bad = (st.pat_reports || [])
        .filter((x) => x.patientId === patientId && trusted(x))
        .sort((a, b) => t(b.date) - t(a.date))
        .flatMap((r) => (r.values || []).filter((v) => v.flag && v.flag !== 'ok').map((v) => ({ k: v.k, v: v.v, unit: v.unit, flag: v.flag, date: r.date, report: r.name })));
    const seenK = new Set();
    const abnormal = bad.filter((x) => (seenK.has(x.k) ? false : seenK.add(x.k))).slice(0, 4); // newest value per test
    return {
        glance: { allergies: p.allergies || [], chronic: (p.chronic || []).map((x) => lx(CHRONIC_BN[x] || x, x)), meds: [...new Set(running)], abnormal },
        episodes: eps,
    };
}

/** Same test across reports, oldest → newest — "HbA1c ৭.৮ → ৭.২ → ৬.৮". Only numbers in the same unit are compared. */
export function testTrend(st, patientId, key, unit) {
    return (st.pat_reports || [])
        .filter((r) => r.patientId === patientId && trusted(r))
        .flatMap((r) => (r.values || []).filter((v) => v.k === key && (!unit || v.unit === unit) && typeof v.v === 'number').map((v) => ({ v: v.v, date: r.date, flag: v.flag, lab: r.lab })))
        .sort((a, b) => t(a.date) - t(b.date));
}
