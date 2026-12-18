// "ইনভয়েসের ছবি থেকে" — photo of the supplier's invoice → AI reads the lines → staff checks only the coloured ones →
// one tap adds them to মাল কেনা. Green = ready, amber = one tap to confirm, red = pick the medicine or skip.
// AI never saves anything by itself and never invents a medicine (catalog matches only). Reader: ./invoiceScan.js.

import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Sparkles, CheckCircle2, AlertTriangle, Lock, Check, X, FileText, Loader2 } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { accessOf } from '../../../mock/slices/session';
import { ADDONS } from '../../../mock/slices/pharmacyStock';
import { Badge, Button, Drawer, Input } from '../../../ui/kit';
import MedPicker from '../../../ui/MedPicker';
import { taka, fmtNum, fmtQty, fmtDate, unitBase, daysUntil, cx } from '../../../lib/format';
import { scanInvoice, confTone } from './invoiceScan';
import { parseExpiry } from '../Purchase';
import { batchRequiredOf } from '../../../lib/shopSize';
import { FreeLine, FreeUsedUp, canRun, useAllowance } from '../../../ui/FreeAllowance';

const STEPS = ['ছবি নেওয়া হলো', 'লেখা পড়া হচ্ছে', 'ক্যাটালগের সাথে মেলানো', 'আগের দর মিলিয়ে দেখা'];
const TONE = {
    green: { ring: 'border-emerald-200', badge: 'green', text: 'ঠিক আছে' },
    amber: { ring: 'border-amber-300 bg-amber-50/40', badge: 'amber', text: 'মিলিয়ে দেখুন' },
    red: { ring: 'border-rose-300 bg-rose-50/40', badge: 'red', text: 'ওষুধ বাছুন' },
};

function LockedPanel({ onClose }) {
    const st = useStore();
    const { sessionToggleAddon } = st;
    const owner = ['owner', 'co_owner'].includes(accessOf(st).role);
    const price = ADDONS.find((a) => a.key === 'ai_scan')?.price || 300;
    return (
        <div className="space-y-4 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-violet-50 text-violet-700">
                <Lock className="h-8 w-8" />
            </div>
            <div>
                <div className="text-lg font-semibold">AI স্ক্যান — অ্যাড-অন</div>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">সাপ্লায়ারের ইনভয়েসের ছবি তুললেই সব ওষুধ, পরিমাণ, দর, ব্যাচ আর মেয়াদ কেনায় চলে আসে। ৩০ লাইনের ইনভয়েস ২ মিনিটে।</p>
            </div>
            <ul className="mx-auto max-w-sm space-y-1.5 text-left text-sm">
                {['প্রেসক্রিপশন স্ক্যানও এই একই অ্যাড-অনে', 'সন্দেহ হলে হলুদ দেখায় — আপনি এক চাপে মিলিয়ে নেন', 'নিজে কিছু সেভ করে না, আপনি দেখে যোগ করেন'].map((t) => (
                    <li key={t} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t}
                    </li>
                ))}
            </ul>
            <div className="text-2xl font-bold tabular-nums">
                {taka(price)}
                <span className="text-sm font-normal text-muted"> / মাস</span>
            </div>
            {owner ? (
                <Button size="lg" className="w-full" onClick={() => sessionToggleAddon('ai_scan', true)}>
                    <Sparkles className="h-5 w-5" /> Add-on চালু করুন
                </Button>
            ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">মালিককে বলুন সেটিং → প্ল্যান থেকে AI স্ক্যান চালু করতে।</p>
            )}
            <Button variant="ghost" className="w-full" onClick={onClose}>
                এখন না
            </Button>
        </div>
    );
}

