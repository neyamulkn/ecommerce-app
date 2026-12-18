// New Purchase — purchasing is the only stock-in. Kept short for a daily job (2–5 bills a day):
//   memo photo → AI fills the lines (main button) · or type: name → qty → rate → expiry → Enter.
//   "কার কাছ থেকে" is filled by the app per line and shown ONCE, per supplier, in the summary (বদলান · memo no · date).
// Rate is one box (per unit); total / % off MRP are a tap away. Free qty shows only when there is an offer or a tap.
// A medicine not in the list is added right here (same short form as "ওষুধ যোগ") — the bill is never lost.

import { useEffect, useMemo, useRef, useState } from 'react';
import { strengthOf } from '../../lib/names';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, PackagePlus, Truck, Gift, Sparkles, PlusCircle, ScanLine, AlertTriangle, History, Camera, Store, CalendarDays } from 'lucide-react';
import { useStore } from '../../mock/store';
import { PAY_METHODS, SHORT_EXPIRY_REASONS, shortExpiryMonths } from '../../mock/slices/pharmacyStock';
import { moneyAccounts } from '../../mock/slices/finance';
import { drawerNow } from './money';
import { ScanSheet, UnknownRequests } from './P2_shared';
import { medFromGlobal } from '../../mock/slices/pharmacySales';
import { masterOf, inShop } from '../../lib/master';
import { Badge, Button, Card, Drawer, EmptyState, Field, Input, LinkButton, Modal, PageActions, PageHeader, Segmented, Select, confirmAsk } from '../../ui/kit';
import { taka, pct, unitBase, daysFromNow, daysUntil, fmtDate, fmtNum, fmtQty, unitName, humanStock, digits, cx } from '../../lib/format';
import MedPicker from '../../ui/MedPicker';
import InvoiceScanSheet from './purchase/InvoiceScanSheet';
import NeedDrawer, { needCountFor } from './purchase/NeedDrawer';
import NewMedicineForm from './NewMedicineForm';
import ComboPick from '../../ui/ComboPick';
import MonthYearPick, { expMask } from '../../ui/MonthYearPick'; // expMask: digits → "04/28" (shared with supplier stock-in)
import { searchMeds } from '../../lib/search';
import { barcodes } from '../../mock/data';
import { suppliesMed } from '../../mock/slices/orderDeal';
import NewSupplierFields, { blankSupplier, supplierOk, supplierPayload } from './NewSupplierFields';
import { noteNewCompanies } from '../../ui/CompanyPick';
import { batchRequiredOf } from '../../lib/shopSize';

/** Payment method keys stay English in the store; show plain Bangla. */
export const PAY_LABEL = {
    Cash: 'ক্যাশ',
    bKash: 'বিকাশ',
    Nagad: 'নগদ',
    Bank: 'ব্যাংক',
    Card: 'কার্ড',
    Cheque: 'চেক',
};

/** "04/28", "4/2028", "0428" → last day of that month (ISO). Invoices print expiry as MM/YY. */
export function parseExpiry(text) {
    const s = String(text || '')
        .trim()
        .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
    const m = s.match(/^(\d{1,2})\s*[/\-. ]?\s*(\d{2}|\d{4})$/);
    if (!m) return '';
    const month = Number(m[1]);
    let year = Number(m[2]);
    if (month < 1 || month > 12) return '';
    if (year < 100) year += 2000;
    const last = new Date(year, month, 0);
    return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
}

