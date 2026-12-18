// Camera barcode scan demo: fake camera viewport + sample codes. Known code → onScan({medicineId, unit});
// unknown code → "নতুন বারকোড লিংক করুন" to a medicine (saved in sales_barcodeLinks).
// A receipt QR (bill link) → onBill(billId) — the customer is back to return something (owner 2026-11-27).

import { useEffect, useState } from 'react';
import { ScanLine, Link2, Camera, Keyboard, Receipt } from 'lucide-react';
import { useStore } from '../../mock/store';
import { barcodes } from '../../mock/data';
import { Badge, Button, Field, Modal, Select } from '../../ui/kit';
import { cx, unitName } from '../../lib/format';
import { lookupBarcode } from './P1_counter';
import { billIdIn, billQrText } from './returns/billId';

const UNKNOWN_SAMPLES = ['8941193004417', '8901030743191'];

/**
 * Must-finish scan step → Modal (phone: bottom sheet). `code` (optional): a code already read by a USB scanner —
 * it opens straight on it (e.g. unknown barcode → link). `returnFocus`: POS passes its search box.
 * `onBill(billId)`: optional — then a receipt QR is read as that bill (and the demo shows recent receipts to scan).
 */
export function BarcodeScanSheet({ open, onClose, onScan, onBill, code, returnFocus = true }) {
    const { medicines, medicineById, sales = [], sales_barcodeLinks = [], sales_linkBarcode, L, lang } = useStore();
    const [manual, setManual] = useState('');
    const [busy, setBusy] = useState(null); // code being "read"
    const [unknown, setUnknown] = useState(null);
    const [link, setLink] = useState({ medicineId: '', unit: '' });

    useEffect(() => {
        if (!open) {
            setUnknown(null);
            setManual('');
            setBusy(null);
        }
    }, [open]);

    const read = (code) => {
        setBusy(code);
        setTimeout(() => {
            setBusy(null);
            const bill = onBill ? billIdIn(code, sales) : null;
            if (bill) {
                setManual('');
                return onBill(bill);
            }
            const hit = lookupBarcode(code, sales_barcodeLinks);
            if (hit) {
                onScan(hit, code);
                setManual('');
            } else {
                setUnknown(code);
                setLink({ medicineId: '', unit: '' });
            }
        }, 450);
    };

    useEffect(() => {
        if (open && code) {
            setUnknown(code);
            setLink({ medicineId: '', unit: '' });
        }
    }, [open, code]);

    const linkMed = medicineById(Number(link.medicineId));
    const receipts = onBill ? sales.filter((s) => !s.voided).slice(0, 2) : []; // demo: the last receipts, as if handed back
    const samples = [...barcodes, ...sales_barcodeLinks.filter((b) => !barcodes.some((x) => x.code === b.code))];

    return (
        <Modal open={open} onClose={onClose} title={L('বারকোড স্ক্যান', 'Scan barcode')} mobile="sheet" closeOnOutside returnFocus={returnFocus}>
            {unknown ? (
                <div className="space-y-3">
                    <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                        <b>{unknown}</b> — {L('এই বারকোড ক্যাটালগে নেই।', 'Unknown barcode.')} {L('কোন ওষুধের, সেটা একবার লিংক করুন; পরের বার স্ক্যানেই আসবে।', 'Link it once; next scans add directly.')}
                    </div>
                    <Field label={L('ওষুধ', 'Medicine')}>
                        <Select value={link.medicineId} onChange={(e) => setLink({ medicineId: e.target.value, unit: medicineById(Number(e.target.value))?.sell[0] || '' })}>
                            <option value="">{L('— বাছুন —', '— Choose —')}</option>
                            {medicines.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.brand} · {m.strength} · {m.company}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    {linkMed && (
                        <Field label={L('এই বারকোড কোন প্যাকের?', 'Which pack is this code on?')}>
                            <div className="flex flex-wrap gap-2">
                                {linkMed.pack.map((p) => (
                                    <button key={p.unit} onClick={() => setLink({ ...link, unit: p.unit })} className={cx('h-11 rounded-xl px-4 text-sm font-medium ring-1', link.unit === p.unit ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line')}>
                                        {unitName(p.unit, lang)}
                                    </button>
                                ))}
                            </div>
                        </Field>
                    )}
                    <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => setUnknown(null)}>
                            {L('আবার স্ক্যান', 'Scan again')}
                        </Button>
                        <Button
                            className="flex-[2]"
                            disabled={!linkMed || !link.unit}
                            onClick={() => {
                                sales_linkBarcode(unknown, linkMed.id, link.unit);
                                onScan({ medicineId: linkMed.id, unit: link.unit }, unknown);
                                setUnknown(null);
                            }}
                        >
                            <Link2 className="h-4 w-4" /> {L('নতুন বারকোড লিংক করুন', 'Link new barcode')}
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="relative grid h-44 place-items-center overflow-hidden rounded-2xl bg-slate-900 text-white">
                        <div className="absolute inset-6 rounded-xl border-2 border-dashed border-white/40" />
                        <div className={cx('absolute inset-x-8 h-0.5 bg-rose-500 shadow-[0_0_12px_2px_rgba(244,63,94,.7)]', busy ? 'top-1/2' : 'top-1/3 animate-pulse')} />
                        <div className="relative flex flex-col items-center gap-1 text-sm">
                            <Camera className="h-6 w-6 opacity-70" />
                            {busy ? `${L('পড়া হচ্ছে', 'Reading')} ${busy}…` : onBill ? L('ক্যামেরা বারকোড বা রসিদের QR-এর দিকে ধরুন (ডেমো)', 'Point at a barcode or receipt QR (demo)') : L('ক্যামেরা বারকোডের দিকে ধরুন (ডেমো)', 'Point camera at barcode (demo)')}
                        </div>
                    </div>
                    {receipts.length > 0 && (
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('ডেমো: রসিদের QR — ফেরত খোলে', 'Demo: receipt QR — opens a return')}</div>
                            <div className="grid gap-1.5 sm:grid-cols-2">
                                {receipts.map((s) => (
                                    <button key={s.id} disabled={!!busy} onClick={() => read(billQrText(s.id))} className="flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 bg-brand-50/40 px-3 py-2 text-left text-sm hover:bg-brand-50">
                                        <Receipt className="h-4 w-4 shrink-0 text-brand-700" />
                                        <span className="min-w-0 flex-1 truncate">
                                            {L('রসিদ', 'Receipt')} {s.id}
                                            <span className="block font-mono text-[11px] text-muted">{billQrText(s.id)}</span>
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    <div>
                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('ডেমো: একটি প্যাক "স্ক্যান" করুন', 'Demo: tap a pack to scan')}</div>
                        <div className="grid gap-1.5 sm:grid-cols-2">
                            {samples.map((b) => {
                                const m = medicineById(b.medicineId);
                                return (
                                    <button key={b.code} disabled={!!busy} onClick={() => read(b.code)} className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 py-2 text-left text-sm hover:bg-slate-50">
                                        <ScanLine className="h-4 w-4 shrink-0 text-slate-400" />
                                        <span className="min-w-0 flex-1 truncate">
                                            {m?.brand} <span className="text-muted">· {unitName(b.unit, lang)}</span>
                                            <span className="block font-mono text-[11px] text-muted">{b.code}</span>
                                        </span>
                                    </button>
                                );
                            })}
                            {UNKNOWN_SAMPLES.filter((c) => !lookupBarcode(c, sales_barcodeLinks)).map((c) => (
                                <button key={c} disabled={!!busy} onClick={() => read(c)} className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-amber-300 px-3 py-2 text-left text-sm hover:bg-amber-50">
                                    <ScanLine className="h-4 w-4 shrink-0 text-amber-500" />
                                    <span className="min-w-0 flex-1">
                                        <Badge tone="amber">{L('অচেনা প্যাক', 'Unknown pack')}</Badge>
                                        <span className="block font-mono text-[11px] text-muted">{c}</span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <div className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-line px-3">
                            <Keyboard className="h-4 w-4 text-slate-400" />
                            <input inputMode="numeric" className="h-full w-full bg-transparent outline-none" placeholder={onBill ? L('বারকোড / বিল নং / USB স্ক্যানার', 'Code / bill no. / USB scanner') : L('বারকোড টাইপ / USB স্ক্যানার', 'Type code / USB scanner')} value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && manual.trim() && read(manual.trim())} />
                        </div>
                        <Button disabled={!manual.trim() || !!busy} onClick={() => read(manual.trim())}>
                            {L('খুঁজুন', 'OK')}
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    );
}
