// Scan Prescription (AI add-on) — paper Rx photo → AI reads lines → pharmacist confirms each → draft cart to POS.
// AI never sells: nothing reaches POS until a human confirms every line.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Upload, Sparkles, CheckCircle2, XCircle, ShoppingCart, History, ScanLine, AlertTriangle, RotateCcw } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, SectionTitle, StickyBar, Modal, DetailDrawer } from '../../ui/kit';
import { FreeLine, FreeUsedUp, canRun, useAllowance } from '../../ui/FreeAllowance';
import { meter } from '../../lib/usage';
import { unitBase, unitName, fmtQty, fmtDate, fmtTime, digits, isToday, cx } from '../../lib/format';

// What the "AI" reads from the demo photo.
const DEMO_READ = [
    { raw: 'Tab. Napa 500mg  1+1+1  x 5 days  (p.c.)', medicineId: 1, confidence: 97, qty: 15, unit: 'Tablet' },
    { raw: 'Cap. Seclo 20mg  1+0+1  x 14 days  (a.c.)', medicineId: 3, confidence: 93, qty: 28, unit: 'Capsule' },
    { raw: 'Tab. Mon?s 10  0+0+1  x 30 days', medicineId: 7, confidence: 78, qty: 30, unit: 'Tablet' },
    { raw: 'Tab. Az____ 500  1+0+0  x 3 days', medicineId: 8, confidence: 61, qty: 3, unit: 'Tablet' },
    { raw: '(অস্পষ্ট লেখা) ......  1 tsf  x 7', medicineId: null, confidence: 32, qty: 1, unit: 'Bottle' },
];
const STEPS = ['ছবি নেওয়া', 'লেখা পড়া হচ্ছে', 'ওষুধের লিস্টে মেলানো', 'স্টক ও তাক দেখা'];
const srcLabel = (s) => (s === 'camera' ? 'ক্যামেরা' : 'আপলোড');
const whenText = (at) => (isToday(at) ? fmtTime(at) : fmtDate(at));

const tone = (c) => (c >= 90 ? 'green' : c >= 60 ? 'amber' : 'red');
const toneLabel = (c) => (c >= 90 ? 'নিশ্চিত' : c >= 60 ? 'যাচাই করুন' : 'নিজে দিন');

