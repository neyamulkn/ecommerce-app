// "অর্ডার নিন" — the MR's order book on the phone, at the shop counter. Two short steps:
//   1. বাছুন — the catalog IS the page: search + "এই দোকান যা নেয়" / স্টকে আছে / কোম্পানি; tap a row = 1 added,
//      then −/+ and the unit (বক্স / পাতা / পিস — only what "নিয়ম" sells) right on the row. "আগের মতো" fills the
//      last order in one tap. Bottom button: "দেখে পাঠান · ৫টা · ৳…".
//   2. দেখে নিন — the shop's standing discount (set once, used every time), a price tap per line (−১ / −২ / −৫ % or
//      own price, never below the supplier's floor for an MR), "মোট থেকে কম", goods now / later + cash, who took it.
// Shop on the app (✓) → goes to the shop's app; they tap "ঠিক আছে". Not on the app → memo now (stock out + invoice
// + due + SMS) or পরে পাঠাব. Prices: ./orderPrice.js.
// 2026-11-27 (owner: "pharmacy moto new page" · "real life jeta sob theke easy"): a full PAGE, not a drawer —
// /supplier/orders/new (NewOrder.jsx; every "অর্ডার নিন" goes there through openTakeOrder()). Shop FIRST (price,
// "আগের মতো", unit, due all hang on it) but never a chore: it comes picked from the shop / visit / message; a bare
// open shows one search + chips (আজ অর্ডারের দিন · আধা-নেওয়া · সম্প্রতি). Laptop: catalog left, the order right.
// Phone Back = review → pick (?step=review). A half-taken order is kept per shop (draft, this device) and comes back.

import { cloneElement, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { Search, X, Send, Truck, Smartphone, ReceiptText, History, ArrowLeft, Plus, Tag, ClipboardPaste, Mic, Camera, FileAudio, MoreHorizontal, CornerDownLeft, ClipboardList, Store, LayoutGrid, List } from 'lucide-react';
import PasteOrder, { looksLikeOrder } from './PasteOrder';
import { parseSpoken } from '../pharmacy/auto/voice';
import { useStore } from '../../mock/store';
import { Badge, Button, ChoiceMenu, Drawer, Field, Input, Menu, MiniStepper, Segmented, Select, confirmAsk } from '../../ui/kit';
import { MedImage } from '../../ui/MedPack';
import { orderDueToday, historyOf, nextRouteDay, weekdayName } from '../../mock/slices/mrRoute';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, fmtQty, fmtNum, fmtDate, cx, unitName, digits, daysUntil, unitBase, lx } from '../../lib/format';
import { searchMeds, normalize as _n } from '../../lib/search';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { supStockOf, pickFromStock, openAsks } from '../../mock/slices/supplierTrade';
import { creditOf, linesText, ME, dueBuckets, ageTone } from './util';
import PayHabit from './PayHabit';
import { PayFields, newPay, payOk, payExtraOf } from './CollectForm';
import { orgAccess, shopsInScope } from '../../mock/slices/orgStaff';
import { baseRate, floorOf, freeQty, lastUnitOf, lineRate, mrpOff, offerFor, shopPctFor, shopPctOf, unitsOf } from './orderPrice';

const PCTS = [0, 1, 2, 3, 5];
const r1 = (n) => Math.round(n * 10) / 10;

const r2 = (n) => Math.round(n * 100) / 100;

/** initialLines: a draft (e.g. read from a chat photo / voice) the MR checks before sending · onDone(poId). */
// half-taken orders, per shop, on this device (a phone call cut off, the app closed) — 2 days, then dropped.
// Real build: same (device-local, nothing to the server until "পাঠান").
const DRAFT = 'sup-order-drafts';
const DRAFT_MS = 2 * 864e5;
export function readDrafts() {
    try {
        const all = JSON.parse(localStorage.getItem(DRAFT)) || {};
        return Object.fromEntries(Object.entries(all).filter(([, d]) => d?.lines?.length && Date.now() - d.at < DRAFT_MS));
    } catch {
        return {};
    }
}
function writeDraft(id, d) {
    if (!id) return;
    try {
        const all = readDrafts();
        if (d) all[id] = d;
        else delete all[id];
        localStorage.setItem(DRAFT, JSON.stringify(all));
    } catch {
        /* private window / storage blocked — the order still works, it just isn't kept */
    }
}

/**
 * The order book as a page (NewOrder.jsx mounts it). preset = the shop already known · initialLines (visit list /
 * chat / "আগের মতো") · initialText (a shop's message: link ?text= / later Android "Share → NK") · onDone(poId) ·
 * onCancel() — both leave the page (NewOrder goes back where the user came from).
 */
export default function TakeOrder({ outletId: preset, initialLines, initialText, note, onDone, onCancel, by, editPo }) {
    return <Form key={editPo || preset || 'new'} onClose={onCancel} preset={preset} initialLines={initialLines} initialText={initialText} note={note} onDone={onDone} presetBy={by} editPo={editPo} />;
}

