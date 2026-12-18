// Owner: Agent P2. Small pieces shared by the P2 screens:
// barcode scan sheet (demo camera), print view, CSV export and the unknown-request resolver.
// UnknownRequests can be dropped into Requests.jsx too: <UnknownRequests />.

import { useEffect, useState } from 'react';
import { ScanLine, Printer, Link2, HelpCircle, Search, CheckCircle2, PlusCircle, XCircle } from 'lucide-react';
import { useStore } from '../../mock/store';
import { barcodes } from '../../mock/data';
import { REQUEST_END } from '../../mock/slices/pharmacyStock';
import { medFromGlobal } from '../../mock/slices/pharmacySales';
import { masterOf, inShop } from '../../lib/master';
import { accessOf } from '../../mock/slices/session';
import { Badge, Button, Card, CheckRow, Drawer, Field, Input, Modal, Select, Segmented } from '../../ui/kit';
import { fmtDate, fmtNum, fmtQty, unitName, cx } from '../../lib/format';
import { PhotoField } from '../../ui/MedPack';
import { searchMeds } from '../../lib/search';

/* ---------------- Bangla labels for stock data values ---------------- */

/** Movement types (store values stay English) → Bangla label. */
export const MOVE_TYPE_BN = {
    Sale: 'বিক্রি',
    Purchase: 'কেনা',
    'Goods Receive': 'মাল বুঝে নেওয়া',
    Adjustment: 'স্টক ঠিক করা',
    'Purchase Return': 'সাপ্লায়ারকে ফেরত',
    'Expiry Claim': 'মেয়াদ শেষের ক্লেইম',
    'Transfer Out': 'ট্রান্সফার (গেছে)',
    'Transfer In': 'ট্রান্সফার (এসেছে)',
    'Sales Return': 'কাস্টমার ফেরত',
    'Sale Return': 'কাস্টমার ফেরত', // older rows
    'Opening Stock': 'শুরুর স্টক', // older rows
    Quarantine: 'বিক্রি বন্ধ',
    'Quarantine Release': 'আলাদা থেকে ফেরত',
    'Return Challan': 'ফেরত চালান',
    'Network Sale': 'নেটওয়ার্কে বিক্রি',
    Void: 'বাতিল বিক্রি',
    'Lent (borrow)': 'পাশের দোকানকে ধার',
    'Borrow returned': 'ধার ফেরত পেলাম',
    'Borrowed from shop': 'পাশের দোকান থেকে ধার',
    'Borrow given back': 'ধার ফেরত দিলাম',
    'Bought from shop': 'পাশের দোকান থেকে কেনা',
    'Given to shop': 'পাশের দোকানকে দিলাম',
    'Purchase Void': 'কেনা বাতিল',
};

/** Adjustment reasons (store values stay English) → Bangla label. */
export const ADJ_REASON_BN = {
    'Physical Count': 'হাতে গণনা',
    Damage: 'নষ্ট / ভাঙা',
    Lost: 'হারিয়ে গেছে',
    Correction: 'ভুল সংশোধন',
    Expired: 'মেয়াদ শেষ',
    Opening: 'শুরুর স্টক',
    'Owner use': 'মালিক নিজে নিলেন',
};

/** Bangla label for a movement type / adjustment reason (unknown → as is). */
export const stockWord = (v, lang = 'bn') => (lang === 'en' ? v : MOVE_TYPE_BN[v] || ADJ_REASON_BN[v] || v);

/* ---------------- CSV ---------------- */

/** Builds a CSV in the browser and saves it (the real app streams it from the API). */
export function downloadCsv(filename, head, rows) {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    try {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
    } catch {
        return false;
    }
}

/* ---------------- Print view ---------------- */

/** Paper-like preview + browser print → wide Modal (nothing to lose, so outside click closes). */
export function PrintSheet({ open, onClose, title, children }) {
    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            wide
            closeOnOutside
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={onClose}>
                        বন্ধ
                    </Button>
                    <Button className="flex-[2]" onClick={() => window.print()}>
                        <Printer className="h-4 w-4" /> প্রিন্ট করুন
                    </Button>
                </div>
            }
        >
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 font-[system-ui] text-[13px] leading-relaxed text-slate-800">{children}</div>
        </Modal>
    );
}

