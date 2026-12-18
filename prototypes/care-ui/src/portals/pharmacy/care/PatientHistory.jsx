// "রোগীর ইতিহাস" — one card that answers "এই রোগী আগে কী নিয়ে এসেছিলেন?" at the counter.
// Top: allergy (red), long-term conditions, medicines running now. Below: one timeline, newest first —
// care cases (problem → level → what was done), prescriptions (with "কিছু বাকি"), BP / sugar readings, purchases.
// Privacy: only this pharmacy's own records + prescriptions the patient shared with it. Real build:
// GET /api/v1/pharmacy/patients/{id}/history (consent-checked server-side, access logged).
// Used in: Care Desk (after picking the patient), POS "রোগী" popup (compact), রোগী সেবা → রোগীর ইতিহাস (full).

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Stethoscope, FileText, HeartPulse, ShoppingBag, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge } from '../../../ui/kit';
import { fmtDate, taka, digits, cx } from '../../../lib/format';
import { allOf } from '../../../lib/outlets';
import { LEVEL } from '../../../lib/careEngine';
import { pharmacyCases } from '../../../mock/slices/pharmacyCare';
import { rxLeftItems } from '../../../lib/rxDispense';

const OUR = 'shifa';
const clean = (s) => String(s || '').replace(/\D/g, '');

const STATUS_BN = { ai: 'রোগীর AI চেক', pharmacist: 'ফার্মাসিস্ট দেখছেন', otc_pending: 'ওষুধ দেওয়া বাকি', awaiting_doctor: 'ডাক্তার দেখাতে হবে', payment_pending: 'ডাক্তারের ফি বাকি', doctor: 'ডাক্তারের কাছে', specialist: 'বিশেষজ্ঞের কাছে', rx_ready: 'প্রেসক্রিপশন এসেছে', follow_up: 'ফলো-আপে', referral: 'জরুরি — রেফার', referred: 'রেফার করা হয়েছে', closed: 'বন্ধ', dispensed: 'ওষুধ দেওয়া হয়েছে' };

