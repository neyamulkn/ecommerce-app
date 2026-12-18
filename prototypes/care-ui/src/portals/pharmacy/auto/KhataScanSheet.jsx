// "খাতার ছবি থেকে বাকি তুলুন" — move the paper due book into the app in minutes, not days.
// Photo(s) of the khata → AI reads name · phone · amount → green rows ready, amber rows one look → one tap import.
// Existing customer (same phone) → amount is added to their due, never a duplicate customer. Reader: ./khataScan.js.

import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, CheckCircle2, Loader2, UserCheck, X } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Drawer, Input } from '../../../ui/kit';
import { taka, fmtNum, digits, cx } from '../../../lib/format';
import { readKhata } from './khataScan';
import { FreeLine, FreeUsedUp, canRun, useAllowance } from '../../../ui/FreeAllowance';

const okPhone = (p) => !p || p.replace(/\D/g, '').length === 11;

export default function KhataScanSheet({ open, onClose }) {
    const { customers, aw_importKhata, L } = useStore();
    const allow = useAllowance('ph:shifa', 'ai:khata_scan'); // null = add-on; else one free a week (lib/allowance.js)
    const [stage, setStage] = useState('pick');
    const [rows, setRows] = useState([]);
    const camRef = useRef(null);
    const galRef = useRef(null);

    useEffect(() => {
        if (!open) {
            setStage('pick');
            setRows([]);
        }
    }, [open]);

    const start = async () => {
        if (!canRun(allow)) return;
        setStage('reading');
        const r = await readKhata({ customers });
        // Unsure rows first, so the owner looks at them while the rest is already fine.
        setRows([...r.rows].sort((a, b) => a.conf - b.conf).map((x) => ({ ...x, skip: false, ok: x.conf >= 90 })));
        setStage('review');
    };
    const set = (id, patch) => setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    const active = rows.filter((r) => !r.skip);
    const pending = active.filter((r) => !r.ok || !r.name.trim() || !(r.due > 0) || !okPhone(r.phone));
    const total = active.reduce((a, r) => a + (r.due || 0), 0);

    const footer =
        stage === 'review' ? (
            <Button size="lg" className="w-full" disabled={!active.length || pending.length > 0} onClick={() => (aw_importKhata(active.map((r) => ({ name: r.name, phone: r.phone, due: r.due, customerId: r.customerId }))), onClose())}>
                {pending.length ? L(digits(`আগে ${pending.length}টা লাইন দেখুন`), `First check ${pending.length} lines`) : L(digits(`${active.length} জনের বাকি তুলুন · ${taka(total)}`), `Add dues of ${active.length} people · ${taka(total)}`)}
            </Button>
        ) : null;

    return (
        <Drawer open={open} onClose={onClose} title={L('খাতার ছবি থেকে বাকি তুলুন', 'Add dues from a photo of the khata')} subtitle={L('পুরনো বাকির খাতা টাইপ করতে হবে না', 'No need to type the old due book')} wide footer={footer}>
            {stage === 'pick' && !canRun(allow) && <FreeUsedUp a={allow} what={L('খাতা পড়া', 'Khata reading')} paid={L('AI Scan অ্যাড-অন', 'AI Scan add-on')} />}
            {stage === 'pick' && canRun(allow) && (
                <div className="space-y-3">
                    <FreeLine a={allow} />
                    <input ref={camRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => e.target.files?.length && start()} />
                    <input ref={galRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files?.length && start()} />
                    <button type="button" onClick={() => camRef.current?.click()} className="flex min-h-20 w-full items-center gap-4 rounded-2xl bg-brand-600 px-5 text-left text-white">
                        <Camera className="h-8 w-8 shrink-0" />
                        <div>
                            <div className="text-lg font-semibold">{L('খাতার পাতার ছবি তুলুন', 'Take a photo of the khata page')}</div>
                            <div className="text-sm opacity-80">{L('একসাথে কয়েক পাতা — হাতের লেখাও চলবে', 'Several pages at once — handwriting works too')}</div>
                        </div>
                    </button>
                    <button type="button" onClick={() => galRef.current?.click()} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-white px-5 text-left">
                        <ImageIcon className="h-6 w-6 shrink-0 text-slate-500" />
                        <div className="font-medium">{L('গ্যালারি থেকে ছবি', 'Photo from gallery')}</div>
                    </button>
                    <button type="button" onClick={start} className="min-h-11 w-full rounded-xl text-sm font-medium text-brand-700 hover:bg-brand-50">
                        {L('নমুনা খাতা দিয়ে দেখুন (ডেমো)', 'Try with a sample khata (demo)')}
                    </button>
                    <p className="text-xs text-muted">{L('একই ফোন নম্বরের কাস্টমার আগে থেকে থাকলে নতুন করে বানাবে না — বাকিটা তার খাতায় যোগ হবে।', 'If a customer with the same phone already exists, no new one is made — the due is added to their account.')}</p>
                </div>
            )}
            {stage === 'reading' && (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
                    <Loader2 className="h-5 w-5 animate-spin text-brand-600" /> {L('খাতা পড়ছি…', 'Reading the khata…')}
                </div>
            )}
            {stage === 'review' && (
                <div className="space-y-2">
                    <div className="flex flex-wrap gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                        <span className="flex-1">{L(digits(`${rows.length} জনের নাম পড়া হয়েছে`), `${rows.length} names read`)}</span>
                        <Badge tone="green">{L(digits(`${active.length - pending.length}টা ঠিক`), `${active.length - pending.length} OK`)}</Badge>
                        {pending.length > 0 && <Badge tone="amber">{L(digits(`${pending.length}টা দেখুন`), `${pending.length} to check`)}</Badge>}
                    </div>
                    <ul className="space-y-2">
                        {rows.map((r) => {
                            if (r.skip)
                                return (
                                    <li key={r.id} className="flex items-center gap-2 rounded-xl border border-dashed border-line p-3 text-sm text-muted">
                                        <span className="flex-1 truncate line-through">{r.raw}</span>
                                        <button type="button" onClick={() => set(r.id, { skip: false })} className="min-h-11 px-2 font-medium text-brand-700">
                                            {L('ফেরত আনুন', 'Bring back')}
                                        </button>
                                    </li>
                                );
                            const unsure = !r.ok || !okPhone(r.phone);
                            return (
                                <li key={r.id} className={cx('space-y-2 rounded-xl border p-3', unsure ? 'border-amber-300 bg-amber-50/40' : 'border-emerald-200')}>
                                    <div className="truncate text-xs text-muted">{L('খাতায় লেখা', 'Written in khata')}: “{r.raw}”</div>
                                    <div className="grid grid-cols-[1fr_1fr_6rem] gap-2">
                                        <Input value={r.name} aria-label={L('নাম', 'Name')} onChange={(e) => set(r.id, { name: e.target.value })} />
                                        <Input value={r.phone} inputMode="tel" placeholder={L('ফোন (না থাকলে খালি)', 'Phone (leave empty if none)')} aria-label={L('ফোন', 'Phone')} className={!okPhone(r.phone) ? 'border-amber-400' : ''} onChange={(e) => set(r.id, { phone: e.target.value })} />
                                        <Input value={r.due || ''} inputMode="numeric" aria-label={L('বাকি', 'Due')} className="text-right" onChange={(e) => set(r.id, { due: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) })} />
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {r.customerId && (
                                            <Badge tone="violet">
                                                <UserCheck className="h-3 w-3" /> {L('আগে থেকে আছেন — বাকিতে যোগ হবে', 'Already a customer — added to due')}
                                            </Badge>
                                        )}
                                        {unsure && <span className="text-xs text-amber-800">{!okPhone(r.phone) ? L('নম্বর পুরো পড়া যায়নি — ঠিক করুন বা মুছে দিন', 'Could not read the full number — fix it or clear it') : L('নাম/টাকা মিলিয়ে দেখুন', 'Check the name / amount')}</span>}
                                        <span className="flex-1" />
                                        {!r.ok && okPhone(r.phone) && (
                                            <Button size="sm" variant="soft" className="min-h-11" onClick={() => set(r.id, { ok: true })}>
                                                <CheckCircle2 className="h-4 w-4" /> {L('ঠিক আছে', 'OK')}
                                            </Button>
                                        )}
                                        <button type="button" aria-label={L('বাদ দিন', 'Remove')} onClick={() => set(r.id, { skip: true })} className="grid h-11 w-11 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="text-xs text-muted">{L(digits(`মোট বাকি ${taka(total)} · ${fmtNum(active.length)} জন`), `Total due ${taka(total)} · ${fmtNum(active.length)} people`)}</p>
                </div>
            )}
        </Drawer>
    );
}