export function PrintHeader({ title, sub }) {
    const { stk_settings } = useStore();
    const p = stk_settings?.profile || {};
    return (
        <div className="mb-3 border-b border-slate-300 pb-2 text-center">
            <div className="text-base font-bold">{p.name || 'Shifa Pharmacy'}</div>
            <div className="text-xs">{p.address}</div>
            <div className="text-xs">ড্রাগ লাইসেন্স: {p.license} · {p.phone}</div>
            <div className="mt-2 text-sm font-semibold uppercase tracking-wide">{title}</div>
            {sub && <div className="text-xs">{sub}</div>}
        </div>
    );
}

/* ---------------- Barcode scan (demo camera) ---------------- */

/**
 * onPick({ medicineId, unit, code }) when a code is recognised (global list or pharmacy's own links).
 * Unknown code → link it to a medicine right there. Modal (phone: bottom sheet), like the POS scanner.
 */
export function ScanSheet({ open, onClose, onPick, returnFocus = true, title, footer }) {
    const store = useStore();
    const { medicines, batches = [], sales_barcodeLinks = [], sales_linkBarcode, addCatalogMedicine, notify, L, lang } = store;
    const [code, setCode] = useState('');
    const [unknown, setUnknown] = useState(null);
    const [link, setLink] = useState({ medicineId: medicines[0]?.id, unit: medicines[0]?.pack[0].unit });
    const [scanning, setScanning] = useState(false);
    // "পড়ুন" = read the printed pack text (strips often have no barcode) — AI scan add-on; barcode stays free.
    const canRead = accessOf(store).addons.includes('ai_scan');
    const [mode, setMode] = useState('barcode');
    const [read, setRead] = useState(null); // { text, med?, global?, batch, expiry, conf } | { fail: true }
    // ONE barcode link list for the counter and stock-in (2026-11-19) — linked once, known everywhere
    const all = [...sales_barcodeLinks, ...barcodes];

    useEffect(() => {
        if (!open) {
            setCode('');
            setUnknown(null);
            setScanning(false);
            setRead(null);
            setMode('barcode');
        }
    }, [open]);

    // Demo packs to "photograph": medicines in stock (with their batch), one the shop doesn't stock yet, one blurry photo.
    const mmyy = (iso) => (iso ? `${String(new Date(iso).getMonth() + 1).padStart(2, '0')}/${String(new Date(iso).getFullYear()).slice(2)}` : '');
    const labelSamples = [
        ...medicines
            .map((m) => ({ m, b: batches.find((x) => x.medicineId === m.id && x.qty > 0) }))
            .filter((x) => x.b)
            .slice(0, 5)
            .map(({ m, b }) => ({ key: `m${m.id}`, title: m.brand, text: `${m.brand.toUpperCase()} ${m.strength || ''} · ${m.generic} · ${m.company} · Batch ${b.batch} · EXP ${mmyy(b.expiry)} · MRP Tk ${m.mrp}`, med: m, batch: b.batch, expiry: b.expiry, conf: 96 })),
        ...masterOf(store)
            .filter((g) => !inShop(medicines, g))
            .slice(0, 1)
            .map((g) => ({ key: `g${g.id}`, title: `${g.brand} (নতুন)`, text: `${g.brand.toUpperCase()} ${g.strength} · ${g.generic} · ${g.company} · Batch NX2611 · EXP 06/28`, global: g, batch: 'NX2611', expiry: '2028-06-30', conf: 91 })),
        { key: 'blur', title: 'ঝাপসা ছবি', fail: true },
    ];
    const doRead = (s) => {
        setScanning(true);
        setRead(null);
        setTimeout(() => {
            setScanning(false);
            setRead(s);
        }, 900);
    };
    const useRead = () => {
        let med = read.med;
        if (!med && read.global) {
            const m = medFromGlobal(read.global);
            med = { ...m, id: addCatalogMedicine(m) };
        }
        if (!med) return;
        // Strip is what a label photo usually shows → the unit one level above the base (Strip), never the quantity.
        const unit = med.pack[Math.max(0, med.pack.length - 2)].unit;
        onPick({ medicineId: med.id, unit, batch: read.batch, expiry: read.expiry, code: null, via: 'label' });
    };

    const lookup = (c) => {
        const hit = all.find((b) => b.code === c.trim());
        if (hit) {
            onPick({ ...hit });
            return;
        }
        setUnknown(c.trim());
        notify(L('অজানা বারকোড — নতুন বারকোড লিংক করুন', 'Unknown barcode — link it'), 'error');
    };
    const fakeScan = (c) => {
        setScanning(true);
        setTimeout(() => {
            setScanning(false);
            lookup(c);
        }, 650);
    };
    const linkMed = medicines.find((m) => m.id === Number(link.medicineId));

    return (
        <Modal open={open} onClose={onClose} title={title || L('বারকোড স্ক্যান', 'Scan barcode')} mobile="sheet" closeOnOutside returnFocus={returnFocus} footer={footer || undefined}>
            <div className="space-y-3">
                {canRead && (
                    <Segmented
                        value={mode}
                        onChange={(v) => (setMode(v), setRead(null), setUnknown(null))}
                        options={[
                            { value: 'barcode', label: L('বারকোড', 'Barcode') },
                            { value: 'label', label: L('প্যাকেটের লেখা পড়ুন (AI)', 'Read the label (AI)') },
                        ]}
                    />
                )}
                {mode === 'label' ? (
                    <>
                        <div className="relative grid h-40 place-items-center overflow-hidden rounded-2xl bg-slate-900 text-white">
                            <div className="absolute inset-6 rounded-xl border-2 border-dashed border-white/40" />
                            <div className="relative flex flex-col items-center gap-1 px-4 text-center text-xs text-white/80">
                                <ScanLine className="h-7 w-7" />
                                {scanning ? 'লেখা পড়ছে…' : 'পাতা / বক্সের নাম-ব্যাচ-মেয়াদ লেখা অংশের ছবি তুলুন (ডেমো) — বারকোড লাগবে না'}
                            </div>
                        </div>
                        <div className="text-xs font-medium text-slate-600">{L('ডেমো: একটা পাতার ছবি বেছে নিন', 'Demo: pick a strip photo')}</div>
                        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
                            {labelSamples.map((s) => (
                                <button key={s.key} onClick={() => doRead(s)} className={cx('min-h-11 shrink-0 rounded-xl border px-3 py-2 text-left text-xs', s.fail ? 'border-dashed border-rose-300 bg-rose-50 text-rose-800' : 'border-line bg-white hover:border-brand-500')}>
                                    <div className="font-medium">{s.title}</div>
                                    {!s.fail && <div className="text-[11px] text-muted">ব্যাচ {s.batch}</div>}
                                </button>
                            ))}
                        </div>
                        {read?.fail && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">লেখা পড়া যায়নি — আলো বাড়িয়ে আবার তুলুন, বা নাম লিখে খুঁজুন।</p>}
                        {read && !read.fail && (
                            <Card className="space-y-2 p-3">
                                <div className="text-xs text-muted">পড়া লেখা</div>
                                <div className="rounded-lg bg-slate-50 p-2 font-mono text-[11px]">{read.text}</div>
                                <div className="text-sm">
                                    {read.med ? (
                                        <>
                                            মিলেছে: <b>{read.med.brand}</b> {read.med.strength} · {read.med.company} <Badge tone={read.conf >= 95 ? 'green' : 'amber'}>{fmtNum(read.conf)}%</Badge>
                                        </>
                                    ) : (
                                        <>
                                            দোকানের লিস্টে নেই — সব ওষুধের লিস্টে আছে: <b>{read.global.brand}</b> {read.global.strength} <Badge tone="amber">{fmtNum(read.conf)}%</Badge>
                                        </>
                                    )}
                                </div>
                                <div className="text-xs text-muted">
                                    ব্যাচ <b>{read.batch}</b> · মেয়াদ <b>{mmyy(read.expiry)}</b> — পরিমাণ পরের ধাপে আপনি দেবেন (ছবি দেখে গোনা হয় না)
                                </div>
                                <div className="flex gap-2">
                                    <Button variant="outline" className="flex-1" onClick={() => setRead(null)}>
                                        না, আবার তুলি
                                    </Button>
                                    <Button className="flex-[1.6]" onClick={useRead}>
                                        {read.med ? 'ঠিক আছে — লাইনে নিন' : 'দোকানে যোগ করে লাইনে নিন'}
                                    </Button>
                                </div>
                            </Card>
                        )}
                    </>
                ) : (
                <>
                <div className="relative grid h-40 place-items-center overflow-hidden rounded-2xl bg-slate-900 text-white">
                    <div className="absolute inset-6 rounded-xl border-2 border-white/40" />
                    <div className={cx('absolute left-6 right-6 h-0.5 bg-rose-400 shadow-[0_0_12px_2px] shadow-rose-400/60', scanning ? 'animate-pulse top-1/2' : 'top-1/3')} />
                    <div className="relative flex flex-col items-center gap-1 text-xs text-white/80">
                        <ScanLine className="h-7 w-7" />
                        {scanning ? 'পড়ছে…' : 'ক্যামেরা প্যাকেটের বারকোডের দিকে ধরুন (ডেমো)'}
                    </div>
                </div>
                <div className="text-xs font-medium text-slate-600">{L('ডেমো: একটি প্যাকেট বেছে নিন', 'Demo: pick a pack')}</div>
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
                    {all.slice(0, 12).map((b) => {
                        const m = medicines.find((x) => x.id === b.medicineId);
                        return (
                            <button key={b.code} onClick={() => fakeScan(b.code)} className="min-h-11 shrink-0 rounded-xl border border-line bg-white px-3 py-2 text-left text-xs hover:border-brand-500">
                                <div className="font-medium">
                                    {m?.brand} · {unitName(b.unit, lang)}
                                </div>
                                <div className="font-mono text-[11px] text-muted">{b.code}</div>
                            </button>
                        );
                    })}
                    <button onClick={() => fakeScan('8940000999991')} className="min-h-11 shrink-0 rounded-xl border border-dashed border-rose-300 bg-rose-50 px-3 py-2 text-left text-xs text-rose-800">
                        <div className="font-medium">অজানা প্যাকেট</div>
                        <div className="font-mono text-[11px]">8940000999991</div>
                    </button>
                </div>
                <div className="flex gap-2">
                    <Input inputMode="numeric" placeholder={L('অথবা কোড টাইপ করুন', 'or type the code')} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && code && lookup(code)} />
                    <Button variant="soft" disabled={!code.trim()} onClick={() => lookup(code)} aria-label="খুঁজুন">
                        <Search className="h-4 w-4" />
                    </Button>
                </div>
                {unknown && (
                    <Card className="space-y-2 border-amber-300 bg-amber-50/60 p-3">
                        <div className="flex items-center gap-1.5 text-sm font-medium text-amber-900">
                            <Link2 className="h-4 w-4" /> নতুন বারকোড লিংক করুন — <span className="font-mono">{unknown}</span>
                        </div>
                        <Select
                            value={link.medicineId}
                            onChange={(e) => {
                                const m = medicines.find((x) => x.id === Number(e.target.value));
                                setLink({ medicineId: m.id, unit: m.pack[0].unit });
                            }}
                        >
                            {medicines.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.brand} — {m.company}
                                </option>
                            ))}
                        </Select>
                        <Segmented value={link.unit} onChange={(u) => setLink({ ...link, unit: u })} options={(linkMed?.pack || []).map((p) => ({ value: p.unit, label: unitName(p.unit, lang) }))} />
                        <Button
                            className="w-full"
                            onClick={() => {
                                sales_linkBarcode(unknown, Number(link.medicineId), link.unit);
                                onPick({ code: unknown, medicineId: Number(link.medicineId), unit: link.unit });
                            }}
                        >
                            লিংক করে লাইনে যোগ
                        </Button>
                    </Card>
                )}
                </>
                )}
            </div>
        </Modal>
    );
}