/** ISO date → "04/28" for the expiry box. */
const toMmYy = (iso) => (iso ? `${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '');

const MONTH_BN = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];


/** "থেকে" choices: the shop's suppliers + "বাজার / দোকান থেকে নগদে" (MARKET). A line's supplierId is a number or MARKET. */
export const MARKET = 'market';
/** This device's copy of a half-typed memo (FE only, see Purchase → draftOffer). */
const DRAFT_KEY = 'care-purchase-draft';
const fromLabel = (suppliers, sid, L = (bn) => bn) => (sid === MARKET ? L('বাজার / দোকান থেকে নগদে', 'Market / shop, cash') : suppliers.find((s) => s.id === sid)?.name || '');

function LineForm({
    medicines,
    schemes = [],
    onSave,
    onClose,
    initial,
    limitMonths = 6,
    stockOf,
    lastRateOf,
    lastLotOf,
    batchRequired = true,
    moreCount = 0,
    onAddGlobal,
    suppliers = [],
    guessSupplier,
    onNewSupplier,
    defaultSid = null,
}) {
    const st = useStore();
    const { L } = st;
    // Who it came from — filled by itself (the medicine's usual supplier); changed only when wrong / new.
    // "কার মেমো?" picked on the page → every new line starts with it
    const [sid, setSid] = useState(() => initial?.supplierId ?? defaultSid ?? (initial?.medicineId != null ? (guessSupplier?.(Number(initial.medicineId)) ?? null) : null));
    // one memo = one supplier: when the memo's supplier becomes known after this form opened, the empty line takes it
    // (owner 2026-11-24 memo walk: the 2nd line asked "কার কাছ থেকে" again)
    useEffect(() => {
        if (sid == null && defaultSid != null) setSid(defaultSid);
    }, [defaultSid]); // eslint-disable-line react-hooks/exhaustive-deps
    const mySchemes = sid === MARKET ? [] : schemes.filter((x) => x.supplierId === sid);
    // not in the shop's list yet → the platform master (only this "add" path searches it)
    const masterLeft = onAddGlobal ? masterOf(st).filter((g) => !inShop(medicines, g)) : undefined;
    const [medicineId, setMedicineId] = useState(initial?.medicineId ?? null);
    const med = medicines.find((m) => m.id === Number(medicineId));
    const [unit, setUnit] = useState(initial?.unit ?? null);
    const [sxReason, setSxReason] = useState(initial?.shortExpiry?.reason ?? '');
    const [qty, setQty] = useState(initial?.qty ?? 1);
    const [free, setFree] = useState(initial?.free ?? 0);
    const [batch, setBatch] = useState(initial?.batch ?? '');
    const [expText, setExpText] = useState(toMmYy(initial?.expiry));
    const [mode, setMode] = useState('rate');
    const [value, setValue] = useState(() => {
        if (initial?.rate) return String(Math.round(initial.rate * 100) / 100);
        // Came from a scan (medicine known, no rate yet) → last purchase rate, so staff only confirm it.
        const m0 = initial?.medicineId != null && medicines.find((m) => m.id === Number(initial.medicineId));
        const lr = m0 ? lastRateOf(m0.id, initial.unit || m0.pack[0].unit) : null;
        return lr ? String(Math.round(lr.rate * 100) / 100) : '';
    });
    const [tried, setTried] = useState(false);
    const [creating, setCreating] = useState(!!initial?.newName); // not in the list → new medicine right here (the typed name comes along)
    const [showFree, setShowFree] = useState(!!initial?.free);
    // one-screen form (owner 2026-11-20): "থেকে" is one line when the app knew it; batch hides behind a link when optional
    const [editFrom, setEditFrom] = useState(false);
    const [showBatch, setShowBatch] = useState(!!initial?.batch);
    // a new MRP printed on this delivery (company raised the price) — per the chosen unit, stored per base unit
    const [mrpText, setMrpText] = useState(() => {
        if (!initial?.mrpPerBase || initial?.medicineId == null) return '';
        const m0 = medicines.find((m) => m.id === Number(initial.medicineId));
        return m0 ? String(Math.round(initial.mrpPerBase * unitBase(m0, initial.unit || m0.pack[0].unit) * 100) / 100) : '';
    });
    const [mrpOpen, setMrpOpen] = useState(!!initial?.mrpPerBase);
    /** Bought from the market / a shop → usually 1–2 strips, not a box: start on the strip. */
    const marketUnit = (m) => (m.pack.find((p) => p.unit === 'Strip') || m.pack[0]).unit;
    const qtyRef = useRef(null);
    const expRef = useRef(null);
    // The cursor goes where typing is needed — not into "থেকে" (it is already filled; its list would cover the form):
    // a line filled from a memo / order (qty known) → the expiry box; a NEW line → the quantity (default 1 is rarely
    // right, and a forgotten quantity puts wrong stock in — owner field check 2026-11-20).
    useEffect(() => {
        if (initial?.medicineId == null) return undefined;
        const t = setTimeout(() => {
            const filled = initial.draft || (initial.key != null && !initial.expiry);
            const el = filled ? expRef.current : qtyRef.current;
            el?.focus();
            el?.select?.();
        }, 120);
        return () => clearTimeout(t);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const curUnit = med ? (unit && med.pack.some((p) => p.unit === unit) ? unit : sid === MARKET && !initial?.key ? marketUnit(med) : med.pack[0].unit) : null;
    const last = med ? lastRateOf(med.id, curUnit) : null;

    const pickMed = (m) => {
        setMedicineId(m.id);
        const s0 = sid ?? guessSupplier?.(m.id) ?? null;
        if (sid == null) setSid(s0);
        const u0 = s0 === MARKET ? marketUnit(m) : m.pack[0].unit;
        setUnit(u0);
        const lr = lastRateOf(m.id, u0);
        setValue(lr ? String(Math.round(lr.rate * 100) / 100) : '');
        setMode('rate');
        setFree(0);
        setQty(1);
        setTimeout(() => qtyRef.current?.select(), 60);
    };

    if (!med && creating) {
        return (
            <NewMedicineForm
                initialBrand={initial?.newName || ''}
                onBack={() => setCreating(false)}
                onDone={(id) => {
                    setCreating(false);
                    setMedicineId(id);
                    setValue('');
                    setTimeout(() => qtyRef.current?.select(), 120);
                }}
                onPickMaster={(g) => (setCreating(false), pickMed(onAddGlobal(g)))}
            />
        );
    }

    if (!med) {
        return (
            <div className="space-y-3">
                <MedPicker
                    medicines={medicines}
                    stockOf={stockOf}
                    onPick={pickMed}
                    global={masterLeft}
                    onGlobal={onAddGlobal ? (g) => pickMed(onAddGlobal(g)) : undefined}
                    footer={
                        <LinkButton onClick={() => setCreating(true)} className="mt-2 text-sm">
                            <PlusCircle className="h-4 w-4" /> {L('লিস্টে নেই? এখানেই নতুন ওষুধ যোগ করুন', 'Not in the list? Add a new medicine here')}
                        </LinkButton>
                    }
                />
                <p className="text-xs text-muted">{L('ইনভয়েসের প্রথম লাইন থেকে শুরু করুন। নাম লিখে Enter দিন — তারপর পরিমাণ, দর, ব্যাচ আর মেয়াদ।', 'Start from the first line of the invoice. Type the name and press Enter — then quantity, rate, batch and expiry.')}</p>
                {moreCount > 0 && (
                    <Button variant="outline" className="w-full" onClick={onClose}>
                        {L(`শেষ — ${fmtNum(moreCount)}টি ওষুধ যোগ হয়েছে`, `Done — ${fmtNum(moreCount)} medicines added`)}
                    </Button>
                )}
            </div>
        );
    }

    const base = unitBase(med, curUnit);
    const oldMrpUnit = base * med.mrp;
    const newMrpUnit = mrpOpen ? parseFloat(String(mrpText).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d))) || 0 : 0;
    const mrpChanged = newMrpUnit > 0 && Math.abs(newMrpUnit - oldMrpUnit) >= 0.01;
    const mrpPerUnit = mrpChanged ? newMrpUnit : oldMrpUnit; // checks (loss / % off MRP) use the MRP on THIS box
    const v = parseFloat(value) || 0;
    // Work out the other two price fields from whichever one was entered.
    const rate = mode === 'rate' ? v : mode === 'total' ? (qty ? v / qty : 0) : mrpPerUnit * (1 - v / 100);
    const total = rate * qty;
    const offMrp = mrpPerUnit ? (1 - rate / mrpPerUnit) * 100 : 0;
    const effectiveCostPerBase = (qty + free) * base ? total / ((qty + free) * base) : 0;

    // Supplier scheme for this medicine + unit (still valid).
    const scheme = mySchemes.find((x) => x.medicineId === med.id && x.unit === curUnit && daysUntil(x.validTill) >= 0);
    const schemeFree = scheme ? Math.floor(qty / scheme.buyQty) * scheme.freeQty : 0;

    // Expiry is required (no silent default). Short expiry needs a reason (owner gets an alert).
    const expiry = parseExpiry(expText);
    const expDays = expiry ? daysUntil(expiry) : 999;
    const shortExp = !!expiry && expDays < limitMonths * 30;
    const priceJump = last && rate > last.rate * 1.05;

    // Already expired = can never be bought in (illegal to stock / sell) — no reason makes it OK.
    const expired = !!expiry && expDays < 0;
    const missing = [
        sid == null && L('কার কাছ থেকে', 'From whom'),
        !qty && L('পরিমাণ', 'Quantity'),
        !rate && L('দাম', 'Price'),
        batchRequired && !batch.trim() && L('ব্যাচ নম্বর', 'Batch no.'),
        !expiry && L('মেয়াদ', 'Expiry'),
        expired && L('মেয়াদ শেষ মাল কেনা যাবে না — সাপ্লায়ারকে ফেরত দিন', 'Expired goods cannot be bought — return them to the supplier'),
        shortExp && !expired && !sxReason && L('মেয়াদ কম হওয়ার কারণ', 'Reason for short expiry'),
    ].filter(Boolean);

    const save = (next) => {
        setTried(true);
        if (missing.length) return;
        onSave(
            {
                key: initial?.key ?? Date.now(),
                supplierId: sid,
                fromPo: initial?.fromPo,
                medicineId: med.id,
                name: med.brand,
                unit: curUnit,
                qty,
                free,
                batch: batch.trim(),
                expiry,
                rate,
                total,
                baseQty: qty * base,
                freeBaseQty: free * base,
                costPerBase: effectiveCostPerBase,
                shortExpiry: shortExp ? { days: expDays, reason: sxReason } : null,
                fromScan: initial?.fromScan,
                // new MRP printed on this delivery → the batch carries it; the page updates the price list on save
                ...(mrpChanged ? { mrpPerBase: newMrpUnit / base } : {}),
            },
            next,
        );
    };

    const enterSaves = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            save(!initial?.key);
        }
    };

    return (
        <div className="space-y-3" onKeyDown={enterSaves}>
            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                        {med.brand} {strengthOf(med) && <span className="text-xs font-normal text-muted">{strengthOf(med)}</span>}
                    </div>
                    <div className="text-xs text-muted">
                        {[med.company, med.generic]
                            .filter((x) => x && x !== '—')
                            .map((x) => `${x} · `)
                            .join('')}
                        {L('এখন আছে', 'In stock now')} {humanStock(stockOf(med.id), med.pack)}
                    </div>
                </div>
                {!initial?.key && (
                    <button type="button" onClick={() => setMedicineId(null)} className="min-h-11 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        {L('বদলান', 'Change')}
                    </button>
                )}
            </div>

            {/* থেকে — filled by the app → one line + "বদলান"; the search box only when not known yet or being changed */}
            {sid != null && !editFrom ? (
                <div className="flex min-h-10 items-center gap-2 text-sm">
                    <Truck className="h-4 w-4 shrink-0 text-brand-700" />
                    <span className="min-w-0 flex-1 truncate">
                        <span className="text-muted">{L('থেকে:', 'From:')}</span> <b className="font-medium">{fromLabel(suppliers, sid, L)}</b>
                    </span>
                    <button type="button" onClick={() => setEditFrom(true)} className="min-h-10 shrink-0 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        {L('বদলান', 'Change')}
                    </button>
                </div>
            ) : (
                <Field label={L('থেকে (কার কাছ থেকে এলো)', 'From (who supplied it)')} hint={sid == null ? L('আগে কখনো কেনা হয়নি — একবার বাছলে পরের বার নিজে বসবে', 'Never bought before — pick once and it fills itself next time') : undefined}>
                    <div className={cx(sid == null && tried && 'rounded-xl ring-2 ring-rose-300')}>
                        <ComboPick
                            value={fromLabel(suppliers, sid, L)}
                            autoFocus={editFrom}
                            customHint={L('— নতুন সাপ্লায়ার হিসেবে যোগ করুন', '— add as a new supplier')}
                            placeholder={L('সাপ্লায়ার খুঁজুন', 'Find supplier')}
                            options={[
                                {
                                    value: MARKET,
                                    label: L('বাজার / দোকান থেকে নগদে', 'Market / shop, cash'),
                                    sub: L('দোকানের নাম পরে, ঐচ্ছিক', 'Shop name later, optional'),
                                },
                                ...suppliers.map((s) => ({
                                    value: s.id,
                                    label: s.name,
                                    sub: [s.status === 'connected' ? L('অ্যাপে যুক্ত', 'On the app') : '', s.due > 0 ? L(`বাকি ${taka(s.due)}`, `Due ${taka(s.due)}`) : '', (s.companies || []).slice(0, 3).join(', ')].filter(Boolean).join(' · '),
                                })),
                            ]}
                            onPick={(v, o) => {
                                setEditFrom(false);
                                if (o) setSid(v);
                                else onNewSupplier?.(v, setSid);
                            }}
                        />
                    </div>
                </Field>
            )}

            {/* unit — only when the medicine comes in more than one pack size */}
            {med.pack.length > 1 && (
                <div>
                    <Segmented
                        value={curUnit}
                        onChange={(u) => {
                            setUnit(u);
                            const lr = lastRateOf(med.id, u);
                            if (lr && mode === 'rate') setValue(String(Math.round(lr.rate * 100) / 100));
                        }}
                        // the pack size right on the button ("বক্স · ১০০টা") — no sum to do in the head
                        options={med.pack.map((p) => ({ value: p.unit, label: p.base > 1 ? L(`${unitName(p.unit)} · ${digits(p.base)}টা`, `${unitName(p.unit)} · ${digits(p.base)} pcs`) : unitName(p.unit) }))}
                    />
                </div>
            )}

            <div className="grid grid-cols-2 gap-2">
                <Field label={L(`পরিমাণ (${unitName(curUnit)})`, `Quantity (${unitName(curUnit)})`)}>
                    <Input ref={qtyRef} inputMode="numeric" className="text-lg" value={qty || ''} onChange={(e) => setQty(parseInt(e.target.value || '0', 10))} />
                </Field>
                {showFree || scheme || free > 0 ? (
                    <Field label={L('ফ্রি / বোনাস', 'Free / bonus')}>
                        <Input inputMode="numeric" className="text-lg" value={free || ''} placeholder="০" onChange={(e) => setFree(parseInt(e.target.value || '0', 10))} />
                    </Field>
                ) : (
                    <button type="button" onClick={() => setShowFree(true)} className="mt-6 min-h-11 rounded-xl px-2 text-left text-sm font-medium text-brand-700 hover:bg-brand-50">
                        {L('+ ফ্রি / বোনাস পেয়েছেন?', '+ Got free / bonus?')}
                    </button>
                )}
            </div>

            {scheme && (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900 ring-1 ring-emerald-200">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="flex-1">
                        <b>{L('সাপ্লায়ারের অফার:', 'Supplier offer:')}</b> {scheme.note}
                        <div className="mt-0.5 opacity-80">
                            {schemeFree > 0
                                ? L(`${fmtQty(qty, curUnit)} কিনলে ${fmtQty(schemeFree, curUnit)} ফ্রি পাবেন`, `Buy ${fmtQty(qty, curUnit)}, get ${fmtQty(schemeFree, curUnit)} free`)
                                : L(`আরও ${fmtQty(scheme.buyQty - (qty % scheme.buyQty), curUnit)} নিলে ${fmtQty(scheme.freeQty, curUnit)} ফ্রি`, `Take ${fmtQty(scheme.buyQty - (qty % scheme.buyQty), curUnit)} more for ${fmtQty(scheme.freeQty, curUnit)} free`)}
                        </div>
                    </div>
                    {schemeFree > 0 && free !== schemeFree && (
                        <Button size="sm" variant="soft" className="min-h-11" onClick={() => setFree(schemeFree)}>
                            +{fmtNum(schemeFree)} {L('ফ্রি', 'free')}
                        </Button>
                    )}
                </div>
            )}

            <div>
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-[13px] font-medium text-slate-700">
                    <span>{mode === 'rate' ? L(`দর প্রতি ${unitName(curUnit)}`, `Rate per ${unitName(curUnit)}`) : mode === 'total' ? L('এই লাইনের মোট টাকা', 'Total for this line') : L('MRP থেকে কত % কম', '% below MRP')}</span>
                    <span className="flex gap-2 text-xs font-normal">
                        {[
                            ['rate', L(`প্রতি ${unitName(curUnit)}`, `per ${unitName(curUnit)}`)],
                            ['total', L('মোট টাকা', 'line total')],
                            ['pct', L('MRP থেকে %', '% of MRP')],
                        ]
                            .filter(([m]) => m !== mode)
                            .map(([m, label]) => (
                                <button key={m} type="button" onClick={() => (setMode(m), setValue(''))} className="text-brand-700 underline-offset-2 hover:underline">
                                    {L(`${label} দিয়ে লিখুন`, `Enter as ${label}`)}
                                </button>
                            ))}
                    </span>
                </div>
                <Input
                    inputMode="decimal"
                    className="text-right text-lg"
                    placeholder={mode === 'pct' ? L('যেমন ১২', 'e.g. 12') : mode === 'total' ? L('যেমন ১৫০০', 'e.g. 1500') : L('যেমন ১৫০', 'e.g. 150')}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                />
                {last && (
                    <p className={cx('mt-1 text-xs', priceJump ? 'font-medium text-amber-700' : 'text-muted')}>
                        {last.guess ? (
                            <>{L(`সাধারণ কেনা দাম ধরা আছে ${taka(last.rate)}/${unitName(curUnit)} — মেমোর দর দেখে বদলান`, `Usual buying price ${taka(last.rate)}/${unitName(curUnit)} is filled in — check the memo rate and change it`)}</>
                        ) : (
                            <>
                                {priceJump ? L('⚠ দাম বেড়েছে — ', '⚠ Price went up — ') : ''}{L('আগের বার কিনেছিলেন', 'Last bought at')} {taka(last.rate)}/{unitName(curUnit)}
                                {last.when ? ` (${last.when})` : ''}
                            </>
                        )}
                    </p>
                )}
            </div>

            {/* the company raised the price → the new MRP is printed on this box; most lines never need it */}
            {mrpOpen ? (
                <Field label={L(`বাক্সে ছাপা নতুন MRP (প্রতি ${unitName(curUnit)})`, `New MRP printed on the box (per ${unitName(curUnit)})`)} hint={L(`এখন দোকানে ${taka(oldMrpUnit)} · পুরোনো মাল পুরোনো দামে বিক্রি হবে, এই মাল নতুন দামে`, `Now ${taka(oldMrpUnit)} in shop · old goods sell at the old price, these at the new price`)}>
                    <div className="flex items-center gap-2">
                        <Input inputMode="decimal" className="text-right text-lg" placeholder={String(Math.round(oldMrpUnit * 100) / 100)} value={mrpText} onChange={(e) => setMrpText(e.target.value)} />
                        <button type="button" onClick={() => (setMrpOpen(false), setMrpText(''))} className="min-h-11 shrink-0 px-2 text-sm text-muted hover:text-rose-700">
                            {L('বাদ', 'Remove')}
                        </button>
                    </div>
                </Field>
            ) : (
                <button type="button" onClick={() => setMrpOpen(true)} className="-mt-1 min-h-9 text-sm font-medium text-brand-700 hover:underline">
                    {L('বাক্সে নতুন MRP? (দাম বেড়েছে)', 'New MRP on the box? (price went up)')}
                </button>
            )}

            {/* Expiry always; batch only when the shop wants it (Settings) — then it comes first, as printed on the bill.
                "গতবারের মতো" = this medicine's last batch + expiry (same supplier first): one tap AFTER looking at the
                box — never filled by itself (no guessing batch / expiry). */}
            {(() => {
                const batchField = (
                    <Field key="b" label={batchRequired ? L('ব্যাচ নম্বর', 'Batch no.') : L('ব্যাচ (ঐচ্ছিক)', 'Batch (optional)')}>
                        <Input
                            value={batch}
                            onChange={(e) => setBatch(e.target.value.toUpperCase())}
                            placeholder={L('যেমন NP2501', 'e.g. NP2501')}
                            className={tried && batchRequired && !batch.trim() ? 'border-rose-400' : ''}
                        />
                    </Field>
                );
                const expField = (
                    <Field key="e" label={L('মেয়াদ (মাস/বছর)', 'Expiry (month/year)')} hint={expiry ? L(`${MONTH_BN[Number(expiry.slice(5, 7)) - 1]} ${digits(expiry.slice(0, 4))} পর্যন্ত`, `till ${MONTH_BN[Number(expiry.slice(5, 7)) - 1]} ${digits(expiry.slice(0, 4))}`) : L('শুধু ৪টা সংখ্যা: ০৪২৮', 'Just 4 digits: 0428')}>
                        <MonthYearPick
                            inputRef={expRef}
                            value={expText}
                            onChange={(v) => setExpText(expMask(v))}
                            inputClassName={cx(
                                'h-11 rounded-xl border border-line bg-white px-3 text-center text-[15px] tracking-widest outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100',
                                shortExp ? 'border-amber-400' : tried && !expiry ? 'border-rose-400' : '',
                            )}
                        />
                    </Field>
                );
                if (batchRequired) return <div className="grid grid-cols-2 gap-2">{[batchField, expField]}</div>;
                // optional batch (most shops): expiry alone, batch one tap away
                return showBatch || batch ? (
                    <div className="grid grid-cols-2 gap-2">{[expField, batchField]}</div>
                ) : (
                    <div className="space-y-1">
                        {expField}
                        <button type="button" onClick={() => setShowBatch(true)} className="min-h-9 text-sm font-medium text-brand-700 hover:underline">
                            {L('+ ব্যাচ নম্বর (ঐচ্ছিক)', '+ Batch no. (optional)')}
                        </button>
                    </div>
                );
            })()}
            {(() => {
                const lot = lastLotOf?.(med.id, sid);
                if (!lot || (batch.trim() && expText)) return null;
                // a lot that would already be "short expiry" is most likely the OLD delivery — new goods come with a newer
                // batch; offering it would only lead to the short-expiry reason box
                if (daysUntil(lot.expiry) < limitMonths * 30) return null;
                const same = (!lot.batch || batch.trim() === lot.batch) && expText === toMmYy(lot.expiry);
                if (same) return null;
                return (
                    <button
                        type="button"
                        onClick={() => (setBatch(lot.batch || ''), setExpText(toMmYy(lot.expiry)))}
                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 text-left text-sm ring-1 ring-line hover:bg-brand-50"
                    >
                        <span className="min-w-0">
                            <b>{L('গতবার:', 'Last time:')}</b> {lot.batch ? `${lot.batch} · ` : ''}{L('মেয়াদ', 'Expiry')} {digits(toMmYy(lot.expiry))}
                            <span className="block text-xs text-muted">{L('বাক্সে একই লেখা থাকলে চাপুন', 'Tap if the box shows the same')}</span>
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-brand-700">{L('একই — বসান', 'Same — fill in')}</span>
                    </button>
                );
            })()}
            {shortExp && <ShortExpiryBox days={expDays} months={limitMonths} reason={sxReason} setReason={setSxReason} />}

            {rate > 0 && (
                <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-900">
                    {L('মোট', 'Total')} <b className="tabular-nums">{taka(total)}</b> · {taka(rate)}/{unitName(curUnit)} · {offMrp >= 0 ? L(`MRP থেকে ${pct(offMrp)} কম`, `${pct(offMrp)} below MRP`) : L(`MRP-র চেয়ে ${pct(-offMrp)} বেশি`, `${pct(-offMrp)} above MRP`)} {L('· স্টকে', '· stock')}
                    {L('উঠবে', 'goes up')} <b>{fmtQty((qty + free) * base, med.pack)}</b>
                    {free > 0 && L(` · ফ্রি সহ খরচ ${taka(effectiveCostPerBase)}/${unitName(med.pack[med.pack.length - 1].unit)}`, ` · cost with free ${taka(effectiveCostPerBase)}/${unitName(med.pack[med.pack.length - 1].unit)}`)}
                </p>
            )}
            {rate > mrpPerUnit && mrpPerUnit > 0 && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 ring-1 ring-rose-200">
                    {L(`⚠ দর MRP-র (${taka(mrpPerUnit)}/${unitName(curUnit)}) বেশি — একক বা দাম ঠিক আছে কি? এভাবে বেচলে লোকসান।`, `⚠ Rate is above MRP (${taka(mrpPerUnit)}/${unitName(curUnit)}) — is the unit or price right? Selling like this is a loss.`)}
                </p>
            )}

            {tried && missing.length > 0 && <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-700">{L('বাকি আছে:', 'Still missing:')} {missing.join(', ')}</p>}

            <div className="flex gap-2 pt-1">
                {initial?.key ? (
                    <>
                        <Button variant="outline" className="flex-1" onClick={onClose}>
                            {L('বাতিল', 'Cancel')}
                        </Button>
                        <Button className="flex-[2]" onClick={() => save(false)}>
                            {L('ঠিক আছে', 'OK')}
                        </Button>
                    </>
                ) : (
                    <>
                        <Button variant="outline" className="flex-1" onClick={() => save(false)}>
                            {L('যোগ করে শেষ', 'Add and finish')}
                        </Button>
                        <Button className="flex-[2]" onClick={() => save(true)}>
                            {L('যোগ করে পরেরটা', 'Add and next')} <kbd className="ml-1 rounded bg-white/20 px-1.5 text-xs font-normal">Enter</kbd>
                        </Button>
                    </>
                )}
            </div>
        </div>
    );
}

/** Amber confirm box for short-expiry stock-in (also used by Goods Receive). */
export function ShortExpiryBox({ days, months, reason, setReason }) {
    const { L } = useStore();
    return (
        <div className="space-y-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-300">
            <div className="flex items-start gap-1.5 font-medium">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {days < 0 ? L('মেয়াদ শেষ হয়ে গেছে!', 'Already expired!') : L(`মেয়াদ কম: মাত্র ${fmtNum(days)} দিন বাকি`, `Short expiry: only ${fmtNum(days)} days left`)}{L(` (সীমা ${fmtNum(months)} মাস) — কারণ দিয়ে নিশ্চিত করুন, মালিক খবর পাবেন।`, ` (limit ${fmtNum(months)} months) — give a reason to confirm, the owner will be told.`)}
            </div>
            <Select value={reason} onChange={(e) => setReason(e.target.value)} className="text-sm">
                <option value="">{L('— কারণ বাছুন —', '— pick a reason —')}</option>
                {SHORT_EXPIRY_REASONS.map((r) => (
                    <option key={r}>{r}</option>
                ))}
            </Select>
        </div>
    );
}

/**
 * মাল কেনা — goods came with a memo; write WHAT came. Nobody picks a supplier first (owner, 2026-11-16: "ki ki kinbe
 * ta select korbe"): every line's "থেকে" fills itself — from the order it was filled from, the supplier name read off
 * the memo photo, or the medicine's usual supplier (last bill, else the one carrying its company). The summary splits
 * by supplier (one memo = one supplier; dues never mix): 5 medicines from 3 suppliers → 3 purchases in one tap, each
 * with its own "দিলেন" (default: all on credit) and optional memo number. "বাজার / দোকান থেকে নগদে" is just one more
 * "থেকে" (paid in full unless "কিছু বাকি"). Open orders on top: SMS / phone orders → "এক চাপে ভরুন"; app orders on the
 * way → "শুধু গুনে নিন" (batch + expiry come with them).
 */
export default function Purchase() {
    const st = useStore();
    const {
        suppliers,
        medicines,
        batches = [],
        purchases = [],
        stk_pastPurchases = [],
        savePurchase,
        addCatalogMedicine,
        requests,
        stk_schemes = [],
        stk_recordPayment,
        stk_settings,
        stk_logShortExpiry,
        stk_addSupplier,
        stk_quickSource,
        purchaseOrders = [],
        bl_markReceived,
        stk_supplierTerms = {},
        L,
    } = useStore();
    const batchRequired = batchRequiredOf(stk_settings);
    const stockOf = (id) => batches.filter((b) => b.medicineId === id).reduce((a, b) => a + b.qty, 0);
    const regular = suppliers.filter((s) => s.kind !== 'shop');
    const shops = suppliers.filter((s) => s.kind === 'shop');
    const supOf = (sid) => suppliers.find((s) => s.id === sid);
    // every earlier bill, newest first
    const bills = useMemo(() => [...purchases, ...stk_pastPurchases].filter((p) => p.lines?.length).sort((a, b) => String(b.at).localeCompare(String(a.at))), [purchases, stk_pastPurchases]);
    // Last purchase rate for this medicine (same unit, else converted) — prefilled so staff only confirm it.
    const lastRateOf = (id, unit) => {
        const med = medicines.find((m) => m.id === id);
        if (!med) return null;
        const hit = bills.flatMap((p) => p.lines.filter((l) => l.medicineId === id && l.rate).map((l) => ({ ...l, at: p.at })))[0];
        if (hit) {
            const rate = hit.unit === unit ? hit.rate : (hit.rate / unitBase(med, hit.unit)) * unitBase(med, unit);
            const d = Math.max(0, -daysUntil(String(hit.at).slice(0, 10)));
            return { rate, when: d === 0 ? L('আজ', 'today') : L(`${fmtNum(d)} দিন আগে`, `${fmtNum(d)} days ago`) };
        }
        return med.cost ? { rate: med.cost * unitBase(med, unit), when: L('গড় কেনা দাম', 'average buying price'), guess: !bills.length || !bills.some((p) => p.lines.some((l) => l.medicineId === id)) } : null;
    };
    /** Rate more than 5% above the last purchase (same unit) → { diff, last } for the "↑ ৳X বেশি" mark; same rule as the line form. */
    const priceUpOf = (l) => {
        const lr = l.rate ? lastRateOf(l.medicineId, l.unit) : null;
        return lr && l.rate > lr.rate * 1.05 ? { diff: l.rate - lr.rate, last: lr.rate } : null;
    };
    /** The medicine's usual supplier: the last bill it was on, else a supplier carrying its company (preferred / on the app first). */
    const guessSupplier = (medId) => {
        for (const p of bills) if (regular.some((s) => s.id === p.supplierId) && p.lines.some((l) => l.medicineId === medId)) return p.supplierId;
        const med = medicines.find((m) => m.id === medId);
        const byCo = regular.filter((s) => med?.company && (s.companies || []).includes(med.company));
        return (byCo.find((s) => s.preferred) || byCo.find((s) => s.status === 'connected') || byCo[0])?.id ?? null;
    };
    /**
     * This medicine's last batch + expiry — from this supplier's bills first, then any bill, then the newest batch in
     * stock. Only real batch numbers (not the app's own "B12" / "GRN-…") and only a still-valid expiry. Offered as a
     * one-tap "গতবার" button in the line form, never filled in by itself.
     */
    const lastLotOf = (medId, sid) => {
        const real = (b) => b && !/^(B\d+|GRN-)/.test(b);
        const okExp = (e) => e && daysUntil(e) > 0;
        const rows = bills
            .flatMap((p) =>
                p.lines
                    .filter((l) => l.medicineId === medId && okExp(l.expiry))
                    .map((l) => ({
                        batch: real(l.batch) ? l.batch : '',
                        expiry: l.expiry,
                        at: p.at,
                        sid: p.supplierId,
                    })),
            )
            .sort((a, b) => (b.sid === sid) - (a.sid === sid));
        if (rows[0]) return rows[0];
        const bt = batches.filter((b) => b.medicineId === medId && okExp(b.expiry)).sort((a, b) => b.id - a.id)[0];
        return bt ? { batch: real(bt.batch) ? bt.batch : '', expiry: bt.expiry } : null;
    };
    const nav = useNavigate();
    const months = shortExpiryMonths(stk_settings);
    const [scan, setScan] = useState(false);
    const [scanLoop, setScanLoop] = useState(false); // started from the barcode button → keep scanning pack after pack
    const [invScan, setInvScan] = useState(false);
    const [preset, setPreset] = useState(null);
    const [invoiceDate, setInvoiceDate] = useState(daysFromNow(0)); // the date on the memo (DGDA register / due ageing)
    const [lines, setLines] = useState([]);
    const [adding, setAdding] = useState(false);
    const [formKey, setFormKey] = useState(0);
    // per supplier in the summary: { paid, invoice, method } · MARKET: { shopName, shopPhone, credit, paid, invoice, method }
    const [grp, setGrp] = useState({});
    const g = (sid) => grp[sid] || {};
    const setG = (sid, patch) => setGrp((x) => ({ ...x, [sid]: { ...(x[sid] || {}), ...patch } }));
    const [newSup, setNewSup] = useState(null); // { form, onDone(id) } — a supplier not in the list, added right here
    // after save: what went into stock + who was waiting for it (call / sell) instead of jumping away
    const [done, setDone] = useState(null);

    const total = useMemo(() => lines.reduce((a, l) => a + l.total, 0), [lines]);
    const waiting = requests.filter((r) => r.medicineId && ['requested', 'planned', 'ordered'].includes(r.status));
    // Short-expiry lines (typed or scanned) need a reason before saving — tap the line to give it.
    const needReason = lines.filter((l) => l.shortExpiry && !l.shortExpiry.reason).length;
    // Expired lines (e.g. read by the invoice scan) can never be saved — remove them / return to the supplier.
    const expiredLines = lines.filter((l) => l.expiry && daysUntil(l.expiry) < 0);
    const drafts = lines.filter((l) => l.draft);
    const noFrom = lines.filter((l) => l.supplierId == null).length;
    // one memo = one supplier → the summary is split by supplier
    const groups = useMemo(() => {
        const m = new Map();
        for (const l of lines) m.set(l.supplierId ?? 'none', [...(m.get(l.supplierId ?? 'none') || []), l]);
        // memo discount ("ক্যাশ ডিসকাউন্ট" printed at the bottom of a distributor's memo): ৳ or %, per supplier's part
        return [...m.entries()].map(([sid, ls]) => {
            const gross = ls.reduce((a, l) => a + l.total, 0);
            const gg = grp[sid] || {};
            const dv = parseFloat(gg.disc) || 0;
            const disc = Math.min(gross, gg.discPct ? (gross * dv) / 100 : dv);
            return { sid, lines: ls, gross, disc, total: gross - disc };
        });
    }, [lines, grp]);
    const netTotal = groups.reduce((a, x) => a + x.total, 0);
    /** Pay-by date when something stays due: memo date + the supplier's credit days (Settings → supplier terms; 15 if not set; market 7). */
    const dueOf = (x) => {
        const days = x.sid === MARKET ? 7 : (stk_supplierTerms[x.sid]?.termsDays ?? 15);
        const d = new Date(`${invoiceDate || daysFromNow(0)}T12:00:00`);
        d.setDate(d.getDate() + days);
        return { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, days };
    };
    const ready = groups.filter((x) => x.sid !== 'none');
    // market = paid in full unless "কিছু বাকি"; a supplier = all on credit unless "দিলেন" is set
    const paidOf = (x) => (x.sid === MARKET && !g(MARKET).credit ? x.total : Math.min(parseFloat(g(x.sid).paid) || 0, x.total));
    const needName = groups.some((x) => x.sid === MARKET && g(MARKET).credit && !(g(MARKET).shopName || '').trim());

    // lines from an earlier bill / an order → draft rows: medicine, unit, qty, a rate and "থেকে" are filled; batch +
    // expiry (printed on the new memo) are typed line by line. rate: the bill's, else the last purchase rate.
    const fillFrom = (src, { supplierId, fromPo } = {}) => {
        const now = Date.now();
        const rows = src
            .map((l, i) => {
                const med = medicines.find((m) => m.id === l.medicineId);
                if (!med || lines.some((x) => x.medicineId === l.medicineId)) return null;
                const base = unitBase(med, l.unit);
                const rate = l.rate || lastRateOf(med.id, l.unit)?.rate || 0;
                return {
                    key: now + i + Math.random(), // unique even when several fills run in the same tick (লাগবে থেকে যোগ)
                    supplierId: supplierId ?? guessSupplier(med.id),
                    fromPo,
                    medicineId: med.id,
                    name: med.brand,
                    unit: l.unit,
                    qty: l.qty,
                    free: 0,
                    batch: l.batch || '', // a correction (?redo=) keeps the memo's batch + expiry
                    expiry: l.expiry || null,
                    rate,
                    total: rate * l.qty,
                    baseQty: l.qty * base,
                    freeBaseQty: 0,
                    costPerBase: base ? rate / base : 0,
                    shortExpiry: null,
                    draft: true,
                };
            })
            .filter(Boolean);
        setLines((cur) => [...cur, ...rows]);
        // phone: open the first line's form; desktop: the table is already editable
        if (rows[0] && !window.matchMedia('(min-width: 1024px)').matches) {
            setPreset(rows[0]);
            setFormKey((k) => k + 1);
            setAdding(true);
        }
    };
    // "আগের মতো": the newest bill from a supplier — same medicines, quantities and rates
    const lastBill = bills.find((p) => regular.some((s) => s.id === p.supplierId));
    // Orders whose goods may be what just came: sent by SMS / WhatsApp / phone (fill here) · on the app (count only)
    const [params] = useSearchParams();
    const [usedPo, setUsedPo] = useState([]);
    const openOffApp = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && p.offApp && p.status === 'ordered' && !usedPo.includes(p.id));
    const onWayApp = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && !p.offApp && p.status === 'dispatched');
    const fillFromOrder = (po) => {
        setUsedPo((x) => [...x, po.id]);
        fillFrom(po.lines, { supplierId: po.supplierId, fromPo: po.id });
    };
    // ?po=… from শর্ট লিস্ট "মাল বুঝে নিন": any open order of this shop (the goods came with a memo even if the
    // supplier never pressed "পাঠিয়েছি") · ?med=…&qty=…&sup=… = ordered by phone (no order on the app) → one line
    const linkFilled = useRef(false); // fill once — dev StrictMode runs this effect twice with the same (empty) lines
    useEffect(() => {
        if (linkFilled.current) return;
        linkFilled.current = true;
        const po = purchaseOrders.find((p) => p.pharmacyId === 'shifa' && p.id === params.get('po') && ['ordered', 'dispatched'].includes(p.status));
        if (po) return fillFromOrder(po);
        // ?redo=PUR-… — "ঠিক করে আবার তুলুন" after a wrong bill was cancelled: the same lines, rates, batch, expiry
        const redo = (purchases || []).find((p) => p.id === params.get('redo'));
        if (redo) {
            if (redo.invoice) setMemoNo(redo.invoice);
            return fillFrom(redo.lines.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty, rate: l.rate, batch: l.batch, expiry: l.expiry })), { supplierId: redo.supplierId });
        }
        const med = medicines.find((m) => m.id === Number(params.get('med')));
        if (med) fillFrom([{ medicineId: med.id, unit: med.pack[0].unit, qty: Math.max(1, Number(params.get('qty')) || 1) }], { supplierId: Number(params.get('sup')) || undefined });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    const newSupplier = (name, onDone) => setNewSup({ form: blankSupplier(name), onDone });

    // "কার মেমো?" — optional, once on top: picks the supplier for every line now and every new line after. Left alone,
    // each line still fills its own "থেকে" (owner 2026-11-16: nobody is forced to pick a supplier first).
    const [memoSid, setMemoSid] = useState(null);
    // one memo = one supplier: the first line's supplier becomes the memo's (several suppliers = several saves, like the
    // paper memos; lines from an app order / a photo that name another supplier still save apart by themselves)
    useEffect(() => {
        if (memoSid == null && lines[0]?.supplierId != null) setMemoSid(lines[0].supplierId);
    }, [lines]); // eslint-disable-line react-hooks/exhaustive-deps
    const [memoNo, setMemoNo] = useState(''); // the memo's number read by the photo scan; typed per supplier in the summary
    // "লাগবে থেকে যোগ" (owner 2026-11-23): what the shop needs + what was ordered off the app / by phone → memo lines.
    // An off-app order's lines carry fromPo, so saving the memo closes that order; customers' requests flip to
    // "মাল এসেছে" in savePurchase either way.
    const [needOpen, setNeedOpen] = useState(false);
    const inMemo = useMemo(() => new Set(lines.map((l) => l.medicineId)), [lines]);
    const needN = needCountFor(st, memoSid, inMemo);
    const addFromNeed = (rows) => {
        const groups = new Map();
        for (const r of rows) {
            const g = `${r.poId || ''}|${memoSid ?? r.supplierId ?? ''}`;
            groups.set(g, [...(groups.get(g) || []), r]);
        }
        for (const [g, rs] of groups) {
            const [po, s] = g.split('|');
            if (po) setUsedPo((x) => [...x, po]);
            fillFrom(
                rs.map((r) => ({ medicineId: r.medicineId, unit: r.unit, qty: r.qty })),
                { supplierId: s ? Number(s) : undefined, fromPo: po || undefined },
            );
        }
    };
    const wide =typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches; // desktop = the memo table

    /*
     * A memo half typed is never lost (a customer at the counter, a call, the phone locks): the lines + what was typed
     * for paying stay in this device (FE only — like the POS cart); opening the page again offers "চালিয়ে যান / বাদ দিন".
     */
    const [draftOffer, setDraftOffer] = useState(() => {
        try {
            const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
            return d?.lines?.length ? d : null;
        } catch {
            return null;
        }
    });
    useEffect(() => {
        if (draftOffer) return; // not decided yet → keep the old one as it is
        try {
            if (lines.length) localStorage.setItem(DRAFT_KEY, JSON.stringify({ lines, grp, memoNo, invoiceDate, memoSid, at: Date.now() }));
            else localStorage.removeItem(DRAFT_KEY);
        } catch {
            /* private mode / full storage: the page still works, only the safety copy is missing */
        }
    }, [lines, grp, memoNo, invoiceDate, memoSid, draftOffer]);
    const resumeDraft = () => {
        const d = draftOffer;
        setLines(d.lines);
        setGrp(d.grp || {});
        setMemoNo(d.memoNo || '');
        if (d.invoiceDate) setInvoiceDate(d.invoiceDate);
        setMemoSid(d.memoSid ?? null);
        setDraftOffer(null);
    };
    const dropDraft = () => {
        try {
            localStorage.removeItem(DRAFT_KEY);
        } catch {
            /* nothing to do */
        }
        setDraftOffer(null);
    };
    const [metaOpen, setMetaOpen] = useState(false); // the memo date: one small line in the summary until tapped
    // "কার কাছ থেকে" is asked ONCE: the app fills it per line, the summary shows it per supplier with "বদলান"
    // (owner 2026-11-20: no supplier card on top — the first screen is for what came)
    const fromOptions = [
        { value: MARKET, label: L('বাজার / দোকান থেকে নগদে', 'Market / shop, cash'), sub: L('দোকানের নাম ঐচ্ছিক', 'Shop name optional') },
        ...regular.map((s) => ({
            value: s.id,
            label: s.name,
            sub: [s.status === 'connected' ? L('অ্যাপে যুক্ত', 'On the app') : '', s.due > 0 ? L(`বাকি ${taka(s.due)}`, `Due ${taka(s.due)}`) : ''].filter(Boolean).join(' · '),
        })),
    ];
    /**
     * The summary's "বদলান": every line of one supplier's part goes to another (or to বাজার), with what was typed for that
     * part (paid, memo no, discount). Lines with no supplier yet ('none') are picked the same way.
     */
    const moveGroup = (from, to) => {
        if (from === to || to == null) return;
        setLines((cur) => cur.map((l) => ((l.supplierId ?? 'none') === from ? { ...l, supplierId: to } : l)));
        setGrp((x) => {
            if (!x[from]) return x;
            const n = { ...x, [to]: { ...(x[to] || {}), ...x[from] } };
            delete n[from];
            return n;
        });
        if (memoSid == null || memoSid === from) setMemoSid(to);
    };

    /**
     * Desktop memo table: a cell edit recomputes the line the same way the line form does (total, stock-in base qty,
     * cost per base incl. free, short-expiry flag). `draft` = something the memo still has to give (rate / expiry / batch).
     */
    const recalc = (l, patch = {}) => {
        const n = { ...l, ...patch };
        const med = medicines.find((m) => m.id === n.medicineId);
        const base = med ? unitBase(med, n.unit) : 1;
        const qty = Number(n.qty) || 0;
        const free = Number(n.free) || 0;
        const rate = Number(n.rate) || 0;
        const expiry = 'expText' in patch ? parseExpiry(patch.expText) || null : n.expiry;
        const days = expiry ? daysUntil(expiry) : 999;
        const short = !!expiry && days >= 0 && days < months * 30;
        return {
            ...n,
            qty,
            free,
            rate,
            expiry,
            total: rate * qty,
            baseQty: qty * base,
            freeBaseQty: free * base,
            costPerBase: (qty + free) * base ? (rate * qty) / ((qty + free) * base) : 0,
            shortExpiry: short ? { days, reason: l.shortExpiry?.reason || '' } : null,
            draft: !(qty > 0 && rate > 0 && expiry && (!batchRequired || String(n.batch || '').trim())),
        };
    };
    const editLine = (key, patch) => setLines((cur) => cur.map((l) => (l.key === key ? recalc(l, patch) : l)));
    const [focusKey, setFocusKey] = useState(null);
    useEffect(() => {
        if (focusKey == null) return;
        const el = document.querySelector(`[data-qty="${focusKey}"]`);
        el?.focus();
        el?.select?.();
    }, [focusKey]);
    /** Desktop: name → Enter adds a row (last rate filled) and the cursor jumps to its quantity. */
    const addMed = (id, u) => {
        const med = medicines.find((m) => m.id === Number(id));
        if (!med) return;
        const from = memoSid ?? guessSupplier(med.id);
        // from the market / a shop it is usually 1–2 strips → start on the strip (a box from a distributor)
        const unit = u && med.pack.some((p) => p.unit === u) ? u : from === MARKET ? (med.pack.find((p) => p.unit === 'Strip') || med.pack[0]).unit : med.pack[0].unit;
        const key = Date.now();
        const line = recalc({
            key,
            supplierId: from,
            medicineId: med.id,
            name: med.brand,
            unit,
            qty: 1,
            free: 0,
            batch: '',
            expiry: null,
            rate: lastRateOf(med.id, unit)?.rate || 0,
        });
        setLines((cur) => [line, ...cur]);
        setFocusKey(key);
    };
    /** Search box options: an exact barcode → that pack; else the ranked name search (brand, generic, Bangla …). */
    const medSearch = (q) => {
        const t = String(q || '').trim();
        if (!t) return [];
        const bc = barcodes.find((b) => b.code === t);
        const hits = bc ? medicines.filter((m) => m.id === bc.medicineId) : searchMeds(medicines, t, { limit: 30 });
        // the memo's supplier picked → what they bring comes first; the rest stays (never hidden — the memo is the proof),
        // tagged with who usually brings it, so a line from another memo is easy to notice
        const memoSup = memoSid != null && memoSid !== MARKET ? memoSid : null;
        const mine = (m) => memoSup == null || suppliesMed(st, memoSup, m);
        const ordered = memoSup == null ? hits : [...hits.filter(mine), ...hits.filter((m) => !mine(m))];
        const shopRows = ordered.map((m) => {
            const usual = !mine(m) ? supOf(guessSupplier(m.id))?.name : null;
            return {
                value: `${m.id}|${bc?.unit || ''}`,
                label: `${m.brand}${strengthOf(m) ? ` ${strengthOf(m)}` : ''}`,
                sub:
                    [m.company, m.generic].filter((x) => x && x !== '—').join(' · ') +
                    L(` · আছে ${humanStock(stockOf(m.id), m.pack)}`, ` · in stock ${humanStock(stockOf(m.id), m.pack)}`) +
                    (usual ? L(` · সাধারণত ${usual} থেকে`, ` · usually from ${usual}`) : memoSup != null && !mine(m) ? L(' · এই সাপ্লায়ার আগে দেননি', ' · not supplied by this supplier before') : ''),
            };
        });
        if (bc || shopRows.length >= 8) return shopRows;
        // not (or barely) in the shop's own list → the platform's medicine list, so a new medicine is one tap
        const fromMaster = searchMeds(
            masterOf(st).filter((g) => !inShop(medicines, g)),
            t,
            { limit: 8 - shopRows.length },
        ).map((g) => ({
            value: `g:${g.id}`,
            label: `${g.brand}${strengthOf(g) ? ` ${strengthOf(g)}` : ''}`,
            sub: L(`${[g.company, g.generic].filter((x) => x && x !== '—').join(' · ')} · নতুন — আপনার ওষুধের লিস্টে যোগ হবে`, `${[g.company, g.generic].filter((x) => x && x !== '—').join(' · ')} · new — will be added to your medicine list`),
        }));
        return [...shopRows, ...fromMaster];
    };
    /** Picked from the search: desktop → a row in the table (cursor to its quantity); phone → the line form. */
    const [pendingMed, setPendingMed] = useState(null); // just added from the platform list → a row once the store has it
    useEffect(() => {
        if (pendingMed != null && medicines.some((m) => m.id === pendingMed)) {
            addMed(pendingMed);
            setPendingMed(null);
        }
    }, [medicines, pendingMed]); // eslint-disable-line react-hooks/exhaustive-deps
    /**
     * The same medicine typed twice: never add the quantities together by itself — two batches / expiries mixed into one
     * line make the expiry list wrong. Ask: open the earlier line (same batch → raise its quantity) or a new line.
     */
    const askDup = async (id) => {
        const ex = lines.find((l) => l.medicineId === Number(id));
        if (!ex) return true;
        const fresh = await confirmAsk({
            title: L(`${ex.name} আগেই লিস্টে আছে`, `${ex.name} is already in the list`),
            body: L('একই ব্যাচ আর মেয়াদ হলে আগের লাইনেই পরিমাণ বাড়ান। বাক্সে আলাদা ব্যাচ বা মেয়াদ থাকলে নতুন লাইন দিন — দুই ব্যাচ এক লাইনে মিশলে মেয়াদের হিসাব ভুল হয়।', 'Same batch and expiry? Raise the quantity on the earlier line. A different batch or expiry on the box needs a new line — mixing two batches in one line breaks the expiry count.'),
            confirmText: L('নতুন লাইন (আলাদা ব্যাচ)', 'New line (different batch)'),
            cancelText: L('আগের লাইনটা খুলুন', 'Open the earlier line'),
            tone: 'default',
        });
        if (!fresh) {
            if (wide) {
                const el = document.querySelector(`[data-qty="${ex.key}"]`);
                el?.focus();
                el?.select?.();
            } else openForm(ex);
        }
        return fresh;
    };
    const pickMed = async (v) => {
        if (!String(v).startsWith('g:') && !(await askDup(String(v).split('|')[0]))) return;
        if (String(v).startsWith('g:')) {
            const g0 = masterOf(st).find((x) => `g:${x.id}` === v);
            if (!g0) return;
            const id = addCatalogMedicine(medFromGlobal(g0)); // into "আমার ওষুধ" now, then into this memo
            if (wide) setPendingMed(id);
            else openForm({ medicineId: id });
            return;
        }
        const [id, unit] = String(v).split('|');
        if (wide) addMed(id, unit || undefined);
        else openForm({ medicineId: Number(id), unit: unit || undefined });
    };
    /** The memo number for a supplier's part: typed in its summary box, else the one the photo scan read (memo's supplier). */
    const invoiceOf = (sid) => ('invoice' in g(sid) ? g(sid).invoice : groups.length <= 1 || sid === memoSid ? memoNo : '');
    /** "থেকে" under a line only when it says something: not picked yet, or not the memo's supplier. */
    const showFrom = (l) => l.supplierId == null || (memoSid != null ? l.supplierId !== memoSid : groups.length > 1);

    /** Same supplier + same memo number already saved → that bill (the same memo typed in twice). */
    const dupOf = (sid, invoice) => {
        const no = String(invoice || '')
            .trim()
            .toLowerCase();
        if (!no || sid === MARKET || sid === 'none') return null;
        return (
            bills.find(
                (p) =>
                    p.supplierId === sid &&
                    String(p.invoice || '')
                        .trim()
                        .toLowerCase() === no,
            ) || null
        );
    };

    const save = async () => {
        if (expiredLines.length || noFrom) return;
        const dups = ready.map((x) => ({ x, d: dupOf(x.sid, invoiceOf(x.sid)) })).filter((r) => r.d);
        if (
            dups.length &&
            !(await confirmAsk({
                title: L('এই মেমো আগেই তোলা হয়েছে', 'This memo is already entered'),
                body: dups.map(({ x, d }) => L(`${supOf(x.sid)?.name} · মেমো ${invoiceOf(x.sid)} — ${fmtDate(d.at)}-এ ${taka(d.total)}`, `${supOf(x.sid)?.name} · memo ${invoiceOf(x.sid)} — ${taka(d.total)} on ${fmtDate(d.at)}`)).join('\n') + L('\nআবার তুললে স্টক আর বাকি দুইবার বাড়বে।', '\nSaving again adds the stock and due twice.'),
                confirmText: L('তবুও সেভ করুন', 'Save anyway'),
                tone: 'danger',
            }))
        )
            return;
        // a new MRP printed on this delivery → the price list first (old batches keep the old printed MRP — "নতুন ব্যাচে"),
        // so the new batches below are stocked at the new price (same rule as Stock → Price update)
        const mrpChanges = [...new Map(ready.flatMap((x) => x.lines).filter((l) => l.mrpPerBase).map((l) => [l.medicineId, l])).values()]
            .map((l) => ({ medicineId: l.medicineId, brand: l.name, old: medicines.find((m) => m.id === l.medicineId)?.mrp, new: l.mrpPerBase }))
            .filter((c) => c.old == null || Math.abs(c.new - c.old) > 1e-6);
        if (mrpChanges.length) st.applyPriceUpdate({ company: 'মাল কেনার মেমো', changes: mrpChanges, scope: 'new_batches', note: 'কেনার সময় বাক্সে নতুন MRP' });
        // who was waiting for what just came in — shown on the "এসেছে" card (snapshot before the save marks them received)
        const got = new Set(ready.flatMap((x) => x.lines.map((l) => l.medicineId)));
        const waitingNow = waiting.filter((r) => got.has(r.medicineId) && r.customer && r.customer !== '—' && (r.customer !== 'Walk-in' || r.phone));
        let saved = 0;
        const money = []; // per supplier: what was paid, from where, and what we owe them now (shown on the saved card)
        // one purchase per supplier (its own due / memo / payment) — one tap for all
        for (const x of ready) {
            const market = x.sid === MARKET;
            const gg = g(x.sid);
            const sid = market ? stk_quickSource({ name: gg.shopName || '', phone: gg.shopPhone || '' }) : x.sid;
            const paid = paidOf(x);
            const fromPocket = gg.method === 'owner';
            const method = fromPocket ? 'cash' : gg.method || 'Cash';
            if (fromPocket && paid > 0) st.fin_ownerEntry({ type: 'capital', account: 'cash', amount: paid, note: `সাপ্লায়ারকে মালিক নিজের পকেট থেকে দিলেন${invoiceOf(x.sid) ? ` — মেমো ${invoiceOf(x.sid)}` : ''}`, silent: true });
            const id = savePurchase({
                supplierId: sid,
                invoice: invoiceOf(x.sid) || (market ? 'নগদ মেমো' : ''),
                invoiceDate: invoiceDate || undefined,
                // the memo discount lowers what each medicine really cost (profit stays true)
                lines: x.disc ? x.lines.map((l) => ({ ...l, costPerBase: l.costPerBase * (x.total / x.gross) })) : x.lines,
                total: x.total,
                ...(x.disc ? { gross: x.gross, discount: x.disc } : {}),
                ...(x.total - paid > 0.5 ? { dueDate: dueOf(x).date } : {}),
                paid,
                method,
                pocket: fromPocket, // paid from the owner's pocket — not from the drawer
            });
            if (!id) return;
            saved += 1;
            {
                const acc = (st.stk_accounts || []).find((a) => a.id === method || (method === 'Cash' && a.id === 'cash'));
                const prevDue = market ? 0 : (st.suppliers || []).find((y) => y.id === sid)?.due || 0; // before this save
                money.push({
                    name: market ? gg.shopName || L('বাজার / দোকান', 'Market / shop') : (st.suppliers || []).find((y) => y.id === sid)?.name || '',
                    total: x.total,
                    paid,
                    from: paid > 0 ? (fromPocket ? L('মালিকের পকেট', 'owner’s pocket') : acc?.name || L('ক্যাশ', 'Cash')) : null,
                    owe: market ? Math.max(0, x.total - paid) : Math.round((prevDue + x.total - paid) * 100) / 100,
                    market,
                });
            }
            [...new Set(x.lines.map((l) => l.fromPo).filter(Boolean))].forEach((po) => bl_markReceived(po, id)); // that order is done
            // savePurchase already nets the paid part from the due; here we only log the cash/bank movement.
            if (paid > 0)
                stk_recordPayment({
                    dir: 'out',
                    partyType: 'supplier',
                    partyId: sid,
                    amount: paid,
                    method,
                    ref: id,
                    note: market ? 'বাজার / দোকান থেকে কেনা' : 'কেনার সময় টাকা দেওয়া',
                    adjustDue: false,
                    silent: true,
                    pocket: fromPocket, // owner's own pocket — the drawer count leaves it out
                });
            const sx = x.lines.filter((l) => l.shortExpiry);
            if (sx.length)
                stk_logShortExpiry({
                    source: 'purchase',
                    ref: id,
                    rows: sx.map((l) => ({
                        medicineId: l.medicineId,
                        batch: l.batch,
                        expiry: l.expiry,
                        reason: l.shortExpiry.reason,
                    })),
                });
        }
        // "এসেছে" card instead of jumping to the stock page; the page is cleared for the next memo
        setDone({
            saved,
            total: netTotal,
            lines: ready.flatMap((x) => x.lines).map((l) => ({ key: l.key, name: l.name, qty: l.qty + (l.free || 0), unit: l.unit, newMrp: !!l.mrpPerBase })),
            waiting: waitingNow,
            mrp: mrpChanges.length,
            money,
        });
        setLines([]);
        setGrp({});
        setMemoNo('');
        setMemoSid(null);
        setInvoiceDate(daysFromNow(0));
        setMetaOpen(false);
    };
    const openForm = (p = null) => {
        setPreset(p);
        setScanLoop(false);
        setAdding(true);
    };
    // computer keyboard (both AI chats asked for it): "/" → the medicine search · Ctrl+S → save (when nothing is missing)
    useEffect(() => {
        const onKey = (e) => {
            const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
            if (e.key === '/' && !typing) {
                e.preventDefault();
                document.querySelector('input[aria-label="ওষুধ খুঁজে যোগ করুন"]')?.focus();
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault(); // never the browser's "save page"
                if (lines.length && !blocker) save();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });
    const linesText = (ls) =>
        ls
            .map((l) => medicines.find((m) => m.id === l.medicineId)?.brand)
            .filter(Boolean)
            .slice(0, 3)
            .join(', ') + (ls.length > 3 ? ` +${fmtNum(ls.length - 3)}` : '');

    // ONE line on why save is still off (the red cells / cards show where)
    const blocker = !lines.length
        ? L('কিছু যোগ হয়নি', 'Nothing added')
        : expiredLines.length
          ? L(`মেয়াদ শেষ মাল কেনা যাবে না — ${expiredLines.map((l) => l.name).join(', ')} সরিয়ে ফেরত দিন`, `Expired goods cannot be bought — remove ${expiredLines.map((l) => l.name).join(', ')} and return them`)
          : noFrom
            ? L(`${fmtNum(noFrom)}টা লাইনে “কার কাছ থেকে” বাছা হয়নি — নিচে মোটের ঘরে বাছুন`, `${fmtNum(noFrom)} lines have no “from whom” — pick it in the total box below`)
            : drafts.length
              ? L(`${fmtNum(drafts.length)}টা লাইনে দাম / মেয়াদ বাকি — লাল ঘরগুলো দেখুন`, `${fmtNum(drafts.length)} lines still need price / expiry — see the red boxes`)
              : needReason
                ? L(`${fmtNum(needReason)}টা লাইনে মেয়াদ কম — ওষুধের নামে চাপ দিয়ে কারণ দিন`, `${fmtNum(needReason)} lines have short expiry — tap the medicine name and give a reason`)
                : needName
                  ? L('বাকি রাখলে উপরে দোকানের নাম দিন', 'On credit? Give the shop name above')
                  : null;

    return (
        <div className="mx-auto max-w-4xl lg:max-w-6xl 2xl:max-w-7xl">
            <PageHeader
                title={L('মাল কেনা', 'Purchase')}
                en="New Purchase"
                // goods + memo in hand (owner 2026-11-24: named against "অর্ডার দিন" = goods not here yet)
                subtitle={
                    <>
                        {L('মাল আর মেমো হাতে আছে — তুলুন, সেভ করলেই স্টক বাড়বে। মাল এখনো আসেনি →', 'Goods and memo in hand — enter them, stock goes up on save. Goods not here yet →')}{" "}
                        <Link to="/pharmacy/buy-list" className="font-semibold text-brand-700 underline">
                            {L('অর্ডার দিন', 'Order')}
                        </Link>
                    </>
                }
                // phone: one "কাজ ▾" menu (the first screen is for the memo); wide screen: the two links as buttons
                actions={
                    <PageActions
                        inline={2}
                        items={[
                            { label: L('আগের কেনা', 'History'), icon: History, to: '/pharmacy/purchase-history' },
                            { label: L('অর্ডার দিন', 'Order from suppliers'), icon: Truck, to: '/pharmacy/buy-list' },
                        ]}
                    />
                }
            />

            <div className="grid gap-4 2xl:grid-cols-[1fr_340px]">
                <div className="space-y-3">
                    {/* what came: the photo (main way in on a phone), one search for name / barcode, the lines right under.
                        Who it came from, the memo number and date live in the summary below — asked once, filled by the app. */}
                    <Card data-tour="purchase-lines" className="space-y-3 p-3">
                        {/* a memo left half typed (customer came, phone locked…) — one tap to carry on */}
                        {draftOffer && !lines.length && (
                            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
                                <History className="h-5 w-5 shrink-0 text-amber-700" />
                                <div className="min-w-0 flex-1 basis-[calc(100%-2.5rem)] text-sm text-amber-900 sm:basis-auto">
                                    <b>{L('আধা-তোলা মেমো আছে', 'Half-entered memo')}</b> — {L(`${fmtNum(draftOffer.lines.length)}টা ওষুধ`, `${fmtNum(draftOffer.lines.length)} medicines`)} · {taka(Math.round(draftOffer.lines.reduce((a, l) => a + (l.total || 0), 0)))}
                                    <span className="block text-xs text-amber-800">
                                        {draftOffer.lines
                                            .slice(0, 3)
                                            .map((l) => l.name)
                                            .join(', ')}
                                        {draftOffer.lines.length > 3 ? ` +${fmtNum(draftOffer.lines.length - 3)}` : ''}
                                    </span>
                                </div>
                                <div className="ml-auto flex gap-2">
                                    <Button size="sm" onClick={resumeDraft}>
                                        {L('চালিয়ে যান', 'Continue')}
                                    </Button>
                                    <Button size="sm" variant="ghost" onClick={dropDraft}>
                                        {L('বাদ দিন', 'Discard')}
                                    </Button>
                                </div>
                            </div>
                        )}
                        {/* phone: the photo is the main way in */}
                        <Button size="lg" className="w-full lg:hidden" onClick={() => setInvScan(true)}>
                            <Camera className="h-5 w-5" /> {L('মেমোর ছবি তুলুন — AI লাইন বসাবে', 'Take a memo photo — AI fills the lines')}
                        </Button>
                        <div className="flex items-center gap-2">
                            <div className="min-w-0 flex-1">
                                <ComboPick
                                    value=""
                                    options={medSearch}
                                    placeholder={L('ওষুধের নাম বা বারকোড — লিখে Enter', 'Medicine name or barcode — type and Enter')}
                                    customHint={L('— নতুন ওষুধ হিসেবে যোগ করুন', '— add as a new medicine')}
                                    onPick={(v, o) => (o ? pickMed(v) : openForm({ newName: v }))}
                                    aria-label="ওষুধ খুঁজে যোগ করুন"
                                    autoFocus={wide}
                                />
                            </div>
                            <div className="hidden lg:block">
                                <Button variant="outline" className="h-11" onClick={() => setInvScan(true)}>
                                    <Camera className="h-4 w-4" /> {L('মেমোর ছবি', 'Memo photo')}
                                </Button>
                            </div>
                            <Button variant="outline" className="h-11 w-11 shrink-0 px-0" onClick={() => setScan(true)} aria-label={L('ক্যামেরায় বারকোড স্ক্যান', 'Scan barcode with camera')} title={L('ক্যামেরায় বারকোড স্ক্যান', 'Scan barcode with camera')}>
                                <ScanLine className="h-4 w-4" />
                            </Button>
                        </div>

                        {/* one-tap fills — only while nothing is typed yet */}
                        {!lines.length && (onWayApp.length > 0 || openOffApp.length > 0 || lastBill) && (
                            <div className="space-y-1.5">
                                <div className="text-xs font-medium text-muted">{L('এক চাপে ভরুন', 'Fill in one tap')}</div>
                                <div className="flex flex-wrap gap-2">
                                    {onWayApp.length > 0 && (
                                        <Link
                                            to="/pharmacy/buy-list?tab=receive"
                                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-sky-50 px-3 text-sm text-sky-900 ring-1 ring-sky-200 hover:bg-sky-100"
                                            title={L('অ্যাপের অর্ডার — ব্যাচ-মেয়াদ সাথেই আসে, শুধু গুনে নিন', 'App order — batch and expiry come with it, just count')}
                                        >
                                            <Truck className="h-4 w-4" /> {L(`অ্যাপে মাল এসেছে (${fmtNum(onWayApp.length)}) — গুনে নিন`, `Goods came on the app (${fmtNum(onWayApp.length)}) — count them`)}
                                        </Link>
                                    )}
                                    {openOffApp.map((po) => (
                                        <button
                                            key={po.id}
                                            type="button"
                                            onClick={() => fillFromOrder(po)}
                                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-emerald-50 px-3 text-sm text-emerald-900 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                            title={linesText(po.lines)}
                                        >
                                            <Truck className="h-4 w-4" /> {L(`${supOf(po.supplierId)?.name || 'সাপ্লায়ার'}-এর অর্ডার ${po.id}`, `Order ${po.id} of ${supOf(po.supplierId)?.name || 'supplier'}`)}
                                        </button>
                                    ))}
                                    {lastBill && (
                                        <button
                                            type="button"
                                            onClick={() => fillFrom(lastBill.lines, { supplierId: lastBill.supplierId })}
                                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-brand-50 px-3 text-sm text-brand-900 ring-1 ring-brand-200 hover:bg-brand-100"
                                            title={linesText(lastBill.lines)}
                                        >
                                            <History className="h-4 w-4" /> {L('আগের মতো —', 'Same as last —')} {supOf(lastBill.supplierId)?.name}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* what the shop needs / ordered off the app — one small button, the list opens in a drawer */}
                        {needN > 0 && (
                            <button
                                type="button"
                                onClick={() => setNeedOpen(true)}
                                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-violet-50 px-3 text-sm text-violet-900 ring-1 ring-violet-200 hover:bg-violet-100"
                            >
                                <Sparkles className="h-4 w-4" /> {L(`লাগবে থেকে যোগ (${fmtNum(needN)})`, `Add from needed (${fmtNum(needN)})`)}
                            </button>
                        )}

                        {/* phone: cards, tap a line → its form */}
                        <div className="lg:hidden">
                            {!lines.length ? (
                                <EmptyState icon={PackagePlus} compact title={L('এখনো কিছু যোগ হয়নি', 'Nothing added yet')} text={L('মেমোর ছবি দিন, অথবা ওষুধের নাম লিখুন', 'Add a memo photo, or type a medicine name')} />
                            ) : (
                                <ul className="space-y-2">
                                    {lines.map((l) => (
                                        <li key={l.key} className="flex items-start gap-3 rounded-xl border border-line p-3">
                                            <button type="button" onClick={() => openForm(l)} className="min-w-0 flex-1 text-left" aria-label={L(`${l.name} বদলান`, `Change ${l.name}`)}>
                                                <div className="font-medium">{l.name}</div>
                                                <div className="text-xs text-muted">
                                                    {fmtQty(l.qty, l.unit)} × {taka(l.rate)}
                                                    {l.free > 0 && <span className="ml-1 text-emerald-700">+{fmtNum(l.free)} {L('ফ্রি', 'free')}</span>}
                                                    {' · '}{L('মেয়াদ', 'Expiry')} {l.expiry ? fmtDate(l.expiry) : '—'}
                                                    {l.batch ? L(` · ব্যাচ ${l.batch}`, ` · batch ${l.batch}`) : ''}
                                                </div>
                                                {showFrom(l) && (
                                                    <div className={cx('mt-0.5 text-xs', l.supplierId == null ? 'font-medium text-rose-700' : 'text-brand-800')}>
                                                        {l.supplierId == null ? L('কার কাছ থেকে? চাপুন', 'From whom? Tap') : L(`থেকে: ${fromLabel(suppliers, l.supplierId)}`, `From: ${fromLabel(suppliers, l.supplierId, L)}`)}
                                                    </div>
                                                )}
                                                <PriceUp up={priceUpOf(l)} />
                                                {l.mrpPerBase && (
                                                    <Badge tone="blue" className="mt-1">
                                                        {L('নতুন MRP', 'New MRP')}
                                                    </Badge>
                                                )}
                                                {(l.draft || (l.shortExpiry && !l.shortExpiry.reason)) && (
                                                    <Badge tone="red" className="mt-1">
                                                        {l.draft ? L('দাম / মেয়াদ দিন — চাপুন', 'Give price / expiry — tap') : L('মেয়াদ কম — কারণ দিন', 'Short expiry — give reason')}
                                                    </Badge>
                                                )}
                                            </button>
                                            <div className="text-right font-semibold tabular-nums">{taka(l.total)}</div>
                                            <button
                                                aria-label={L(`${l.name} মুছুন`, `Remove ${l.name}`)}
                                                onClick={() => setLines(lines.filter((x) => x.key !== l.key))}
                                                className="-my-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        {/* desktop: the memo as a table — type straight into the cells, Tab to the next */}
                        <div className="hidden lg:block">
                            <MemoTable
                                lines={lines}
                                medicines={medicines}
                                suppliers={suppliers}
                                showFrom={showFrom}
                                batchRequired={batchRequired}
                                editLine={editLine}
                                openForm={openForm}
                                remove={(key) => setLines((cur) => cur.filter((x) => x.key !== key))}
                                priceUpOf={priceUpOf}
                                changeUnit={(l, u) => {
                                    const med = medicines.find((m) => m.id === l.medicineId);
                                    const lr = lastRateOf(med.id, u);
                                    editLine(l.key, { unit: u, rate: lr?.rate ?? (l.rate / unitBase(med, l.unit)) * unitBase(med, u), rateText: undefined });
                                }}
                            />
                        </div>
                    </Card>
                    {/* unknown-medicine requests live on রিকোয়েস্ট / স্টক — not here, where the shop is entering a memo */}
                    {waiting.length > 0 && (
                        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                            {L('কাস্টমার অপেক্ষায়:', 'Customers waiting:')} {[...new Set(waiting.map((r) => (r.customer && r.customer !== '—' && r.customer !== 'Walk-in' ? `${r.name} (${r.customer})` : r.name)))].join(', ')} {L('— মাল উঠলেই তাঁরা নিজে খবর পাবেন।', '— they get told automatically once stock is in.')}
                        </p>
                    )}
                </div>

                {/* ③ pay + save — split by supplier (dues never mix); hidden until something is added */}
                {lines.length > 0 && (
                    <Card className="h-fit space-y-3 p-4 2xl:sticky 2xl:top-24">
                        <div className="flex items-baseline justify-between">
                            <h3 className="font-semibold">{L('মোট', 'Total')} {groups.length > 1 && <span className="text-xs font-normal text-muted">{L(`· ${fmtNum(groups.length)} জায়গা থেকে`, `· from ${fmtNum(groups.length)} places`)}</span>}</h3>
                            <span className="text-xl font-bold tabular-nums">{taka(netTotal)}</span>
                        </div>
                        {/* the memo's date: today unless the memo says otherwise — one small line until tapped */}
                        <div className="text-xs text-muted">
                            {metaOpen ? (
                                <div className="w-[170px]">
                                    <Input type="date" autoFocus value={invoiceDate} max={daysFromNow(0)} onChange={(e) => setInvoiceDate(e.target.value)} className="h-10 text-sm" aria-label={L('মেমোর তারিখ', 'Memo date')} />
                                </div>
                            ) : (
                                <button type="button" onClick={() => setMetaOpen(true)} className="min-h-9 rounded-lg text-left hover:text-brand-700">
                                    <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
                                    {L('মেমোর তারিখ:', 'Memo date:')} {invoiceDate === daysFromNow(0) ? L('আজ', 'Today') : fmtDate(invoiceDate)} · <span className="font-medium text-brand-700">{L('বদলান', 'Change')}</span>
                                </button>
                            )}
                        </div>
                        {/* scroll-mb: a field getting focus (মেমো নং, কত দিলেন) stops above the sticky save bar, never under it */}
                        <div className={cx('grid gap-3 [&_input]:scroll-mb-40 [&_button]:scroll-mb-40', groups.length > 1 && 'md:grid-cols-2 2xl:grid-cols-1')}>
                            {groups.map((x) => (
                                <SupplierSummary
                                    key={x.sid}
                                    x={x}
                                    sup={x.sid === MARKET || x.sid === 'none' ? null : supOf(x.sid)}
                                    v={g(x.sid)}
                                    set={(p) => setG(x.sid, p)}
                                    paid={x.sid === 'none' ? 0 : paidOf(x)}
                                    shops={shops}
                                    many={groups.length > 1}
                                    due={dueOf(x)}
                                    invoice={invoiceOf(x.sid)}
                                    dup={dupOf(x.sid, invoiceOf(x.sid))}
                                    fromOptions={fromOptions}
                                    onMove={(to) => moveGroup(x.sid, to)}
                                    onNewSupplier={(name) => newSupplier(name, (id) => moveGroup(x.sid, id))}
                                    L={L}
                                />
                            ))}
                        </div>
                    </Card>
                )}
            </div>

            {/* save — stuck to the bottom of the screen, so a long memo never needs a scroll to reach it */}
            {lines.length > 0 && (
                <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-20 mt-3 lg:bottom-3">
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-line backdrop-blur dark:bg-slate-900/95">
                        <div className="min-w-0 flex-1">
                            <div className="text-xs text-muted">
                                {L(`${fmtNum(lines.length)}টা ওষুধ`, `${fmtNum(lines.length)} medicines`)}{groups.some((x) => x.disc) ? L(` · ছাড় ${taka(Math.round(groups.reduce((a, x) => a + x.disc, 0)))}`, ` · discount ${taka(Math.round(groups.reduce((a, x) => a + x.disc, 0)))}`) : ''}
                            </div>
                            {blocker ? <div className="truncate text-sm font-medium text-rose-700">{blocker}</div> : <div className="text-lg font-bold tabular-nums">{taka(netTotal)}</div>}
                        </div>
                        <Button data-tour="purchase-save" size="lg" className="shrink-0" disabled={!!blocker} onClick={save}>
                            {ready.length > 1 ? L(`${fmtNum(ready.length)}টা কেনা সেভ করুন`, `Save ${fmtNum(ready.length)} purchases`) : L('কেনা সেভ করুন', 'Save purchase')}
                        </Button>
                    </div>
                </div>
            )}

            {needOpen && <NeedDrawer open onClose={() => setNeedOpen(false)} memoSid={memoSid} inMemo={inMemo} onAdd={addFromNeed} />}

            {/* short add-line form beside the purchase → Drawer (LineForm keeps its own বাতিল / যোগ buttons) */}
            <Drawer open={adding} onClose={() => setAdding(false)} title={preset?.key ? L('লাইন বদলান', 'Change line') : L(`ওষুধ যোগ করুন${lines.length ? ` · ${fmtNum(lines.length)}টি হয়েছে` : ''}`, `Add medicine${lines.length ? ` · ${fmtNum(lines.length)} added` : ''}`)}>
                {adding && (
                    <LineForm
                        key={`${preset?.key || preset?.code || 'manual'}-${formKey}`}
                        initial={preset}
                        limitMonths={months}
                        medicines={medicines}
                        schemes={stk_schemes}
                        stockOf={stockOf}
                        lastRateOf={lastRateOf}
                        lastLotOf={lastLotOf}
                        batchRequired={batchRequired}
                        moreCount={lines.length}
                        suppliers={regular}
                        guessSupplier={guessSupplier}
                        onNewSupplier={newSupplier}
                        defaultSid={memoSid}
                        onAddGlobal={(g0) => {
                            // New to this shop but known to the platform → into "আমার ওষুধ" now, then straight into this purchase.
                            const m = medFromGlobal(g0);
                            const id = addCatalogMedicine(m);
                            return { ...m, id };
                        }}
                        onClose={() => setAdding(false)}
                        onSave={(l, next) => {
                            setLines((cur) => (cur.some((x) => x.key === l.key) ? cur.map((x) => (x.key === l.key ? l : x)) : [...cur, l]));
                            // Filling "আগের মতো" / order lines: straight on to the next one that still needs price + expiry.
                            const nextDraft = preset?.draft ? lines.find((x) => x.draft && x.key !== l.key) : null;
                            if (nextDraft) {
                                setPreset(nextDraft);
                                setFormKey((k) => k + 1);
                            } else if (next && scanLoop) {
                                // Smart Stock Receiving: scan → qty/expiry → add → the scanner opens again for the next pack.
                                setAdding(false);
                                setPreset(null);
                                setScan(true);
                            } else if (next) {
                                setPreset(null);
                                setFormKey((k) => k + 1);
                            } else {
                                setAdding(false);
                                setScanLoop(false);
                            }
                        }}
                    />
                )}
            </Drawer>
            <Modal open={!!newSup} onClose={() => setNewSup(null)} title={L('নতুন সাপ্লায়ার', 'New supplier')}>
                {newSup && (
                    <div className="space-y-3">
                        <NewSupplierFields phoneOptional noAddress value={newSup.form} onChange={(form) => setNewSup((x) => ({ ...x, form }))} />
                        <Button
                            className="w-full"
                            disabled={!newSup.form.name.trim() || (newSup.form.phone.trim() !== '' && newSup.form.phone.replace(/\D/g, '').length < 11) /* a memo often has no phone — the name is enough */}
                            onClick={() => {
                                const id = stk_addSupplier(supplierPayload(newSup.form));
                                noteNewCompanies(st, supplierPayload(newSup.form).companies);
                                newSup.onDone?.(id);
                                setNewSup(null);
                            }}
                        >
                            <Plus className="h-4 w-4" /> {L('যোগ করে এই লাইনে বাছুন', 'Add and pick for this line')}
                        </Button>
                    </div>
                )}
            </Modal>
            {/* "এসেছে" — what went into stock, and the customers who were waiting for it: call them or sell right away */}
            <Modal open={!!done} onClose={() => setDone(null)} title={L('কেনা সেভ হয়েছে — স্টকে উঠেছে', 'Purchase saved — stock updated')}>
                {done && (
                    <div className="space-y-4">
                        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                            {done.lines.slice(0, 6).map((l) => (
                                <li key={l.key} className="flex items-center gap-2 px-3 py-2 text-sm">
                                    <PackagePlus className="h-4 w-4 shrink-0 text-emerald-600" />
                                    <span className="min-w-0 flex-1 truncate font-medium">{l.name}</span>
                                    {l.newMrp && <Badge tone="blue">{L('নতুন MRP', 'New MRP')}</Badge>}
                                    <span className="shrink-0 font-semibold text-emerald-700 tabular-nums">+{fmtQty(l.qty, l.unit)}</span>
                                </li>
                            ))}
                            {done.lines.length > 6 && <li className="px-3 py-2 text-xs text-muted">{L(`আরও ${fmtNum(done.lines.length - 6)}টা ওষুধ`, `${fmtNum(done.lines.length - 6)} more medicines`)}</li>}
                        </ul>
                        {/* the money side of the memo — what was paid, from where, and the supplier's দেনা now */}
                        {(done.money || []).map((m, i) => (
                            <div key={i} className="rounded-xl bg-slate-50 p-3 text-sm">
                                <div className="font-medium">{m.name}</div>
                                <div className="mt-0.5 text-muted">
                                    {m.paid > 0 ? L(`দিলাম ${taka(Math.round(m.paid))} (${m.from})`, `Paid ${taka(Math.round(m.paid))} (${m.from})`) : L('টাকা দেওয়া হয়নি — পুরোটা দেনায়', 'Nothing paid — all on credit')}
                                    {' · '}
                                    {m.owe > 0.5 ? (
                                        <span className="font-semibold text-amber-700">{m.market ? L(`বাকি রইল ${taka(Math.round(m.owe))}`, `Left to pay ${taka(Math.round(m.owe))}`) : L(`এখন মোট দেনা ${taka(Math.round(m.owe))}`, `Now owed ${taka(Math.round(m.owe))}`)}</span>
                                    ) : (
                                        <span className="font-semibold text-emerald-700">{L('কোনো দেনা নেই', 'Nothing owed')}</span>
                                    )}
                                </div>
                            </div>
                        ))}
                        <p className="text-sm text-muted">
                            {L('মোট', 'Total')} {taka(Math.round(done.total))}
                            {done.saved > 1 ? L(` · ${fmtNum(done.saved)} জায়গার মেমো আলাদা খাতায়`, ` · memos of ${fmtNum(done.saved)} places in separate books`) : ''}
                            {done.mrp ? L(` · ${fmtNum(done.mrp)}টা ওষুধের নতুন দাম বসেছে (পুরোনো মাল পুরোনো দামে)`, ` · new price set for ${fmtNum(done.mrp)} medicines (old goods at old price)`) : ''}
                        </p>

                        {done.waiting.length > 0 && (
                            <div className="space-y-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="text-sm font-semibold text-amber-900">{L('এরা এই ওষুধের জন্য অপেক্ষায় ছিলেন', 'These customers were waiting for this medicine')}</div>
                                    {/* one tap, never automatic (SMS cost rule) — the same action as শর্ট লিস্ট → মাল এসেছে */}
                                    {done.waiting.some((r) => r.phone) &&
                                        (done.smsSent ? (
                                            <span className="text-xs font-medium text-emerald-700">{L('✓ SMS গেছে', '✓ SMS sent')}</span>
                                        ) : (
                                            <Button size="sm" onClick={() => (st.pcNotifyAll?.(), setDone((d) => ({ ...d, smsSent: true })))}>
                                                {L(`সবাইকে SMS দিন (${fmtNum(done.waiting.filter((r) => r.phone).length)} জন)`, `SMS everyone (${fmtNum(done.waiting.filter((r) => r.phone).length)})`)}
                                            </Button>
                                        ))}
                                </div>
                                {done.waiting.map((r) => (
                                    <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-2.5 ring-1 ring-amber-200">
                                        <div className="min-w-0 flex-1 text-sm">
                                            <b>{r.customer}</b> — {r.name}
                                            {r.qty ? ` · ${fmtQty(r.qty, r.unit)}` : ''}
                                            {r.urgent && <Badge tone="red" className="ml-1">{L('জরুরি', 'Urgent')}</Badge>}
                                        </div>
                                        {r.phone && (
                                            <a href={`tel:${r.phone}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                                                {L('ফোন করুন', 'Call')}
                                            </a>
                                        )}
                                        <Button
                                            size="sm"
                                            onClick={() => {
                                                st.sendToPos([{ medicineId: r.medicineId, unit: r.unit, qty: r.qty || 1 }], { customerName: r.customer, title: `${r.customer} চেয়েছিলেন — ${r.name}` });
                                                setDone(null);
                                                nav('/pharmacy/pos');
                                            }}
                                        >
                                            {L('বিক্রি করুন', 'Sell')}
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* a new shop's first stock: the next real step is the first sale (owner 2026-11-24 memo walk) */}
                        {!(st.sales || []).length && (
                            <Button className="w-full" onClick={() => (setDone(null), nav('/pharmacy/pos'))}>
                                {L('এবার প্রথম বিক্রি করুন →', 'Now make your first sale →')}
                            </Button>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant="outline" onClick={() => (setDone(null), nav('/pharmacy/stock'))}>
                                {L('স্টক দেখুন', 'See stock')}
                            </Button>
                            <Button variant={(st.sales || []).length ? 'primary' : 'outline'} onClick={() => setDone(null)}>{L('আরেকটা মেমো তুলুন', 'Enter another memo')}</Button>
                        </div>
                    </div>
                )}
            </Modal>
            <InvoiceScanSheet
                open={invScan}
                onClose={() => setInvScan(false)}
                supplier={null}
                master={masterOf(st).filter((g) => !inShop(medicines, g))}
                onAddGlobal={(g0) => {
                    // a memo line the shop does not keep yet → into "আমার ওষুধ" now, then into this memo (same as the line form)
                    const m = medFromGlobal(g0);
                    const id = addCatalogMedicine(m);
                    return { ...m, id };
                }}
                medicines={medicines}
                stockOf={stockOf}
                lastRateOf={lastRateOf}
                onAdd={(rows, meta) => {
                    // ONE memo = ONE supplier: the name printed on it → that supplier for every line; name not read → the
                    // supplier most of its medicines usually come from, still for every line (a memo is never split)
                    const nm = String(meta.supplierName || '').toLowerCase();
                    const read = nm ? regular.find((s) => nm.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(nm)) : null;
                    const votes = {};
                    rows.forEach((r) => {
                        const gs = guessSupplier(r.medicineId);
                        if (gs != null) votes[gs] = (votes[gs] || 0) + 1;
                    });
                    const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
                    const memoSup = memoSid ?? read?.id ?? (top ? Number(top[0]) : null);
                    if (memoSid == null && read) setMemoSid(read.id);
                    setLines((cur) => [...cur, ...rows.map((r) => ({ ...r, supplierId: memoSup }))]);
                    if (meta.invoiceNo) setMemoNo(meta.invoiceNo);
                    if (meta.invoiceDate) setInvoiceDate(meta.invoiceDate);
                }}
            />
            <ScanSheet
                open={scan}
                onClose={() => {
                    setScan(false);
                    setScanLoop(false);
                }}
                title={scanLoop && lines.length ? L(`পরের প্যাকেট স্ক্যান করুন — ${fmtNum(lines.length)}টা যোগ হয়েছে`, `Scan the next pack — ${fmtNum(lines.length)} added`) : undefined}
                footer={
                    scanLoop && lines.length > 0 ? (
                        <Button variant="outline" className="w-full" onClick={() => (setScan(false), setScanLoop(false))}>
                            {L(`শেষ — ${fmtNum(lines.length)}টা ওষুধ, মোট ${taka(total)}`, `Done — ${fmtNum(lines.length)} medicines, total ${taka(total)}`)}
                        </Button>
                    ) : null
                }
                onPick={(hit) => {
                    setScan(false);
                    setScanLoop(true);
                    setPreset(hit);
                    setAdding(true);
                }}
            />
        </div>
    );
}