/** Timeline rows for a patient (newest first). */
export function patientTimeline(st, patientId) {
    const p = (st.patients || []).find((x) => x.id === patientId);
    if (!p) return [];
    const med = (id) => (st.medicines || []).find((m) => m.id === id);
    const doc = (id) => (st.doctors || []).find((d) => d.id === id);
    const rows = [];
    for (const c of pharmacyCases(st).filter((c) => c.patientId === patientId)) {
        const lv = LEVEL[c.urgency];
        rows.push({ at: c.openedAt, kind: 'case', icon: Stethoscope, tone: c.urgency === 'red' ? 'red' : 'violet', title: c.complaint || (c.complaints || []).join(', ') || 'কেয়ার কেস', sub: [lv ? `${lv.emoji} ${lv.bn}` : null, STATUS_BN[c.status] || 'চলমান', c.followup?.reply ? `ফলো-আপ: ${c.followup.reply}` : null].filter(Boolean).join(' · '), to: `/pharmacy/care-desk?case=${c.id}` });
    }
    for (const r of (st.prescriptions || []).filter((r) => r.patientId === patientId && ['issued', 'dispensed'].includes(r.status) && ((r.access || []).some((a) => a.grantee === OUR) || r.dispensedBy || r.lastDispensedBy))) {
        const left = r.status === 'issued' ? rxLeftItems(r, st.medicines || []) : [];
        rows.push({ at: r.issuedAt, kind: 'rx', icon: FileText, tone: 'blue', title: `প্রেসক্রিপশন ${r.code} — ${doc(r.doctorId)?.name || 'ডাক্তার'}`, sub: [r.diagnosis || r.complaint, r.items.map((i) => med(i.medicineId)?.brand).filter(Boolean).join(', '), left.length ? `বাকি ${digits(left.length)}টা ওষুধ` : r.status === 'dispensed' ? 'সব নেওয়া হয়েছে' : null].filter(Boolean).join(' · '), badge: left.length && r.partial ? 'কিছু বাকি' : null });
    }
    for (const v of (st.vitals || []).filter((v) => v.patientId === patientId)) {
        const parts = [v.bp ? `BP ${v.bp.sys}/${v.bp.dia}` : null, v.sugar ? `সুগার ${v.sugar.v}` : null, v.temp ? `জ্বর ${v.temp.v}°F` : null, v.spo2 ? `SpO2 ${v.spo2.v}%` : null, v.weight ? `ওজন ${v.weight.v} kg` : null].filter(Boolean);
        rows.push({ at: v.at, kind: 'vitals', icon: HeartPulse, tone: v.level >= 2 ? 'amber' : 'green', title: 'স্বাস্থ্য মাপা', sub: digits(parts.join(' · ')) });
    }
    const custIds = (st.customers || []).filter((c) => c.phone && clean(c.phone) === clean(p.phone)).map((c) => c.id);
    // One patient, one record: bills from every outlet (allOf), not just the one you are standing in.
    for (const s of allOf(st, 'sales').filter((s) => !s.voided && custIds.includes(s.customerId))) {
        const lines = s.lines?.length ? s.lines : st.sales_seedLines?.[s.id] || [];
        rows.push({ at: s.at, kind: 'sale', icon: ShoppingBag, tone: 'slate', title: `কেনাকাটা ${taka(s.total)}`, sub: [...new Set(lines.map((l) => med(l.medicineId)?.brand).filter(Boolean))].join(', ') || s.id });
    }
    return rows.filter((r) => r.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** Medicines the patient is on now: open prescriptions (course not finished) — by name. */
const currentMeds = (st, patientId) => {
    const out = new Set();
    for (const r of (st.prescriptions || []).filter((r) => r.patientId === patientId && ['issued', 'dispensed'].includes(r.status) && r.issuedAt)) {
        for (const i of r.items) {
            const end = new Date(r.issuedAt).getTime() + (i.days || 0) * 864e5;
            if (end > Date.now()) out.add((st.medicines || []).find((m) => m.id === i.medicineId)?.brand);
        }
    }
    return [...out].filter(Boolean);
};

// collapsible: closed to one line until tapped (POS — selling stays fast; the allergy is already beside the name there)
export default function PatientHistory({ patientId, compact = false, max, collapsible = false }) {
    const st = useStore();
    const [all, setAll] = useState(false);
    const [open, setOpen] = useState(!collapsible);
    const p = (st.patients || []).find((x) => x.id === patientId);
    const rows = useMemo(() => patientTimeline(st, patientId), [st.careCases, st.prescriptions, st.vitals, st.sales, patientId]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!p) return null;
    const limit = max ?? (compact ? 3 : 20);
    const shown = all ? rows : rows.slice(0, limit);
    const now = currentMeds(st, patientId);

    if (!open)
        return (
            <button type="button" onClick={() => setOpen(true)} aria-expanded="false" className="flex min-h-11 w-full items-center gap-1.5 rounded-2xl border border-line px-3 text-left text-xs hover:bg-slate-50">
                <span className="font-semibold">আগের ইতিহাস</span>
                {p.chronic?.length > 0 && <Badge tone="amber">{p.chronic.join(', ')}</Badge>}
                {now.length > 0 && <span className="truncate text-muted">· এখন চলছে {digits(now.length)}টা ওষুধ</span>}
                <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted" />
            </button>
        );

    return (
        <div className={cx('rounded-2xl border border-line', compact ? 'p-3' : 'p-4')}>
            <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold">{compact ? 'আগের ইতিহাস' : 'রোগীর ইতিহাস'}</span>
                {collapsible && (
                    <button type="button" onClick={() => setOpen(false)} aria-expanded="true" aria-label="ইতিহাস বন্ধ করুন" className="order-last ml-auto grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-slate-100">
                        <ChevronUp className="h-4 w-4" />
                    </button>
                )}
                {p.allergies?.length > 0 && (
                    <Badge tone="red">
                        <AlertTriangle className="h-3 w-3" /> অ্যালার্জি: {p.allergies.join(', ')}
                    </Badge>
                )}
                {p.chronic?.length > 0 && <Badge tone="amber">{p.chronic.join(', ')}</Badge>}
                {p.pregnant && <Badge tone="violet">গর্ভবতী</Badge>}
            </div>
            {now.length > 0 && <div className="mb-2 text-xs text-slate-700">এখন চলছে: {now.join(', ')}</div>}
            {!rows.length ? (
                <p className="text-xs text-muted">এই দোকানে আগের কোনো রেকর্ড নেই।</p>
            ) : (
                <ol className="space-y-1.5">
                    {shown.map((r, i) => {
                        const Row = r.to ? Link : 'div';
                        return (
                            <li key={i}>
                                <Row {...(r.to ? { to: r.to } : {})} className={cx('flex items-start gap-2 rounded-lg p-1.5 text-xs', r.to && 'hover:bg-slate-50')}>
                                    <r.icon className={cx('mt-0.5 h-4 w-4 shrink-0', { red: 'text-rose-600', violet: 'text-violet-600', blue: 'text-sky-600', amber: 'text-amber-600', green: 'text-emerald-600', slate: 'text-slate-400' }[r.tone])} />
                                    <span className="w-[4.75rem] shrink-0 tabular-nums text-muted">{fmtDate(r.at, { short: true })}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="font-medium text-slate-800">{r.title}</span>
                                        {r.badge && <Badge tone="amber" className="ml-1">{r.badge}</Badge>}
                                        {r.sub && <span className={cx('block text-muted', compact && 'truncate')}>{r.sub}</span>}
                                    </span>
                                </Row>
                            </li>
                        );
                    })}
                </ol>
            )}
            {rows.length > limit && (
                <button type="button" onClick={() => setAll(!all)} className="mt-1 flex min-h-9 items-center gap-1 rounded-lg px-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50">
                    {all ? 'কম দেখান' : digits(`আরও ${rows.length - limit}টা`)} {all ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
            )}
        </div>
    );
}