function Form({ onClose, preset, initialLines, initialText, note, onDone, presetBy, editPo }) {
    const s = useStore();
    const { sup_catalog, sup_stock = [], medicineById, sup_takeOrder, sup_invitePharmacy, supplierTeam = [], bizUpdate, L } = s;
    const acc = orgAccess(s, 'supplier');
    const isMr = acc.role === 'mr';
    const book = shopsInScope(s, acc); // an MR orders only for the shops of their area
    // editing an order not sent yet (sup_editOrder): its shop and its lines (paid qty — scheme free goods come back by themselves)
    const poToEdit = editPo ? (s.purchaseOrders || []).find((p) => p.id === editPo && ['ordered', 'proposed'].includes(p.status)) : null;
    const poShop = (p) => p && (p.outletId || (p.pharmacyId === 'shifa' ? OUR_OUTLET : null));
    const poLines = (p) => (p?.lines || []).map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: Math.max(1, (l.qty || 1) - (l.free || 0)) }));
    const want = poShop(poToEdit) || preset;
    const known = want && book.some((o) => o.id === want) ? want : null;
    const [editId, setEditId] = useState(poToEdit?.id || null);
    const fresh = !initialLines?.length && !initialText; // nothing handed in → a kept draft of this shop may come back
    const [outletId, setOutletId] = useState(known);
    // step lives in the URL, so the phone's Back goes দেখে নিন → বাছুন instead of leaving the page
    const [params, setParams] = useSearchParams();
    const nav = useNavigate();
    const { state: navState } = useLocation(); // where we came from (NewOrder) — kept on every step change
    const step = params.get('step') === 'review' ? 'review' : 'pick';
    const pushed = useRef(false);
    const setStep = (v) => {
        if (v === 'review') {
            pushed.current = true;
            return setParams((p) => { const x = new URLSearchParams(p); x.set('step', 'review'); return x; }, { state: navState });
        }
        if (pushed.current) return (pushed.current = false), nav(-1);
        setParams((p) => { const x = new URLSearchParams(p); x.delete('step'); return x; }, { replace: true, state: navState });
    };
    const [q, setQ] = useState('');
    const [show, setShow] = useState(null); // null = default ('mine' when the shop has a history) · 'all' · 'stock'
    const [company, setCompany] = useState('');
    // lines: { medicineId, unit, qty, cutPct?, ownRate? } — the rate is always worked out (orderPrice.js)
    const [lines, setLines] = useState(() =>
        poToEdit ? poLines(poToEdit) : initialLines?.length ? initialLines.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty || 1 })) : (fresh && known && readDrafts()[known]?.lines) || [],
    );
    const [restored, setRestored] = useState(() => !poToEdit && !!(fresh && known && readDrafts()[known]));
    // keep the half-taken order of this shop (cleared on send / বাতিল)
    useEffect(() => {
        if (outletId) writeDraft(outletId, lines.length ? { lines, at: Date.now() } : null);
    }, [outletId, lines]);
    // pick / change the shop: the lines go with it; a kept draft comes back only when nothing is picked yet
    const pickShop = (id) => {
        if (outletId && outletId !== id) writeDraft(outletId, null);
        setOutletId(id);
        setShow(null);
        const d = !lines.length && readDrafts()[id];
        if (d) (setLines(d.lines), setRestored(true));
    };
    const [off, setOff] = useState(''); // ৳ off the whole order
    const [when, setWhen] = useState(null); // null = default: app shop → পরে পাঠাব, other shop → এখনই (মেমো)
    const [pay, setPay] = useState(() => newPay()); // money taken with the memo — the one collection form (CollectForm.jsx)
    const paid = pay.amount;
    const setPaid = (v) => setPay((p) => ({ ...p, amount: v }));
    // rarely-changed parts of the review step stay folded (owner: fewer buttons, the app decides)
    const [showDisc, setShowDisc] = useState(false);
    const [showOff, setShowOff] = useState(false);
    const [showBy, setShowBy] = useState(false);
    // order read from a WhatsApp / SMS / phone message (PasteOrder) → the memo goes back the same free way
    const [pasteOpen, setPasteOpen] = useState(!!initialText);
    const [fromChat, setFromChat] = useState(false);
    const [via, setVia] = useState(null); // null = the shop's saved choice, else WhatsApp when the order came from a chat
    // the search row (like the POS): 🎤 · 📷 · ⋯ — what they bring goes to PasteOrder as `incoming`
    const [incoming, setIncoming] = useState(() => (initialText ? { kind: 'text', text: initialText, n: 1 } : null));
    // where this order came from (the tag on the order list): set by what was brought in — a message / photo / voice note
    // = 'msg', said after a call = 'phone', picked by hand = 'self'
    const [source, setSource] = useState(initialText ? 'msg' : 'self');
    const photoRef = useRef(null);
    const audioRef = useRef(null);
    const bring = (x) => (setPasteOpen(true), setSource(x.kind === 'mic' ? 'phone' : 'msg'), setIncoming((p) => ({ ...x, n: (p?.n || 0) + 1 })));
    const pick = async (kind) => {
        if (kind === 'photo') return photoRef.current?.click();
        if (kind === 'voice') return audioRef.current?.click();
        if (kind === 'mic') return bring({ kind: 'mic' });
        try {
            const t = await navigator.clipboard.readText();
            bring({ kind: 'text', text: t || '' });
        } catch {
            bring({ kind: 'text', text: '' }); // clipboard blocked → the box opens, long-press paste works there
        }
    };
    const onFile = (kind) => (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) bring({ kind, file });
    };
    // the caller may know who takes it (visit list → that MR), so nobody has to pick
    const [by, setBy] = useState(isMr ? acc.member.name : presetBy || supplierTeam.find((m) => /MR/.test(m.role))?.name || 'MR');

    const outlet = book.find((o) => o.id === outletId);
    const onApp = outletId === OUR_OUTLET;
    const whenEff = editId ? 'later' : when ?? (onApp ? 'later' : 'now');
    const cr = outlet && creditOf(s, outlet);
    const shopPct = shopPctOf(outlet);
    const due = outlet ? dueBuckets(s, outlet) : null; // old due + its age — asked for while the order is taken
    const viaEff = !outlet?.phone ? 'sms' : via ?? outlet.memoVia ?? (fromChat ? 'whatsapp' : 'sms');

    // what this shop usually takes (most-ordered first) — the default view when there is a history
    // (my orders AND past memos — a shop off the app has most of its history in memos: mrRoute.historyOf)
    const usual = useMemo(() => {
        const n = {};
        if (outlet) for (const p of historyOf(s, outlet)) for (const l of p.lines) n[l.medicineId] = (n[l.medicineId] || 0) + 1;
        return n;
    }, [s.purchaseOrders, s.sup_pastMemos, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const view = show ?? (Object.keys(usual).length ? 'mine' : 'all');
    const catalog = useMemo(() => sup_catalog.filter((c) => c.available).map((c) => ({ ...c, m: medicineById(c.medicineId) })).filter((c) => c.m), [sup_catalog, medicineById]);
    const companies = [...new Set(catalog.map((c) => c.m.company))].sort();
    // "napa 5 bx" / "5*napa" / "সেকলো ৩ বক্স" typed in the search: Enter adds it with that qty + unit at once
    const quickOf = (t) => {
        if (!/[\d০-৯]/.test(t) || looksLikeOrder(t)) return null;
        const r = parseSpoken(t.replace(/^\s*([\d০-৯]+)\s*\*\s*/, '$1 '), catalog.map((c) => c.m))[0];
        // only a sure match adds by itself ("ace 2 bx" was turning into Napa 500 — a short name close to many)
        const c = r?.med && r.conf === 'ok' && catalog.find((x) => x.medicineId === r.med.id);
        return c ? { c, qty: r.qty, saidUnit: r.saidUnit } : null;
    };
    const quick = useMemo(() => quickOf(q), [q, catalog]); // eslint-disable-line react-hooks/exhaustive-deps
    const sq = quick ? quick.c.m.brand : q;
    // this shop's short-list asks (sup_asks) — closed by themselves when the order is saved with that medicine
    const shopAsks = openAsks(s)
        .filter((a) => a.outletId === outletId)
        .map((a) => {
            const c = a.medicineId ? catalog.find((x) => x.medicineId === a.medicineId) : null;
            return { a, c, have: !!c && supStockOf(sup_stock, a.medicineId) > 0 };
        });
    const searched = sq.trim() ? searchMeds(catalog.map((c) => ({ ...c.m, _c: c })), sq).map((m) => m._c) : catalog;
    const rows = searched
        .filter((c) => (view === 'mine' && !q.trim() ? usual[c.medicineId] : true) && (view === 'stock' ? supStockOf(sup_stock, c.medicineId) > 0 : true) && (!company || c.m.company === company))
        .sort((a, b) => (q.trim() ? 0 : (usual[b.medicineId] || 0) - (usual[a.medicineId] || 0) || a.m.brand.localeCompare(b.m.brand)));
    const pg = useLocalTable(rows, { perPage: 30, resetOn: [rows.length, q, view, company] });

    const lineOf = (id) => lines.find((l) => l.medicineId === id);
    const priced = lines.map((l) => {
        const m = medicineById(l.medicineId);
        const offer = offerFor(s, outletId, l.medicineId);
        const sp = shopPctFor(outlet, m); // this medicine's standing % at this shop (own → company → shop)
        const rate = lineRate(s, m, l, sp.pct, offer);
        const set = baseRate(s, m, l.unit, sp.pct, offer); // price after what the owner set (shop discount, offer)
        // floor = the supplier's rule, but never above what the owner already agreed for this shop / offer
        const free = freeQty(offer, l);
        // what the godown can give now (memo / "মাল দিলাম"): the rest becomes "পরে দেব" and is not on this bill
        const per = unitBase(m, l.unit) || 1;
        const all = (l.qty + free) * per;
        const goes = Math.min(all, supStockOf(sup_stock, l.medicineId));
        return { ...l, m, offer, sp, rate, std: baseRate(s, m, l.unit, 0, null), noShop: baseRate(s, m, l.unit, 0, offer), floor: Math.min(floorOf(s, m, l.unit), set), free, total: r2(rate * l.qty), short: all - goes, goesShare: all ? goes / all : 0 };
    });
    const gross = priced.reduce((a, l) => a + l.total, 0);
    const offNum = Math.min(Math.max(0, parseFloat(off) || 0), gross);
    const total = r2(gross - offNum);
    // "এখনই দিলাম": the bill is only what leaves the godown now — the button used to say ৳২,৬৪৭ and the memo ৳২,৪১৫
    const later = priced.filter((l) => l.short > 0);
    const goesTotal = r2((priced.reduce((a, l) => a + l.total * l.goesShare, 0) * (gross ? total / gross : 1)));
    const bill = whenEff === 'now' ? Math.round(goesTotal) : total;
    const floorTotal = priced.reduce((a, l) => a + l.floor * l.qty, 0);
    const belowLines = priced.filter((l) => l.rate < l.floor);
    const belowFloor = belowLines.length > 0 || (priced.length > 0 && total < floorTotal - 0.5);
    const blocked = isMr && belowFloor; // owner / manager may go below (warned), an MR may not
    const payNum = Math.min(parseFloat(paid) || 0, bill);
    // বাকি বন্ধ (credit stopped): goods only against full cash. MR cannot give it on credit; owner / manager may (warned)
    const hold = !!cr?.hold;
    const holdShort = hold && whenEff === 'now' && payNum < bill;
    const holdBlock = holdShort && isMr;
    // when the goods reach this shop — the shop always asks "কবে পাবো?" (next day its area is on a route)
    const nextDay = outlet ? nextRouteDay(s, outlet) : null;
    const dayTx = nextDay ? (nextDay.inDays === 1 ? L(`কাল (${weekdayName(nextDay.weekday)})`, `tomorrow (${weekdayName(nextDay.weekday)})`) : nextDay.inDays === 2 ? L(`পরশু (${weekdayName(nextDay.weekday)})`, `day after tomorrow (${weekdayName(nextDay.weekday)})`) : weekdayName(nextDay.weekday)) : null;
    // the same shop's order that is not sent yet — a second order today would send the goods twice
    const [dupOff, setDupOff] = useState(false);
    const openPo =
        !editId && !dupOff && outlet
            ? [...(s.purchaseOrders || [])]
                  .filter((p) => p.supplierId === ME && ['ordered', 'proposed'].includes(p.status) && !p.waitStock && poShop(p) === outletId)
                  .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]
            : null;
    // join it: its lines + what is picked now (same medicine and unit → added up), then it is that order being changed
    const joinOpen = () => {
        const next = poLines(openPo);
        for (const l of lines) {
            const i = next.findIndex((x) => x.medicineId === l.medicineId && x.unit === l.unit);
            if (i >= 0) next[i] = { ...next[i], qty: next[i].qty + l.qty };
            else next.push({ medicineId: l.medicineId, unit: l.unit, qty: l.qty });
        }
        writeDraft(outletId, null);
        setEditId(openPo.id);
        setLines(next);
        setRestored(false);
    };

    const defUnit = (c) => {
        const us = unitsOf(s, c.m);
        const last = lastUnitOf(s, outlet, onApp, c.medicineId);
        return last && us.includes(last) ? last : us.includes(c.unit) ? c.unit : us[0];
    };
    const add = (c) => setLines((x) => (x.some((l) => l.medicineId === c.medicineId) ? x : [...x, { medicineId: c.medicineId, unit: defUnit(c), qty: c.minQty || 1 }]));
    const patch = (id, p) => setLines((x) => x.map((l) => (l.medicineId === id ? { ...l, ...p } : l)));
    const setQty = (id, qty) => (qty <= 0 ? setLines((x) => x.filter((l) => l.medicineId !== id)) : patch(id, { qty }));
    // lines read from the shop's message: same medicine again = the message's qty / unit wins
    const addMany = (ls, shopId, fromMsg = true) => {
        // the message names the shop → that shop (no draft brought back: these lines are the order)
        if (shopId && shopId !== outletId && book.some((o) => o.id === shopId)) (outletId && writeDraft(outletId, null), setOutletId(shopId), setShow(null));
        setLines((x) => {
            const next = [...x];
            for (const l of ls) {
                const i = next.findIndex((y) => y.medicineId === l.medicineId);
                if (i >= 0) next[i] = { ...next[i], qty: l.qty, unit: l.unit, ownRate: null };
                else next.push(l);
            }
            return next;
        });
        if (fromMsg) (setFromChat(true), setPasteOpen(false));
    };
    // the unit typed ("5 bx") if this medicine sells in it, else the unit this shop usually takes
    const quickUnit = (qk) => (qk.saidUnit && unitsOf(s, qk.c.m).includes(qk.saidUnit) ? qk.saidUnit : defUnit(qk.c));
    const enterAdds = (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault(); // never submit the drawer from the search box
        // fast typing / a scanner: Enter can arrive before the list re-renders — act on what is in the box now
        const v = e.currentTarget.value;
        const qk = v === q ? quick : quickOf(v);
        if (qk) {
            addMany([{ medicineId: qk.c.medicineId, unit: quickUnit(qk), qty: qk.qty }], null, false); // typed here, not a shop's message
            return setQ('');
        }
        if (v !== q) return setQ(v);
        if (rows[0] && !lineOf(rows[0].medicineId)) (add(rows[0]), setQ(''));
    };
    // a whole list pasted into the search (WhatsApp / SMS) → the order box, not a search for that text
    const onPasteSearch = (e) => {
        const t = e.clipboardData?.getData('text') || '';
        if (!looksLikeOrder(t)) return;
        e.preventDefault();
        bring({ kind: 'text', text: t });
    };

    // "আগের মতো": most shops re-order the same list — this shop's last order, today's prices.
    const lastPo = outlet
        ? historyOf(s, outlet)
              .filter((p) => p.lines.length)
              .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]
        : null;
    const copyLast = () =>
        setLines(
            lastPo.lines
                .map((l) => {
                    const c = catalog.find((x) => x.medicineId === l.medicineId);
                    if (!c) return null;
                    const free = l.free || 0;
                    return { medicineId: l.medicineId, unit: unitsOf(s, c.m).includes(l.unit) ? l.unit : defUnit(c), qty: Math.max(1, (l.qty || 1) - free) };
                })
                .filter(Boolean),
        );

    const save = () => {
        // ৳ off the whole order is spread over the lines (invoice stays exact); scheme free goods ride in the quantity
        const share = gross ? offNum / gross : 0;
        const out = priced.map((l) => {
            const paidQty = l.qty;
            const all = paidQty + l.free;
            return { medicineId: l.medicineId, unit: l.unit, qty: all, rate: r2((l.rate * (1 - share) * paidQty) / all), ...(l.free ? { free: l.free } : {}), listRate: l.std, shopPct: l.sp.pct, ...(l.cutPct || l.ownRate ? { cut: true } : {}) };
        });
        const id = editId
            ? s.sup_editOrder({ poId: editId, lines: out, by })
            : sup_takeOrder({ outletId, lines: out, by, deliverNow: whenEff === 'now', paid: payNum, method: pay.method, payExtra: payExtraOf(pay), memoVia: onApp ? undefined : viaEff, source: fromChat ? source : 'self', deliverOn: nextDay?.date || null });
        if (id) (writeDraft(outletId, null), onDone?.(id));
    };
    // বাতিল = throw this order away (asked when lines exist); the phone's Back / another menu keeps it as a draft
    const cancel = async () => {
        if (lines.length && !(await confirmAsk({ title: L('এই অর্ডার বাদ দেবেন?', 'Drop this order?'), body: L(`${fmtNum(lines.length)}টা ওষুধ নেওয়া হয়েছে — বাদ দিলে আর থাকবে না।`, `${fmtNum(lines.length)} medicines picked — dropped, they are gone.`), confirmText: L('বাদ দিন', 'Drop'), tone: 'danger' }))) return;
        writeDraft(outletId, null);
        onClose?.();
    };
    // standing discounts (owner / manager): the shop's general %, one company's %, or one medicine's own %
    const changeShopPct = (pct) => bizUpdate('supplierOutletBook', outletId, { discountPct: pct }, pct ? L(`${outlet.name}: সবসময় ${digits(pct)}% ছাড় — পরের অর্ডারেও`, `${outlet.name}: always ${digits(pct)}% off — next orders too`) : L(`${outlet.name}: ছাড় বন্ধ`, `${outlet.name}: discount off`));
    const changeCompanyPct = (co, pct) => {
        const next = { ...(outlet.discountByCompany || {}) };
        if (pct == null) delete next[co];
        else next[co] = pct;
        bizUpdate('supplierOutletBook', outletId, { discountByCompany: next }, pct == null ? L(`${co}: দোকানের সাধারণ ছাড়ই খাটবে`, `${co}: the shop's general discount applies`) : L(`${outlet.name} — ${co}-এর ওষুধে সবসময় ${digits(pct)}%`, `${outlet.name} — always ${digits(pct)}% on ${co} medicines`));
    };
    const changeMedPct = (l, pct) => {
        const next = { ...(outlet.medPct || {}) };
        if (pct == null) delete next[l.medicineId];
        else next[l.medicineId] = pct;
        bizUpdate('supplierOutletBook', outletId, { medPct: next }, pct == null ? L(`${l.m.brand}: আলাদা দাম বাদ`, `${l.m.brand}: own price removed`) : L(`${outlet.name} — ${l.m.brand}-এ সবসময় ${digits(pct)}% কম`, `${outlet.name} — always ${digits(pct)}% less on ${l.m.brand}`));
        patch(l.medicineId, { cutPct: 0, ownRate: null });
    };
    const orderCompanies = [...new Set(priced.map((l) => l.m.company))];

    const n = lines.length;
    const saveText =
        step === 'pick' ? (
            n ? <>{L('দেখে পাঠান', 'Check and send')} · {L(`${fmtNum(n)}টা`, fmtNum(n))} · {taka(total)}</> : L('ওষুধ বাছুন', 'Pick medicines')
        ) : editId ? (
            <>{L(`${editId} বদলান`, `Change ${editId}`)} · {taka(total)}</>
        ) : whenEff === 'now' ? (
            <><ReceiptText className="h-4 w-4" /> {onApp ? L('মাল দিলাম', 'Goods given') : L('মেমো দিন', 'Give memo')} · {taka(bill)}</>
        ) : onApp ? (
            <><Send className="h-4 w-4" /> {L('দোকানের অ্যাপে পাঠান', "Send to shop's app")} · {taka(total)}</>
        ) : (
            <>{L('অর্ডার বইয়ে রাখুন', 'Keep in order book')} · {taka(total)}</>
        );

    const saveDisabled = !outlet || !n || lines.some((l) => !(l.qty > 0)) || (step === 'review' && (blocked || holdBlock || (whenEff === 'now' && payNum > 0 && !payOk(pay))));
    const onSave = () => (step === 'pick' ? setStep('review') : save());
    // the shop: picked → one line (name · area · বাকি · খালি · বদলান); not yet → one search + chips (ShopPick)
    const [changingShop, setChangingShop] = useState(false);
    const wide = useWide();
    const searchRef = useRef(null);
    const [cartOpen, setCartOpen] = useState(false); // phone: the order sheet
    const [asksOpen, setAsksOpen] = useState(false); // phone: the shop's short list, folded
    // tiles or list — this person's choice on this device (never needed elsewhere)
    const [layout, setLayoutState] = useState(() => {
        try {
            return localStorage.getItem('sup-order-layout') || 'tile';
        } catch {
            return 'tile';
        }
    });
    const setLayout = (v) => {
        setLayoutState(v);
        try {
            localStorage.setItem('sup-order-layout', v);
        } catch {
            /* storage blocked — the choice just is not kept */
        }
    };
    // tile tap = add; already in the order = +1 (the POS way)
    const tap = (c) => {
        const l = lineOf(c.medicineId);
        return l ? setQty(c.medicineId, l.qty + 1) : add(c);
    };
    // the POS keys: F2 search · F4 shop · F10 দেখে পাঠান · Esc clears the search (pick step only)
    useEffect(() => {
        if (step !== 'pick') return undefined;
        const on = (e) => {
            if (e.key === 'F2') (e.preventDefault(), searchRef.current?.focus());
            else if (e.key === 'F4') (e.preventDefault(), !editId && setChangingShop(true));
            else if (e.key === 'F10' && !saveDisabled) (e.preventDefault(), onSave());
            else if (e.key === 'Escape' && q && document.activeElement === searchRef.current) setQ('');
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    });
    const shopLine = !outlet || changingShop ? (
        <ShopPick s={s} book={book} current={outletId} picked={n} onPick={(id) => (pickShop(id), setChangingShop(false))} onKeep={outlet ? () => setChangingShop(false) : null} />
    ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white px-3 py-2 ring-1 ring-line">
            <span className="min-w-0 flex-1">
                <b className="block truncate">{outlet.name}{onApp && <span className="ml-1.5 text-xs font-medium text-emerald-700">✓ {L('অ্যাপে', 'on app')}</span>}</b>
                <span className="text-xs text-muted">
                    {outlet.area} · {L('বাকি', 'due')} {taka(outlet.outstanding)}
                    {cr?.limit > 0 && <span className={cx(total > cr.available && 'font-medium text-rose-700')}> · {L('খালি', 'free')} {taka(cr.available)}</span>}
                    {shopPct ? ` · ${L('ছাড়', 'discount')} ${digits(shopPct)}%` : ''}
                    {hold && <span className="font-semibold text-rose-700"> · {L('বাকি বন্ধ — নগদ ছাড়া মাল নয়', 'credit stopped — cash only')}</span>}
                    {!wide && due?.late && <span className="font-medium text-rose-700"> · {L(`পুরোনো বাকি ${digits(due.oldestDays)} দিনের`, `old due ${digits(due.oldestDays)} days`)}</span>}
                </span>
            </span>
            {/* an MR with one shop's visit, a link from the shop page… still changeable: a wrong shop is a wrong bill */}
            {/* an order being changed stays with its shop */}
            {!editId && (
                <button type="button" onClick={() => setChangingShop(true)} className="min-h-10 shrink-0 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                    {L('দোকান বদলান', 'Change shop')}
                </button>
            )}
        </div>
    );

    // POS-style (owner 2026-11-28: "/pharmacy/buy-list/new … like as sale pos"): tiles left, the order right with the
    // SHOP on top of it (the POS's customer, F4); phone: the same tiles in 2 columns, the order in a sheet from the bar.
    const shopBlock = (
        <>
            {shopLine}
            {openPo && (
                <div className="space-y-2 rounded-xl bg-sky-50 px-3 py-2.5 text-sm text-sky-900 ring-1 ring-sky-200">
                    <p>
                        <b>{L(`এই দোকানের ${openPo.id} এখনো পাঠানো হয়নি`, `This shop's ${openPo.id} is not sent yet`)}</b> — {fmtDate(openPo.at)} · {linesText(s, openPo.lines.slice(0, 2))}
                        {openPo.lines.length > 2 ? ` +${fmtNum(openPo.lines.length - 2)}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={joinOpen} className="min-h-10 rounded-full bg-sky-700 px-4 text-sm font-semibold text-white hover:bg-sky-800">
                            {L('ওই অর্ডারে যোগ করুন', 'Add to that order')}
                        </button>
                        <button type="button" onClick={() => setDupOff(true)} className="min-h-10 rounded-full bg-white px-3 text-sm ring-1 ring-sky-200 hover:bg-sky-100">
                            {L('আলাদা নতুন অর্ডার', 'A separate new order')}
                        </button>
                    </div>
                </div>
            )}
            {restored && n > 0 && (
                <p className="flex flex-wrap items-center gap-x-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    <History className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 flex-1">{L(`আধা-নেওয়া অর্ডার ফিরেছে (${fmtNum(n)}টা)`, `Half-taken order is back (${fmtNum(n)})`)}</span>
                    <button type="button" onClick={() => (setLines([]), setRestored(false))} className="min-h-9 font-medium underline">{L('নতুন করে শুরু', 'Start fresh')}</button>
                </p>
            )}
            {/* the old due, only when it is late — the one money question to ask while taking the order (phone: in the shop line) */}
            {due?.late && wide && (
                <p className={cx('rounded-xl px-3 py-2 text-xs ring-1', ageTone(due))}>
                    {L(`আগের বাকি ${taka(due.total)} — সবচেয়ে পুরোনোটা ${digits(due.oldestDays)} দিনের (শর্ত ${digits(due.terms)} দিন)। অর্ডারের সাথে আজ কিছু টাকা চাইবেন।`, `Old due ${taka(due.total)} — the oldest is ${digits(due.oldestDays)} days (terms ${digits(due.terms)} days). Ask for some money with today's order.`)}
                </p>
            )}
        </>
    );
    const cartLines = <CartLines s={s} priced={priced} onQty={setQty} onUnit={(id, u) => patch(id, { unit: u, ownRate: null })} unitsFor={(m) => unitsOf(s, m)} />;

    return (
        <div className="pb-4">
            <div className="mb-3 flex items-center gap-2">
                <button type="button" onClick={step === 'review' ? () => setStep('pick') : cancel} aria-label={step === 'review' ? L('আগের ধাপ', 'Back') : L('বাতিল', 'Cancel')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-700 hover:bg-slate-100">
                    {step === 'review' ? <ArrowLeft className="h-5 w-5" /> : <X className="h-5 w-5" />}
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="font-display text-xl leading-tight text-ink">{editId ? L(`অর্ডার বদলান — ${editId}`, `Change order — ${editId}`) : step === 'pick' ? L('অর্ডার নিন', 'Take order') : L('দেখে নিন', 'Check')}</h1>
                    <p className={cx('truncate text-xs text-muted', step === 'pick' && 'hidden sm:block')}>{step === 'pick' ? L('দোকান → ওষুধে চাপুন → দেখে পাঠান', 'Shop → tap medicines → check and send') : outlet ? `${outlet.name} · ${outlet.area}` : ''}</p>
                </div>
            </div>
            {step === 'pick' ? (
                <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-5">
                <div className="min-w-0 space-y-3">
                    {note && <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900 ring-1 ring-violet-100">{note}</div>}
                    {/* phone: the shop on top (the order is in the sheet); laptop: on top of the order, right */}
                    {!wide && shopBlock}

                    {/* ONE row, like the POS: type a name (or "napa 5 bx ⏎" / "3*napa ⏎"), paste a shop's whole message,
                        🎤 a phone order, 📷 a list photo; ⋯ = WhatsApp voice message / copied text. F2 comes here. */}
                    <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={onFile('photo')} />
                    <input ref={audioRef} type="file" accept="audio/*,.opus,.ogg,.m4a,.aac,.mp3" className="hidden" onChange={onFile('voice')} />
                    <div className="flex gap-2">
                        <div className="relative min-w-0 flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <Input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={enterAdds} onPaste={onPasteSearch} placeholder={L('ওষুধ · 3*napa ⏎ · বা মেসেজ পেস্ট', 'Medicine · 3*napa ⏎ · or paste a message')} className="pl-9 pr-16" aria-label={L('ওষুধ খুঁজুন, বা দোকানের মেসেজ পেস্ট করুন', "Search medicine, or paste the shop's message")} />
                            {q ? (
                                <button type="button" onClick={() => setQ('')} aria-label={L('মুছুন', 'Clear')} className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100">
                                    <X className="h-4 w-4" />
                                </button>
                            ) : (
                                wide && <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line px-1.5 text-[11px] text-muted">F2</kbd>
                            )}
                        </div>
                        <button type="button" onClick={() => pick('mic')} aria-label={L('ফোনের অর্ডার মুখে বলুন', 'Say the phone order')} title={L('ফোনের অর্ডার মুখে বলুন (ফোন রাখার পর)', 'Say the phone order (after the call)')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-slate-700 hover:bg-slate-50">
                            <Mic className="h-5 w-5" />
                        </button>
                        <button type="button" onClick={() => pick('photo')} aria-label={L('লিস্টের ছবি', 'List photo')} title={L('হাতে লেখা লিস্ট / খাতার ছবি', 'Photo of a handwritten list / book')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-slate-700 hover:bg-slate-50">
                            <Camera className="h-5 w-5" />
                        </button>
                        <Menu
                            title={L('দোকানের অর্ডার আনুন', "Bring in the shop's order")}
                            width={280}
                            // only what the row has no icon for (🎤 and 📷 are already one tap) — no second door
                            items={[
                                { key: 'paste', icon: ClipboardPaste, label: L('WhatsApp / SMS-এর লেখা বসান', 'Paste WhatsApp / SMS text'), onSelect: () => pick('text') },
                                { key: 'voice', icon: FileAudio, label: L('WhatsApp ভয়েস মেসেজ', 'WhatsApp voice message'), onSelect: () => pick('voice') },
                            ]}
                            trigger={({ ref, props, open }) => (
                                <button ref={ref} type="button" {...props} aria-expanded={open} aria-label={L('আরও', 'More')} title={L('আরও', 'More')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-slate-600 hover:bg-slate-50">
                                    <MoreHorizontal className="h-5 w-5" />
                                </button>
                            )}
                        />
                    </div>
                    {quick && (
                        <p className="flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
                            <CornerDownLeft className="h-4 w-4 shrink-0" /> {L('Enter চাপলে যোগ হবে:', 'Press Enter to add:')} <b>{quick.c.m.brand}</b> · {fmtQty(quick.qty, quickUnit(quick))}
                        </p>
                    )}

                    {/* the shop's own WhatsApp / SMS list, photo, voice message or phone order → lines fill themselves */}
                    {pasteOpen && <PasteOrder s={s} catalog={catalog} book={book} outletId={outletId} unitFor={defUnit} onAdd={addMany} onClose={() => setPasteOpen(false)} incoming={incoming} />}

                    {/* like the buy list's "কিনতে হবে · সব তুলুন": what this shop takes, its last order in one tap */}
                    {lastPo && !n && !pasteOpen && (
                        <button type="button" onClick={copyLast} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-brand-50 px-3 text-left text-sm text-brand-900 ring-1 ring-brand-200 hover:bg-brand-100">
                            <History className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 flex-1">
                                <b>{L('আগের মতো', 'Same as last')}</b> — {fmtDate(lastPo.at)}: {linesText(s, lastPo.lines.slice(0, 3))}
                                {lastPo.lines.length > 3 ? ` +${fmtNum(lastPo.lines.length - 3)}` : ''}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white"><Plus className="h-3.5 w-3.5" /> {L('সব তুলুন', 'Add all')}</span>
                        </button>
                    )}

                    {/* short list for THIS shop: what it asked for and I did not have — say it now, one tap to add */}
                    {shopAsks.length > 0 && (wide || asksOpen) && (
                        <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900 ring-1 ring-violet-200">
                            <div className="mb-1.5 font-medium">{L('এই দোকান চেয়েছিল (শর্ট লিস্ট)', 'This shop asked for (short list)')}</div>
                            <ul className="space-y-1.5">
                                {shopAsks.map(({ a, c, have }) => (
                                    <li key={a.id} className="flex flex-wrap items-center gap-2">
                                        <span className="min-w-0 flex-1">
                                            <b>{a.name}</b>
                                            {a.qty ? ` · ${fmtQty(a.qty, a.unit)}` : ''} · {have ? <span className="font-medium text-emerald-700">{L('এখন গুদামে আছে', 'In warehouse now')}</span> : c ? L('এখনো আসেনি', 'Not arrived yet') : L('আপনার ক্যাটালগে নেই', 'Not in your catalog')}
                                        </span>
                                        {have && !lineOf(c.medicineId) && (
                                            <button type="button" onClick={() => setLines((x) => [...x, { medicineId: c.medicineId, unit: a.unit && unitsOf(s, c.m).includes(a.unit) ? a.unit : defUnit(c), qty: a.qty || c.minQty || 1 }])} className="min-h-9 rounded-full bg-white px-3 text-xs font-semibold text-violet-900 ring-1 ring-violet-300 hover:bg-violet-100">
                                                {L('অর্ডারে দিন', 'Add to order')}
                                            </button>
                                        )}
                                        <button type="button" onClick={() => s.sup_closeAsks([a.id], L(`${a.name} শর্ট লিস্ট থেকে বাদ`, `${a.name} removed from short list`))} className="min-h-9 rounded-full px-2 text-xs text-violet-700 hover:bg-violet-100">
                                            {L('বাদ', 'Remove')}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* filter chips (POS's category row): this shop's usual · all · in stock · company */}
                    <div className="flex flex-wrap items-center gap-2">
                        {[
                            ['mine', L(`এই দোকান যা নেয় (${fmtNum(Object.keys(usual).length)})`, `What this shop takes (${fmtNum(Object.keys(usual).length)})`)],
                            ['all', L('সব', 'All')],
                            ['stock', L('স্টকে আছে', 'In stock')],
                        ]
                            .filter(([v]) => v !== 'mine' || Object.keys(usual).length)
                            .map(([v, l]) => (
                                <button key={v} type="button" aria-pressed={view === v} onClick={() => setShow(v)} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', view === v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                                    {l}
                                </button>
                            ))}
                        <ChoiceMenu label={L('কোম্পানি', 'Company')} value={company} onChange={setCompany} options={[{ value: '', label: L('সব', 'All') }, ...companies.map((c) => ({ value: c, label: c }))]} />
                        {/* phone: this shop's short list is one chip (the box pushed the medicines off the screen) */}
                        {!wide && shopAsks.length > 0 && (
                            <button type="button" aria-expanded={asksOpen} onClick={() => setAsksOpen((v) => !v)} className="min-h-10 rounded-full bg-violet-50 px-3 text-sm font-medium text-violet-800 ring-1 ring-violet-200">
                                {L(`চেয়েছিল ${fmtNum(shopAsks.length)}টা`, `Asked ${fmtNum(shopAsks.length)}`)} {asksOpen ? '▴' : '▾'}
                            </button>
                        )}
                        {/* tiles or a dense list — each person's own choice, kept on this device */}
                        <div className="ml-auto flex overflow-hidden rounded-xl ring-1 ring-line" role="group" aria-label={L('দেখানোর ধরন', 'View')}>
                            {[['tile', LayoutGrid, L('টাইল', 'Tiles')], ['list', List, L('লিস্ট', 'List')]].map(([v, Icon, tt]) => (
                                <button key={v} type="button" aria-pressed={layout === v} onClick={() => setLayout(v)} title={tt} aria-label={tt} className={cx('grid h-10 w-10 place-items-center', layout === v ? 'bg-ink text-white' : 'bg-white text-slate-600 hover:bg-slate-50')}>
                                    <Icon className="h-4 w-4" />
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* the catalog as tiles — tap = add (again = +1); qty and box / strip are on the order */}
                    <div className={layout === 'list' ? 'overflow-hidden rounded-2xl border border-line bg-white' : 'grid grid-cols-2 items-start gap-2 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]'}>
                        {pg.data.map((c) => (
                            <SupTile key={c.id} s={s} c={c} line={lineOf(c.medicineId)} outletId={outletId} outlet={outlet} stock={supStockOf(sup_stock, c.medicineId)} lot={pickFromStock(sup_stock, c.medicineId, 1).picks[0]} unit={defUnit(c)} usual={!!usual[c.medicineId]} onTap={() => tap(c)} onQty={(v) => setQty(c.medicineId, v)} list={layout === 'list'} />
                        ))}
                    </div>
                    {!rows.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{q.trim() ? L(`“${q.trim()}” আপনার ক্যাটালগে নেই`, `“${q.trim()}” is not in your catalog`) : L('এই বাছাইয়ে কিছু নেই', 'Nothing for this filter')} — {L('“সব” দেখুন বা অন্য নাম লিখুন।', 'see “All” or type another name.')}</p>}
                    {/* the shop asked for something I don't have → short list in one tap (this shop, the name it said).
                        Shown under any search without a sure match — a close-looking list ("ace" → Napa…) is not "found". */}
                    {q.trim() && !quick && (() => {
                        // "monas 2 bx" → Monas 10 · 2 Box (the same reader as the box above, over every medicine); a weak
                        // match keeps the typed name ("ace 2 bx" → "ace")
                        const r = parseSpoken(q.replace(/^\s*([\d০-৯]+)\s*\*\s*/, '$1 '), s.medicines)[0];
                        const hit = r?.conf === 'ok' ? r.med : null;
                        const said = /[\d০-৯]/.test(q) ? r?.qty : null;
                        const name = hit?.brand || q.replace(/\s*[x×*]?\s*[\d০-৯]+\s*\S*\s*$/, '').trim() || q.trim();
                        return (
                            <button type="button" onClick={() => (s.sup_addAsk({ medicineId: hit?.id || null, name, outletId, qty: said || null, unit: r?.saidUnit || null, by }), setQ(''))} className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                                <ClipboardList className="h-4 w-4" /> {L(`খুঁজে পাননি? “${name}” শর্ট লিস্টে রাখুন${outlet ? ` — ${outlet.name} চেয়েছে` : ''}`, `Not found? Keep “${name}” in the short list${outlet ? ` — ${outlet.name} asked` : ''}`)}
                            </button>
                        );
                    })()}
                    <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />
                    {/* the POS's key line — laptop only (the office taking a phone order) */}
                    {wide && (
                        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                            {[['F2', L('ওষুধ খুঁজুন', 'Find medicine')], ['F4', L('দোকান', 'Shop')], ['Enter', L('প্রথমটা যোগ', 'Add the first')], ['Esc', L('খোঁজা মুছুন', 'Clear search')], ['F10', L('দেখে পাঠান', 'Check and send')]].map(([k, t]) => (
                                <span key={k}><kbd className="rounded border border-line px-1.5 font-sans">{k}</kbd> {t}</span>
                            ))}
                        </p>
                    )}
                </div>
                {/* laptop: the order (shop on top, like the POS's customer) stays in sight while the tiles scroll */}
                {wide && (
                    <aside className="sticky top-20 space-y-2">
                        {shopBlock}
                        <div className="rounded-2xl bg-white p-3 ring-1 ring-line">
                            <div className="mb-2 flex items-baseline justify-between">
                                <b className="text-sm">{L('এই অর্ডার', 'This order')}</b>
                                <span className="text-xs text-muted">{L(`${fmtNum(n)}টা ওষুধ`, `${fmtNum(n)} medicines`)}</span>
                            </div>
                            {cartLines}
                            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2">
                                <span className="text-sm text-muted">{L('মোট', 'Total')}</span>
                                <b className="text-lg tabular-nums">{taka(total)}</b>
                            </div>
                            {!outlet && n > 0 && <p className="mt-1 text-xs font-medium text-amber-700">{L('উপরে দোকান বাছুন (F4)', 'Pick the shop above (F4)')}</p>}
                            <Button size="lg" className="mt-2 w-full" disabled={saveDisabled} onClick={onSave}>
                                {n ? L('দেখে পাঠান', 'Check and send') : L('ওষুধে চাপুন', 'Tap medicines')} {n > 0 && <kbd className="ml-1 rounded bg-white/20 px-1.5 text-[11px] font-normal">F10</kbd>}
                            </Button>
                            <button type="button" onClick={cancel} className="mt-1 min-h-10 w-full rounded-lg text-sm text-muted hover:bg-slate-50">{L('বাতিল', 'Cancel')}</button>
                        </div>
                    </aside>
                )}
                </div>
            ) : (
                <div className="mx-auto max-w-3xl space-y-4">
                    <button type="button" onClick={() => setStep('pick')} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        <ArrowLeft className="h-4 w-4" /> {L('আরও ওষুধ যোগ করুন', 'Add more medicines')}
                    </button>

                    {onApp ? (
                        <p className="flex items-start gap-2 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900">
                            <Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> {L('দোকান অ্যাপে আছে — তারা “ঠিক আছে” বললে পাঠাবেন; ইনভয়েস দুই খাতায় নিজে উঠবে।', 'Shop is on the app — send when they say “OK”; the invoice goes into both books by itself.')}
                        </p>
                    ) : (
                        <p className="rounded-xl bg-sky-50 p-2.5 text-xs text-sky-900">
                            {L('দোকান অ্যাপে নেই — মেমো ', 'Shop not on the app — the memo ')}{viaEff === 'whatsapp' ? L('আপনার WhatsApp থেকে যাবে (ফ্রি)', 'goes from your WhatsApp (free)') : L('SMS-এ যাবে', 'goes by SMS')}{L(', বাকি আপনার খাতায়।', ', the due in your book.')}{' '}
                            <button type="button" onClick={() => sup_invitePharmacy(outletId, 'SMS')} className="font-medium underline">
                                {L('অ্যাপে আসতে বলুন', 'Ask to join the app')}
                            </button>
                        </p>
                    )}

                    {/* the shop's standing discount — set once, every order uses it. One line; the % chips only on "বদলান"
                        (they were 18 buttons on top of every order, changed maybe once a month). */}
                    {showDisc && !isMr ? (
                        <div className="space-y-2 rounded-xl border border-line p-3">
                            <div className="flex items-center justify-between text-sm font-medium">
                                <span>
                                    {L('এই দোকানের ছাড়', "This shop's discount")} <span className="font-normal text-muted">{L('(সবসময় — পরের অর্ডারেও)', '(always — next orders too)')}</span>
                                </span>
                                <button type="button" onClick={() => setShowDisc(false)} className="text-xs text-brand-700">
                                    {L('ঠিক আছে', 'OK')}
                                </button>
                            </div>
                            <PctRow label={L('সব ওষুধে', 'All medicines')} value={shopPct} onPick={changeShopPct} />
                            {orderCompanies.map((co) => {
                                const own = outlet?.discountByCompany?.[co];
                                return <PctRow key={co} label={co} value={own ?? null} inherit={shopPct} onPick={(p) => changeCompanyPct(co, p)} />;
                            })}
                            <p className="text-xs text-muted">{L('কোম্পানি ধরে আলাদা দিলে সেটাই খাটে; একটা ওষুধে আলাদা দাম দিতে নিচে দামে চাপুন।', 'A company-wise discount wins if set; to give one medicine its own price, tap its price below.')}</p>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                            <span className="min-w-0 flex-1 text-slate-700">
                                {L('দোকানের ছাড়: ', 'Shop discount: ')}<b>{shopPct ? `${digits(shopPct)}%` : L('নেই', 'None')}</b>
                                {orderCompanies.filter((co) => outlet?.discountByCompany?.[co] != null).map((co) => ` · ${co} ${digits(outlet.discountByCompany[co])}%`).join('')}
                            </span>
                            {!isMr && (
                                <button type="button" onClick={() => setShowDisc(true)} className="shrink-0 font-medium text-brand-700">
                                    {L('বদলান', 'Change')}
                                </button>
                            )}
                        </div>
                    )}

                    <ul className="space-y-2">
                        {priced.map((l) => (
                            <ReviewLine key={l.medicineId} l={l} isMr={isMr} onPrice={(p) => patch(l.medicineId, p)} onQty={(v) => setQty(l.medicineId, v)} onAlways={(pct) => changeMedPct(l, pct)} />
                        ))}
                    </ul>

                    {/* ৳ off the whole order — rare (bargaining at the counter): a small link until it is needed */}
                    {showOff || offNum ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mr-1 text-sm">{L('মোট থেকে কম:', 'Off the total:')}</span>
                            {[0, 50, 100, 200].map((v) => (
                                <button key={v} type="button" aria-pressed={(parseFloat(off) || 0) === v} onClick={() => setOff(v ? String(v) : '')} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', (parseFloat(off) || 0) === v ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                                    {v ? taka(v) : L('নেই', 'None')}
                                </button>
                            ))}
                            <Input inputMode="decimal" value={off} onChange={(e) => setOff(e.target.value.replace(/[^\d.]/g, ''))} placeholder={L('নিজে ৳', 'Own ৳')} className="h-9 w-24" aria-label={L('মোট থেকে কত কম', 'How much off the total')} />
                        </div>
                    ) : (
                        <button type="button" onClick={() => setShowOff(true)} className="text-sm font-medium text-brand-700">
                            {L('মোট থেকে কিছু কম দেবেন?', 'Give something off the total?')}
                        </button>
                    )}
                    {belowFloor && (
                        <p className={cx('rounded-xl p-2.5 text-xs', isMr ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-900')}>
                            {isMr
                                ? L(`আপনার কোম্পানির সর্বনিম্ন দামের নিচে চলে যাচ্ছে${belowLines.length ? ` (${belowLines.map((l) => l.m.brand).join(', ')})` : ''} — এত কম দিতে মালিক / ম্যানেজারকে বলুন।`, `Going below your company's lowest price${belowLines.length ? ` (${belowLines.map((l) => l.m.brand).join(', ')})` : ''} — ask the owner / manager to give this low.`)
                                : L(`সর্বনিম্ন দামের নিচে${belowLines.length ? ` (${belowLines.map((l) => l.m.brand).join(', ')})` : ''} — লাভ কমবে, তবু চাইলে পাঠাতে পারেন।`, `Below the lowest price${belowLines.length ? ` (${belowLines.map((l) => l.m.brand).join(', ')})` : ''} — profit drops, but you can still send.`)}
                        </p>
                    )}

                    <div className="flex items-baseline justify-between border-t border-line pt-3">
                        <span className="text-sm text-muted">{L(`${fmtNum(n)}টা ওষুধ`, `${fmtNum(n)} medicines`)}{offNum ? ` · ${taka(offNum)} ${L('কম', 'off')}` : ''}{whenEff === 'now' && later.length ? L(' · এখন যাবে', ' · goes now') : ''}</span>
                        <b className="text-xl tabular-nums">{taka(bill)}</b>
                    </div>
                    {/* the part the godown cannot give now — said before the memo, not discovered after it */}
                    {whenEff === 'now' && later.length > 0 && (
                        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                            {L(`গুদামে নেই — এখন যাবে না, বিলেও নেই; “পরে দেব” হয়ে ${outlet?.name || 'দোকানের'} নামে থাকবে: `, `Not in warehouse — will not go now, not on the bill; stays as “Give later” for ${outlet?.name || 'the shop'}: `)}{later.map((l) => `${l.m.brand} ${fmtQty(Math.ceil(l.short / (unitBase(l.m, l.unit) || 1)), l.unit)}`).join(', ')} · {L('অর্ডারের পুরো দাম ছিল', 'full order value was')} {taka(total)}
                        </p>
                    )}
                    {/* বাকি বন্ধ: say it before the memo, not after the goods left */}
                    {hold && (
                        <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 ring-1 ring-rose-200">
                            {whenEff === 'now'
                                ? holdShort
                                    ? isMr
                                        ? L(`এই দোকানের বাকি বন্ধ — পুরো ${taka(bill)} নগদ নিলে তবেই মেমো। নইলে মালিক / ম্যানেজারকে বলুন।`, `Credit is stopped for this shop — memo only with the full ${taka(bill)} in cash. Otherwise ask the owner / manager.`)
                                        : L(`এই দোকানের বাকি বন্ধ — পুরো ${taka(bill)} নগদ নিন। তবু বাকিতে দিলে আপনার দায়িত্বে যাবে।`, `Credit is stopped for this shop — take the full ${taka(bill)} in cash. Giving it on credit anyway is on you.`)
                                    : L('বাকি বন্ধ — পুরো টাকা নেওয়া হচ্ছে, ঠিক আছে।', 'Credit stopped — full money is taken, fine.')
                                : L('এই দোকানের বাকি বন্ধ — মাল পাঠানোর সময় পুরো টাকা নগদ নিতে হবে।', 'Credit is stopped for this shop — take the full money in cash when the goods go.')}
                        </p>
                    )}
                    {/* "কবে পাবো?" — answered before the shop asks, and written in the order note to the shop */}
                    {whenEff === 'later' && (
                        <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                            <Truck className="h-4 w-4 shrink-0 text-brand-700" />
                            {nextDay ? (
                                <span>
                                    {L('মাল যাবে: ', 'Goods go: ')}<b>{dayTx}</b>
                                    {nextDay.mrName ? <span className="text-muted"> · {L(`${nextDay.mrName}-এর রুট`, `${nextDay.mrName}'s route`)}</span> : null}
                                </span>
                            ) : (
                                <span className="text-amber-800">{L('এই এলাকা কোনো রুটে নেই — কবে যাবে দোকানকে নিজে বলুন।', 'This area is on no route — tell the shop the day yourself.')}</span>
                            )}
                        </p>
                    )}
                    {outlet && <PayHabit outlet={outlet} />}
                    {cr?.limit > 0 && (
                        <div className={cx('rounded-xl px-3 py-2 text-xs', bill > cr.available ? 'bg-rose-50 text-rose-700' : 'bg-slate-50 text-slate-600')}>
                            {L('বাকির সীমা', 'Credit limit')} {taka(cr.limit)} · {L('এখন বাকি', 'due now')} {taka(cr.used)} · {L('খালি', 'free')} {taka(cr.available)}{bill > cr.available ? L(` — এই অর্ডারে ${taka(bill - cr.available)} বেশি, কিছু টাকা নিন`, ` — this order is ${taka(bill - cr.available)} over, take some money`) : ''}
                        </div>
                    )}

                    {/* an order being changed is still "to send" — no memo / money here (that happens when it goes) */}
                    {!editId && (
                    <div className="space-y-2 rounded-xl border border-line p-3">
                        <Segmented value={whenEff} onChange={setWhen} options={[{ value: 'now', label: onApp ? L('এখনই দিলাম', 'Given now') : L('এখনই দিলাম (মেমো)', 'Given now (memo)') }, { value: 'later', label: L('পরে পাঠাব', 'Send later') }]} />
                        {whenEff === 'later' && onApp && <p className="text-xs text-muted">{L('দোকান অ্যাপে "ঠিক আছে" বললে গুদাম পাঠাবে।', 'The warehouse sends when the shop says "OK" on the app.')}</p>}
                        {/* off-app shop: the memo / order note goes back the way the shop talks — WhatsApp is free, SMS costs */}
                        {!onApp && outlet?.phone && (
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="text-muted">{whenEff === 'now' ? L('মেমো যাবে', 'Memo goes') : L('অর্ডারের খবর যাবে', 'Order note goes')}:</span>
                                <Segmented
                                    value={viaEff}
                                    onChange={(v) => (setVia(v), bizUpdate('supplierOutletBook', outletId, { memoVia: v }, L(`${outlet.name}: মেমো এখন থেকে ${v === 'whatsapp' ? 'WhatsApp-এ' : 'SMS-এ'}`, `${outlet.name}: memo by ${v === 'whatsapp' ? 'WhatsApp' : 'SMS'} from now`)))}
                                    options={[
                                        { value: 'whatsapp', label: L('WhatsApp (ফ্রি)', 'WhatsApp (free)') },
                                        { value: 'sms', label: 'SMS' },
                                    ]}
                                />
                            </div>
                        )}
                        {whenEff === 'now' && onApp && <p className="text-xs text-muted">{L('মাল দোকানের "মাল বুঝে নিন"-এ যাবে; গুনে নিলে ইনভয়েস দুই খাতায় উঠবে।', 'Goods go to the shop\'s "Receive goods"; once counted, the invoice goes into both books.')}</p>}
                        {whenEff === 'now' && (
                            <PayFields
                                outletId={outletId}
                                value={pay}
                                onChange={setPay}
                                autoFocus={false}
                                placeholder={L(`এখন কত নিলেন (বাকি থাকবে ${taka(bill - payNum)})`, `Money taken now (due left ${taka(bill - payNum)})`)}
                                // this bill's own ready amounts (not the shop's old due; only what goes now)
                                chips={bill > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                        {[
                                            [L('পুরো', 'Full'), Math.round(bill)],
                                            // Over the credit room → the part that keeps the shop inside its limit.
                                            cr?.limit > 0 && bill > cr.available && [L('সীমার মধ্যে রাখতে', 'To stay in limit'), Math.round(bill - cr.available)],
                                            [L('অর্ধেক', 'Half'), Math.round(bill / 2)],
                                            [L('এখন না', 'Not now'), 0],
                                        ]
                                            .filter(Boolean)
                                            .map(([l, v]) => (
                                                <button key={l} type="button" onClick={() => setPaid(v ? String(v) : '')} className={cx('min-h-10 rounded-full px-3 text-xs ring-1', (parseFloat(paid) || 0) === v ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                                                    {l}
                                                    {v ? ` · ${taka(v)}` : ''}
                                                </button>
                                            ))}
                                    </div>
                                ) : null}
                            />
                        )}
                        {whenEff === 'now' && payNum > 0 && pay.method === 'Cheque' && <p className="text-xs text-muted">{L('চেক জমা হলে তবেই এই বিলের বাকি কমবে।', "This bill's due drops only when the cheque clears.")}</p>}
                    </div>
                    )}
                    {/* who took it: already known (the MR himself / the visit list) → one line; the list only on "বদলান" */}
                    {showBy && !isMr ? (
                        <Field label={L('কে নিলেন', 'Taken by')}>
                            <Select value={by} onChange={(e) => (setBy(e.target.value), setShowBy(false))}>
                                {supplierTeam.map((m) => (
                                    <option key={m.id} value={m.name}>
                                        {m.name}
                                    </option>
                                ))}
                                <option value="Office">{L('অফিস', 'Office')}</option>
                            </Select>
                        </Field>
                    ) : (
                        <p className="text-sm text-muted">
                            {L('নিলেন: ', 'Taken by: ')}<b className="text-ink">{by === 'Office' ? L('অফিস', 'Office') : by}</b>
                            {!isMr && (
                                <button type="button" onClick={() => setShowBy(true)} className="ml-2 font-medium text-brand-700">
                                    {L('বদলান', 'Change')}
                                </button>
                            )}
                        </p>
                    )}
                </div>
            )}
            {/* send — stuck to the bottom (above the phone's menu bar), like the pharmacy's purchase page */}
            {/* laptop pick: the button is on the order (right) */}
            {!(wide && step === 'pick') && (
            <div className={cx('sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-20 mt-3 lg:bottom-3', step === 'review' && 'mx-auto max-w-3xl')}>
                <div className="flex items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-line backdrop-blur dark:bg-slate-900/95">
                    {/* phone pick: tap the count → the order sheet (−/+, box / strip, remove) — the POS's cart */}
                    <button type="button" disabled={step !== 'pick' || !n} onClick={() => setCartOpen(true)} className="min-w-0 flex-1 rounded-lg text-left enabled:hover:bg-slate-50">
                        <div className="flex items-center gap-1 text-xs text-muted">
                            {n ? L(`${fmtNum(n)}টা ওষুধ`, `${fmtNum(n)} medicines`) : L('এখনো কিছু নেওয়া হয়নি', 'Nothing picked yet')}
                            {step === 'pick' && n > 0 && <span className="font-medium text-brand-700">· {L('দেখুন ▴', 'See ▴')}</span>}
                        </div>
                        {!outlet && n > 0 ? <div className="truncate text-sm font-medium text-amber-700">{L('উপরে দোকান বাছুন', 'Pick the shop above')}</div> : <div className="text-lg font-bold tabular-nums">{taka(step === 'review' ? bill : total)}</div>}
                    </button>
                    <Button size="lg" className="shrink-0" disabled={saveDisabled} onClick={onSave}>
                        {step === 'pick' ? (n ? L('দেখে পাঠান', 'Check and send') : L('ওষুধে চাপুন', 'Tap medicines')) : saveText}
                    </Button>
                </div>
            </div>
            )}
            <Drawer open={cartOpen && step === 'pick' && !wide} onClose={() => setCartOpen(false)} title={L('এই অর্ডার', 'This order')} subtitle={outlet ? `${outlet.name} · ${taka(total)}` : taka(total)}>
                {cloneElement(cartLines, { tall: true })}
                <Button size="lg" className="mt-3 w-full" disabled={saveDisabled} onClick={() => (setCartOpen(false), onSave())}>
                    {L('দেখে পাঠান', 'Check and send')} · {taka(total)}
                </Button>
            </Drawer>
        </div>
    );
}

/** lg and up (≥1024px) — the POS's two columns; live, so turning a tablet changes it. */
function useWide() {
    const q = '(min-width: 1024px)';
    const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches;
    const [v, setV] = useState(get);
    useEffect(() => {
        const mq = window.matchMedia?.(q);
        if (!mq) return;
        const on = () => setV(mq.matches);
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, []);
    return v;
}

/**
 * One medicine (the POS's MedCard, supplier numbers): name, company · stock, MY price for THIS shop per its usual unit
 * (big), and only the badges that matter — offer, expiry near, out of stock, "এই দোকান নেয়". Tap = add.
 * In the order → − qty + right on it (type "10" straight in: a phone order says "১০ বক্স", not ten taps).
 * list = one dense row (owner / office on a laptop: 15–20 on a screen; most medicines have no real picture).
 */
function SupTile({ s, c, line, outletId, outlet, stock, lot, unit, usual, onTap, onQty, list }) {
    const { L } = s;
    const m = c.m;
    const offer = offerFor(s, outletId, c.medicineId);
    const u = line?.unit || unit;
    const rate = line ? lineRate(s, m, line, shopPctFor(outlet, m).pct, offer) : baseRate(s, m, u, shopPctFor(outlet, m).pct, offer);
    const out = stock <= 0;
    const near = !out && lot && daysUntil(lot.expiry) <= SHORT_EXP_DAYS;
    const offerBadge = offer && (offer.kind === 'scheme' ? L(`${digits(offer.buyQty)}+${digits(offer.freeQty)} ফ্রি`, `${digits(offer.buyQty)}+${digits(offer.freeQty)} free`) : L(`${digits(offer.discountPct)}% অফার`, `${digits(offer.discountPct)}% offer`));
    const stockTx = <span className={cx('tabular-nums', out ? 'font-semibold text-rose-600' : 'text-muted')}>{out ? L('স্টকে নেই', 'Out of stock') : fmtQty(stock, m.pack)}</span>;
    const price = (
        <span className="shrink-0 whitespace-nowrap leading-none">
            <span className="text-base font-bold tabular-nums">{taka(rate)}</span>
            <span className="text-xs text-muted">/{unitName(u)}</span>
        </span>
    );
    const badges = [
        offerBadge && <Badge key="o" tone="violet">{offerBadge}</Badge>,
        near && <Badge key="e" tone="amber">{L(`মেয়াদ ${expMY(lot.expiry)}`, `exp ${expMY(lot.expiry)}`)}</Badge>,
        usual && !line && <Badge key="u" tone="brand">{L('এই দোকান নেয়', 'Shop takes')}</Badge>,
    ].filter(Boolean);
    const qty = line && (
        <span className="flex items-center gap-1.5">
            <MiniStepper value={line.qty} onChange={onQty} label={L(`${m.brand} — কত ${unitName(line.unit)}`, `${m.brand} — how many ${unitName(line.unit)}`)} />
            <span className="text-xs text-muted">{unitName(line.unit)}</span>
        </span>
    );
    const label = `${m.brand} — ${taka(rate)}/${unitName(u)}${line ? ` · ${fmtQty(line.qty, line.unit)} ${L('অর্ডারে', 'in order')}` : ''}`;
    if (list)
        return (
            <div className={cx('flex min-h-14 flex-wrap items-center justify-end gap-x-2 gap-y-1 border-b border-line px-2.5 py-1.5 last:border-0', line && 'bg-brand-50/50')}>
                {/* a narrow phone: − qty + drops under the name instead of squeezing it */}
                <button type="button" onClick={onTap} aria-label={label} className="flex min-w-[12rem] flex-1 items-center gap-2 text-left">
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{m.brand}</span>
                        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs">
                            {stockTx}
                            <span className="truncate text-muted">· {m.company}</span>
                            {badges}
                        </span>
                    </span>
                    {price}
                </button>
                {line ? (
                    qty
                ) : (
                    <button type="button" onClick={onTap} aria-label={L(`${m.brand} যোগ`, `Add ${m.brand}`)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 hover:bg-brand-100">
                        <Plus className="h-4 w-4" />
                    </button>
                )}
            </div>
        );
    return (
        <div className={cx('lift relative flex flex-col rounded-2xl border bg-white shadow-card', line ? 'border-brand-500 bg-brand-50/40' : 'border-line hover:border-brand-300')}>
            <button type="button" onClick={onTap} aria-label={label} className="press flex flex-col gap-1 p-2 text-left">
                <span className="flex items-start gap-2">
                    <MedImage med={m} size={36} className="block shrink-0" />
                    <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 break-words text-sm font-semibold leading-tight">{m.brand}</span>
                        <span className="block truncate text-xs text-muted">{m.company}</span>
                    </span>
                </span>
                <span className="flex items-center justify-between gap-1 text-xs leading-tight">
                    <span className="line-clamp-2 min-w-0 flex-1">{stockTx}</span>
                    {price}
                </span>
                {!line && <span className="flex h-6 min-w-0 flex-wrap items-center gap-1 overflow-hidden">{badges}</span>}
            </button>
            {line && <div className="px-2 pb-2">{qty}</div>}
        </div>
    );
}

/** The order's lines (laptop: right panel · phone: the sheet): −/+, box / strip (only what I sell), line total, remove. */
function CartLines({ s, priced, onQty, onUnit, unitsFor, tall }) {
    const { L } = s;
    if (!priced.length) return <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{L('ওষুধে চাপুন — এখানে জমবে।', 'Tap medicines — they collect here.')}</p>;
    return (
        <ul className={cx('space-y-1.5', !tall && 'max-h-[52vh] overflow-y-auto')}>
            {priced.map((l) => {
                const us = unitsFor(l.m);
                return (
                    <li key={l.medicineId} className="rounded-xl bg-slate-50 px-2.5 py-2">
                        <div className="flex items-start gap-2">
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{l.m.brand}</span>
                                <span className="text-xs text-muted">{taka(l.rate)}/{unitName(l.unit)}{l.free > 0 ? ` · +${fmtQty(l.free, l.unit)} ${L('ফ্রি', 'free')}` : ''}{l.short > 0 ? L(' · স্টকে কম', ' · low stock') : ''}</span>
                            </span>
                            <b className="shrink-0 text-sm tabular-nums">{taka(l.total)}</b>
                            <button type="button" onClick={() => onQty(l.medicineId, 0)} aria-label={L(`${l.m.brand} বাদ`, `Remove ${l.m.brand}`)} className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-white hover:text-rose-600">
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <MiniStepper value={l.qty} onChange={(v) => onQty(l.medicineId, v)} />
                            {us.length > 1 && (
                                <div className="flex overflow-hidden rounded-lg ring-1 ring-line" role="group" aria-label={L('একক', 'Unit')}>
                                    {us.map((x) => (
                                        <button key={x} type="button" aria-pressed={l.unit === x} onClick={() => onUnit(l.medicineId, x)} className={cx('min-h-9 px-2.5 text-xs', l.unit === x ? 'bg-brand-700 text-white' : 'bg-white hover:bg-slate-50')}>
                                            {unitName(x)}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * Which shop — one search (name · phone · area) and chips for the likely ones, so it is one tap most days:
 * আধা-নেওয়া (a kept draft) · আজ অর্ডারের দিন (mrRoute.orderDueToday) · সম্প্রতি (my last orders' shops).
 */
function ShopPick({ s, book, current, picked, onPick, onKeep }) {
    const { L } = s;
    const [q, setQ] = useState('');
    const drafts = readDrafts();
    const ids = new Set(book.map((o) => o.id));
    const byId = (id) => book.find((o) => o.id === id);
    const recent = [];
    for (const p of [...(s.purchaseOrders || [])].filter((p) => p.supplierId === ME).sort((a, b) => String(b.at).localeCompare(String(a.at)))) {
        const id = p.outletId || (p.pharmacyId === 'shifa' ? OUR_OUTLET : null);
        if (id && ids.has(id) && !recent.includes(id)) recent.push(id);
        if (recent.length >= 5) break;
    }
    const groups = [
        [L('আধা-নেওয়া', 'Half-taken'), Object.keys(drafts).filter((id) => ids.has(id)), 'amber'],
        [L('আজ অর্ডারের দিন', 'Order day today'), orderDueToday(s, book).map((x) => x.outlet.id), 'blue'],
        [L('সম্প্রতি', 'Recent'), recent, 'slate'],
    ];
    const seen = new Set();
    const t = _n(q);
    const hits = t ? book.filter((o) => _n(`${o.name} ${o.area} ${o.phone || ''}`).includes(t) || (o.phone && o.phone.replace(/\D/g, '').includes(t.replace(/\D/g, '') || '#'))).slice(0, 8) : [];
    const row = (o) => (
        <button key={o.id} type="button" onClick={() => onPick(o.id)} className={cx('flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left hover:border-brand-400', o.id === current ? 'border-brand-400 bg-brand-50/50' : 'border-line bg-white')}>
            <span className="min-w-0 flex-1">
                <b className="block truncate text-sm">{o.name}{o.id === OUR_OUTLET && <span className="ml-1.5 text-xs font-medium text-emerald-700">✓ {L('অ্যাপে', 'on app')}</span>}</b>
                <span className="text-xs text-muted">{o.area}{o.phone ? ` · ${o.phone}` : ''}</span>
            </span>
            <span className={cx('shrink-0 text-xs tabular-nums', o.outstanding ? 'text-rose-700' : 'text-muted')}>{L('বাকি', 'due')} {taka(o.outstanding)}</span>
        </button>
    );
    return (
        <div className="space-y-3 rounded-2xl bg-white p-3 ring-1 ring-brand-200">
            <div className="flex items-center gap-2">
                <Store className="h-5 w-5 shrink-0 text-brand-700" />
                <b className="min-w-0 flex-1 text-sm">{picked ? L(`কোন দোকানের অর্ডার? (${fmtNum(picked)}টা ওষুধ নেওয়া আছে)`, `Which shop's order? (${fmtNum(picked)} medicines picked)`) : L('কোন দোকানের অর্ডার?', "Which shop's order?")}</b>
                {onKeep && (
                    <button type="button" onClick={onKeep} className="min-h-9 rounded-lg px-2 text-sm text-muted hover:bg-slate-100">
                        {L('আগেরটাই', 'Keep')}
                    </button>
                )}
            </div>
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && hits[0] && (e.preventDefault(), onPick(hits[0].id))} placeholder={L('দোকানের নাম, ফোন বা এলাকা', 'Shop name, phone or area')} className="pl-9" aria-label={L('দোকান খুঁজুন', 'Find shop')} autoFocus />
            </div>
            {t ? (
                hits.length ? <div className="space-y-1.5">{hits.map(row)}</div> : <p className="text-sm text-muted">{L(`“${q.trim()}” খাতায় নেই — ফার্মেসি পেজে দোকান যোগ করুন।`, `“${q.trim()}” is not in your book — add the shop on the pharmacies page.`)}</p>
            ) : (
                groups.map(([label, list, tone]) => {
                    const show = list.filter((id) => !seen.has(id) && byId(id));
                    show.forEach((id) => seen.add(id));
                    return show.length ? (
                        <div key={label}>
                            <div className="mb-1.5"><Badge tone={tone}>{label}</Badge></div>
                            <div className="space-y-1.5">{show.map((id) => row(byId(id)))}</div>
                        </div>
                    ) : null;
                })
            )}
            <p className="text-xs text-muted">{L('WhatsApp মেসেজ পেস্ট করলে দোকান নিজে বাছা হয়।', 'Paste a WhatsApp message and the shop is picked by itself.')}</p>
        </div>
    );
}


/**
 * One standing-discount row: label · নেই / ১ / ২ / ৩ / ৫ % (+ "দোকানের মতো" for a company row = no own %).
 * value null on a company row = follows the shop's general % (`inherit`).
 */
function PctRow({ label, value, inherit, readOnly, onPick }) {
    const isCompany = inherit !== undefined;
    const eff = value ?? inherit ?? 0;
    const chip = (on) => cx('min-h-9 min-w-11 rounded-full px-2.5 text-xs ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50');
    return (
        <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 text-sm">{label}</span>
            {readOnly ? (
                <Badge tone={eff ? 'green' : 'slate'}>{eff ? lx(`${digits(eff)}% কম`, `${digits(eff)}% off`) : lx('নেই', 'None')}{isCompany && value == null ? lx(' (দোকানের মতো)', ' (as shop)') : ''}</Badge>
            ) : (
                <div className="flex flex-wrap gap-1">
                    {isCompany && (
                        <button type="button" aria-pressed={value == null} onClick={() => onPick(null)} className={chip(value == null)}>
                            {lx('দোকানের মতো', 'As shop')}{inherit ? ` (${digits(inherit)}%)` : ''}
                        </button>
                    )}
                    {PCTS.map((p) => (
                        <button key={p} type="button" aria-pressed={value === p} onClick={() => onPick(p)} className={chip(value === p)}>
                            {p ? `${digits(p)}%` : lx('নেই', 'None')}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

const Stepper = MiniStepper;

// a shop counts how long the box can sit on its shelf: under ~3 months most refuse it or want it on return terms
const SHORT_EXP_DAYS = 90;
const expMY = (iso) => `${digits(iso.slice(5, 7))}/${digits(iso.slice(2, 4))}`;



/** Review line: tap the price → −১ / −২ / −৫ % or own price (MR never below the floor). */
function ReviewLine({ l, isMr, onPrice, onQty, onAlways }) {
    const [open, setOpen] = useState(false);
    const [own, setOwn] = useState('');
    const { L } = useStore();
    const changed = !!(l.cutPct || (l.ownRate != null && l.ownRate !== ''));
    const below = l.rate < l.floor;
    const chip = (on) => cx('min-h-9 rounded-full px-3 text-xs ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50');
    return (
        <li className={cx('rounded-xl border p-3', below ? (isMr ? 'border-rose-300' : 'border-amber-300') : 'border-line')}>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="font-medium">{l.m.brand}</div>
                    <div className="text-xs text-muted">
                        {fmtQty(l.qty, l.unit)}
                        {l.free > 0 && <span className="text-violet-700"> + {fmtQty(l.free, l.unit)} {L('ফ্রি', 'free')}</span>}
                    </div>
                </div>
                <b className="tabular-nums">{taka(l.total)}</b>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <Stepper value={l.qty} onChange={onQty} />
                <button type="button" onClick={() => setOpen((v) => !v)} className={cx('inline-flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm ring-1', changed ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'ring-line hover:bg-slate-50')}>
                    <Tag className="h-3.5 w-3.5" /> {taka(l.rate)}/{unitName(l.unit)}
                </button>
                <span className="text-xs text-muted">{L(`MRP থেকে ${digits(mrpOff(l.m, l.unit, l.rate))}% কম`, `${digits(mrpOff(l.m, l.unit, l.rate))}% below MRP`)}</span>
            </div>
            {open && (
                <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-2.5">
                    <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={chip(!changed)} onClick={() => (onPrice({ cutPct: 0, ownRate: null }), setOwn(''))}>
                            {L('ঠিক দাম', 'Set price')}
                        </button>
                        {[1, 2, 5].map((p) => (
                            <button key={p} type="button" className={chip(l.cutPct === p && (l.ownRate == null || l.ownRate === ''))} onClick={() => (onPrice({ cutPct: p, ownRate: null }), setOwn(''))}>
                                −{digits(p)}%
                            </button>
                        ))}
                        <Input inputMode="decimal" value={own} onChange={(e) => (setOwn(e.target.value.replace(/[^\d.]/g, '')), onPrice({ cutPct: 0, ownRate: e.target.value.replace(/[^\d.]/g, '') || null }))} placeholder={L('নিজে ৳', 'Own ৳')} className="h-9 w-24" aria-label={L('নিজের দাম', 'Own price')} />
                    </div>
                    <p className={cx('text-xs', below ? (isMr ? 'text-rose-700' : 'text-amber-800') : 'text-muted')}>
                        {below ? (isMr ? L('সর্বনিম্ন দামের নিচে — এত কম দিতে পারবেন না', 'Below the lowest price — you cannot give this low') : L('সর্বনিম্ন দামের নিচে — লাভ কমবে', 'Below the lowest price — profit drops')) : L('শুধু এই অর্ডারে, এই ওষুধে।', 'Only this order, this medicine.')}
                    </p>
                    {/* owner / manager: keep this price for this shop on this medicine from now on */}
                    {!isMr && changed && l.noShop > 0 && (
                        <button type="button" onClick={() => (onAlways(r1((1 - l.rate / l.noShop) * 100)), setOpen(false), setOwn(''))} className="min-h-9 rounded-full bg-white px-3 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                            {L(`এই দোকানে ${l.m.brand}-এ সবসময় এই দাম`, `Always this price for ${l.m.brand} at this shop`)}
                        </button>
                    )}
                </div>
            )}
            {l.sp.from === 'med' && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    {L(`এই দোকানে এই ওষুধে আলাদা দাম (${digits(l.sp.pct)}% কম)`, `Own price for this medicine at this shop (${digits(l.sp.pct)}% off)`)}
                    {!isMr && (
                        <button type="button" onClick={() => onAlways(null)} className="font-medium text-rose-700">
                            {L('বাদ দিন', 'Remove')}
                        </button>
                    )}
                </p>
            )}
        </li>
    );
}