/**
 * One supplier's part of the summary: name + its due now · memo no (optional) · দিলেন: কিছু না (all on credit) /
 * পুরো / নিজে ৳ · how. Market: shop name (optional unless on credit) · পুরো দিয়েছি / কিছু বাকি.
 */
function SupplierSummary({ x, sup, v, set, paid, shops, dup, many, due, invoice, fromOptions, onMove, onNewSupplier, L }) {
    const st0 = useStore();
    const { stk_accounts: accountsList = [] } = st0; // pay from the shop's own accounts (Settings → টাকার অ্যাকাউন্ট)
    const drawer = drawerNow(st0); // what the cash drawer holds now — same number as বিক্রির পাতা / দিনশেষ
    const market = x.sid === MARKET;
    const none = x.sid === 'none';
    const [picking, setPicking] = useState(false); // "বদলান" → the supplier search, right here
    const chip = (on) => cx('min-h-10 rounded-full px-3 text-sm ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50');
    const full = Number(v.paid) === Math.round(x.total);
    const some = !!v.some; // "কিছু ৳" picked → the amount box shows
    const left = Math.round(x.total - paid);
    const picker = (
        <ComboPick
            value=""
            autoFocus={!none}
            placeholder={L('সাপ্লায়ার খুঁজুন, বা বাজার / দোকান', 'Find supplier, or market / shop')}
            options={fromOptions}
            customHint={L('— নতুন সাপ্লায়ার হিসেবে যোগ করুন', '— add as a new supplier')}
            onPick={(val, o) => {
                setPicking(false);
                if (o) onMove(val);
                else onNewSupplier(val);
            }}
            aria-label={L('কার কাছ থেকে', 'From whom')}
        />
    );
    if (none)
        return (
            <div className="space-y-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
                <div>
                    {L(`${fmtNum(x.lines.length)}টা ওষুধ`, `${fmtNum(x.lines.length)} medicines`)} · {taka(x.total)} — <b>{L('কার কাছ থেকে এলো?', 'Who did it come from?')}</b> {L('আগে কখনো কেনা হয়নি, একবার বাছলে পরের বার নিজে বসবে।', 'Never bought before — pick once and it fills itself next time.')}
                </div>
                {picker}
            </div>
        );
    return (
        <div className={cx('space-y-2.5', many && 'rounded-xl bg-slate-50 p-3 ring-1 ring-line')}>
            {/* who it came from — filled by the app; one tap to change it for this whole part */}
            <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0 text-sm">
                    <span className="font-medium text-ink">{market ? L('বাজার / দোকান থেকে', 'Market / shop') : sup?.name}</span>
                    {!market && sup?.due > 0 && <span className="text-muted">{L(' · আগের দেনা', ' · owed before')} {taka(sup.due)}</span>}
                    <button type="button" onClick={() => setPicking((p) => !p)} className="ml-2 min-h-9 text-xs font-medium text-brand-700 hover:underline">
                        {picking ? L('থাক', 'Keep') : L('বদলান', 'Change')}
                    </button>
                </div>
                {many && <b className="shrink-0 tabular-nums">{taka(x.total)}</b>}
            </div>
            {picking && picker}
            {market && (
                <>
                    <Input
                        list="shop-names"
                        value={v.shopName || ''}
                        onChange={(e) => set({ shopName: e.target.value })}
                        placeholder={v.credit ? L('দোকানের নাম (বাকি রাখলে লাগবে)', 'Shop name (needed if on credit)') : L('দোকানের নাম (ঐচ্ছিক)', 'Shop name (optional)')}
                        className={cx('h-10 text-sm', v.credit && !(v.shopName || '').trim() && 'border-rose-400')}
                        aria-label={L('দোকানের নাম', 'Shop name')}
                    />
                    <datalist id="shop-names">
                        {shops.map((s) => (
                            <option key={s.id} value={s.name} />
                        ))}
                    </datalist>
                </>
            )}

            {/* memo discount — hidden behind a link (not every memo has one) */}
            {v.discOpen || x.disc > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-muted">{L('মেমোতে ছাড়', 'Memo discount')}</span>
                    <div className="w-24">
                        <Input
                            autoFocus={v.discOpen && !v.disc}
                            inputMode="decimal"
                            value={v.disc || ''}
                            onChange={(e) => set({ disc: e.target.value.replace(/[^\d.]/g, '') })}
                            placeholder="০"
                            className="h-9 text-right text-sm"
                            aria-label={L('মেমোতে ছাড়', 'Memo discount')}
                        />
                    </div>
                    <div className="flex overflow-hidden rounded-lg ring-1 ring-line">
                        {[
                            [false, '৳'],
                            [true, '%'],
                        ].map(([pct, label]) => (
                            <button
                                key={label}
                                type="button"
                                onClick={() => set({ discPct: pct })}
                                className={cx('h-9 w-9 text-sm', !!v.discPct === pct ? 'bg-brand-700 text-white' : 'bg-white hover:bg-slate-50')}
                                aria-pressed={!!v.discPct === pct}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    {x.disc > 0 && (
                        <span className="text-xs text-emerald-700">
                            −{taka(Math.round(x.disc))} · {L('মোট', 'Total')} {taka(Math.round(x.total))}
                        </span>
                    )}
                    <button type="button" onClick={() => set({ disc: '', discOpen: false })} className="ml-auto text-xs text-muted hover:text-rose-700" aria-label={L('ছাড় সরান', 'Remove discount')}>
                        {L('সরান', 'Remove')}
                    </button>
                </div>
            ) : (
                <button type="button" onClick={() => set({ discOpen: true })} className="text-sm font-medium text-brand-700 hover:underline">
                    {L('+ মেমোতে ছাড়', '+ Memo discount')}
                </button>
            )}

            {/* how much was paid — one row of choices; a box only when "কিছু" */}
            <div className="flex flex-wrap items-center gap-1.5">
                {market ? (
                    <>
                        <button type="button" className={chip(!v.credit)} onClick={() => set({ credit: false, paid: '', some: false })}>
                            {L('পুরো দিয়েছি', 'Paid in full')}
                        </button>
                        <button type="button" className={chip(!!v.credit)} onClick={() => set({ credit: true })}>
                            {L('কিছু বাকি', 'Some due')}
                        </button>
                    </>
                ) : (
                    <>
                        <button type="button" className={chip(!full && !some)} onClick={() => set({ paid: '', some: false })}>
                            {L('বাকিতে', 'On credit')}
                        </button>
                        <button type="button" className={chip(full && !some)} onClick={() => set({ paid: String(Math.round(x.total)), some: false })}>
                            {L('পুরো দিলাম', 'Paid in full')}
                        </button>
                        <button type="button" className={chip(some)} onClick={() => set({ some: true, paid: '' })}>
                            {L('কিছু দিলাম', 'Paid some')}
                        </button>
                    </>
                )}
            </div>
            {/* where the money came from — right under "পুরো / কিছু দিলাম", visible before the amount (owner check
                2026-11-27: the far-right select appeared only after typing and was missed). Cash (drawer) is picked by itself. */}
            {(market ? !v.credit || paid > 0 : full || some) && (
                <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={L('কোথা থেকে দিলেন', 'Paid from')}>
                    <span className="text-xs text-muted">{L('দিলাম:', 'Paid from:')}</span>
                    {[...moneyAccounts({ stk_accounts: accountsList }).map((a) => ({ id: a.id, name: a.name })), { id: 'owner', name: L('মালিকের পকেট', 'Owner’s pocket') }].map((a) => {
                        const on = (v.method || 'Cash') === a.id || (!v.method && ['cash', 'Cash'].includes(a.id));
                        return (
                            <button key={a.id} type="button" role="radio" aria-checked={on} onClick={() => set({ method: a.id })} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                                {a.name}
                            </button>
                        );
                    })}
                </div>
            )}
            {((!market && some) || (market && v.credit)) && (
                <div className="flex flex-wrap gap-2">
                    <div className="w-32 shrink-0">
                        <Input
                            autoFocus
                            inputMode="decimal"
                            value={v.paid || ''}
                            onChange={(e) => set({ paid: e.target.value.replace(/[^\d.]/g, '') })}
                            placeholder={L('কত দিলেন ৳', 'Amount paid ৳')}
                            className="h-10 text-sm"
                            aria-label={L('কত দিলেন', 'Amount paid')}
                        />
                    </div>
                </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                    {left > 0 ? (
                        <>
                            {L(<>দেনা <b className="text-amber-700">{taka(left)}</b> খাতায় উঠবে · শোধ <b className="text-slate-700">{fmtDate(due.date)}</b> ({fmtNum(due.days)} দিন)</>, <>Due <b className="text-amber-700">{taka(left)}</b> goes to the book · pay by <b className="text-slate-700">{fmtDate(due.date)}</b> ({fmtNum(due.days)} days)</>)}
                        </>
                    ) : (
                        L('পুরো টাকা দেওয়া', 'Fully paid')
                    )}
                </span>
            </div>
            {paid > 0 && ['Cash', 'cash'].includes(v.method || 'Cash') && drawer < paid && (
                <p className="text-xs text-amber-800">
                    {L(`ড্রয়ারে আছে ${taka(Math.max(0, drawer))} — নিজের পকেট থেকে দিলে "মালিক নিজে" বাছুন, নইলে ড্রয়ারের হিসাব মিলবে না।`, 'The drawer has less — pick "Owner, own pocket" if you paid yourself.')}
                </p>
            )}
            <div className="hidden">
            </div>
            {/* the memo number — every supplier's part has its own (the photo scan fills it); optional */}
            <Input
                value={invoice || ''}
                onChange={(e) => set({ invoice: e.target.value })}
                placeholder={many ? L('এই সাপ্লায়ারের মেমো নং (ঐচ্ছিক)', 'Memo no. of this supplier (optional)') : L('মেমো নং (ঐচ্ছিক)', 'Memo no. (optional)')}
                className={cx('h-9 text-xs', dup && 'border-amber-400')}
                aria-label={L('মেমো নম্বর', 'Memo number')}
            />
            {dup && (
                <p className="text-xs text-amber-800">
                    {L(`⚠ এই মেমো ${fmtDate(dup.at)}-এ আগেই তোলা হয়েছে (${taka(dup.total)})`, `⚠ This memo was already entered on ${fmtDate(dup.at)} (${taka(dup.total)})`)}
                </p>
            )}
        </div>
    );
}

const en = (v) => String(v || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

/**
 * The memo as a table (desktop): ওষুধ | একক | পরিমাণ | ফ্রি | দর | ব্যাচ | মেয়াদ | মোট — the order printed on a
 * distributor's memo. Cells are typed straight in (Tab moves on); red = the memo still has to give it. The name opens
 * the full line form (supplier, offer, short-expiry reason, "গতবার"). New rows come in on top, under the search box.
 */
/** "↑ ৳৫ বেশি" under a rate that is more than 5% above the last purchase — seen without opening the line. */
function PriceUp({ up }) {
    const { L } = useStore();
    if (!up) return null;
    return (
        <span className="mt-0.5 block text-[11px] font-medium text-amber-700" title={L(`আগের বার ${taka(up.last)}`, `Last time ${taka(up.last)}`)}>
            ↑ {taka(Math.round(up.diff * 100) / 100)} {L('বেশি', 'more')}
        </span>
    );
}

function MemoTable({ lines, medicines, suppliers, showFrom, batchRequired, editLine, openForm, remove, changeUnit, priceUpOf }) {
    const { L } = useStore();
    const cell = 'h-10 rounded-lg border border-line bg-white px-2 text-sm tabular-nums focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200';
    const th = 'px-1.5 py-2 text-xs font-medium text-muted';
    return (
        <div className="space-y-2">
            <div className="overflow-x-auto">
                <table className="w-full min-w-[760px]">
                    <thead>
                        <tr className="border-b border-line text-left">
                            <th className={th}>{L('ওষুধ', 'Medicine')}</th>
                            <th className={th}>{L('একক', 'Unit')}</th>
                            <th className={cx(th, 'text-right')}>{L('পরিমাণ', 'Qty')}</th>
                            <th className={cx(th, 'text-right')}>{L('ফ্রি', 'Free')}</th>
                            <th className={cx(th, 'text-right')}>{L('দর ৳', 'Rate ৳')}</th>
                            <th className={th}>{batchRequired ? L('ব্যাচ', 'Batch') : L('ব্যাচ (ঐচ্ছিক)', 'Batch (optional)')}</th>
                            <th className={th}>{L('মেয়াদ', 'Expiry')}</th>
                            <th className={cx(th, 'text-right')}>{L('মোট', 'Total')}</th>
                            <th className={th} aria-label={L('মুছুন', 'Remove')} />
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                        {!lines.length && (
                            <tr>
                                <td colSpan={9} className="px-1.5 py-6 text-center text-sm text-muted">
                                    {L('উপরে ওষুধের নাম লিখে Enter — অথবা মেমোর ছবি দিন', 'Type a medicine name above and press Enter — or add a memo photo')}
                                </td>
                            </tr>
                        )}
                        {lines.map((l) => {
                            const med = medicines.find((m) => m.id === l.medicineId);
                            const expired = l.expiry && daysUntil(l.expiry) < 0;
                            return (
                                <tr key={l.key} className="align-top">
                                    <td className="px-1.5 py-2">
                                        <button type="button" onClick={() => openForm(l)} className="block max-w-[220px] text-left" aria-label={L(`${l.name} — পুরো লাইন খুলুন`, `${l.name} — open full line`)}>
                                            <span className="block truncate font-medium hover:text-brand-700">{l.name}</span>
                                            {showFrom(l) && (
                                                <span className={cx('block truncate text-xs', l.supplierId == null ? 'font-medium text-rose-700' : 'text-muted')}>
                                                    {l.supplierId == null ? L('কার কাছ থেকে? চাপুন', 'From whom? Tap') : fromLabel(suppliers, l.supplierId, L)}
                                                </span>
                                            )}
                                        </button>
                                        {l.shortExpiry && (
                                            <button type="button" onClick={() => openForm(l)} className="mt-1 block">
                                                <Badge tone={l.shortExpiry.reason ? 'amber' : 'red'}>
                                                    <AlertTriangle className="h-3 w-3" /> {L('মেয়াদ কম ·', 'Short expiry ·')} {l.shortExpiry.reason || L('কারণ দিন', 'Give reason')}
                                                </Badge>
                                            </button>
                                        )}
                                        {expired && (
                                            <Badge tone="red" className="mt-1">
                                                {L('মেয়াদ শেষ — সরান', 'Expired — remove')}
                                            </Badge>
                                        )}
                                        {l.mrpPerBase && (
                                            <Badge tone="blue" className="mt-1">
                                                {L('নতুন MRP', 'New MRP')}
                                            </Badge>
                                        )}
                                    </td>
                                    <td className="px-1.5 py-2">
                                        <select value={l.unit} onChange={(e) => changeUnit(l, e.target.value)} className={cx(cell, 'w-28')} aria-label={L(`${l.name} একক`, `${l.name} unit`)}>
                                            {(med?.pack || []).map((p) => (
                                                <option key={p.unit} value={p.unit}>
                                                    {unitName(p.unit)}
                                                    {p.base > 1 ? L(` · ${digits(p.base)}টা`, ` · ${digits(p.base)} pcs`) : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-1.5 py-2 text-right">
                                        <input
                                            data-qty={l.key}
                                            inputMode="numeric"
                                            value={l.qty || ''}
                                            onChange={(e) =>
                                                editLine(l.key, {
                                                    qty: parseInt(en(e.target.value).replace(/\D/g, '') || '0', 10),
                                                })
                                            }
                                            className={cx(cell, 'w-16 text-right', !l.qty && 'border-rose-400')}
                                            aria-label={L(`${l.name} পরিমাণ`, `${l.name} quantity`)}
                                        />
                                    </td>
                                    <td className="px-1.5 py-2 text-right">
                                        <input
                                            inputMode="numeric"
                                            value={l.free || ''}
                                            placeholder=""
                                            onChange={(e) =>
                                                editLine(l.key, {
                                                    free: parseInt(en(e.target.value).replace(/\D/g, '') || '0', 10),
                                                })
                                            }
                                            className={cx(cell, 'w-14 text-right')}
                                            aria-label={L(`${l.name} ফ্রি`, `${l.name} free`)}
                                        />
                                    </td>
                                    <td className="px-1.5 py-2 text-right">
                                        <input
                                            inputMode="decimal"
                                            value={l.rateText ?? (l.rate ? String(Math.round(l.rate * 100) / 100) : '')}
                                            onChange={(e) => {
                                                const v = en(e.target.value).replace(/[^\d.]/g, '');
                                                editLine(l.key, {
                                                    rateText: v,
                                                    rate: parseFloat(v) || 0,
                                                });
                                            }}
                                            className={cx(cell, 'w-20 text-right', !l.rate && 'border-rose-400')}
                                            aria-label={L(`${l.name} দর`, `${l.name} rate`)}
                                        />
                                        <PriceUp up={priceUpOf?.(l)} />
                                    </td>
                                    <td className="px-1.5 py-2">
                                        <input
                                            value={l.batch || ''}
                                            onChange={(e) =>
                                                editLine(l.key, {
                                                    batch: e.target.value.toUpperCase(),
                                                })
                                            }
                                            placeholder={batchRequired ? '' : L('ঐচ্ছিক', 'optional')}
                                            className={cx(cell, 'w-24', batchRequired && !String(l.batch || '').trim() && 'border-rose-400')}
                                            aria-label={L(`${l.name} ব্যাচ`, `${l.name} batch`)}
                                        />
                                    </td>
                                    <td className="px-1.5 py-2">
                                        <MonthYearPick
                                            value={l.expText ?? toMmYy(l.expiry)}
                                            onChange={(v) => editLine(l.key, { expText: expMask(v) })}
                                            label={L(`${l.name} — মেয়াদ বাছুন`, `${l.name} — pick expiry`)}
                                            aria-label={L(`${l.name} মেয়াদ`, `${l.name} expiry`)}
                                            className="w-[104px]"
                                            inputClassName={cx(
                                                cell,
                                                'text-center tracking-wider',
                                                !l.expiry ? 'border-rose-400' : expired ? 'border-rose-500 bg-rose-50' : l.shortExpiry ? 'border-amber-400' : '',
                                            )}
                                        />
                                    </td>
                                    <td className="px-1.5 py-2 pt-4 text-right font-semibold tabular-nums">
                                        {taka(l.total)}
                                        {l.free > 0 && (
                                            <span className="block text-[11px] font-normal text-emerald-700">
                                                <Gift className="inline h-3 w-3" /> +{fmtNum(l.free)} {L('ফ্রি', 'free')}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-1 py-2">
                                        <button
                                            type="button"
                                            aria-label={L(`${l.name} মুছুন`, `Remove ${l.name}`)}
                                            onClick={() => remove(l.key)}
                                            className="grid h-10 w-10 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
