// রোগী সেবা → রোগীর ইতিহাস. Find a patient by phone / QR (NK ID) / Rx code and see everything this pharmacy has
// for them: allergy, conditions, medicines running now, past care cases, prescriptions, BP/sugar, purchases.
// Name-only search is not offered (same names → wrong person). Recent patients are listed for one-tap open.

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QrCode, Stethoscope, HeartPulse, Sparkles } from 'lucide-react';
import { openAi } from '../../ui/ai/openAi';
import { useStore } from '../../mock/store';
import { Button, Card, Input, PageHeader } from '../../ui/kit';
import { fmtDate, cx } from '../../lib/format';
import PatientHistory, { patientTimeline } from './care/PatientHistory';
import { detect } from './pos/PatientLookup';
import { Chip } from './pos/RxPickBlock';

export default function PatientRecords() {
    const st = useStore();
    const { patients, L } = st;
    const navigate = useNavigate();
    const [q, setQ] = useState('');
    const [found, setFound] = useState(null);
    const [pid, setPid] = useState(null);

    // Patients this shop has seen, most recent first (from their own timeline).
    const recent = useMemo(
        () =>
            patients
                .map((p) => ({ p, last: patientTimeline(st, p.id)[0]?.at }))
                .filter((x) => x.last)
                .sort((a, b) => String(b.last).localeCompare(String(a.last)))
                .slice(0, 8),
        [patients, st.careCases, st.vitals, st.sales, st.prescriptions], // eslint-disable-line react-hooks/exhaustive-deps
    );

    const find = (text = q) => {
        const r = detect(text, st);
        setFound(r);
        setPid(r.ids[0] || null);
    };
    const family = (found?.ids || []).map((id) => patients.find((p) => p.id === id)).filter(Boolean);

    return (
        <div className="mx-auto max-w-3xl">
            <PageHeader title={L('রোগীর ইতিহাস', 'Patient history')} en="Patient history" subtitle={L('আগে কী নিয়ে এসেছিলেন, কী ওষুধ চলছে, BP/সুগার — এক জায়গায়', 'Past visits, running medicines, readings — in one place')} />
            <form
                className="mb-4 flex gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    find();
                }}
            >
                <div className="relative flex-1">
                    <QrCode className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ফোন · QR / NK আইডি · প্রেসক্রিপশন কোড" className="h-12 pl-10 text-lg" aria-label="রোগী খুঁজুন" />
                </div>
                <Button type="submit" className="h-12" disabled={!q.trim()}>
                    খুঁজুন
                </Button>
            </form>

            {found && !found.ids.length && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">এই নম্বর/কোডে কোনো রোগী পাওয়া যায়নি।</p>}

            {pid ? (
                <div className="space-y-3">
                    {family.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                            {family.map((p) => (
                                <Chip key={p.id} on={p.id === pid} onClick={() => setPid(p.id)}>
                                    {p.name}
                                    {p.relation ? ` (${p.relation})` : ''}
                                </Chip>
                            ))}
                        </div>
                    )}
                    <Card className="flex flex-wrap items-center gap-2 p-3 text-sm">
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold">{patients.find((p) => p.id === pid)?.name}</div>
                            <div className="text-xs text-muted">{patients.find((p) => p.id === pid)?.phone}</div>
                        </div>
                        {/* the ONE AI (ui/ai) opened on this patient: earlier talks + history known; continue or new */}
                        <Button size="sm" className="min-h-11" onClick={() => openAi({ topic: 'health', patientId: pid })}>
                            <Sparkles className="h-4 w-4" /> এই রোগী নিয়ে AI
                        </Button>
                        <Button size="sm" variant="outline" className="min-h-11" onClick={() => navigate(`/pharmacy/care-desk?new=1&patient=${pid}`)}>
                            <Stethoscope className="h-4 w-4" /> নতুন সমস্যা
                        </Button>
                        <Button size="sm" variant="outline" className="min-h-11" onClick={() => navigate(`/pharmacy/vitals`)}>
                            <HeartPulse className="h-4 w-4" /> মাপুন
                        </Button>
                    </Card>
                    <PatientHistory patientId={pid} />
                    <button type="button" onClick={() => (setPid(null), setFound(null), setQ(''))} className="min-h-11 text-sm text-muted">
                        ← অন্য রোগী
                    </button>
                </div>
            ) : (
                <Card className="p-4">
                    <div className="mb-2 text-sm font-semibold">সম্প্রতি এসেছেন</div>
                    {!recent.length && <p className="text-sm text-muted">এখনো কোনো রোগীর রেকর্ড নেই।</p>}
                    <ul className="divide-y divide-line">
                        {recent.map(({ p, last }) => (
                            <li key={p.id}>
                                <button type="button" onClick={() => (setFound({ ids: [p.id] }), setPid(p.id))} className={cx('flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-slate-50')}>
                                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 font-semibold text-brand-800">{p.name[0]}</div>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">{p.name}</div>
                                        <div className="text-xs text-muted">
                                            {p.phone} {p.allergies?.length ? <span className="text-rose-600">· অ্যালার্জি</span> : ''}
                                        </div>
                                    </div>
                                    <span className="text-xs text-muted">{fmtDate(last)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
        </div>
    );
}