export default function RxScan() {
    const { medicines, stockOf, medicineById, sendToPos, pc_scans, pcSaveScan, notify, L } = useStore();
    const navigate = useNavigate();
    const [phase, setPhase] = useState('idle'); // idle | camera | processing | review
    const [step, setStep] = useState(0);
    const [lines, setLines] = useState([]);
    const [patient, setPatient] = useState('');
    const [source, setSource] = useState('camera');
    const [view, setView] = useState(null);

    useEffect(() => {
        if (phase !== 'processing') return;
        setStep(0);
        const ids = STEPS.map((_, i) => setTimeout(() => setStep(i + 1), 650 * (i + 1)));
        const done = setTimeout(() => {
            setLines(DEMO_READ.map((l) => ({ ...l, state: 'pending' })));
            meter('ph:shifa', 'ai:rx_scan'); // one AI read (lib/usage.js)
            setPhase('review');
        }, 650 * (STEPS.length + 1));
        return () => [...ids, done].forEach(clearTimeout);
    }, [phase]);

    const allow = useAllowance('ph:shifa', 'ai:rx_scan'); // no AI Scan add-on: a few free reads a day
    const start = (src) => {
        if (!canRun(allow)) return;
        setSource(src);
        setPhase(src === 'camera' ? 'camera' : 'processing');
    };
    const patch = (i, p) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
    const pending = lines.filter((l) => l.state === 'pending').length;
    const confirmed = lines.filter((l) => l.state === 'confirmed');

    const sendDraft = () => {
        const id = pcSaveScan({ patient: patient || 'Walk-in', source, status: 'sent', lines });
        sendToPos(
            confirmed.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty })),
            { note: 'AI স্ক্যানের খসড়া', scanId: id, customerName: patient || undefined },
        );
        notify('খসড়া কার্ট বিক্রির পাতায় গেছে — ফার্মাসিস্ট বিক্রি শেষ করবেন');
        navigate('/pharmacy/pos');
    };

    const discard = () => {
        pcSaveScan({ patient: patient || 'Walk-in', source, status: 'discarded', lines });
        setPhase('idle');
        setLines([]);
        notify('স্ক্যান বাতিল — আগের স্ক্যানের লিস্টে রাখা হয়েছে', 'info');
    };

    return (
        <div>
            <PageHeader
                title="প্রেসক্রিপশন স্ক্যান"
                en="Scan Prescription"
                subtitle={L('কাগজের প্রেসক্রিপশন থেকে AI খসড়া বানায় — প্রতিটি লাইন ফার্মাসিস্ট নিশ্চিত করবেন', 'AI draft from a paper Rx — pharmacist confirms every line')}
                actions={<Badge tone="violet"><Sparkles className="h-3 w-3" /> AI সুবিধা</Badge>}
            />

            {phase === 'idle' && <FreeUsedUp a={allow} what="প্রেসক্রিপশন স্ক্যান" paid="AI Scan অ্যাড-অন" to="/pharmacy/settings?sec=subscription" className="mb-4" />}
            {phase === 'idle' && canRun(allow) && (
                <Card className="mb-4 p-5 text-center">
                    <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                        <ScanLine className="h-8 w-8" />
                    </div>
                    <div className="mt-3 font-semibold">প্রেসক্রিপশনের ছবি তুলুন</div>
                    <p className="mx-auto mt-1 max-w-sm text-sm text-muted">পরিষ্কার আলোতে পুরো কাগজ ফ্রেমে রাখুন। AI শুধু সাহায্য করে — বিক্রি করে না।</p>
                    <FreeLine a={allow} className="mt-1" />
                    <div className="mx-auto mt-4 grid max-w-sm gap-2 sm:grid-cols-2">
                        <Button size="lg" onClick={() => start('camera')}>
                            <Camera className="h-5 w-5" /> ক্যামেরা
                        </Button>
                        <Button size="lg" variant="outline" onClick={() => start('upload')}>
                            <Upload className="h-5 w-5" /> ছবি আপলোড
                        </Button>
                    </div>
                </Card>
            )}

            {phase === 'processing' && (
                <Card className="mb-4 p-5">
                    <div className="flex items-center gap-3">
                        <Sparkles className="h-6 w-6 animate-pulse text-violet-600" />
                        <div className="font-semibold">AI প্রেসক্রিপশন পড়ছে…</div>
                    </div>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-violet-500 transition-all duration-500" style={{ width: `${(step / STEPS.length) * 100}%` }} />
                    </div>
                    <ul className="mt-4 space-y-2 text-sm">
                        {STEPS.map((s, i) => (
                            <li key={s} className={cx('flex items-center gap-2', i < step ? 'text-ink' : 'text-slate-400')}>
                                {i < step ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <span className="h-4 w-4 rounded-full border-2 border-slate-200" />}
                                {s}
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            {phase === 'review' && (
                <div className="mb-6 space-y-3">
                    <Card className="flex flex-wrap items-center gap-3 p-3.5">
                        <div className="grid h-16 w-12 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-400 ring-1 ring-line">
                            <ScanLine className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1 text-sm">
                            <div className="font-medium">ডাক্তারের হাতের লেখা · {digits(lines.length)}টি লাইন পাওয়া গেছে</div>
                            <div className="text-xs text-muted">সবুজ = ৯০% বা বেশি নিশ্চিত · হলুদ = যাচাই করুন · লাল = নিজে লিখুন</div>
                        </div>
                        <Field label="রোগীর নাম (ঐচ্ছিক)" className="w-full sm:w-56">
                            <Input value={patient} onChange={(e) => setPatient(e.target.value)} placeholder="সরাসরি আসা রোগী" />
                        </Field>
                    </Card>

                    {lines.map((l, i) => {
                        const med = l.medicineId ? medicineById(l.medicineId) : null;
                        const have = med ? stockOf(med.id) : 0;
                        const need = med ? l.qty * unitBase(med, l.unit) : 0;
                        return (
                            <Card
                                key={i}
                                className={cx(
                                    'p-3.5',
                                    l.state === 'confirmed' && 'border-emerald-300 bg-emerald-50/40',
                                    l.state === 'rejected' && 'opacity-60',
                                )}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 font-mono text-xs text-slate-600">{l.raw}</div>
                                    <Badge tone={tone(l.confidence)}>
                                        {digits(l.confidence)}% · {toneLabel(l.confidence)}
                                    </Badge>
                                </div>
                                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_120px_110px]">
                                    <Select
                                        aria-label="ওষুধ"
                                        value={l.medicineId ?? ''}
                                        disabled={l.state !== 'pending'}
                                        onChange={(e) => {
                                            const m = medicineById(Number(e.target.value));
                                            patch(i, { medicineId: m?.id ?? null, unit: m ? m.pack[m.pack.length - 1].unit : l.unit });
                                        }}
                                    >
                                        <option value="">— ওষুধ বেছে নিন —</option>
                                        {medicines.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.brand} ({m.generic})
                                            </option>
                                        ))}
                                    </Select>
                                    <Input inputMode="numeric" aria-label="পরিমাণ" disabled={l.state !== 'pending'} value={l.qty} onChange={(e) => patch(i, { qty: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) })} />
                                    <Select aria-label="একক" value={l.unit} disabled={l.state !== 'pending' || !med} onChange={(e) => patch(i, { unit: e.target.value })}>
                                        {(med?.pack || [{ unit: l.unit }]).map((p) => (
                                            <option key={p.unit} value={p.unit}>
                                                {unitName(p.unit)}
                                            </option>
                                        ))}
                                    </Select>
                                </div>
                                {med && (
                                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                        <span className="text-muted">{med.generic} {med.strength} · {med.company}</span>
                                        <span className={have >= need ? 'text-emerald-700' : 'text-rose-700'}>স্টক: {fmtQty(have, med.pack)}</span>
                                        <span>তাক: <b>{med.rack}</b></span>
                                        {med.rx && <Badge tone="amber">প্রেসক্রিপশন লাগে</Badge>}
                                    </div>
                                )}
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {l.state === 'pending' ? (
                                        <>
                                            <Button variant="outline" disabled={!med || !l.qty || have < need} onClick={() => patch(i, { state: 'confirmed' })}>
                                                <CheckCircle2 className="h-4 w-4" /> নিশ্চিত
                                            </Button>
                                            <Button variant="ghost" onClick={() => patch(i, { state: 'rejected' })}>
                                                <XCircle className="h-4 w-4" /> বাদ
                                            </Button>
                                            {med && have < need && <span className="self-center text-xs text-rose-700">স্টকে কম — বাদ দিন বা পরিমাণ কমান</span>}
                                        </>
                                    ) : (
                                        <Button variant="outline" onClick={() => patch(i, { state: 'pending' })}>
                                            <RotateCcw className="h-4 w-4" /> {l.state === 'confirmed' ? 'নিশ্চিত হয়েছে — বদলান' : 'বাদ দেওয়া — ফেরান'}
                                        </Button>
                                    )}
                                </div>
                            </Card>
                        );
                    })}

                    {pending > 0 && (
                        <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                            <AlertTriangle className="h-4 w-4" /> আরও {digits(pending)}টি লাইন যাচাই বাকি
                        </div>
                    )}
                    <StickyBar>
                        <Button variant="outline" size="lg" onClick={discard}>
                            বাতিল
                        </Button>
                        <Button size="lg" className="flex-1" disabled={pending > 0 || !confirmed.length} onClick={sendDraft}>
                            <ShoppingCart className="h-5 w-5" /> বিক্রিতে পাঠান ({digits(confirmed.length)})
                        </Button>
                    </StickyBar>
                </div>
            )}

            <SectionTitle>
                <span className="inline-flex items-center gap-1.5"><History className="h-4 w-4" /> আগের স্ক্যান</span>
            </SectionTitle>
            {!pc_scans.length && <EmptyState compact icon={History} title="এখনো কোনো স্ক্যান নেই" text="প্রেসক্রিপশনের ছবি তুললে এখানে তার হিসাব থাকবে।" />}
            <div className="grid gap-2 md:grid-cols-2">
                {pc_scans.map((s) => (
                    <button key={s.id} className="text-left" onClick={() => setView(s)}>
                        <Card className="flex items-center gap-3 p-3.5 hover:border-brand-500">
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700">
                                <ScanLine className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">{s.patient === 'Walk-in' ? 'সরাসরি আসা রোগী' : s.patient} · {digits(s.lines.length)} লাইন</div>
                                <div className="text-xs text-muted">{s.id} · {whenText(s.at)} · {srcLabel(s.source)}</div>
                            </div>
                            <Badge tone={s.status === 'sent' ? 'green' : 'slate'}>{s.status === 'sent' ? 'বিক্রিতে গেছে' : 'বাতিল'}</Badge>
                        </Card>
                    </button>
                ))}
            </div>

            {/* Modal: camera capture step of the scan flow (must finish or cancel). */}
            <Modal open={phase === 'camera'} onClose={() => setPhase('idle')} title="ক্যামেরা" mobile="sheet">
                <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-2xl bg-slate-900">
                    <div className="absolute inset-6 rounded-lg border-2 border-dashed border-white/60" />
                    <div className="absolute inset-x-10 top-16 space-y-3">
                        {[80, 65, 90, 55, 70].map((w, i) => (
                            <div key={i} className="h-2 rounded bg-white/20" style={{ width: `${w}%` }} />
                        ))}
                    </div>
                    <div className="absolute inset-x-0 bottom-3 text-center text-xs text-white/80">কাগজটি ফ্রেমের ভেতরে রাখুন</div>
                </div>
                <Button size="lg" className="mt-4 w-full" onClick={() => setPhase('processing')}>
                    <Camera className="h-5 w-5" /> ছবি তুলুন
                </Button>
            </Modal>

            {/* DetailDrawer: a past scan (Rx detail), read-only. */}
            <DetailDrawer
                open={!!view}
                onClose={() => setView(null)}
                title={view ? `${view.id} — ${view.patient}` : ''}
                subtitle={view ? `${whenText(view.at)} · ${srcLabel(view.source)}` : ''}
                badges={view ? [{ tone: view.status === 'sent' ? 'green' : 'slate', label: view.status === 'sent' ? 'বিক্রিতে গেছে' : 'বাতিল' }] : undefined}
            >
                {view && (
                    <div className="space-y-2">
                        {view.lines.map((l, i) => {
                            const med = l.medicineId ? medicineById(l.medicineId) : null;
                            return (
                                <div key={i} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                                    <div className="min-w-0">
                                        <div className="font-medium">{med?.brand ?? 'অমিল'} · {fmtQty(l.qty, l.unit)}</div>
                                        <div className="truncate font-mono text-xs text-muted">{l.raw}</div>
                                    </div>
                                    <Badge tone={l.state === 'confirmed' ? 'green' : l.state === 'rejected' ? 'slate' : 'amber'}>{l.state === 'confirmed' ? 'নিশ্চিত' : l.state === 'rejected' ? 'বাদ' : 'বাকি'}</Badge>
                                </div>
                            );
                        })}
                        <p className="text-xs text-muted">আসল অ্যাপে মূল ছবিও এখানে রাখা থাকে, পরে মিলিয়ে দেখার জন্য।</p>
                    </div>
                )}
            </DetailDrawer>
        </div>
    );
}