/* ---------------- Unknown medicine requests ---------------- */

/** Match existing / Create medicine / end with Cancelled · Unable to source · Sourced elsewhere. */
/** compact: no closed list · compact="chip": one small chip until tapped (শর্ট লিস্ট on a phone — the box pushed the list down). */
export function UnknownRequests({ compact }) {
    const { requests, medicines, stk_matchRequest, stk_createMedicineFromRequest, stk_closeRequest, L } = useStore();
    const [open, setOpen] = useState(null);
    const [shown, setShown] = useState(false);
    // the shop's own words for a name typed as-is (old rows carry "(not in catalog)" / "(লিস্টে নেই)")
    const plain = (n) => String(n || '').replace(/\s*\((not in catalog|লিস্টে নেই)\)\s*$/i, '');
    const unknown = requests.filter((r) => !r.medicineId && ['requested', 'planned', 'ordered', 'sold'].includes(r.status));
    const ended = requests.filter((r) => REQUEST_END[r.status]);
    if (!unknown.length && compact) return null;
    if (compact === 'chip' && !shown)
        return (
            <button type="button" onClick={() => setShown(true)} className="mb-3 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-violet-50 px-3 text-xs font-medium text-violet-900 ring-1 ring-violet-200 hover:bg-violet-100">
                <HelpCircle className="h-3.5 w-3.5" /> {L(`${fmtNum(unknown.length)}টা অচেনা নাম — মিলিয়ে দিন`, `${unknown.length} unknown names — match them`)}
            </button>
        );

    return (
        <Card className="mb-4 p-3.5">
            <div className="mb-2 flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-violet-600" />
                <div className="flex-1">
                    <div className="font-semibold">{L('লিস্টে নেই এমন নাম', 'Names not in the list')}</div>
                    <div className="text-xs text-muted">{L('ঠিক ওষুধের সাথে মিলিয়ে দিন, নতুন ওষুধ যোগ করুন, অথবা কারণসহ বন্ধ করুন', 'Match to a medicine, add a new one, or close with a reason')}</div>
                </div>
                <Badge tone="violet">{fmtNum(unknown.length)}</Badge>
            </div>
            {unknown.length ? (
                <ul className="space-y-2">
                    {unknown.map((r) => (
                        <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2.5">
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium">
                                    {plain(r.name)}
                                    {r.status === 'sold' && <Badge tone="green" className="ml-1.5 align-middle">{L(`বিক্রি হয়েছে${r.soldIn ? ` · ${r.soldIn}` : ''} — লিস্টে তুলুন`, `Sold${r.soldIn ? ` · ${r.soldIn}` : ''} — add to list`)}</Badge>}
                                </div>
                                <div className="text-xs text-muted">
                                    {fmtQty(r.qty, r.unit)}{r.customer && !['Walk-in', '—'].includes(r.customer) ? ` · ${r.customer}` : ''} {r.phone && `· ${r.phone}`}
                                </div>
                            </div>
                            <Button variant="outline" onClick={() => setOpen(r)}>
                                সমাধান করুন
                            </Button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="py-2 text-center text-sm text-muted">সব নাম মেলানো হয়েছে</p>
            )}
            {!compact && ended.length > 0 && (
                <div className="mt-3 border-t border-dashed border-line pt-2">
                    <div className="mb-1 text-xs font-medium text-muted">বন্ধ করা রিকোয়েস্ট</div>
                    <ul className="space-y-1 text-xs">
                        {ended.map((r) => (
                            <li key={r.id} className="flex items-center gap-2">
                                <span className="flex-1 truncate">
                                    {r.name} · {r.id} {r.closedNote && `— ${r.closedNote}`}
                                </span>
                                <Badge tone={REQUEST_END[r.status].tone}>{REQUEST_END[r.status].bn}</Badge>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {open && <ResolveSheet req={open} medicines={medicines} onClose={() => setOpen(null)} actions={{ stk_matchRequest, stk_createMedicineFromRequest, stk_closeRequest }} />}
        </Card>
    );
}

function ResolveSheet({ req, medicines, onClose, actions }) {
    const [mode, setMode] = useState('match');
    const guess = req.name.replace(/\(.*\)/, '').trim();
    const [q, setQ] = useState(guess.split(' ')[0] || '');
    const [pick, setPick] = useState(null);
    const [f, setF] = useState({ brand: guess, generic: '', strength: '', form: 'Tablet', company: '', mrp: '', perStrip: 10, strips: 10, rx: false, photo: '' });
    const [end, setEnd] = useState('unable');
    const [note, setNote] = useState('');
    const list = searchMeds(medicines, q);

    const go = () => {
        if (mode === 'match') actions.stk_matchRequest(req.id, pick);
        else if (mode === 'create') actions.stk_createMedicineFromRequest(req.id, f);
        else actions.stk_closeRequest(req.id, end, note);
        onClose();
    };
    const ok = mode === 'match' ? !!pick : mode === 'create' ? f.brand.trim() && f.generic.trim() && f.company.trim() && Number(f.mrp) > 0 : true;

    const dirty = !!note.trim() || (mode === 'create' && (f.generic.trim() || f.company.trim() || f.mrp));
    // Request detail + resolve form beside the list → Drawer.
    return (
        <Drawer
            open
            onClose={onClose}
            title={`${req.name}`}
            subtitle={`${req.id} · ${fmtQty(req.qty, req.unit)} · ${req.customer}`}
            dirty={!!dirty}
            footer={
                <Button size="lg" className="w-full" disabled={!ok} onClick={go}>
                    {mode === 'match' ? (
                        <>
                            <CheckCircle2 className="h-4 w-4" /> মিলিয়ে দিন
                        </>
                    ) : mode === 'create' ? (
                        <>
                            <PlusCircle className="h-4 w-4" /> ওষুধ তৈরি ও লিংক
                        </>
                    ) : (
                        <>
                            <XCircle className="h-4 w-4" /> চাহিদা বন্ধ করুন
                        </>
                    )}
                </Button>
            }
        >
            <div className="space-y-3">
                <Segmented
                    value={mode}
                    onChange={setMode}
                    options={[
                        { value: 'match', label: 'আছে এমন ওষুধ' },
                        { value: 'create', label: 'নতুন ওষুধ' },
                        { value: 'end', label: 'বন্ধ' },
                    ]}
                />
                {mode === 'match' && (
                    <>
                        <Input placeholder="নাম / জেনেরিক / কোম্পানি" value={q} onChange={(e) => setQ(e.target.value)} />
                        <div className="max-h-64 space-y-1.5 overflow-y-auto">
                            {list.map((m) => (
                                <CheckRow
                                    key={m.id}
                                    radio
                                    name="match"
                                    value={m.id}
                                    checked={pick === m.id}
                                    onChange={() => setPick(m.id)}
                                    className={cx('border', pick === m.id ? 'border-brand-500' : 'border-line')}
                                    label={<b>{m.brand}</b>}
                                    hint={`${m.company} · ${m.generic}`}
                                />
                            ))}
                            {!list.length && <p className="py-3 text-center text-sm text-muted">মিল পাওয়া যায়নি — “নতুন ওষুধ” বেছে নিন</p>}
                        </div>
                    </>
                )}
                {mode === 'create' && (
                    <div className="grid grid-cols-2 gap-2">
                        <Field label="ব্র্যান্ড নাম" className="col-span-2">
                            <Input value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} />
                        </Field>
                        <Field label="জেনেরিক নাম">
                            <Input value={f.generic} onChange={(e) => setF({ ...f, generic: e.target.value })} placeholder="Clonazepam" />
                        </Field>
                        <Field label="শক্তি (mg)">
                            <Input value={f.strength} onChange={(e) => setF({ ...f, strength: e.target.value })} placeholder="1 mg" />
                        </Field>
                        <Field label="কোম্পানি">
                            <Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} placeholder="Popular" />
                        </Field>
                        <Field label="ধরন">
                            <Select value={f.form} onChange={(e) => setF({ ...f, form: e.target.value })}>
                                {['Tablet', 'Capsule'].map((x) => (
                                    <option key={x} value={x}>
                                        {unitName(x)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="এক পিসের দাম (MRP)">
                            <Input inputMode="decimal" value={f.mrp} onChange={(e) => setF({ ...f, mrp: e.target.value })} />
                        </Field>
                        <Field label="প্রতি স্ট্রিপে">
                            <Input inputMode="numeric" value={f.perStrip} onChange={(e) => setF({ ...f, perStrip: parseInt(e.target.value || '0', 10) || 1 })} />
                        </Field>
                        <CheckRow className="col-span-2 border border-line" checked={f.rx} onChange={(on) => setF({ ...f, rx: on })} label="প্রেসক্রিপশন লাগবে (Rx)" />
                        <PhotoField className="col-span-2" value={f.photo} onChange={(photo) => setF({ ...f, photo })} med={{ brand: f.brand || 'নতুন', strength: f.strength, form: f.form, company: f.company }} />
                        <p className="col-span-2 text-xs text-muted">আপনার ক্যাটালগে সাথে সাথে যোগ হবে; অ্যাডমিন যাচাই করলে সবার লিস্টে যাবে।</p>
                    </div>
                )}
                {mode === 'end' && (
                    <>
                        <div className="space-y-1.5">
                            {Object.entries(REQUEST_END).map(([k, v]) => (
                                <CheckRow key={k} radio name="end" value={k} className="border border-line" checked={end === k} onChange={() => setEnd(k)} label={v.bn} />
                            ))}
                        </div>
                        <Field label="নোট">
                            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={end === 'substituted' ? 'যেমন: Zimax 500 দিয়েছি' : 'যেমন: বাজারে বন্ধ, কোম্পানি উৎপাদন করছে না'} />
                        </Field>
                        {['unable', 'cancelled'].includes(end) ? (
                            <p className="text-xs text-muted">কাস্টমারকে SMS যাবে: “দুঃখিত, {req.name} এই মুহূর্তে আনা সম্ভব হচ্ছে না।” · {fmtDate(req.at)}</p>
                        ) : (
                            <p className="text-xs text-muted">{end === 'substituted' ? 'বিক্রি হয়েছে — হারানো বিক্রিতে গোনা হবে না। কোনো SMS যাবে না।' : 'কোনো SMS যাবে না।'}</p>
                        )}
                    </>
                )}
            </div>
        </Drawer>
    );
}