/** One read line: shows what was printed, what it matched, and only the fields that need the user. */
function ScanLine({ l, med, medicines, stockOf, onChange, onSkip, master, onAddGlobal }) {
    const [picking, setPicking] = useState(false);
    const needBatch = batchRequiredOf(useStore().stk_settings); // optional batch → not asked when the memo has none
    const tone = l.skip ? null : l.medicineId == null ? 'red' : l.ok ? 'green' : confTone(l.conf);
    const t = tone ? TONE[tone] : null;
    const expOk = !!l.expiry;
    const shortExp = expOk && daysUntil(l.expiry) < 180;

    if (l.skip)
        return (
            <li className="flex items-center gap-2 rounded-xl border border-dashed border-line p-3 text-sm text-muted">
                <span className="min-w-0 flex-1 truncate line-through">{l.raw}</span>
                <span className="tabular-nums">{taka(l.amount)}</span>
                <button type="button" onClick={() => onChange({ skip: false })} className="min-h-11 rounded-lg px-2 font-medium text-brand-700 hover:bg-brand-50">
                    ফেরত আনুন
                </button>
            </li>
        );

    return (
        <li className={cx('space-y-2 rounded-xl border p-3', t.ring)}>
            <div className="flex items-start gap-2">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-xs text-muted">ইনভয়েসে লেখা: “{l.raw}”</div>
                    <div className="font-semibold">{med ? `${med.brand}` : <span className="text-rose-700">আপনার লিস্টে মেলেনি — খুঁজে বাছুন</span>}</div>
                    <div className="text-xs text-muted">
                        {fmtQty(l.qty, l.unit)} × {taka(l.rate)}
                        {l.free > 0 && <span className="text-emerald-700"> · +{fmtNum(l.free)} ফ্রি</span>}
                        {l.batch && ` · ব্যাচ ${l.batch}`}
                        {expOk && ` · মেয়াদ ${fmtDate(l.expiry)}`}
                    </div>
                </div>
                <div className="text-right">
                    <div className="font-semibold tabular-nums">{taka(l.amount)}</div>
                    <Badge tone={t.badge} className="mt-0.5">
                        {t.text}
                    </Badge>
                </div>
            </div>

            {/* amber: candidates as chips, one tap confirms */}
            {tone === 'amber' && l.medicineId != null && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="w-full text-xs text-amber-800">ঠিক ওষুধটায় চাপ দিন:</span>
                    {(l.candidates.length ? l.candidates : [{ medicineId: l.medicineId }]).map((c) => {
                        const m = medicines.find((x) => x.id === c.medicineId);
                        if (!m) return null;
                        const on = c.medicineId === l.medicineId;
                        return (
                            <button key={c.medicineId} type="button" onClick={() => onChange({ medicineId: c.medicineId, ok: true })} className={cx('min-h-11 rounded-full px-3 text-sm ring-1', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                {on && <Check className="mr-1 inline h-3.5 w-3.5" />}
                                {m.brand} {m.strength && <span className="opacity-70">{m.strength}</span>}
                            </button>
                        );
                    })}
                    <button type="button" onClick={() => setPicking(true)} className="min-h-11 rounded-full px-3 text-sm text-brand-700 hover:bg-brand-50">
                        অন্য ওষুধ
                    </button>
                </div>
            )}

            {/* red: pick from the catalog or skip */}
            {tone === 'red' && !picking && (
                <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" className="min-h-11" onClick={() => setPicking(true)}>
                        ওষুধ বাছুন
                    </Button>
                    <Button size="sm" variant="outline" className="min-h-11" onClick={onSkip}>
                        এই লাইন বাদ দিন
                    </Button>
                </div>
            )}
            {picking && (
                <div className="rounded-xl bg-white p-2 ring-1 ring-line">
                    <MedPicker
                        medicines={medicines}
                        stockOf={stockOf}
                        global={master}
                        onGlobal={
                            onAddGlobal
                                ? (g) => {
                                      const m = onAddGlobal(g);
                                      onChange({ medicineId: m.id, ok: true, unit: m.pack.some((p) => p.unit === l.unit) ? l.unit : m.pack[0].unit });
                                      setPicking(false);
                                  }
                                : undefined
                        }
                        onPick={(m) => {
                            onChange({ medicineId: m.id, ok: true, unit: m.pack.some((p) => p.unit === l.unit) ? l.unit : m.pack[0].unit });
                            setPicking(false);
                        }}
                        footer={
                            <button type="button" onClick={() => setPicking(false)} className="mt-1 min-h-11 px-2 text-sm text-muted">
                                বাতিল
                            </button>
                        }
                    />
                </div>
            )}

            {/* only the fields the AI could not read */}
            {med && ((needBatch && !l.batchRead) || !l.expRead) && (
                <div className="grid grid-cols-2 gap-2">
                    {needBatch && !l.batchRead && (
                        <label className="text-xs">
                            <span className="mb-1 block font-medium text-amber-800">ব্যাচ পড়া যায়নি</span>
                            <Input value={l.batch} placeholder="ব্যাচ নম্বর" onChange={(e) => onChange({ batch: e.target.value.toUpperCase() })} />
                        </label>
                    )}
                    {!l.expRead && (
                        <label className="text-xs">
                            <span className="mb-1 block font-medium text-amber-800">মেয়াদ (MM/YY)</span>
                            <Input inputMode="numeric" value={l.expText || ''} placeholder="MM/YY" className="text-center" onChange={(e) => onChange({ expText: e.target.value, expiry: parseExpiry(e.target.value) })} />
                        </label>
                    )}
                </div>
            )}
            {shortExp && <p className="flex items-center gap-1 text-xs text-amber-800"><AlertTriangle className="h-3.5 w-3.5" /> মেয়াদ ৬ মাসের কম — কেনায় যোগের পর লাইনে চাপ দিয়ে কারণ দিন।</p>}
        </li>
    );
}

export default function InvoiceScanSheet({ open, onClose, supplier, medicines, stockOf, lastRateOf, onAdd, master, onAddGlobal }) {
    const st = useStore();
    const allow = useAllowance('ph:shifa', 'ai:invoice_scan'); // null = add-on; else a few free a week
    const enabled = canRun(allow);
    const stkSettingsMonths = st.stk_settings?.inventory?.shortExpiryMonths; // same short-expiry rule as typed lines
    const [stage, setStage] = useState('pick'); // pick → reading → review
    const [step, setStep] = useState(0);
    const [photo, setPhoto] = useState(null);
    const [read, setRead] = useState(null);
    const [lines, setLines] = useState([]);
    const camRef = useRef(null);
    const galRef = useRef(null);

    useEffect(() => {
        if (!open) {
            setStage('pick');
            setRead(null);
            setLines([]);
            setStep(0);
            setPhoto((p) => (p && URL.revokeObjectURL(p), null));
        }
    }, [open]);

    const start = async (file) => {
        if (file) setPhoto(URL.createObjectURL(file));
        setStage('reading');
        setStep(0);
        const tick = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 400);
        const r = await scanInvoice({ file, supplier, medicines, lastRateOf });
        clearInterval(tick);
        setRead(r);
        // batchRead / expRead remember what the AI read, so the extra inputs stay visible while the user types.
        // Order is fixed once — lines needing the user first (red, amber), ready ones last — so rows never jump while tapping.
        const rank = (l) => (l.medicineId == null ? 0 : l.conf < 95 || (batchRequiredOf(st.stk_settings) && !l.batch) || !l.expiry ? 1 : 2);
        setLines([...r.lines].sort((a, b) => rank(a) - rank(b)).map((l) => ({ ...l, ok: l.conf >= 95, skip: false, batchRead: !!l.batch, expRead: !!l.expiry })));
        setStage('review');
    };

    const set = (id, patch) => setLines((cur) => cur.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    const active = lines.filter((l) => !l.skip);
    // batch only when the shop wants it (same rule as typed lines — lib/shopSize.js); expiry always
    const needBatch = batchRequiredOf(st.stk_settings);
    const pending = active.filter((l) => l.medicineId == null || (!l.ok && l.conf < 95) || (needBatch && !l.batch) || !l.expiry);
    const ourTotal = active.reduce((a, l) => a + l.amount, 0);
    const skipped = lines.filter((l) => l.skip).reduce((a, l) => a + l.amount, 0);
    const greenN = active.filter((l) => l.medicineId != null && (l.ok || l.conf >= 95)).length;

    const add = () => {
        const out = active.map((l) => {
            const m = medicines.find((x) => x.id === l.medicineId);
            const base = unitBase(m, l.unit);
            const d = daysUntil(l.expiry);
            return {
                key: `${read.scanId}-${l.id}`,
                medicineId: m.id,
                name: m.brand,
                unit: l.unit,
                qty: l.qty,
                free: l.free,
                batch: l.batch,
                expiry: l.expiry,
                rate: l.rate,
                total: l.amount,
                baseQty: l.qty * base,
                freeBaseQty: l.free * base,
                costPerBase: (l.qty + l.free) * base ? l.amount / ((l.qty + l.free) * base) : 0,
                shortExpiry: d >= 0 && d < (stkSettingsMonths ?? 6) * 30 ? { days: d, reason: '' } : null, // expired lines are blocked on the purchase page
                fromScan: read.scanId,
            };
        });
        onAdd(out, { invoiceNo: read.invoiceNo, invoiceDate: read.date ? String(read.date).slice(0, 10) : undefined, scanId: read.scanId, supplierName: read.supplierName });
        onClose();
    };

    const footer =
        stage === 'review' ? (
            <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                    <span className="text-muted">ইনভয়েসে মোট {taka(read.invoiceTotal)}</span>
                    {Math.abs(ourTotal + skipped - read.invoiceTotal) < 1 ? (
                        <span className="flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" /> মিলেছে{skipped > 0 && ` (বাদ ${taka(skipped)})`}
                        </span>
                    ) : (
                        <span className="font-medium text-rose-700">মেলেনি — {taka(Math.abs(ourTotal + skipped - read.invoiceTotal))} গরমিল</span>
                    )}
                </div>
                <Button size="lg" className="w-full" disabled={!active.length || pending.length > 0} onClick={add}>
                    {pending.length ? `আগে ${fmtNum(pending.length)}টা লাইন দেখুন` : `${fmtNum(active.length)}টা ওষুধ কেনায় যোগ করুন · ${taka(ourTotal)}`}
                </Button>
            </div>
        ) : null;

    return (
        <Drawer open={open} onClose={onClose} title="ইনভয়েসের ছবি থেকে" subtitle={enabled ? 'AI পড়বে, আপনি শুধু রঙিন লাইনগুলো দেখবেন' : undefined} wide footer={footer}>
            {/* the limit only stops a NEW scan — a result already read stays on screen */}
            {!enabled && stage === 'pick' ? (
                <div className="space-y-4">
                    <FreeUsedUp a={allow} what="বিল পড়া" paid="AI Scan অ্যাড-অন" />
                    <LockedPanel onClose={onClose} />
                </div>
            ) : stage === 'pick' ? (
                <div className="space-y-3">
                    <FreeLine a={allow} />
                    <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && start(e.target.files[0])} />
                    <input ref={galRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && start(e.target.files[0])} />
                    <button type="button" onClick={() => camRef.current?.click()} className="flex min-h-20 w-full items-center gap-4 rounded-2xl bg-brand-600 px-5 text-left text-white">
                        <Camera className="h-8 w-8 shrink-0" />
                        <div>
                            <div className="text-lg font-semibold">ইনভয়েসের ছবি তুলুন</div>
                            <div className="text-sm opacity-80">পুরো কাগজ ফ্রেমে রাখুন, আলোয় সোজা করে</div>
                        </div>
                    </button>
                    <button type="button" onClick={() => galRef.current?.click()} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-white px-5 text-left">
                        <ImageIcon className="h-6 w-6 shrink-0 text-slate-500" />
                        <div className="font-medium">গ্যালারি / WhatsApp-এ আসা ছবি বা PDF</div>
                    </button>
                    <button type="button" onClick={() => start(null)} className="min-h-11 w-full rounded-xl text-sm font-medium text-brand-700 hover:bg-brand-50">
                        নমুনা ইনভয়েস দিয়ে দেখুন (ডেমো)
                    </button>
                    <p className="text-xs text-muted">সাপ্লায়ার: {supplier?.name || 'মেমোর মাথা থেকে পড়া হবে'} · AI নিজে কিছু সেভ করে না — আপনি দেখে যোগ করবেন।</p>
                </div>
            ) : stage === 'reading' ? (
                <div className="space-y-4 py-6">
                    {photo && <img src={photo} alt="ইনভয়েসের ছবি" className="mx-auto max-h-48 rounded-xl object-contain ring-1 ring-line" />}
                    <ul className="mx-auto max-w-xs space-y-2 text-sm">
                        {STEPS.map((s, i) => (
                            <li key={s} className={cx('flex items-center gap-2', i > step && 'text-slate-300')}>
                                {i < step ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : i === step ? <Loader2 className="h-4 w-4 animate-spin text-brand-600" /> : <span className="h-4 w-4" />}
                                {s}
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                        {photo ? <img src={photo} alt="" className="h-12 w-12 rounded-lg object-cover ring-1 ring-line" /> : <FileText className="h-6 w-6 text-slate-400" />}
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">{read.supplierName || 'সাপ্লায়ার'}</div>
                            <div className="text-xs text-muted">
                                ইনভয়েস {read.invoiceNo} · {fmtDate(read.date)} · {fmtNum(read.lines.length)}টা লাইন পড়া হয়েছে
                            </div>
                        </div>
                        <Badge tone="green">{fmtNum(greenN)}টা ঠিক</Badge>
                        {pending.length > 0 && <Badge tone="amber">{fmtNum(pending.length)}টা দেখুন</Badge>}
                    </div>
                    <ul className="space-y-2">
                        {lines.map((l) => (
                                <ScanLine
                                    key={l.id}
                                    l={l}
                                    med={medicines.find((m) => m.id === l.medicineId)}
                                    medicines={medicines}
                                    stockOf={stockOf}
                                    onChange={(p) => set(l.id, p)}
                                    onSkip={() => set(l.id, { skip: true })}
                                    master={master}
                                    onAddGlobal={onAddGlobal}
                                />
                        ))}
                    </ul>
                    <button type="button" onClick={() => setStage('pick')} className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-muted hover:bg-slate-50">
                        <X className="h-4 w-4" /> আবার ছবি তুলুন
                    </button>
                </div>
            )}
        </Drawer>
    );
}
