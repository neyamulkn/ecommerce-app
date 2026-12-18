// POS v2 — fastest daily sale screen (POS_BRIEF.md).
// Walk-in cash sale of 2 items = scan, scan, Pay. Search / barcode / AI Rx scan / Rx Code all feed ONE cart.
// Desktop & tablet (≥768): left = search + Rx buttons + fast movers / results, right = cart + totals + payment + Pay (F9).
// Phone: search + camera scan + Rx scan on top, sticky bottom bar "৫টা · ৳63 — Pay" → cart sheet / pay sheet.
// Keys: F2 search · F4 customer · F6 discount · F8 hold · F9 payment · F10 pay & print · Esc close ·
//       Enter adds top result (Napa → Enter → 20 → Enter) · 3*napa · Alt+1/2/3 unit · +/− qty · ↑/↓ results.
// Rules kept from v1: role caps + Manager PIN override (audited), price override, below-cost, credit limit, Rx-only /
// controlled gate + dispensing register, register must be open, held bills, quotations/drafts/AI Care → cart, refill prompt.

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Search, ScanLine, Pause, ShoppingBag, AlertTriangle, MapPin, Percent, Info, ShieldCheck, FileText, Clock, Play, X, Layers,
    Wifi, WifiOff, RefreshCw, Lock, Unlock, Sparkles, Keyboard, UserCog, MoreHorizontal, Undo2, History, ClipboardList, Settings2, LayoutGrid, Tags,
    Trash2, ChevronRight, RotateCcw, Volume2, Vibrate, PackageSearch, Image as ImageIcon, CheckCircle2, Zap, Hand, ChevronUp, Printer,
    MessageSquare, BookOpen, Stethoscope, Eye, EyeOff, Mic, Store, ClipboardPaste, CalendarClock, Replace, Plus,
} from 'lucide-react';
import { pickListOf } from '../../lib/pickLists';
import { shopIdOf } from '../../lib/shop';
import { useStore, reservedIn } from '../../mock/store';
import { pharmacy } from '../../mock/data';
import { CONTROLLED_MAX_BASE, OFFLINE_DUE_LIMIT, SMS_TEMPLATES, fillTemplate } from '../../mock/slices/pharmacySales';
import { accessOf, posModeOf, staffOfSession, findStaffUser } from '../../mock/slices/session';
import { attendanceRow, ymd } from '../../mock/slices/workforce';
import {
    Badge, Button, Field, Segmented, Input, EmptyState as Empty, Popover, Menu, Modal, Drawer, DetailDrawer, FormPopover, PinModal, confirmAsk, useUndoToast,
} from '../../ui/kit';
import { posLookOf, ensurePosThemes, LookPicker, PAY_ACTIONS, payActionOf, IMG_MODES } from './pos/look';
import { CartTable, ItemInfo, MedRow, MedRowHead, CategoryChips } from './pos/TableParts';
import { CAT_BN } from './auto/festivals';
import OpeningCash, { openDrawer, lastKept } from './pos/OpeningCash';
import { menuFeatures } from '../../lib/shopSize';
import { StockStartSheet, hasStock } from './FirstDay';

const PAY_ICON = { show: Eye, quick: CheckCircle2, print: Printer, sms: MessageSquare, print_sms: Printer };
import { useOutOfStock } from './flows/OutOfStock';
import { WaiveFeeButton } from './care/ServiceFee';
import { HELP } from '../../ui/help';
import { CoachMark, attnClass } from '../../ui/Motion';
import { taka, pct, unitBase, fmtDate as shortDate, fmtTime as timeOf, fmtQty, digits as bnDigits, cx, isToday } from '../../lib/format';
import { outletName, sessionOutlet } from '../../lib/outlets';
import { searchMeds } from '../../lib/search';
import { useCounter, findSubstitutes, lookupBarcode, roundAmount, digits } from './P1_counter';
import { SubsPopover } from './pos/SubsList';
import { CustomerPickerSheet, CustomerPickerBody } from './P1_CustomerPicker';
import { BarcodeScanSheet } from './P1_BarcodeScan';
import { RxCodeSheet, RxRefForm, NO_RX_REASONS } from './P1_RxGate';
import { RefillPrompt, DoseSlip } from './P1_AfterSale';
import { billIdIn } from './returns/billId';

const ReturnDrawer = lazy(() => import('./returns/ReturnDrawer')); // a bill no. typed in the search box
const ReturnSlipModal = lazy(() => import('./returns/ReturnSlip'));
import { Receipt } from './pos/Receipt';
import { LineEdit } from './pos/Approvals';
import { PayPanel } from './pos/PayPanel';
import { CartLine } from './pos/CartLine';
import SafetyBar, { patientFor } from './pos/SafetyBar';
import { RxScanSheet } from './pos/RxScanReview';
import { AddDialog } from './pos/AddDialog';
import { AdHocSheet } from './pos/AdHocSheet';
import { masterOf, inShop } from '../../lib/master';
import { medFromGlobal } from '../../mock/slices/pharmacySales';
import { QuickButton } from './QuickSheet';
import useCan from '../../lib/useCan';
import { MedCard } from './pos/MedCard';
import VoiceSheet from './auto/VoiceSheet';
import PatientLookup from './pos/PatientLookup';
import { CareFlow } from './CareDesk';
import {
    priceCart, calcPayment, newPay, toCart, prefUnit, sellUnits, unitName, parseQuery, fastMovers, lastPurchase, counterSummary, fefoPlan,
    bnNum, scanFeedback, BLOCKER_TEXT, addReasons, nearestExpiry,
} from './pos/logic';
import { isMobileMethod } from '../../mock/slices/pharmacyStock';
import { drawerExpected, shiftRange } from './money';
import { canRun, useAllowance } from '../../ui/FreeAllowance';
import { inShopDay } from './dayCloseCalc';

// Print helpers & receipt stay importable from './Pos' (Sales history, Labels).
export { PrintStyle, Receipt, receiptFromSale } from './pos/Receipt';

const QUICK_DISC = [5, 10, 15]; // defaults — the live list is Admin's "pos.quickDisc"
const ON = 'bg-brand-700 text-white ring-brand-700';
const METHOD_BN = { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Card: 'কার্ড', Split: 'ভাগে', Due: 'বাকি' };
const PERM_BN = {
    discount_cap: 'সীমার বেশি ছাড়', price_override: 'দাম বদল', below_cost: 'কেনা দামের নিচে', credit_limit: 'বাকির সীমা পার',
    view_cost: 'কেনা দাম দেখা', void: 'বিল বাতিল', return: 'ফেরত নেওয়া', close_register: 'দিনশেষ করা',
};

function useMedia(query) {
    const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
    const [m, setM] = useState(get);
    useEffect(() => {
        const mq = window.matchMedia(query);
        const on = () => setM(mq.matches);
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, [query]);
    return m;
}

function useOnline() {
    const [on, setOn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
    useEffect(() => {
        const up = () => setOn(true);
        const down = () => setOn(false);
        window.addEventListener('online', up);
        window.addEventListener('offline', down);
        return () => (window.removeEventListener('online', up), window.removeEventListener('offline', down));
    }, []);
    return on;
}

/* ---------------- small parts ---------------- */

function Kbd({ children }) {
    return <kbd className="rounded border border-line bg-white px-1 font-sans text-[10px] font-semibold text-slate-500">{children}</kbd>;
}

function DiscountPanel({ discount, setDiscount, cap, priced, unlocked, onUnlock, approved, needsOverride, inputRef, L, onDone }) {
    const quickDisc = pickListOf(useStore(), 'pos.quickDisc'); // Admin → সেটিংস → ড্রপডাউন লিস্ট → POS
    const custom = discount.mode !== 'pct' || (discount.value > 0 && !quickDisc.includes(discount.value));
    return (
        <div className="space-y-2" onKeyDown={(e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && (e.preventDefault(), onDone?.())}>
            <div className="flex items-center justify-between text-xs text-muted">
                <span>MRP {taka(priced.gross)}</span>
                <span>
                    {L('আপনার সীমা', 'Your cap')}: {cap === Infinity ? '∞' : `${bnDigits(cap)}%`}
                </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
                {quickDisc.map((d) => (
                    <button
                        key={d}
                        onClick={() => setDiscount(discount.mode === 'pct' && discount.value === d ? { mode: 'pct', value: 0 } : { mode: 'pct', value: d })}
                        className={cx('h-9 rounded-lg text-sm font-semibold ring-1', discount.mode === 'pct' && discount.value === d ? ON : 'bg-white ring-line', d > cap && 'text-amber-700')}
                    >
                        {bnDigits(d)}%
                    </button>
                ))}
                <button onClick={() => (setDiscount({ mode: 'pct', value: 0 }), setTimeout(() => inputRef.current?.focus(), 30))} className={cx('h-9 rounded-lg text-sm font-semibold ring-1', custom ? ON : 'bg-white ring-line')}>
                    {L('অন্য', 'Custom')}
                </button>
            </div>
            <div className="flex gap-2">
                <Segmented
                    className="min-w-0 flex-1 [&>button]:!h-9"
                    value={discount.mode}
                    onChange={(mode) => setDiscount({ mode, value: 0 })}
                    options={[
                        { value: 'pct', label: '%' },
                        { value: 'amt', label: '৳' },
                        { value: 'final', label: L('মোট', 'Final') },
                    ]}
                />
                <div className="w-24 shrink-0">
                <Input
                    ref={inputRef}
                    inputMode="decimal"
                    className="h-10 text-right tabular-nums"
                    placeholder={discount.mode === 'final' ? String(Math.round(priced.gross)) : '0'}
                    value={discount.value || ''}
                    onChange={(e) => setDiscount({ ...discount, value: parseFloat(e.target.value) || 0 })}
                    aria-label={L('ছাড়ের পরিমাণ', 'Discount value')}
                />
                </div>
            </div>
            {/* one result line — what the customer actually gets — and at most ONE warning under it. Before (field test
                2026-11-27): "১৫%" was lit while the bill showed ~১২%, with three notes at once. */}
            {priced.totalDisc > 0.009 && (
                <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900 ring-1 ring-emerald-200">
                    <span>
                        {L('ছাড়', 'Discount')} <b className="tabular-nums">{taka(priced.totalDisc)}</b> ({bnDigits(Math.round(priced.effectivePct * 10) / 10)}%)
                    </span>
                    <span>
                        {L('মোট', 'Total')} <b className="tabular-nums">{taka(priced.payable)}</b>
                    </span>
                </div>
            )}
            {approved ? (
                <p className="flex items-center gap-1.5 text-xs text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" /> {L('ম্যানেজার অনুমতি দিয়েছেন', 'Manager approved')} · {approved.id}
                </p>
            ) : priced.capped && !unlocked ? (
                <div className="rounded-xl bg-amber-50 p-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    <p className="flex items-start gap-1.5">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {L(
                            `চেয়েছেন ${bnDigits(Math.round(priced.requestedPct))}% — কিছু ওষুধে লাভ কম, তাই ${bnDigits(Math.round(priced.effectivePct * 10) / 10)}% দেওয়া গেল।`,
                            `Asked ${Math.round(priced.requestedPct)}% — some items have little margin, so ${Math.round(priced.effectivePct * 10) / 10}% was given.`,
                        )}
                    </p>
                    {needsOverride && (
                        <p className="mt-1 flex items-start gap-1.5 font-medium text-rose-700">
                            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {L(`আপনার সীমা ${bnDigits(cap)}% — "টাকা নিন" চাপলে ম্যানেজারের PIN লাগবে।`, `Your cap is ${cap}% — manager PIN at Pay.`)}
                        </p>
                    )}
                    <button className="mt-1 min-h-11 font-semibold underline" onClick={onUnlock}>
                        {L('পুরো ছাড় দিন — ম্যানেজারের PIN লাগবে', 'Give it all — manager PIN')}
                    </button>
                </div>
            ) : (
                needsOverride && (
                    <p className="flex items-start gap-1.5 rounded-xl bg-rose-50 p-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {priced.belowCost
                            ? L('কেনা দামের নিচে যাচ্ছে — "টাকা নিন" চাপলে ম্যানেজারের PIN লাগবে।', 'Below cost — manager PIN at Pay.')
                            : L(`আপনি ${bnDigits(cap)}% পর্যন্ত দিতে পারেন — বেশি দিলে "টাকা নিন" চাপলে ম্যানেজারের PIN লাগবে।`, `You can give up to ${cap}% — more needs a manager PIN at Pay.`)}
                    </p>
                )
            )}
            <Button size="sm" className="h-11 w-full" onClick={onDone}>
                {L('ঠিক আছে', 'Done')} ⏎
            </Button>
        </div>
    );
}

/* ---------------- page ---------------- */

const UNIT_LABEL_BN = { Strip: 'পাতা', Piece: 'পিস', Tablet: 'পিস', Box: 'বক্স', Bottle: 'বোতল', Tube: 'টিউব', Sachet: 'স্যাশে' };

export default function Pos() {
    const store = useStore();
    const {
        medicines, batches, stockOf, medicineById, completeSale, addRequest, notify, customers, posDraft, clearPosDraft, sales_held, register, sales, expenses, sh_handovers = [],
        holdSale, deleteHeldSale, resumeHeldSale, recordDiscountOverride, annotateSale, registerOpen, session, sessionLogin, updateCatalogMedicine,
        prescriptions = [], doctors = [], patients = [], sales_barcodeLinks = [], sales_offline, sales_setOffline, sales_seedLines,
        sales_audit, sales_recordDispensing, sales_setQuoteStatus, sales_posPrefs = {}, sales_setPosPrefs, pcSaveScan, L, lang,
        sales_offQueue = [], sales_setNetDown, sales_nextOfflineId, sales_queueSale, sales_syncBatch, stk_updateStaff, batches: allBatches, sales_sendSms,
        pcMarkApptPaid, pcCaseSold, pcWaiveCareFee,
    } = store;
    const undoToast = useUndoToast();
    const counter = useCounter();
    const { user, role, can, cap, methods: methods0, allowDue, roundTo, negativeStock, defaultCustomerId, discountOf } = counter;
    const methods = methods0.length ? methods0 : ['Cash'];
    const aiScan = accessOf(store).addons.includes('ai_scan');
    // without the add-on: a few free Rx scans a day (lib/allowance.js) — then it waits until tomorrow
    const rxAllow = useAllowance('ph:shifa', 'ai:rx_scan');
    const openRxScan = () => (canRun(rxAllow) ? setRxScanOpen(true) : notify(L(`${rxAllow.titleBn} ${rxAllow.nBn}টা ফ্রি প্রেসক্রিপশন স্ক্যান শেষ — ${rxAllow.resetBn} আবার পাবেন। AI স্ক্যান অ্যাড-অন নিলে সীমা নেই।`, 'Free Rx scans used up for now.'), 'info'));
    const aiCare = accessOf(store).addons.includes('ai_care');
    const careAllow = useAllowance('ph:shifa', 'ai:care'); // without the add-on: a few free AI checks a day
    const careRole = ['owner', 'co_owner', 'general_manager', 'branch_manager', 'manager', 'pharmacist'].includes(accessOf(store).role);
    const navigate = useNavigate();
    // Blind count: only those allowed to see the expected drawer cash see "ড্রয়ার ৳X" (permission key, not a role name).
    const canMenu = useCan();
    const seeDrawer = canMenu('pharmacy-register-expected');
    const wide = useMedia('(min-width: 768px)');
    const online = useOnline();
    const posMode = posModeOf(store);
    // Look: layout + colour (shop default or this counter's choice). Phone always = card.
    const look = posLookOf(store, wide);
    const showImages = look.img !== 'none'; // picture: none / side (small) / top (big, card layout only)
    const imgTop = look.img === 'top';
    // a medicine with no picture of its own shows its category's picture (Admin → ক্যাটাগরি → ছবি)
    const catImg = useMemo(() => Object.fromEntries((store.adm_categories || []).filter((c) => c.image).map((c) => [c.name, c.image])), [store.adm_categories]);
    const showCats = look.cats; // category chips (বেশি চলে · এলার্জি …) above the grid — every layout; counter switch, else the shop's (posLookOf)
    const payAction = payActionOf(store); // what the Pay button does on this counter
    const quietRef = useRef(false); // "শুধু সেভ" — skip the receipt popup once
    ensurePosThemes();
    // Popups (add box, drawers, menus) open outside this page's div → put the colour on <body> while the POS is open.
    useEffect(() => {
        const c = `pos-theme-${look.theme}`;
        document.body.classList.add(c);
        return () => document.body.classList.remove(c);
    }, [look.theme]);
    const [cat, setCat] = useState('all');
    const [stockStart, setStockStart] = useState(false); // ওষুধ আর স্টক তুলুন (FirstDay.jsx) from the empty shelf
    const expiryOf = useMemo(() => nearestExpiry(allBatches), [allBatches]);

    const [q, setQ] = useState('');
    const [hi, setHi] = useState(0);
    const [cart, setCart] = useState([]);
    const [activeKey, setActiveKey] = useState(null);
    // The line just added / increased slides into view in the cart (bill order stays = receipt order, newest last).
    const [scrollLine, setScrollLine] = useState(null);
    useEffect(() => {
        if (!scrollLine) return;
        const id = requestAnimationFrame(() => document.querySelector(`[data-cart-line="${CSS.escape(scrollLine.key)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
        return () => cancelAnimationFrame(id);
    }, [scrollLine]);
    const [openKey, setOpenKey] = useState(null);
    const [focusKey, setFocusKey] = useState(null);
    const [discount, setDiscount] = useState({ mode: 'pct', value: discountOf(defaultCustomerId) });
    const [discOpen, setDiscOpen] = useState(false);
    const [customerId, setCustomerId] = useState(defaultCustomerId);
    const [autoDisc, setAutoDisc] = useState(discountOf(defaultCustomerId));
    const [approved, setApproved] = useState(null); // { id, pct, belowCost }
    const [unlocked, setUnlocked] = useState(false);
    const [overrideMode, setOverrideMode] = useState(null); // 'pay' | 'unlock'
    const [printAfter, setPrintAfter] = useState(false);
    const [banner, setBanner] = useState(null);
    const [rxId, setRxId] = useState(null);
    const [caseId, setCaseId] = useState(null); // Care Case this bill belongs to (Care Desk OTC / Rx / visit fee)
    const [packetId, setPacketId] = useState(null); // মাসিক প্যাকেট this bill fills (this month marked দেওয়া হয়েছে)
    const [services, setServices] = useState([]); // non-stock lines: [{ label, amount, apptId?, kind }] — no discount
    const [rxRef, setRxRef] = useState(null);
    const [rxMore, setRxMore] = useState(false); // cart Rx block: the usual 3 choices; other no-Rx reasons behind "আরও কারণ"
    const rxRefState = rxRef;
    // When to ask for the prescription (Settings → POS): 'pay' = once at payment (default), 'add' = on every add,
    // 'never' = not asked (register says "জানানো হয়নি"). Controlled drugs are ALWAYS asked when added.
    const rxAsk = store.stk_settings?.pos?.rxAsk || 'pay';
    const rxSkipOn = store.stk_settings?.pos?.rxSkip !== false;
    const [rxGate, setRxGate] = useState(null); // { med, unit, qty, opts } — add after reference saved (unit null = just reference)
    const [rxPrescribed, setRxPrescribed] = useState({}); // medicineId → "15 Tablet" (prescribed vs sold kept apart)
    const [draftCustomerName, setDraftCustomerName] = useState(null);
    const [credit, setCredit] = useState(0);
    const [useAdv, setUseAdv] = useState(true);
    const [exchangeOf, setExchangeOf] = useState(null);
    const [retInv, setRetInv] = useState(null); // bill id → its return drawer opens over the counter
    const [slipId, setSlipId] = useState(null); // ফেরতের স্লিপ — from the toast after that return
    const [quoteId, setQuoteId] = useState(null);
    const [creditApproval, setCreditApproval] = useState(null);
    const [pay, setPay] = useState(() => newPay(methods[0]));
    const [receipt, setReceipt] = useState(null);
    const [heldOpen, setHeldOpen] = useState(false);
    const [holdNote, setHoldNote] = useState(null);
    const [scanOpen, setScanOpen] = useState(false);
    const [scanCode, setScanCode] = useState(null);
    const [rxCodeOpen, setRxCodeOpen] = useState(false);
    const [rxScanOpen, setRxScanOpen] = useState(false);
    const [scanStart, setScanStart] = useState(null); // 'camera' | 'upload' chosen in the প্রেসক্রিপশন drawer
    const [lineEdit, setLineEdit] = useState(null); // { key, anchor } — line discount Popover
    const [linePin, setLinePin] = useState(null); // { key, patch, reasons, reason } — price override needs Manager PIN
    const [ledgerOpen, setLedgerOpen] = useState(false);
    const [smsAfter, setSmsAfter] = useState(false);
    const [addDlg, setAddDlg] = useState(null); // { med, unit, qty, mode:'add'|'edit', key?, reasons, opts, batch? }
    const [adHoc, setAdHoc] = useState(null); // "তবু বিক্রি করুন" sheet: the typed name (not in the shop's list)
    const [adHocEdit, setAdHocEdit] = useState(null); // that line in the cart, tapped to change qty / unit / price
    const [sync, setSync] = useState(null); // { state:'syncing', done, total } | { state:'done', n }
    const [custOpen, setCustOpen] = useState(false);
    const [voiceOpen, setVoiceOpen] = useState(false);
    const [patientOpen, setPatientOpen] = useState(false);
    const [rxInitial, setRxInitial] = useState(null);
    const [rowUnit, setRowUnit] = useState({}); // quick list: unit picked on a row's price (this sale's screen only)
    const [careOpen, setCareOpen] = useState(false); // Care Desk flow on top of the POS
    // Profit is hidden by default — the counter screen faces the customer. Owner taps the eye to peek (remembered on this device).
    const [showProfit, setShowProfit] = useState(() => {
        try {
            return localStorage.getItem('pos_showProfit') === '1';
        } catch {
            return false;
        }
    });
    const toggleProfit = () =>
        setShowProfit((v) => {
            try {
                localStorage.setItem('pos_showProfit', v ? '0' : '1');
            } catch {
                /* private mode */
            }
            return !v;
        });
    const [userOpen, setUserOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [cartOpen, setCartOpen] = useState(false);
    const [payOpen, setPayOpen] = useState(false);
    const [regPrompt, setRegPrompt] = useState(false);
    const [opening, setOpening] = useState('2000');
    const searchRef = useRef(null);
    const receivedRef = useRef(null);
    const discRef = useRef(null);
    const qtyRefs = useRef({});
    // popover anchors
    const discBtnRef = useRef(null);
    const holdBtnRef = useRef(null);
    const heldBtnRef = useRef(null);
    const custBtnRef = useRef(null);
    // After any POS overlay closes: desktop/tablet → back to the search box; phone → back to what opened it.
    const retFocus = wide ? searchRef : true;
    const [openOos, oosSheet] = useOutOfStock({ returnFocus: retFocus });

    const regClosed = register?.status === 'closed';
    // Drawer left open from an earlier day: sales still work, but the counter is told to close yesterday first.
    const regStale = !regClosed && register?.openedAt && !inShopDay(store, register.openedAt); // shop day (closing after midnight)
    const customer0 = customers.find((c) => c.id === customerId);
    const isOnline = online && !sales_offline;
    const offline = !isOnline;
    const queued = sales_offQueue.length;
    // Offline the counter can't see the latest due → known customers get a lower due limit.
    const customer = offline && customer0?.id ? { ...customer0, limit: Math.min(customer0.limit || 0, OFFLINE_DUE_LIMIT) } : customer0;

    // Browser connection → store (SMS queueing in the slice reads it).
    useEffect(() => sales_setNetDown(!online), [online]); // eslint-disable-line react-hooks/exhaustive-deps

    // Back online with work waiting: sync in batches (demo: ~1–2 s each), then "সব মিলেছে" briefly.
    const queueRef = useRef(sales_offQueue);
    queueRef.current = sales_offQueue;
    useEffect(() => {
        if (isOnline && queued > 0 && sync?.state !== 'syncing') setSync({ state: 'syncing', done: 0, total: queued, sales: 0, sms: 0 });
    }, [isOnline, queued]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (sync?.state === 'done') {
            const t = setTimeout(() => setSync(null), 2600);
            return () => clearTimeout(t);
        }
        if (sync?.state !== 'syncing') return;
        if (!isOnline) return setSync(null);
        const t = setTimeout(() => {
            const ids = queueRef.current.slice(0, 3).map((x) => x.id);
            if (!ids.length) {
                notify(L(`সব মিলেছে ✓ — ${bnNum(sync.sales, lang)}টি বিক্রি, ${bnNum(sync.sms, lang)}টি SMS পাঠানো হলো`, `All synced — ${sync.sales} sales, ${sync.sms} SMS`));
                return setSync({ state: 'done' });
            }
            const r = sales_syncBatch(ids);
            setSync((x) => ({ ...x, done: x.done + ids.length, total: Math.max(x.total, x.done + ids.length), sales: x.sales + r.sales, sms: x.sms + r.sms }));
        }, 1000 + Math.random() * 900);
        return () => clearTimeout(t);
    }, [sync, isOnline]); // eslint-disable-line react-hooks/exhaustive-deps
    const summary = useMemo(() => {
        const sm = counterSummary(sales, register, expenses);
        // Drawer = the one money rule (money.js) so POS, Dashboard and শিফট বদল show the same number (doctor-desk cash, due collected, cash-only expenses).
        if (sm.drawer != null) sm.drawer = drawerExpected(store, shiftRange(register)).expected;
        return sm;
    }, [sales, register, expenses, store]);
    // শিফট বদল: who holds the drawer now, and a handover the next person has not accepted yet.
    const handoverWaiting = sh_handovers.find((h) => h.status === 'waiting');
    const drawerHolder = (register?.holderSince && register?.openedAt && register.holderSince >= register.openedAt && register.holder) || register?.openedBy || session?.userName || '—';
    const movers = useMemo(() => fastMovers(sales, sales_seedLines, medicines, 20), [sales, sales_seedLines, medicines]);

    // owner alone (no staff) and last night's close is known → no prompt: the drawer opens with that money and says so;
    // otherwise ask (one box, pos/OpeningCash.jsx)
    useEffect(() => {
        if (!regClosed) return;
        const kept = lastKept(store);
        if (!menuFeatures(store).team && kept != null) {
            openDrawer(store, { total: kept, user, silent: true });
            notify(L(`আজ ড্রয়ার শুরু ${taka(kept)} — কাল যা রেখে গেছেন। আলাদা হলে দিনশেষের পাতায় বদলান।`, `Drawer opened with ${taka(kept)} from last night.`), 'info');
        } else setRegPrompt(true);
    }, [regClosed]); // eslint-disable-line react-hooks/exhaustive-deps

    const focusSearch = () => setTimeout(() => searchRef.current?.focus(), 0);

    /** Choose customer → their default discount auto-applies (and is removed again when switching away). */
    const chooseCustomer = (id) => {
        setCustomerId(id);
        setPay((p) => ({ ...p, creditOk: false }));
        const d = discountOf(id);
        if (d > 0) {
            setDiscount({ mode: 'pct', value: d });
            setAutoDisc(d);
            const g = counter.groupOf?.(id);
            if (g && g.discountPct === d) notify(L(`${g.name} গ্রুপ — ${bnDigits(d)}% ছাড় নিজে থেকে বসেছে`, `${g.name} group — ${d}% off applied`), 'info');
        } else if (autoDisc && discount.mode === 'pct' && discount.value === autoDisc) {
            setDiscount({ mode: 'pct', value: 0 });
            setAutoDisc(0);
        } else setAutoDisc(0);
    };

    /* ---------- cart maths ---------- */

    // Service lines (doctor visit fee, care fee) are added after discount + rounding: never discounted, never profit
    // (the visit fee is collected for the doctor), never stock.
    const svcTotal = services.reduce((a, x) => a + (Number(x.amount) || 0), 0);
    const priced = useMemo(() => {
        // Price = MRP printed on the batch that goes out (picked batch, else the FEFO-first sellable one) — after a company
        // price change, old stock sells at its old printed price and new stock at the new one.
        const mrpOf = (l) => {
            const pool = (store.batches || []).filter((b) => b.medicineId === l.medicineId && b.qty > 0 && !b.hold && new Date(b.expiry) >= new Date(new Date().toDateString()));
            const b = (l.batch && pool.find((x) => x.batch === l.batch)) || pool.sort((a, c) => a.expiry.localeCompare(c.expiry))[0];
            return b?.mrp;
        };
        const p = priceCart(cart, medicineById, discount, unlocked, store.stk_settings?.tax, mrpOf);
        const r = roundAmount(p.payable, roundTo);
        return { ...p, roundOff: Math.round((r - p.payable) * 100) / 100, payable: r + svcTotal, profit: p.profit + (r - p.payable), svcTotal };
    }, [cart, medicineById, discount, unlocked, roundTo, svcTotal, store.stk_settings?.tax, store.batches]);
    // Customer's advance (deposit for a special medicine / overpaid due) comes off the bill by itself; untick to keep it.
    const advance = useAdv && customer?.advance > 0 ? Math.min(customer.advance, Math.max(0, priced.payable - credit)) : 0;
    const calc = calcPayment({ total: priced.payable, credit: credit + advance, pay, customer, allowDue });
    const inCartBase = (id) => cart.filter((l) => l.medicineId === id).reduce((a, l) => a + l.qty * unitBase(medicineById(id), l.unit), 0);
    const lineByKey = (k) => priced.lines.find((l) => l.key === k);
    const active = lineByKey(activeKey) || priced.lines[priced.lines.length - 1];
    const plans = useMemo(() => {
        const used = {};
        const out = {};
        for (const l of priced.lines) {
            out[l.key] = fefoPlan(batches, l.medicineId, l.baseQty, used[l.medicineId] || 0);
            used[l.medicineId] = (used[l.medicineId] || 0) + l.baseQty;
        }
        return out;
    }, [priced.lines, batches]);

    const capNow = Math.max(cap, autoDisc, approved?.pct ?? 0);
    const overCap = priced.lines.length > 0 && priced.effectivePct > capNow + 0.05;
    const overPct = overCap && !can('discount_cap');
    const belowCostPending = priced.belowCost && !can('below_cost') && !approved?.belowCost;
    const needsOverride = overPct || belowCostPending;
    const overrideReasons = [
        (overrideMode === 'unlock' || overPct) && L(`ছাড় ${pct(overrideMode === 'unlock' ? priced.requestedPct : priced.effectivePct)} — ${role}-এর সীমা ${cap === Infinity ? '∞' : cap + '%'}`, `Discount ${pct(overrideMode === 'unlock' ? priced.requestedPct : priced.effectivePct)} — ${role} limit ${cap === Infinity ? '∞' : cap + '%'}`),
        overrideMode === 'unlock' && L('ওষুধভিত্তিক নিরাপদ সর্বোচ্চ ছাড়ের বেশি', 'Above the safe max discount for these medicines'),
        (belowCostPending || overrideMode === 'unlock') && priced.belowCost && L('কিছু আইটেম কেনা দামের নিচে বিক্রি হচ্ছে', 'Some items sell below cost'),
    ].filter(Boolean);

    /* ---------- search ---------- */

    const parsed = parseQuery(q);
    const results = useMemo(() => {
        if (!parsed.term) return [];
        // Shared ranked search: English, Bangla (নাপা), generic (প্যারাসিটামল), aliases, typos (npa); brand prefix first.
        return searchMeds(medicines.filter((m) => !m.archived), parsed.term, { limit: 30 }); // "লিস্ট থেকে সরানো" never comes up at the counter
    }, [parsed.term, medicines]);
    // In the platform's medicine list but not in this shop yet — shown under the shop's results with a clear note,
    // so the counter never thinks "no such medicine" (Gemini / ChatGPT discussion 2026-11-20).
    const masterHits = useMemo(() => {
        if (!parsed.term || parsed.term.length < 3) return [];
        // the shop already found it → master rows only on a real name / sound match (score ≥ 50), not a weak typo hit
        // on a company or group ("সেকলো" showed Flexi 100 under Seclo — 2026-11-27); nothing found → typos help, keep them
        return searchMeds(masterOf(store).filter((g) => !inShop(medicines, g)), parsed.term, { limit: results.length ? 2 : 4, min: results.length ? 50 : 1 });
    }, [parsed.term, medicines, results.length, store]);
    /** "চাওয়া রাখুন" on a not-in-shop medicine: it joins "আমার ওষুধ" (stock 0), then the usual out-of-stock sheet. */
    const requestFromMaster = (g, anchor) => {
        if (offline) return notify(L('নেট নেই — নেট এলে করা যাবে', 'Needs internet'), 'info');
        const row = medFromGlobal(g);
        const id = store.addCatalogMedicine(row);
        searchRef.current?.blur();
        openOos({ med: { ...row, id }, unit: prefUnit(row), qty: parsed.qty || 1, customer: customer?.id ? customer.name : 'Walk-in', phone: customer?.phone || '', anchor });
    };
    const masterBlock = masterHits.length > 0 && (
        <div className="mt-3">
            <div className="mb-1.5 text-xs font-semibold text-muted">{L('আপনার দোকানে তোলা নেই — সব ওষুধের মূল লিস্টে আছে', 'Not in your shop — in the master list')}</div>
            <div className="space-y-2">
                {masterHits.map((g) => (
                    <div key={g.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line bg-white p-2.5">
                        {/* name keeps ≥10rem; the buttons (বিকল্প · চাওয়া রাখুন · তবু বিক্রি) wrap below on a phone */}
                        <div className="min-w-[10rem] flex-1">
                            <div className="truncate text-sm font-semibold">
                                {g.brand} <span className="font-normal text-muted">{g.strength}</span>
                            </div>
                            <div className="truncate text-[11px] text-muted">{[g.company, g.generic].filter(Boolean).join(' · ')}</div>
                            <div className="text-[11px] font-medium text-slate-600">{L('দোকানে তোলা নেই · স্টক নেই', 'Not added · no stock')}</div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {/* the shop has the same generic + strength in stock → sell that now instead (owner 2026-11-21) */}
                            {(() => {
                                const subs = findSubstitutes(g, medicines, stockOf);
                                if (!subs.length) return null;
                                return (
                                    <Button size="sm" variant="soft" className="bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" onClick={(e) => chooseSub(g, subs, e.currentTarget)} aria-haspopup={subs.length > 1 ? 'dialog' : undefined}>
                                        <Replace className="h-4 w-4" /> {subs.length > 1 ? L(`বিকল্প ${bnNum(subs.length, lang)}টা`, `${subs.length} alternatives`) : subs[0].brand}
                                    </Button>
                                );
                            })()}
                            <Button size="sm" variant="soft" onClick={(e) => requestFromMaster(g, e.currentTarget)}>
                                <PackageSearch className="h-4 w-4" /> {L('চাওয়া রাখুন', 'Request')}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => (searchRef.current?.blur(), setAdHoc(g.brand))} title={L('তাকে আছে কিন্তু লিস্টে তোলা হয়নি', 'On the shelf, not in the list')}>
                                {L('তবু বিক্রি', 'Sell anyway')}
                            </Button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
    useEffect(() => setHi(0), [q]);

    /* ---------- adding ---------- */

    /** Pure merge of `qty` into `arr`; clamps to sellable stock (unless negative stock is on). */
    const mergeLine = (arr, med, unit, qty, extra = {}, force = false) => {
        const key = `${med.id}-${unit}`;
        const base = unitBase(med, unit);
        const usedOther = arr.filter((x) => x.medicineId === med.id && x.key !== key).reduce((a, x) => a + x.qty * unitBase(med, x.unit), 0);
        const ex = arr.find((x) => x.key === key);
        const want = (ex?.qty || 0) + qty;
        // force = offline "তাকে আছে — তবু বিক্রি" (device stock may be stale); checked again at sync.
        const maxQ = negativeStock || force || ex?.force ? Infinity : Math.floor(Math.max(0, stockOf(med.id) - usedOther) / base);
        if (force) extra = { ...extra, force: true };
        const nq = Math.min(want, maxQ);
        const short = want - nq;
        if (!ex && nq <= 0) return { arr, key, added: 0, short };
        const row = { ...(ex || { key, medicineId: med.id, unit, discPct: 0 }), ...extra, qty: nq, short };
        return { arr: ex ? arr.map((x) => (x.key === key ? row : x)) : [...arr, row], key, added: nq - (ex?.qty || 0), short };
    };

    /** Nearby pharmacies / supplier need internet; offline → say so (requests can still be kept from the add box). */
    const oosFor = (med, unit, qty, anchor) => {
        if (offline) return notify(L('নেট নেই — কাছের ফার্মেসি নেট এলে খোঁজা যাবে। এখন রিকোয়েস্ট রেখে দিন।', 'No internet — nearby search when online'), 'info');
        searchRef.current?.blur();
        // the same alternative the card shows (same generic + strength, in stock) — offered first inside the popup too
        const subs = findSubstitutes(med, medicines, stockOf);
        openOos({ med, unit: unit || prefUnit(med), qty: qty || 1, customer: customer?.id ? customer.name : 'Walk-in', phone: customer?.phone || '', anchor, subs, onSub: (s) => applySubstitute(s, med), onCounted: (u, n) => n > 0 && commitAdd(med, u, n, { force: true }) }); // counted from the shelf → straight to the cart
    };
    const needNet = (what) => notify(L(`নেট নেই — ${what} নেট এলে করা যাবে`, `No internet — ${what} when online`), 'info');

    const commitAdd = (med, unit, qty, opts = {}) => {
        const r = mergeLine(cart, med, unit, qty, opts.extra, opts.force);
        if (!r.added && !cart.some((x) => x.key === r.key)) {
            if (opts.scan) scanFeedback(sales_posPrefs, false);
            oosFor(med, unit, qty);
            setQ('');
            return;
        }
        setCart(r.arr);
        setActiveKey(r.key);
        setScrollLine({ key: r.key, t: Date.now() });
        if (r.short) notify(L(`${med.brand}: আর ${r.short} ${unit} স্টকে নেই — বাকিটা লাইনের "শর্ট লিস্টে রাখুন" থেকে`, `${med.brand}: ${r.short} ${unit} short`), 'info');
        else {
            // Someone's "তুলে রাখা" / an accepted online order needs this stock — warn (not block: the buyer may be that person).
            const res = reservedIn(store, med.id);
            const left = stockOf(med.id) - r.arr.filter((x) => x.medicineId === med.id).reduce((a, x) => a + x.qty * unitBase(med, x.unit), 0);
            if (res.qty && left < res.qty) notify(L(`সাবধান: ${med.brand} তুলে রাখা আছে — ${res.rows.map((x) => x.who).join(', ')}। ইনি না হলে ওদের জন্য রাখুন।`, `${med.brand} is reserved for ${res.rows.map((x) => x.who).join(', ')}`), 'info', { duration: 6000 });
        }
        if (opts.scan) scanFeedback(sales_posPrefs, true);
        setQ('');
        setHi(0);
        if (opts.focusQty) setFocusKey(r.key);
        else if (wide) focusSearch();
    };

    /** Every single add goes through here: controlled qty limit, Rx-only / controlled gate. */
    const addLine = (med, unit, qty, opts = {}) => {
        if (!med || qty <= 0) return;
        if (med.controlled && inCartBase(med.id) + qty * unitBase(med, unit) > CONTROLLED_MAX_BASE) {
            notify(L(`নিয়ন্ত্রিত ওষুধ — এক বিলে সর্বোচ্চ ${CONTROLLED_MAX_BASE}`, `Controlled — max ${CONTROLLED_MAX_BASE} per sale`), 'error');
            return;
        }
        if ((med.controlled && !rxRef?.controlledOk) || (med.rx && !rxRef && rxAsk === 'add')) {
            setRxGate({ med, unit, qty, opts });
            setQ('');
            return;
        }
        commitAdd(med, unit, qty, opts);
    };

    /** Many lines at once (Rx draft, AI scan, "আগের মতো দিন"). Returns medicines that had no stock. Rx gate runs at Pay. */
    const addMany = (lines, start = cart) => {
        let arr = start;
        let last = null;
        const missing = [];
        for (const l of lines) {
            const med = medicineById(l.medicineId);
            if (!med) continue;
            const unit = med.sell.includes(l.unit) ? l.unit : prefUnit(med);
            const r = mergeLine(arr, med, unit, Math.max(1, l.qty || 1), l.subFor ? { subFor: l.subFor } : {});
            if (!r.added && !arr.some((x) => x.key === r.key)) missing.push(med);
            else last = r.key;
            arr = r.arr;
        }
        setCart(arr);
        if (last) setActiveKey(last);
        return missing;
    };

    /**
     * Tap / Enter / scan on a medicine. Stock 0 → out-of-stock flow in one tap (offline: the add box with "রিকোয়েস্ট").
     * Easy mode → always the "কার্টে যোগ করুন" box; fast mode → straight in the preferred unit unless something needs a
     * look (controlled, more than stock, nearest batch ≤ 30 days, look-alike name from a fuzzy search).
     */
    const pick = (med, qty, opts = {}) => {
        const unit = opts.unit && med.sell.includes(opts.unit) ? opts.unit : prefUnit(med);
        const n = qty || 1;
        const avail = stockOf(med.id) - inCartBase(med.id);
        setQ('');
        if (avail <= 0 && !negativeStock) {
            if (opts.scan) scanFeedback(sales_posPrefs, false);
            if (!offline) return oosFor(med, unit, n, opts.anchor);
            return setAddDlg({ med, unit, qty: n, mode: 'add', reasons: [], opts });
        }
        // fast mode: Rx (asked once at payment) and low stock (tag on the line) don't stop the add; a look-alike name
        // picked from a fuzzy search always does (safety). opts.query = the text typed (none for tiles / scans / swaps).
        const query = opts.scan || opts.noAlike ? '' : (opts.query ?? parsed.term);
        const reasons = addReasons(med, unit, n, avail, expiryOf[med.id], { fast: posMode === 'fast', query, medicines }).filter((r) => !(negativeStock && r.key === 'over'));
        // easy mode opens the box so a new cashier picks strip / box / tablet — a medicine sold in ONE unit only (syrup,
        // saline, soap) with nothing to warn about has nothing to pick, so it goes straight in like fast mode (2026-11-27)
        // A pack barcode already says the unit (strip / box) → nothing to pick, so a scan goes straight in too (2026-11-27).
        const unitToPick = sellUnits(med).length > 1 && !(opts.scan && opts.unitKnown);
        if ((posMode === 'easy' && unitToPick) || reasons.length) {
            searchRef.current?.blur();
            if (opts.scan) scanFeedback(sales_posPrefs, true);
            setAddDlg({ med, unit, qty: n, mode: 'add', reasons, opts });
            return false;
        }
        addLine(med, unit, n, opts);
        return true; // added without the box
    };

    /** Tap on a cart line → same box to change unit / qty (batch only with permission). */
    const openLineDialog = (l) => {
        const avail = stockOf(l.medicineId) - (inCartBase(l.medicineId) - l.baseQty);
        setAddDlg({ med: l.med, unit: l.unit, qty: l.qty, mode: 'edit', key: l.key, batch: l.batch || null, reasons: addReasons(l.med, l.unit, l.qty, avail, expiryOf[l.medicineId]).filter((r) => r.key !== 'rx' && r.key !== 'controlled' && r.key !== 'over') });
    };

    /** Look-alike guard → the cashier tapped the other medicine: same qty, the box/fast add runs again for that one. */
    const swapAlike = (other) => {
        const d = addDlg;
        setAddDlg(null);
        if (d) pick(other, d.qty, { ...d.opts, unit: undefined, noAlike: true });
    };

    /** Add box confirmed. Edit: the old line is replaced (merges into an existing line of the new unit). */
    const confirmAdd = ({ unit, qty, batch, force }) => {
        const d = addDlg;
        setAddDlg(null);
        if (!d) return;
        const extra = { ...(d.opts?.extra || {}), ...(batch ? { batch } : {}) };
        if (d.mode === 'edit') {
            const old = cart.find((x) => x.key === d.key);
            const rest = cart.filter((x) => x.key !== d.key);
            const others = rest.filter((x) => x.medicineId === d.med.id).reduce((a, x) => a + x.qty * unitBase(d.med, x.unit), 0);
            if (d.med.controlled && others + qty * unitBase(d.med, unit) > CONTROLLED_MAX_BASE) return notify(L(`নিয়ন্ত্রিত — সর্বোচ্চ ${CONTROLLED_MAX_BASE}`, `Controlled — max ${CONTROLLED_MAX_BASE}`), 'error');
            const keep = { subFor: old?.subFor, discPct: old?.unit === unit ? old?.discPct || 0 : 0, ...(old?.unit === unit && old?.price != null ? { price: old.price } : {}), ...(batch ? { batch } : { batch: undefined }) };
            const r = mergeLine(rest, d.med, unit, qty, keep, force || old?.force);
            setCart(r.arr);
            setActiveKey(r.key);
            if (r.short) notify(L(`${d.med.brand}: আর ${r.short} ${unit} স্টকে নেই`, `${d.med.brand}: ${r.short} ${unit} short`), 'info');
            if (batch) sales_audit('Batch change', `${d.med.brand} → ${batch} (${user})`);
            if (wide) focusSearch();
            return;
        }
        if (batch) sales_audit('Batch change', `${d.med.brand} → ${batch} (${user})`);
        addLine(d.med, unit, qty, { ...d.opts, extra, force, focusQty: false });
    };

    const keepRequest = (med, unit, qty) => {
        addRequest({ medicineId: med.id, name: med.brand, qty, unit, reason: 'out_of_stock', customer: customer?.id ? customer.name : 'Walk-in', phone: customer?.phone || '', urgent: false, offline: offline || undefined });
        setAddDlg(null);
        if (wide) focusSearch();
    };

    /** "তবু বিক্রি করুন": a non-stock bill line (kind 'adhoc') — no stock moves; after Pay it lands in the owner's "অজানা ওষুধ". */
    const addAdHoc = ({ name, mrp, qty, unit, masterId }) => {
        const amount = Math.round(mrp * qty * 100) / 100;
        const row = { kind: 'adhoc', adHoc: true, label: `${name} × ${bnNum(qty, lang)} ${L(UNIT_LABEL_BN[unit] || unit, unit)} ${L('(লিস্টে নেই)', '(not in list)')}`, name, mrp, qty, unit, masterId: masterId ?? undefined, amount };
        // changing a line keeps its place in the cart; a new one goes last
        if (adHocEdit) setServices((s) => s.map((y) => (y.key === adHocEdit.key ? { ...row, key: y.key } : y)));
        else setServices((s) => [...s, { ...row, key: `adhoc-${Date.now()}` }]);
        setAdHocEdit(null);
        setAdHoc(null);
        setQ('');
        if (wide) focusSearch();
    };

    // several alternatives → one list beside the tapped button (owner 2026-11-21); one → added straight away
    const [subsFor, setSubsFor] = useState(null); // { orig, subs, anchor }
    const chooseSub = (orig, subs, anchor) => (subs.length > 1 ? setSubsFor({ orig, subs, anchor }) : subs[0] && applySubstitute(subs[0], orig));
    const applySubstitute = (sub, orig) => {
        addLine(sub, prefUnit(sub), parsed.qty || 1, { extra: { subFor: orig.id } });
        notify(L(`${orig.brand}-এর বদলে ${sub.brand} (একই জেনেরিক) — কাস্টমারকে জানান`, `${sub.brand} instead of ${orig.brand} — tell the customer`), 'info');
    };

    const onScan = (hit, code) => {
        const med = medicineById(hit.medicineId);
        if (!med) return;
        setScanOpen(false);
        setScanCode(null);
        // pack barcode picks that unit (Box barcode → Box); medicine-only barcode → preferred unit; repeat scan = +1
        const unitKnown = !!hit.unit && med.sell.includes(hit.unit);
        const unit = unitKnown ? hit.unit : prefUnit(med);
        // the toast only when it really went into the cart (before: fast mode said "+1" even when the box opened)
        if (pick(med, 1, { scan: true, unit, unitKnown }) && code) notify(`${med.brand} +1 ${unitName(unit, lang)}`, 'info');
    };

    // "scan anything": an Rx QR / code (RX-26-…) or the patient's NK QR typed or scanned into the search box →
    // the prescription drawer, no button needed (owner 2026-11-23: fewest steps during a sale)
    const rxCodeIn = (raw) => {
        const up = raw.trim().toUpperCase().replace(/[\s-]/g, '').replace(/^RX26/, '');
        return /^NK\d{6,}$/.test(up) || (/^[A-Z0-9]{6}$/.test(up) && prescriptions.some((r) => r.code === up && ['issued', 'dispensed'].includes(r.status))) ? up : null;
    };
    const openRxCode = (up) => {
        setQ('');
        setRxInitial(up);
        setPatientOpen(true);
    };
    /** a receipt at the counter → its return drawer. Without the returns permission: say who can, no dead end. */
    const openBillReturn = (bill) => {
        setScanOpen(false);
        if (!canMenu('pharmacy-returns')) return notify(L(`${bill} — ফেরত নেওয়ার অনুমতি নেই, ম্যানেজারকে ডাকুন`, `${bill} — no returns permission, call the manager`), 'info');
        setRetInv(bill);
    };
    const onSearchEnter = () => {
        const raw = q.trim();
        if (!raw) return;
        const hit = lookupBarcode(raw, sales_barcodeLinks);
        if (hit) return onScan(hit, raw);
        const up = rxCodeIn(raw);
        if (up) return openRxCode(up);
        // a bill number ("1904") or the receipt QR read by a handheld scanner ("care.app/bill/INV-1904" + Enter) = the
        // customer is back with a receipt → that bill's return drawer, right here at the counter (owner 2026-11-27)
        const bill = billIdIn(raw, sales);
        if (bill) {
            setQ('');
            return openBillReturn(bill);
        }
        if (/^\d{8,}$/.test(raw)) {
            scanFeedback(sales_posPrefs, false);
            setScanCode(raw);
            setScanOpen(true);
            setQ('');
            return;
        }
        const med = results[hi] || results[0];
        if (med) pick(med, parsed.qty, { focusQty: wide });
    };

    const saveRxRef = (ref) => {
        setRxRef(ref);
        const ph = digits(ref.patientPhone);
        const c = ph && customers.find((x) => digits(x.phone) === ph);
        if (c && (customerId === 0 || customerId === defaultCustomerId)) chooseCustomer(c.id);
        if (rxGate?.unit) {
            const { med, unit, qty, opts } = rxGate;
            if (med.controlled && inCartBase(med.id) + qty * unitBase(med, unit) > CONTROLLED_MAX_BASE) notify(L(`সর্বোচ্চ ${CONTROLLED_MAX_BASE}`, `Max ${CONTROLLED_MAX_BASE}`), 'error');
            else commitAdd(med, unit, qty, { ...opts, focusQty: false });
        }
        setRxGate(null);
    };

    /* ---------- line edits ---------- */

    const setLineQty = (key, q0, { typing } = {}) => {
        const l = cart.find((x) => x.key === key);
        if (!l) return;
        const med = medicineById(l.medicineId);
        if (q0 <= 0 && !typing) return removeLine(key);
        const base = unitBase(med, l.unit);
        if (med.controlled && inCartBase(med.id) - l.qty * base + q0 * base > CONTROLLED_MAX_BASE) return notify(L(`নিয়ন্ত্রিত — সর্বোচ্চ ${CONTROLLED_MAX_BASE}`, `Controlled — max ${CONTROLLED_MAX_BASE}`), 'error');
        const other = inCartBase(med.id) - l.qty * base;
        const maxQ = negativeStock ? Infinity : Math.floor(Math.max(0, stockOf(med.id) - other) / base);
        const nq = Math.min(Math.max(0, q0), maxQ);
        setCart(cart.map((x) => (x.key === key ? { ...x, qty: nq, short: q0 - nq } : x)));
        setActiveKey(key);
    };

    /** Unit chip: changing unit resets qty to 1 (chat rule). */
    const setLineUnit = (key, unit) => {
        const l = cart.find((x) => x.key === key);
        if (!l) return;
        const med = medicineById(l.medicineId);
        const nk = `${med.id}-${unit}`;
        if (cart.some((x) => x.key === nk)) {
            setCart(cart.filter((x) => x.key !== key));
            setActiveKey(nk);
            return;
        }
        const other = inCartBase(med.id) - l.qty * unitBase(med, l.unit);
        if (!negativeStock && stockOf(med.id) - other < unitBase(med, unit)) return notify(L(`${fmtQty(1, unit)} দেওয়ার মতো স্টক নেই`, `Not enough stock for 1 ${unit}`), 'error');
        setCart(cart.map((x) => (x.key === key ? { key: nk, medicineId: med.id, unit, qty: 1, discPct: 0, subFor: x.subFor } : x)));
        setActiveKey(nk);
        if (openKey === key) setOpenKey(nk);
    };

    /** Instant remove + 5 s "ফিরিয়ে নিন" (UI_PATTERNS: undo over "Are you sure?" for cheap actions). */
    const removeLine = (key) => {
        const idx = cart.findIndex((x) => x.key === key);
        const row = cart[idx];
        setCart((c) => c.filter((x) => x.key !== key));
        if (activeKey === key) setActiveKey(null);
        if (lineEdit?.key === key) setLineEdit(null);
        if (!row) return;
        const name = medicineById(row.medicineId)?.brand || '';
        undoToast(L(`${name} বাদ দেওয়া হলো`, `${name} removed`), () => {
            setCart((c) => (c.some((x) => x.key === key) ? c : [...c.slice(0, idx), row, ...c.slice(idx)]));
            setActiveKey(key);
        }, { label: L('ফিরিয়ে নিন', 'Undo') });
        if (wide) focusSearch();
    };

    const setPreferred = (l) => {
        updateCatalogMedicine(l.medicineId, { posUnit: l.unit });
        notify(L(`${l.med.brand} এখন থেকে ${l.unit}-এ যোগ হবে`, `${l.med.brand} now adds as ${l.unit}`));
    };

    /** Batch chip popover (needs batch_change permission). null = back to automatic FEFO. */
    const setLineBatch = (l, batch) => {
        setCart((c) => c.map((x) => (x.key === l.key ? { ...x, batch: batch || undefined } : x)));
        sales_audit('Batch change', `${l.med.brand} → ${batch || 'FEFO'} (${user})`);
    };

    useEffect(() => {
        if (!focusKey) return;
        const el = qtyRefs.current[focusKey];
        if (el) {
            el.focus();
            el.select();
        }
        setFocusKey(null);
    }, [focusKey, cart]);

    /* ---------- drafts handed over by Rx screens, AI Care, held sales, quotations or exchange ---------- */

    const resetSale = () => {
        setCart([]);
        setActiveKey(null);
        setOpenKey(null);
        setCustomerId(defaultCustomerId);
        const d = discountOf(defaultCustomerId);
        setDiscount({ mode: 'pct', value: d });
        setAutoDisc(d);
        setDiscOpen(false);
        setApproved(null);
        setUnlocked(false);
        setBanner(null);
        setRxId(null);
        setCaseId(null);
        setPacketId(null);
        setServices([]);
        setRxRef(null);
        setRxPrescribed({});
        setDraftCustomerName(null);
        setCredit(0);
        setExchangeOf(null);
        setQuoteId(null);
        setCreditApproval(null);
        setPay(newPay(methods[0]));
        setPayOpen(false);
        setCartOpen(false);
    };

    useEffect(() => {
        const d = posDraft;
        if (!d) return;
        // one line per medicine as the counter picked it (১৫ ট্যাবলেট) — splitting into "১ স্ট্রিপ + ৫ ট্যাবলেট" made two cards
        // of the same medicine with the same price per piece (owner 2026-11-23)
        const lines = toCart(d.lines, medicineById);
        // Join the cart the counter already has (barcode Napa + then the Rx code from the প্রেসক্রিপশন drawer) —
        // starting from [] silently dropped those lines. A resumed held bill is its own bill (resume() holds the current one first).
        const missing = addMany(lines, d.source === 'held' ? [] : cart);
        let cid = d.customerId;
        if (cid == null && d.customerName) cid = customers.find((x) => x.name === d.customerName)?.id;
        if (cid != null) chooseCustomer(cid);
        if (d.discount) setDiscount(d.discount);
        setRxId(d.rxId || null);
        setCaseId(d.caseId || null);
        setPacketId(d.packetId || null);
        setServices((d.services || []).map((x, i) => ({ key: `svc-${i}-${x.apptId || x.kind || ''}`, ...x })));
        setDraftCustomerName(d.customerName || null);
        setCredit(d.credit || 0);
        setExchangeOf(d.returnId || null);
        setQuoteId(d.quoteId || null);
        setApproved(null);
        setUnlocked(false);
        setRxPrescribed(d.rxId ? Object.fromEntries((d.lines || []).map((l) => [l.medicineId, fmtQty(l.qty, l.unit)])) : {});
        let b;
        if (d.rxId) {
            const rx = prescriptions.find((r) => r.id === d.rxId);
            const doc = doctors.find((x) => x.id === rx?.doctorId);
            const pt = patients.find((x) => x.id === rx?.patientId);
            // a rural provider's পরামর্শপত্র: same gates (controlled → pharmacist check at checkout), the register says who wrote it
            const rural = doc?.type === 'provider';
            if (rx) setRxRef({ kind: 'linked', rxId: rx.id, rxCode: rx.code, prescriber: doc?.name || '—', prescriberReg: rural ? 'পল্লী চিকিৎসক' : doc?.bmdc || '—', rural, patientName: pt?.name || d.customerName || '', patientPhone: pt?.phone || '', pharmacist: user, controlledOk: false });
            b = rural
                ? { tone: 'amber', text: `${L('পল্লী চিকিৎসকের পরামর্শপত্র', 'Rural provider advice')} ${d.rxId} — ${L('প্রেসক্রিপশনের বা নিয়ন্ত্রিত ওষুধ থাকলে ফার্মাসিস্ট দেখে দিন', 'pharmacist checks Rx-only / controlled lines')}`, icon: AlertTriangle }
                : { tone: 'violet', text: `${L('প্রেসক্রিপশন', 'Rx')} ${d.rxId} — ${L('রোগী', 'patient')} ${d.customerName || '—'}${d.caseId ? ` · ${L('কেয়ার কেস', 'Care Case')} ${d.caseId}` : ''}`, icon: FileText };
        } else if (d.scanId) {
            // a paper Rx scanned from the প্রেসক্রিপশন page's popup — the same as a scan done here (register keeps the prescriber)
            if (d.rxRef) setRxRef({ ...d.rxRef, rxCode: `Paper Rx (AI ${d.scanId})`, pharmacist: user });
            if (d.rxRef?.patientName && d.rxRef.patientName !== 'Walk-in') setDraftCustomerName(d.rxRef.patientName);
            b = { tone: 'violet', icon: Sparkles, text: L(`AI স্ক্যান ${d.scanId} — ${bnDigits(new Set(d.lines.map((x) => x.medicineId).filter((id) => !missing.some((m) => m?.id === id))).size)}টা ওষুধ কার্টে। প্রেসক্রিপশন ও কার্ট মিলিয়ে নিন।`, `AI scan ${d.scanId} — lines added`) };
        } else if (d.caseId) b = { tone: 'violet', text: d.title || `${L('কেয়ার কেস', 'Care Case')} ${d.caseId}`, icon: Stethoscope };
        else if (d.source === 'held') b = { tone: 'blue', text: L(`হোল্ড করা বিল ${d.heldId} আবার খোলা হয়েছে`, `Held bill ${d.heldId} resumed`), icon: Play };
        else if (d.source === 'exchange') b = { tone: 'green', text: L(`বদল — ফেরত ${d.returnId}: ${taka(d.credit)} বিল থেকে বাদ যাবে। বদলি ওষুধ যোগ করুন।`, `Exchange — return ${d.returnId}: ${taka(d.credit)} credit off the bill. Add the replacement.`), icon: Layers };
        else if (d.packetId) b = { tone: 'green', text: d.title || L(`মাসিক প্যাকেট ${d.packetId}`, `Monthly packet ${d.packetId}`), icon: CalendarClock };
        else if (d.quoteId) b ={ tone: 'blue', text: L(`কোটেশন ${d.quoteId} থেকে বিক্রি — দাম ও স্টক আবার দেখে নিন`, `Sale from quotation ${d.quoteId} — recheck price & stock`), icon: FileText };
        else b = { tone: 'blue', text: d.title || d.note || L('অন্য স্ক্রিন থেকে আইটেম এসেছে', 'Items from another screen'), icon: Info };
        setBanner({ ...b, missing });
        clearPosDraft();
    }, [posDraft]); // eslint-disable-line react-hooks/exhaustive-deps

    /* ---------- pay ---------- */

    // Guard against a quick double tap / double Enter creating two sales.
    const committingRef = useRef(false);
    const commit = (print = false, overrideId = approved?.id, sms = false) => {
        // 'never' mode: Rx-only lines without a reference are still written to the register, marked "জানানো হয়নি".
        const rxRef = rxRefState || (rxAsk === 'never' && priced.lines.some((l) => l.med.rx) ? { kind: 'none', rxId: null, rxCode: 'প্রেসক্রিপশন জানানো হয়নি', prescriber: '—', prescriberReg: '—', noRx: true, noRxReason: 'জানানো হয়নি', pharmacist: user } : null);
        if (committingRef.current) return;
        committingRef.current = true;
        setTimeout(() => { committingRef.current = false; }, 1200);
        const paid = Math.min(priced.payable, calc.got + credit + advance);
        const lines = priced.lines.map((l) => ({ medicineId: l.medicineId, baseQty: l.baseQty, unit: l.unit, qty: l.qty, amount: Math.round(l.net * 100) / 100, price: l.price, discPct: l.discPct, subFor: l.subFor, batch: l.batch }));
        // Offline: sold beyond the stock this device knows (shelf had it) → checked at sync → owner "স্টক মেলান" alert.
        const soldBase = {};
        for (const l of lines) soldBase[l.medicineId] = (soldBase[l.medicineId] || 0) + l.baseQty;
        const oversold = offline ? Object.entries(soldBase).map(([mid, b]) => ({ medicineId: Number(mid), short: b - stockOf(Number(mid)) })).filter((o) => o.short > 0) : [];
        const id = completeSale({
            quiet: true, // the done panel says it already
            id: offline ? sales_nextOfflineId() : undefined,
            lines,
            customerId,
            method: calc.method,
            paid,
            total: priced.payable,
            profit: Math.round(priced.profit),
            rxId: rxRef?.rxId || rxId || undefined,
            note: exchangeOf ? `Exchange of ${exchangeOf}` : quoteId ? `From quotation ${quoteId}` : undefined,
            caseId: caseId || undefined,
            services: services.length ? services.map(({ key, ...x }) => x) : undefined,
            advanceUsed: advance || undefined,
        });
        // Care Case: visit fee paid → the doctor may start; medicines sold → case timeline "বিক্রি হয়েছে", closed / follow-up.
        services.forEach((x) => x.apptId && pcMarkApptPaid?.(x.apptId, `POS ${id}`));
        // Sold although not in the list → the owner's "অজানা ওষুধ" (Requests → match / create), so the list catches up.
        services
            .filter((x) => x.kind === 'adhoc')
            .forEach((x) => addRequest({ medicineId: null, name: `${x.name} (লিস্টে নেই)`, qty: x.qty, unit: x.unit || 'Strip', reason: 'unknown', customer: customer?.id ? customer.name : 'Walk-in', phone: customer?.phone || '', urgent: false, adHoc: true, soldIn: id, mrp: x.mrp, masterId: x.masterId }));
        if (caseId && lines.length) pcCaseSold?.(caseId, id, { rxId: rxRef?.rxId || rxId || undefined });
        // completeSale stores session.role ('cashier'); the permission role goes in roleLabel so it doesn't overwrite it.
        annotateSale(id, {
            cashier: user,
            roleLabel: role,
            split: calc.rows,
            change: calc.change,
            gross: Math.round(priced.gross * 100) / 100,
            discount: Math.round(priced.totalDisc * 100) / 100,
            roundOff: priced.roundOff || undefined,
            ...(priced.vat ? { vat: priced.vat, vatPct: priced.vatPct, vatInclusive: priced.vatInclusive } : {}),
            overrideId,
            credit: credit || undefined,
            exchangeOf: exchangeOf || undefined,
            quoteId: quoteId || undefined,
            rxRef: rxRef ? { kind: rxRef.kind, rxCode: rxRef.rxCode, prescriber: rxRef.prescriber, prescriberReg: rxRef.prescriberReg } : undefined,
            pendingSync: offline || undefined,
            creditApproval: creditApproval || undefined,
            // bKash / Nagad proof typed at Pay (TrxID or sender's last 4) — day close lists mobile payments without one
            ref: (calc.method === 'Split' ? (calc.rows || []).some((r) => isMobileMethod(r.method, store.stk_accounts)) : isMobileMethod(calc.method, store.stk_accounts)) && pay.ref?.trim() ? pay.ref.trim() : undefined,
        });
        if (offline) sales_queueSale({ invoiceId: id, amount: priced.payable, oversold });
        if (overCap && can('discount_cap')) sales_audit('Discount above cap', `${id} — ${pct(priced.effectivePct)} (cap ${cap === Infinity ? '∞' : cap + '%'}), ${role} ${user}`);
        if (priced.belowCost && can('below_cost')) sales_audit('Below-cost sale', `${id} — ${role} ${user}`);
        const subs = priced.lines.filter((l) => l.subFor);
        if (subs.length) sales_audit('Substitution', `${id} — ${subs.map((l) => `${medicineById(l.subFor)?.brand} → ${l.med.brand}`).join(', ')} (${user})`);
        const rxLines = priced.lines.filter((l) => l.med.rx || l.med.controlled);
        sales_recordDispensing(
            rxLines.map((l) => ({
                invoiceId: id,
                medicineId: l.medicineId,
                qty: l.qty,
                unit: l.unit,
                baseQty: l.baseQty,
                patientName: rxRef?.patientName || customer?.name || draftCustomerName || 'Walk-in',
                patientPhone: rxRef?.patientPhone || customer?.phone || '',
                prescriber: rxRef?.prescriber || '—',
                prescriberReg: rxRef?.prescriberReg || '—',
                rxRef: rxRef?.rxCode || '—',
                rxId: rxRef?.rxId || rxId || null,
                controlled: !!l.med.controlled,
                ...(rxRef?.noRx ? { noRx: true, noRxReason: rxRef.noRxReason, category: l.med.category } : {}),
                pharmacist: rxRef?.pharmacist || user,
            })),
        );
        if (quoteId) sales_setQuoteStatus(quoteId, 'converted', { invoiceId: id });
        if (packetId) store.pk_markSold?.(packetId, id);
        if (offline) notify(L(`${id} — নেট নেই, এই ডিভাইসে সেভ। নেট এলে মিলবে।`, `${id} saved on this device — syncs when online`), 'info');
        if (quietRef.current) {
            // "শুধু সেভ": no receipt popup — straight to the next customer (receipt stays in Sales history)
            quietRef.current = false;
            notify(L(`${id} সেভ হয়েছে — ${taka(priced.payable)}`, `${id} saved — ${taka(priced.payable)}`), 'success');
        } else setReceipt({
            id,
            at: new Date().toISOString(),
            customerId,
            customer: customer?.id ? customer.name : draftCustomerName || 'Walk-in',
            phone: customer?.phone || rxRef?.patientPhone || '',
            cashier: user,
            rxId: rxRef?.rxId || rxId,
            saleLines: lines,
            // Three parts on one receipt: medicine · our service fees · doctor's fee (passed on to the doctor).
            lines: priced.lines.map((l) => ({ name: l.med.brand, detail: `${fmtQty(l.qty, l.unit)} × ${taka(l.price ?? unitBase(l.med, l.unit) * (l.mrp ?? l.med.mrp))}`, amount: l.net })),
            services: services.map(({ key, ...x }) => x),
            gross: priced.gross,
            discount: priced.totalDisc,
            roundOff: priced.roundOff,
            ...(priced.vat && store.stk_settings?.tax?.showOnInvoice !== false ? { vat: priced.vat, vatPct: priced.vatPct, vatInclusive: priced.vatInclusive } : {}),
            credit,
            total: priced.payable,
            paid,
            change: calc.change,
            due: calc.dueLeft,
            // a named customer's whole khata after this bill — the paper receipt works like their due book (2026-11-27)
            ...(customer?.id && calc.dueLeft > 0.009 ? { dueTotal: (customer0?.due || 0) + calc.dueLeft } : {}),
            method: calc.method,
            split: calc.rows,
            pendingSync: offline,
        });
        // receipt options (small arrow next to Pay): SMS to the customer's / Rx patient's mobile
        if (sms) {
            const phone = customer?.phone || rxRef?.patientPhone || '';
            if (digits(phone).length >= 11) {
                const paidNow = Math.min(priced.payable, calc.got + credit + advance);
                const dueNow = Math.max(0, priced.payable - paidNow);
                // running total after this bill (the store's customer row updates after this render)
                const totalDue = (customer0?.due || 0) + dueNow;
                sales_sendSms({ to: customer?.id ? customer.name : draftCustomerName || 'Walk-in', phone, kind: 'receipt', ref: id, text: fillTemplate(SMS_TEMPLATES.receipt, { invoice: id, total: taka(priced.payable), paid: taka(paidNow), due: dueNow > 0 ? `, বাকি ${taka(dueNow)}` : '', dueTotal: customer?.id && totalDue > 0.009 ? `। এখন মোট বাকি ${taka(totalDue)}` : '' }) });
            } else notify(L('SMS-এর জন্য মোবাইল নম্বর নেই — রসিদ থেকে নম্বর দিয়ে পাঠান', 'No mobile number — enter it on the receipt'), 'info');
        }
        resetSale();
        if (print) setTimeout(() => window.print(), 400);
    };

    /** Pay (button / F9 Enter / F10): register → Rx reference → manager override → payment check → done. */
    const startPay = (print = false, sms = false, quiet = false) => {
        if (!priced.lines.length && !services.length) return;
        quietRef.current = quiet;
        if (regClosed) return setRegPrompt(true);
        if (priced.lines.some((l) => l.qty <= 0)) return notify(L('একটা লাইনে পরিমাণ ০ — পরিমাণ দিন বা লাইনটা সরান', 'A line has qty 0 — set a qty or remove it'), 'error');
        const rxLine = priced.lines.find((l) => (l.med.rx && !rxRef && rxAsk !== 'never') || (l.med.controlled && !rxRef?.controlledOk));
        if (rxLine) return setRxGate({ med: rxLine.med, unit: null });
        if (!calc.ok) {
            if (!wide) setPayOpen(true);
            return notify(L(...BLOCKER_TEXT[calc.blockers[0]]), 'error');
        }
        if (needsOverride) {
            setPrintAfter(print);
            setSmsAfter(sms);
            setOverrideMode('pay');
            return;
        }
        commit(print, undefined, sms);
    };

    /** Pay with this counter's chosen action (or the one picked from the ▲ menu). F10 is always "+ print". */
    const runPay = (v = payAction) => {
        const a = PAY_ACTIONS.find((x) => x.v === v) || PAY_ACTIONS[0];
        startPay(a.print, a.sms, a.quiet);
    };

    const unlock = () => {
        if (can('discount_cap')) {
            setUnlocked(true);
            sales_audit('Discount above item max', `${role} ${user} — পুরো ছাড় ${pct(priced.requestedPct)}`);
            notify(L(`${role} অনুমতিতে পুরো ছাড় প্রয়োগ — অডিটে রাখা হলো`, `Full discount applied with ${role} permission — logged in audit`));
        } else setOverrideMode('unlock');
    };

    const approve = (reason) => {
        const mode = overrideMode;
        const pctNow = mode === 'unlock' ? priced.requestedPct : priced.effectivePct;
        const kinds = [pctNow > cap && 'discount', mode === 'unlock' && 'item_max', priced.belowCost && 'below_cost'].filter(Boolean);
        const id = recordDiscountOverride({ role, cashier: user, approver: 'Manager (PIN)', reason, kinds, discountPct: Math.round(pctNow * 10) / 10, cap, amount: Math.round(priced.totalDisc) });
        setApproved({ id, pct: Math.max(pctNow, priced.effectivePct), belowCost: true });
        setOverrideMode(null);
        if (mode === 'unlock') setUnlocked(true);
        else commit(printAfter, id, smsAfter);
    };

    const applyLineEdit = (patch, reason, viaPin, key = lineEdit?.key) => {
        const line = lineByKey(key);
        if (patch.price != null && line) {
            const mrpUnit = unitBase(line.med, line.unit) * line.med.mrp;
            const detail = `${line.med.brand} ${line.unit}: ${taka(mrpUnit)} → ${taka(patch.price)} — ${reason}`;
            if (viaPin) recordDiscountOverride({ role, cashier: user, approver: 'Manager (PIN)', reason, kinds: ['price_override'], discountPct: Math.round((1 - patch.price / mrpUnit) * 1000) / 10, cap, amount: Math.round((mrpUnit - patch.price) * line.qty) });
            sales_audit('Price override', detail);
        }
        setCart((c) => c.map((x) => (x.key === key ? { ...x, ...patch } : x)));
        setLineEdit(null);
    };

    const onCreditApproved = (reason, viaPin, projected) => {
        const detail = `${customer?.name}: বাকি ${taka(projected)} (সীমা ${taka(customer?.limit || 0)}) — ${reason}`;
        if (viaPin) recordDiscountOverride({ role, cashier: user, approver: 'Manager (PIN)', reason, kinds: ['credit_limit'], discountPct: 0, cap, amount: Math.round(projected) });
        sales_audit('Credit limit override', detail);
        setCreditApproval(detail);
    };

    /* ---------- hold / resume ---------- */

    const doHold = (note) => {
        const ok = holdSale({
            customerId,
            discount,
            lines: cart.map(({ medicineId, unit, qty }) => ({ medicineId, unit, qty })),
            total: priced.payable,
            note,
            cashier: user,
            rxId: rxRef?.rxId || rxId || undefined,
            customerName: draftCustomerName || undefined,
        });
        setHoldNote(null);
        if (!ok) return; // hold limit reached — keep the cart
        resetSale();
        focusSearch();
    };

    const resume = (id) => {
        if (cart.length) doHold('অন্য বিল খোলার আগে নিজে থেকে হোল্ড');
        resumeHeldSale(id);
        setHeldOpen(false);
    };

    /** Deleting a held bill can't be undone → confirmAsk. */
    const removeHeld = async (h) => {
        const ok = await confirmAsk({
            title: L(`হোল্ড করা বিল #${bnDigits(h.token || h.id.slice(-3))} মুছবেন?`, `Delete held bill #${h.token || h.id.slice(-3)}?`),
            body: L(`${bnNum(h.lines.length, lang)} আইটেম · ${taka(h.total)} — আর ফেরত আনা যাবে না।`, `${h.lines.length} items · ${taka(h.total)} — cannot be undone.`),
            confirmText: L('হ্যাঁ, মুছুন', 'Yes, delete'),
            tone: 'danger',
        });
        if (ok) deleteHeldSale(h.id);
    };

    /** Clear the whole bill → confirmAsk (work would be lost). */
    const clearBill = async () => {
        const ok = await confirmAsk({
            title: L('বিল বাতিল করবেন?', 'Clear this bill?'),
            body: L(`${bnNum(cart.length, lang)}টা আইটেম, কাস্টমার ও ছাড় মুছে যাবে।`, `${cart.length} items, customer and discount will be cleared.`),
            confirmText: L('হ্যাঁ, বাতিল', 'Yes, clear'),
            cancelText: L('না', 'No'),
            tone: 'danger',
        });
        if (ok) resetSale();
        if (wide) focusSearch();
    };

    const repeatLast = (lp) => {
        const missing = addMany(lp.lines);
        notify(L(`আগের বিল ${lp.sale.id} থেকে ${bnNum(lp.lines.length - missing.length, lang)}টি আইটেম`, `${lp.lines.length - missing.length} items from ${lp.sale.id}`));
        if (missing.length) setBanner({ tone: 'blue', icon: Info, text: L('আগের বিলের কিছু ওষুধ স্টকে নেই', 'Some items of the last bill are out of stock'), missing });
    };

    /* ---------- AI Rx scan → cart ---------- */

    const onScanAdd = ({ lines, rxRef: ref, scan }) => {
        const id = pcSaveScan(scan);
        if (ref && !rxRef) setRxRef({ ...ref, rxCode: `Paper Rx (AI ${id})` });
        const missing = addMany(lines);
        if (ref?.patientName && ref.patientName !== 'Walk-in') setDraftCustomerName(ref.patientName);
        setRxScanOpen(false);
        setBanner({ tone: 'violet', icon: Sparkles, text: L(`AI স্ক্যান ${id} — ${bnDigits(new Set(lines.map((x) => x.medicineId).filter((id) => !missing.some((m) => m?.id === id))).size)}টা ওষুধ কার্টে। প্রেসক্রিপশন ও কার্ট মিলিয়ে নিন।`, `AI scan ${id} — ${lines.length} lines added`), missing });
        notify(L('উপলব্ধ ওষুধ কার্টে দেওয়া হয়েছে', 'Available medicines added'));
    };

    /* ---------- keyboard ---------- */

    const count = cart.length + services.length;
    // "৩টা ওষুধ" = different medicines (+ services), not cart lines — a strip line and a loose line of Napa are one medicine
    const medCount = new Set(cart.map((l) => l.medicineId)).size + services.length;
    const anySheet =
        overrideMode !== null || !!receipt || holdNote !== null || heldOpen || scanOpen || rxCodeOpen || rxScanOpen || !!rxGate || !!lineEdit || !!linePin || !!addDlg || adHoc != null || !!adHocEdit || custOpen || userOpen || menuOpen || regPrompt || cartOpen || payOpen || ledgerOpen || discOpen;

    const keyRef = useRef();
    keyRef.current = { startPay, runPay, count, anySheet, q, active, wide, setLineQty, setLineUnit };
    useEffect(() => {
        const onKey = (e) => {
            const k = keyRef.current;
            if (k.anySheet || document.querySelector('[role=dialog]')) return;
            const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
            const inSearch = e.target === searchRef.current;
            if (e.key === 'F2') {
                e.preventDefault();
                searchRef.current?.focus();
                searchRef.current?.select();
            } else if (e.key === 'F3') {
                e.preventDefault();
                setPatientOpen(true);
            } else if (e.key === 'F4') {
                e.preventDefault();
                setCustOpen(true);
            } else if (e.key === 'F6') {
                e.preventDefault();
                if (!k.count) return;
                setDiscOpen(true);
                if (!k.wide) setCartOpen(true);
                setTimeout(() => discRef.current?.focus(), 60);
            } else if (e.key === 'F8') {
                e.preventDefault();
                if (k.count) setHoldNote('');
            } else if (e.key === 'F9') {
                e.preventDefault();
                if (!k.count) return;
                if (k.wide && receivedRef.current) {
                    receivedRef.current.focus();
                    receivedRef.current.select();
                } else if (k.wide) k.runPay();
                else setPayOpen(true);
            } else if (e.key === 'F10') {
                e.preventDefault();
                if (k.count) k.startPay(true);
            } else if (e.key === 'Escape' && k.q) setQ('');
            else if (e.altKey && /^[1-9]$/.test(e.key) && k.active) {
                e.preventDefault();
                const u = sellUnits(k.active.med)[Number(e.key) - 1];
                if (u && u !== k.active.unit) {
                    k.setLineUnit(k.active.key, u);
                    // the line gets a new key (medId-unit) and is redrawn → put the cursor back in its qty box
                    const nk = `${k.active.med.id}-${u}`;
                    setTimeout(() => qtyRefs.current[nk]?.focus(), 0);
                }
            } else if ((e.key === '+' || e.key === '-') && k.active && ((inSearch && !k.q) || !inInput)) {
                e.preventDefault();
                k.setLineQty(k.active.key, k.active.qty + (e.key === '+' ? 1 : -1));
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    // Desktop: search box always focused — back to it whenever a sheet closes.
    useEffect(() => {
        if (!anySheet && wide && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) focusSearch();
    }, [anySheet, wide]);

    /* ---------- render helpers ---------- */

    const hasRx = priced.lines.some((l) => l.med.rx || l.med.controlled);
    const due = calc.payable;
    const lp = customer?.id ? lastPurchase(sales, sales_seedLines, customer.id) : null;
    const qtyInCart = (id) => cart.filter((l) => l.medicineId === id && l.unit === prefUnit(medicineById(id))).reduce((a, l) => a + l.qty, 0) || (cart.some((l) => l.medicineId === id) ? '✓' : 0);

    const customerBlock = (
        <div className="space-y-1.5">
            <button
                ref={wide ? custBtnRef : undefined}
                data-tour="pos-customer"
                onClick={() => setCustOpen(!custOpen)}
                aria-haspopup="dialog"
                aria-expanded={custOpen}
                className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-sm hover:bg-slate-50"
            >
                <UserCog className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate">
                    <b className="font-medium">{customer?.id ? customer.name : draftCustomerName || L('সাধারণ কাস্টমার', 'Walk-in customer')}</b>
                    {customer?.phone && <span className="text-muted"> · {bnDigits(customer.phone)}</span>}
                </span>
                {autoDisc > 0 && <Badge tone="green">{bnDigits(autoDisc)}%</Badge>}
                {customer?.due > 0 && <Badge tone={customer.limit && customer.due > customer.limit ? 'red' : 'amber'}>{L('বাকি', 'Due')} {taka(customer.due)}</Badge>}
                {wide && <Kbd>F4</Kbd>}
            </button>
            {customer?.id > 0 && (
                <div className="flex items-center gap-2 px-1 text-[11px] text-muted">
                    <span className="min-w-0 flex-1 truncate">
                        {L('সীমা', 'Limit')} {taka(customer.limit || 0)}
                        {lp && ` · ${L('শেষ কেনা', 'Last')} ${shortDate(lp.sale.at)} · ${bnNum(lp.lines.length, lang)} ${L('আইটেম', 'items')}`}
                    </span>
                    <button onClick={() => setLedgerOpen(true)} aria-haspopup="dialog" className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-700 ring-1 ring-line hover:bg-slate-50">
                        <BookOpen className="h-3.5 w-3.5" /> {L('খাতা', 'Ledger')}
                    </button>
                    {lp && (
                        <button onClick={() => repeatLast(lp)} className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-800 ring-1 ring-line hover:bg-slate-50">
                            <RotateCcw className="h-3.5 w-3.5" /> {L('আগের মতো দিন', 'Same as last')}
                        </button>
                    )}
                </div>
            )}
            {hasRx && !rxRef && rxAsk !== 'never' && (
                // Asked once per bill, right here — no popup while adding. Code/QR or paper opens the form; a reason chip is one tap.
                <div className="space-y-1.5 rounded-xl bg-violet-50 p-2.5 text-xs text-violet-900 ring-1 ring-violet-200">
                    <div className="flex items-center gap-1.5 font-medium">
                        <FileText className="h-4 w-4 shrink-0" />
                        {L(`${bnDigits(priced.lines.filter((l) => l.med.rx || l.med.controlled).length)}টা প্রেসক্রিপশনের ওষুধ — প্রেসক্রিপশন?`, 'Prescription-only items — prescription?')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => setRxGate({ med: priced.lines.find((l) => l.med.controlled)?.med || priced.lines.find((l) => l.med.rx)?.med, unit: null, tab: 'linked' })} className="min-h-9 rounded-full bg-white px-3 ring-1 ring-violet-200 hover:bg-violet-100">
                            {L('কোড / QR', 'Code / QR')}
                        </button>
                        <button type="button" onClick={() => setRxGate({ med: priced.lines.find((l) => l.med.controlled)?.med || priced.lines.find((l) => l.med.rx)?.med, unit: null, tab: 'paper' })} className="min-h-9 rounded-full bg-white px-3 ring-1 ring-violet-200 hover:bg-violet-100">
                            {L('কাগজের প্রেসক্রিপশন', 'Paper Rx')}
                        </button>
                        {rxSkipOn && !priced.lines.some((l) => l.med.controlled) &&
                            pickListOf(store, 'pos.noRx', shopIdOf(store))
                                .slice(0, rxMore ? undefined : 1) // phone: 6 chips took half the cart (audit 2026-11-25) — the usual one shown
                                .map((r) => (
                                <button key={r} type="button" onClick={() => setRxRef({ kind: 'none', rxId: null, rxCode: 'প্রেসক্রিপশন ছাড়া', prescriber: '—', prescriberReg: '—', patientName: customer?.id ? customer.name : '', patientPhone: customer?.phone || '', noRx: true, noRxReason: r, pharmacist: user, controlledOk: false })} className="min-h-9 rounded-full bg-white px-3 text-amber-900 ring-1 ring-amber-200 hover:bg-amber-50">
                                    {r}
                                </button>
                            ))}
                        {rxSkipOn && !priced.lines.some((l) => l.med.controlled) && !rxMore && pickListOf(store, 'pos.noRx', shopIdOf(store)).length > 1 && (
                            <button type="button" onClick={() => setRxMore(true)} className="min-h-9 rounded-full px-3 text-violet-800 underline decoration-dotted underline-offset-4">
                                {L('আরও কারণ', 'More reasons')}
                            </button>
                        )}
                    </div>
                    {priced.lines.some((l) => l.med.category === 'Antibiotic') && rxSkipOn && <div className="text-[11px] text-rose-700">{L('অ্যান্টিবায়োটিক আছে — প্রেসক্রিপশন ছাড়া দিলে মালিককে জানানো হবে।', 'Antibiotic — owner is told if sold without Rx.')}</div>}
                </div>
            )}
            {hasRx && rxRef && (
                <button
                    onClick={() => setRxGate({ med: priced.lines.find((l) => l.med.controlled)?.med || priced.lines.find((l) => l.med.rx)?.med, unit: null })}
                    className={cx('flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs ring-1', rxRef ? 'bg-violet-50 text-violet-800 ring-violet-200' : 'bg-rose-50 text-rose-700 ring-rose-200')}
                >
                    <FileText className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">
                        {rxRef?.noRx ? (
                            <>
                                <b>{L('প্রেসক্রিপশন ছাড়া', 'No prescription')}</b> — {rxRef.noRxReason} · <span className="opacity-70">{L('বদলাতে চাপুন', 'tap to change')}</span>
                            </>
                        ) : rxRef ? (
                            <>
                                {L('প্রেসক্রিপশন', 'Rx')}: <b>{rxRef.rxCode}</b> · {rxRef.prescriber} ({rxRef.prescriberReg}) · {rxRef.patientName}
                                {rxRef.controlledOk && ` · ✓ ${rxRef.pharmacist}`}
                            </>
                        ) : (
                            L('প্রেসক্রিপশন লাগে এমন ওষুধ আছে — প্রেসক্রিপশনের তথ্য দিন', 'Rx items — add prescription reference')
                        )}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                </button>
            )}
        </div>
    );

    const safety = <SafetyBar lines={priced.lines} patient={patientFor(store.patients, customer)} medicineById={medicineById} />;
    const renderLines = (big) =>
        priced.lines.map((l, i) => (
            <CartLine
                key={l.key}
                line={l}
                big={big}
                available={stockOf(l.medicineId) - (inCartBase(l.medicineId) - l.baseQty) - l.baseQty}
                plan={plans[l.key]}
                active={active?.key === l.key}
                open={openKey === l.key}
                onToggle={() => setOpenKey(openKey === l.key ? null : l.key)}
                onSelect={() => setActiveKey(l.key)}
                onOpen={() => (setActiveKey(l.key), openLineDialog(l))}
                onQty={(qq, o) => setLineQty(l.key, qq, o)}
                onUnit={(u) => setLineUnit(l.key, u)}
                onRemove={() => removeLine(l.key)}
                onEdit={(anchor) => (setActiveKey(l.key), setLineEdit(lineEdit?.key === l.key && lineEdit.anchor === anchor ? null : { key: l.key, anchor }))}
                canBatch={can('batch_change')}
                onBatch={(b) => setLineBatch(l, b)}
                returnFocus={retFocus}
                onShort={() => oosFor(l.med, l.unit, l.short)}
                offline={offline}
                onPrefUnit={() => setPreferred(l)}
                onDone={() => searchRef.current?.focus()}
                onType={(ch) => {
                    setQ(ch);
                    searchRef.current?.focus();
                }}
                qtyRef={(el) => (qtyRefs.current[l.key] = el)}
                rxQty={rxPrescribed[l.medicineId]}
            />
        ));

    // Non-stock service lines (Care Desk visit fee / care fee): fixed amount, no discount, removable before Pay.
    const serviceRows = services.map((x) => (
        <div key={x.key} data-tour="pos-service-line" className={cx('flex items-center gap-2 rounded-xl border px-3 py-2 text-sm', x.kind === 'adhoc' ? 'border-amber-200 bg-amber-50' : 'border-violet-200 bg-violet-50')}>
            {x.kind === 'adhoc' ? <PackageSearch className="h-4 w-4 shrink-0 text-amber-700" /> : <Stethoscope className="h-4 w-4 shrink-0 text-violet-700" />}
            <div className="min-w-0 flex-1">
                {x.kind === 'adhoc' ? (
                    // tap = change qty / unit / price (owner 2026-11-28: "cart a edit option nai")
                    <button type="button" onClick={() => setAdHocEdit(x)} className="block max-w-full truncate text-left font-medium text-ink underline decoration-dotted underline-offset-4">
                        {x.label}
                    </button>
                ) : (
                    <div className="truncate font-medium">{x.label}</div>
                )}
                <div className="text-[11px] text-muted">
                    {x.kind === 'adhoc' ? L(`${taka(x.mrp)}/${UNIT_LABEL_BN[x.unit] || x.unit} · স্টক থেকে কাটবে না · চাপলে বদলান`, `${taka(x.mrp)}/${x.unit} · no stock deducted · tap to change`) : L('সেবা · স্টক নয় · ছাড় নেই', 'Service · no stock · no discount')}
                    {x.apptId ? ` · ${x.apptId}` : ''}
                </div>
            </div>
            <b className="tabular-nums">{taka(x.amount)}</b>
            {x.kind === 'care_fee' && caseId ? (
                // The pharmacy's own consult fee: waived with a reason (logged on the case), not silently removed.
                <WaiveFeeButton
                    amount={x.amount}
                    onWaive={(why) => {
                        pcWaiveCareFee?.(caseId, why, x.amount);
                        setServices((s) => s.filter((y) => y.key !== x.key));
                    }}
                />
            ) : (
                <button
                    onClick={() => {
                        const removed = x;
                        setServices((s) => s.filter((y) => y.key !== x.key));
                        undoToast(L(`${x.label} সরানো হয়েছে`, `${x.label} removed`), () => setServices((s) => [...s, removed]));
                    }}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-white"
                    aria-label={L('সরান', 'Remove')}
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </div>
    ));

    // totals pieces (one place each; laid out differently on phone and laptop below)
    const mrpLine = (
        <>
            MRP {taka(priced.gross)}
            {priced.totalDisc > 0.009 && <span className="text-rose-600"> − {L('ছাড়', 'disc')} {taka(priced.totalDisc)} ({pct(priced.effectivePct)})</span>}
            {priced.vat > 0 && ` · ${priced.vatInclusive ? L('দামের ভেতরে ভ্যাট', 'VAT inside') : L('+ ভ্যাট', '+ VAT')} ${taka(priced.vat)}`}
            {Math.abs(priced.roundOff) > 0.004 && ` · ${L('রাউন্ড', 'round')} ${priced.roundOff > 0 ? '+' : '−'}${taka(Math.abs(priced.roundOff))}`}
            {credit > 0 && <span className="text-emerald-700"> − {L('বদলের জমা', 'credit')} {taka(credit)}</span>}
            {advance > 0 && <span className="text-emerald-700"> − {L('অগ্রিম', 'advance')} {taka(advance)}</span>}
        </>
    );
    const profitBtn = can('view_cost') && (
        <button type="button" onClick={toggleProfit} aria-pressed={showProfit} title={L('লাভ দেখান / লুকান', 'Show / hide profit')} className={cx('inline-flex min-h-9 items-center gap-1 rounded-lg px-1.5 text-xs tabular-nums hover:bg-slate-100', !wide && '-my-2', showProfit ? (priced.profit < 0 ? 'text-rose-600' : 'text-emerald-700') : 'text-slate-400')}>
            {showProfit ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showProfit ? `${L('লাভ', 'Profit')} ${taka(priced.profit)}` : L('লাভ', 'Profit')}
        </button>
    );
    // where the bill discount came from (owner 2026-11-21): the customer's own % → "কাস্টমার"; the cashier changed it
    // from the customer's % → "বদলানো" (tooltip says what it was); no customer % → no label (the cashier's own)
    const fromCustomer = autoDisc > 0 && discount.mode === 'pct' && discount.value === autoDisc;
    const discSrc = discount.value > 0 ? (fromCustomer ? L('কাস্টমার', 'customer') : autoDisc > 0 ? L('বদলানো', 'changed') : null) : null;
    const discTitle = fromCustomer ? L(`কাস্টমারের নিজের ছাড় ${bnDigits(autoDisc)}% — নিজে থেকে বসেছে`, `Customer's own ${autoDisc}% — applied automatically`) : autoDisc > 0 && discount.value > 0 ? L(`কাস্টমারের ছাড় ছিল ${bnDigits(autoDisc)}% — ক্যাশিয়ার বদলেছেন`, `Customer's discount was ${autoDisc}% — changed at the counter`) : L('বিলে ছাড় (F6)', 'Bill discount (F6)');
    const discBtn = (
        <button
            ref={discBtnRef}
            onClick={() => setDiscOpen(!discOpen)}
            title={discTitle}
            aria-haspopup="dialog"
            aria-expanded={discOpen}
            className={cx('flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ring-1', discount.value > 0 ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'ring-line', discOpen && 'ring-2 ring-brand-500')}
        >
            <Percent className="h-4 w-4" />
            {/* capped (little margin on some items): the % really given, not the % asked */}
            {discount.value > 0 ? (discount.mode === 'pct' ? `${bnDigits(priced.capped && !unlocked ? Math.round(priced.effectivePct * 10) / 10 : discount.value)}%` : discount.mode === 'amt' ? taka(discount.value) : `= ${taka(discount.value)}`) : L('% ছাড়', 'Discount')}
            {discSrc && <span className="text-[10px] font-normal opacity-80">({discSrc})</span>}
            {wide && <Kbd>F6</Kbd>}
        </button>
    );

    const totals = (
        <div className="space-y-1">
            {customer?.advance > 0 && priced.payable > 0 && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-emerald-50 px-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
                    <input type="checkbox" className="h-5 w-5 accent-emerald-700" checked={useAdv} onChange={(e) => setUseAdv(e.target.checked)} />
                    {L(`${customer.name}-এর অগ্রিম ${taka(customer.advance)} আছে — বিলে কাটুন`, `Use ${customer.name}'s advance ${taka(customer.advance)}`)}
                </label>
            )}
            {wide ? (
                // laptop / desktop: ONE row (owner 2026-11-21, short laptop screens) — % ছাড় + লাভ left, total right with the
                // MRP · ভ্যাট line in small type under it. Saves ~26px for the cart list.
                <div className="flex items-center justify-between gap-2">
                    <div className="flex shrink-0 items-center gap-1">
                        {discBtn}
                        {profitBtn}
                    </div>
                    <div className="min-w-0 text-right leading-tight">
                        <div className="flex items-baseline justify-end gap-2">
                            <span className="text-[11px] text-muted">{L('মোট দিতে হবে', 'To pay')}</span>
                            <span className="text-xl font-bold leading-none tabular-nums">
                                <span key={due} className="anim-tick">{taka(due)}</span>
                            </span>
                        </div>
                        <div className="truncate text-[11px] text-muted">{mrpLine}</div>
                    </div>
                </div>
            ) : (
                <>
                    <div className="flex items-center justify-between text-xs text-muted">
                        <span>{mrpLine}</span>
                        {profitBtn}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        {discBtn}
                        <div className="flex items-baseline gap-2 text-right">
                            <div className="text-[11px] text-muted">{L('মোট দিতে হবে', 'To pay')}</div>
                            {/* key = amount → the number slides in each time it changes (cashier sees the add registered) */}
                            <div className="text-2xl font-bold leading-none tabular-nums">
                                <span key={due} className="anim-tick">{taka(due)}</span>
                            </div>
                        </div>
                    </div>
                </>
            )}
            {/* bill discount F6 — Popover above the "% ছাড়" button (phone: small sheet) */}
            <Popover open={discOpen && count > 0} onOpenChange={setDiscOpen} anchor={discBtnRef} placement="top-start" width={320} title={L('বিলে ছাড়', 'Bill discount')} returnFocus={retFocus} initialFocus={discRef}>
                <DiscountPanel discount={discount} setDiscount={setDiscount} cap={can('discount_cap') ? Infinity : cap} priced={priced} unlocked={unlocked} onUnlock={unlock} approved={approved} needsOverride={needsOverride} inputRef={discRef} L={L} onDone={() => setDiscOpen(false)} />
            </Popover>
        </div>
    );

    const payPanel = (
        <PayPanel
            calc={calc}
            pay={pay}
            setPay={setPay}
            methods={methods}
            allowDue={allowDue}
            customer={customer}
            canCredit={can('credit_limit')}
            onCreditApproved={onCreditApproved}
            onCustomer={() => setCustOpen(true)}
            receivedRef={receivedRef}
            onSubmit={(print) => (print ? startPay(true) : runPay())}
            compact={wide}
            note={offline && allowDue ? L(`নেট নেই — অফলাইনে পরিচিত কাস্টমারের বাকির সীমা সর্বোচ্চ ${taka(OFFLINE_DUE_LIMIT)}`, `Offline — due limit up to ${taka(OFFLINE_DUE_LIMIT)}`) : null}
        />
    );

    // exchange credit covers the whole new bill → nothing to take; the button says what really happens (was "টাকা নিন ৳০")
    const creditCovers = credit > 0 && due < 0.01 && count > 0;
    const payLabel = regClosed
        ? L('ক্যাশ ড্রয়ার খুলুন', 'Open register')
        : creditCovers
          ? calc.change > 0.009
              ? L(`বদল শেষ — ${taka(calc.change)} ফেরত দিন`, `Finish exchange — give ${taka(calc.change)} back`)
              : L('বদল শেষ করুন', 'Finish exchange')
          : pay.method === 'Due'
            ? `${L('বাকিতে দিন', 'Sell on due')} ${taka(due)}`
            : `${L('টাকা নিন', 'Pay')} ${taka(Math.min(due, calc.tendered) || due)}`;
    const payButton = (tourKey, className, onClick) => (
        <Button data-tour={tourKey} size={wide ? 'md' : 'lg'} variant={regClosed ? 'amber' : 'primary'} className={cx('min-w-0 whitespace-nowrap font-bold', wide ? 'text-[15px]' : 'h-14 text-lg', className || 'w-full', attnClass(count > 0 && !regClosed))} onClick={onClick && !regClosed ? onClick : () => runPay()}>
            {regClosed ? <Lock className="h-5 w-5" /> : needsOverride && <ShieldCheck className="h-5 w-5" />}
            {/* one line always — on a ~800px laptop it broke into টাকা / নিন / ৳৪০ (2026-11-27) */}
            <span className="shrink-0">{payLabel}</span>
            {!regClosed && payAction !== 'show' && (() => { const I = PAY_ICON[payAction]; return <I className="h-4 w-4 opacity-80" aria-label={L(PAY_ACTIONS.find((x) => x.v === payAction).bn, PAY_ACTIONS.find((x) => x.v === payAction).en)} />; })()}
            {wide && !regClosed && <kbd className="ml-1 hidden rounded bg-white/20 px-1.5 text-xs font-normal 2xl:inline">F9 ⏎</kbd>}
        </Button>
    );

    /** One card (fast movers + results). Stock 0 → one tap opens nearby / request; else pick() (easy box or fast add). */
    const medCard = (m, i, { results: isResult = false, firstOos = false } = {}) => {
        const avail = stockOf(m.id) - inCartBase(m.id);
        const out = avail <= 0;
        if (look.layout === 'list') {
            // the row's unit (picked on the price) — + adds in it, the stepper shows that line
            const u = rowUnit[m.id] || prefUnit(m);
            const line = cart.find((l) => l.medicineId === m.id && l.unit === u);
            return <MedRow key={m.id} unit={u} onUnit={(nu) => setRowUnit((r) => ({ ...r, [m.id]: nu }))} showImage={showImages} placeholder={catImg[m.category]} lineQty={line ? line.qty : null} onQty={line ? (n, o) => setLineQty(line.key, n, o) : undefined} med={m} avail={avail} expDays={expiryOf[m.id]} inCart={qtyInCart(m.id)} active={isResult && i === hi && !!q} onHover={isResult ? () => setHi(i) : undefined} onPick={(e) => pick(m, isResult ? parsed.qty : undefined, { anchor: e?.currentTarget, unit: u })} onOos={(e) => oosFor(m, u, parsed.qty, e?.currentTarget)} />;
        }
        const subs = out ? findSubstitutes(m, medicines, stockOf) : [];
        const sub = subs[0] || null;
        return (
            <MedCard
                key={m.id}
                med={m}
                avail={avail}
                expDays={expiryOf[m.id]}
                inCart={qtyInCart(m.id)}
                showImage={showImages}
                imgTop={imgTop}
                placeholder={catImg[m.category]}
                active={isResult && i === hi && !!q}
                onHover={isResult ? () => setHi(i) : undefined}
                onPick={(e) => pick(m, isResult ? parsed.qty : undefined, { anchor: e?.currentTarget })}
                onOos={(e) => oosFor(m, prefUnit(m), parsed.qty, e?.currentTarget)}
                sub={sub}
                subCount={subs.length}
                onSub={(e) => chooseSub(m, subs, e?.currentTarget)}
                offline={offline}
                tourOos={firstOos}
            />
        );
    };
    const GRID = look.layout === 'list' ? 'rounded-2xl border border-line bg-white' : 'grid grid-cols-2 items-start gap-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5';
    const catOpts = useMemo(() => {
        const n = {};
        medicines.forEach((m) => (n[m.category] = (n[m.category] || 0) + 1));
        return [{ v: 'all', label: L('বেশি চলে', 'Popular') }, ...Object.keys(n).sort().map((c) => ({ v: c, label: lang === 'en' ? c : CAT_BN[c] || c, n: bnNum(n[c], lang) }))];
    }, [medicines, lang]); // eslint-disable-line react-hooks/exhaustive-deps
    // a new shop has no sales yet → the list itself (common medicines first by name) instead of an empty grid
    const gridMeds = showCats && cat !== 'all' ? medicines.filter((m) => m.category === cat) : movers.length ? movers : medicines.slice(0, 24);
    const firstOosIdx = results.findIndex((x) => stockOf(x.id) - inCartBase(x.id) <= 0);
    // a new shop with nothing on the shelf (owner 2026-11-24, "ask when needed"): the grid says what to do instead of
    // showing medicines that cannot be sold
    // with "গুনে বিক্রি" on (aw_softStart) and a list of medicines, the grid shows them — a tap counts that one box and
    // sells it (auto/ShelfCount), so selling starts on day one (owner 2026-11-25 "sotti kaje lageh")
    const shelfEmpty = !hasStock(store) && !(store.aw_softStart && medicines.length);
    const countAsYouSell = !hasStock(store) && store.aw_softStart && medicines.length > 0;
    const tiles = shelfEmpty ? (
        <div className="rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 px-4 py-8 text-center">
            <div className="text-base font-semibold">{L('বিক্রির জন্য তাকে এখনো কোনো ওষুধ নেই', 'Nothing on the shelf to sell yet')}</div>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{L('মাল কেনার মেমো তুললে বা দোকানের মাল গুনে দিলে এখানে ওষুধ আসবে, তারপর চাপ দিয়ে বিক্রি।', 'Add a purchase memo or count the shelf — then sell from here.')}</p>
            <Button className="mt-4" onClick={() => setStockStart(true)}>{L('ওষুধ আর স্টক তুলুন', 'Add medicines and stock')}</Button>
        </div>
    ) : (
        <>
            {countAsYouSell && (
                <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                    {L('স্টক এখনো গোনা হয়নি — ওষুধে চাপুন, তাকে যা আছে আর মেয়াদ লিখুন; স্টকে উঠে সোজা কার্টে যাবে।', 'Stock not counted yet — tap a medicine, type what is on the shelf and the expiry; it goes to the cart.')}
                </p>
            )}
            <div className={GRID}>{look.layout === 'list' && <MedRowHead />}{gridMeds.map((m, i) => medCard(m, i))}</div>
        </>
    );

    const plan0 = active ? plans[active.key]?.[0] : null;

    /* ---------- page ---------- */

    return (
        <div className={cx('flex h-dvh flex-col bg-canvas', `pos-theme-${look.theme}`)}>
            {/* top strip: register · drawer · today · held · connection · user */}
            <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-line bg-white px-2 sm:px-3">
                <Link to="/pharmacy" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-slate-100" aria-label={L('ফিরে যান', 'Back')}>
                    <ArrowLeft className="h-5 w-5" />
                </Link>
                <div className="hidden min-w-0 lg:block">
                    <h1 className="truncate font-sans text-sm font-semibold">{L('বিক্রি', 'Sale')} · {outletName(store, sessionOutlet(store))}</h1>
                    <div className="text-[11px] text-muted">{L('NKPharmix বিক্রির পাতা', 'NKPharmix POS')}</div>
                </div>
                <h1 className="sr-only lg:hidden">{L('বিক্রি', 'Sale')}</h1>
                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto lg:ml-3">
                    {/* Several outlets: the cashier always sees which shop's stock and drawer this sale uses. */}
                    {(store.stk_outlets || []).length > 1 && (
                        <span className="flex h-11 shrink-0 items-center gap-1 rounded-lg bg-brand-50 px-2.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200 lg:hidden" title={L('এই আউটলেটের স্টক ও ড্রয়ার', 'This outlet’s stock and drawer')}>
                            <Store className="h-4 w-4" /> {outletName(store, sessionOutlet(store)).split(' — ')[0]}
                        </span>
                    )}
                    {regStale ? (
                        <Link
                            to="/pharmacy/day-close"
                            className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 text-xs font-semibold text-white"
                            title={L('আগের দিনের দিনশেষ হয়নি', 'Earlier day not closed')}
                        >
                            <AlertTriangle className="h-4 w-4" /> {L(`${shortDate(register.openedAt)}-এর দিনশেষ বাকি`, 'Close earlier day')}
                        </Link>
                    ) : (
                        <button
                            onClick={() => (regClosed ? setRegPrompt(true) : navigate(menuFeatures(store).shifts ? '/pharmacy/handover' : '/pharmacy/day-close'))}
                            className={cx('flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium ring-1', regClosed ? 'bg-amber-500 text-white ring-amber-500' : handoverWaiting ? 'bg-amber-50 text-amber-900 ring-amber-300' : 'bg-emerald-50 text-emerald-800 ring-emerald-200')}
                            title={regClosed ? L('ক্যাশ ড্রয়ার', 'Register') : L(`ড্রয়ার এখন ${drawerHolder}-এর কাছে — শিফট বদল`, `Drawer with ${drawerHolder} — shift handover`)}
                        >
                            {regClosed ? <Lock className="h-4 w-4" /> : <span className={cx('h-2 w-2 rounded-full', handoverWaiting ? 'bg-amber-500' : 'bg-emerald-500')} />}
                            {regClosed ? L('ড্রয়ার বন্ধ — খুলুন', 'Register closed — open') : handoverWaiting ? (
                                <span>{L(`${handoverWaiting.to} বুঝে নেননি`, `${handoverWaiting.to} to accept`)}</span>
                            ) : (
                                <span className="hidden max-w-[9rem] truncate sm:inline">{L(`ড্রয়ার: ${drawerHolder}`, `Drawer: ${drawerHolder}`)}</span>
                            )}
                            {!regClosed && seeDrawer && summary.drawer != null && (
                                <span className="tabular-nums">
                                    <span className="hidden sm:inline">· </span>
                                    {L('ড্রয়ার', 'Drawer')} {taka(Math.round(summary.drawer))}
                                </span>
                            )}
                        </button>
                    )}
                    <span tabIndex={0} data-tip={L('আজ এ পর্যন্ত মোট বিক্রি (ডাক্তারের ফি বাদে)', 'Sold so far today (doctor fees not included)')} className="hidden h-11 shrink-0 items-center rounded-lg px-2.5 text-xs ring-1 ring-line md:flex">
                        {L('আজ', 'Today')} <b className="ml-1 tabular-nums">{taka(Math.round(summary.today))}</b>
                    </span>
                    <button
                        ref={heldBtnRef}
                        onClick={() => setHeldOpen(!heldOpen)}
                        aria-haspopup="dialog"
                        aria-expanded={heldOpen}
                        className={cx('flex h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ring-1 hover:bg-slate-50', sales_held.length ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'ring-line')}
                        title={L('হোল্ড করা বিল', 'Held bills')}
                        aria-label={`${L('হোল্ড করা বিল', 'Held bills')} ${bnNum(sales_held.length, lang)}`}
                    >
                        <Clock className="h-4 w-4" /> <span>{L('হোল্ড', 'Held')}</span> <span className="tabular-nums">{bnNum(sales_held.length, lang)}</span>
                    </button>
                    {/* connection: amber offline · blue syncing · green synced · quiet online */}
                    {offline ? (
                        <button
                            data-tour="pos-net"
                            onClick={() => setMenuOpen(true)}
                            className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 text-xs font-semibold text-white"
                            title={L('নেট নেই — বিক্রি চলছে, নেট এলে মিলবে', 'Offline — selling continues, syncs later')}
                        >
                            <WifiOff className="h-4 w-4" />
                            <span className="hidden sm:inline">{L('নেট নেই — বিক্রি চলছে', 'Offline — selling')}</span>
                            <span className="sm:hidden">{L('নেট নেই', 'Offline')}</span>
                            {queued > 0 && <span className="tabular-nums">· {L(`${bnNum(queued, lang)} টা পরে মিলবে`, `${queued} to sync`)}</span>}
                        </button>
                    ) : sync?.state === 'syncing' ? (
                        <span data-tour="pos-net" className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white" aria-live="polite">
                            <RefreshCw className="h-4 w-4 animate-spin" /> {L('মিলছে…', 'Syncing…')}
                            <span className="tabular-nums">
                                {bnNum(Math.min(sync.done, sync.total), lang)}/{bnNum(sync.total, lang)}
                            </span>
                        </span>
                    ) : sync?.state === 'done' ? (
                        <span data-tour="pos-net" className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white" aria-live="polite">
                            <CheckCircle2 className="h-4 w-4" /> {L('সব মিলেছে', 'All synced')}
                        </span>
                    ) : (
                        <span data-tour="pos-net" className="flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-slate-600 ring-1 ring-line" title={L('অনলাইন', 'Online')}>
                            <Wifi className="h-4 w-4" />
                            <span className="hidden xl:inline">{L('অনলাইন', 'Online')}</span>
                        </span>
                    )}
                </div>
                {/* ⚡ দ্রুত কাজ (বাকি আদায় / খরচ / নেই) — the same sheet as the shell's top bar; POS lives outside the shell */}
                <span className="shrink-0">
                    <QuickButton />
                </span>
                <button onClick={() => setUserOpen(true)} className="flex h-11 shrink-0 items-center gap-2 rounded-xl px-1.5 hover:bg-slate-50 sm:ring-1 sm:ring-line" title={L('লগইন করা ইউজার', 'Logged-in user')}>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-semibold text-white">{user[0]}</span>
                    <span className="hidden min-w-0 text-left leading-tight sm:block">
                        <span className="block max-w-24 truncate text-xs font-semibold">{user}</span>
                        <span className="block text-[10px] text-muted">{L(accessOf(store).roleBn, accessOf(store).roleEn)}</span>
                    </span>
                </button>
                <button onClick={() => setMenuOpen(true)} aria-haspopup="dialog" aria-expanded={menuOpen} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-slate-100" aria-label={L('আরও', 'More')}>
                    <MoreHorizontal className="h-5 w-5" />
                </button>
            </header>

            {offline && (
                <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                    <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                        {L(
                            'নেট নেই — ক্যাশ ও পরিচিত কাস্টমারের বাকি বিক্রি চলবে, রসিদ প্রিন্ট হবে। SMS, প্রেসক্রিপশন কোড, AI স্ক্যান, কাছের ফার্মেসি — নেট এলে।',
                            'Offline — cash and known-customer due sales continue, receipts print. SMS, Rx code, AI scan, nearby — when online.',
                        )}
                    </span>
                    {sales_offline && (
                        <button onClick={() => sales_setOffline(false)} className="-my-1.5 flex min-h-11 shrink-0 items-center font-semibold underline">
                            {L('নেট চালু করুন', 'Go online')}
                        </button>
                    )}
                </div>
            )}

            {banner && (
                <div
                    className={cx(
                        'flex flex-wrap items-center gap-2 border-b px-3 py-1.5 text-sm',
                        banner.tone === 'violet' ? 'border-violet-200 bg-violet-50 text-violet-800' : banner.tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-900' : banner.tone === 'green' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-sky-200 bg-sky-50 text-sky-800',
                    )}
                >
                    <banner.icon className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">{banner.text}</span>
                    {(banner.missing || []).map((m) => (
                        <button key={m.id} onClick={() => oosFor(m)} className="flex min-h-11 items-center gap-1 rounded-lg bg-amber-500 px-2 text-xs font-semibold text-white">
                            <PackageSearch className="h-3.5 w-3.5" /> {m.brand} {L('নেই — খুঁজুন', 'out — find')}
                        </button>
                    ))}
                    <button onClick={() => setBanner(null)} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/60" aria-label={L('লুকান', 'Hide')}>
                        <X className="h-4 w-4" />
                    </button>
                </div>
            )}

            <div className="flex min-h-0 flex-1">
                {/* LEFT: search · Rx buttons · fast movers / results */}
                <section className="flex min-w-0 flex-1 flex-col">
                    <div className="p-3 pb-2">
                        <div className="flex gap-2">
                            <CoachMark id="pharmacy-pos-search" block above className="min-w-0 flex-1" text={L('ওষুধের নাম লিখুন বা বারকোড স্ক্যান করুন — Enter চাপলেই কার্টে।', 'Type a medicine name or scan a barcode — Enter adds it to the cart.')}>
                            <div data-tour="pos-search" className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-line focus-within:ring-brand-500">
                                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                                <input
                                    ref={searchRef}
                                    autoFocus={wide}
                                    value={q}
                                    onChange={(e) => setQ(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            onSearchEnter();
                                        } else if (e.key === 'ArrowDown' && results.length) {
                                            e.preventDefault();
                                            setHi((h) => Math.min(results.length - 1, h + 1));
                                        } else if (e.key === 'ArrowUp' && results.length) {
                                            e.preventDefault();
                                            setHi((h) => Math.max(0, h - 1));
                                        }
                                    }}
                                    placeholder={wide ? L('ওষুধ / জেনেরিক / বারকোড — 3*napa ⏎', 'Medicine / generic / barcode — 3*napa ⏎') : L('ওষুধ বা বারকোড', 'Medicine or barcode')}
                                    aria-label={L('ওষুধ খুঁজুন', 'Search medicine')}
                                    className="no-ring h-full w-full min-w-0 bg-transparent text-[15px] outline-none"
                                    enterKeyHint="search"
                                />
                                {q ? (
                                    <button onClick={() => (setQ(''), searchRef.current?.focus())} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label={L('মুছুন', 'Clear')}>
                                        <X className="h-4 w-4" />
                                    </button>
                                ) : (
                                    wide && <Kbd>F2</Kbd>
                                )}
                            </div>
                            </CoachMark>
                            <Button variant="outline" size="icon" className="h-11 w-11 shrink-0" onClick={() => setVoiceOpen('voice')} aria-label={L('মুখে বলে বিক্রি', 'Voice order')} title={L('মুখে বলে বিক্রি', 'Voice order')}>
                                <Mic className="h-5 w-5" />
                            </Button>
                            {/* ONE door for every prescription (owner 2026-11-23): app Rx (code / QR / phone) and paper (AI photo)
                                open in the same drawer over the cart — no page change in the middle of a sale. F3. */}
                            <Button
                                variant="outline"
                                className={cx('h-11 shrink-0 text-violet-800', wide ? 'px-3' : 'w-11 px-0')}
                                onClick={() => (offline ? needNet(L('প্রেসক্রিপশন আনা', 'Prescription lookup')) : setPatientOpen(true))}
                                aria-label={L('প্রেসক্রিপশন — কোড, QR, ফোন বা কাগজের ছবি', 'Prescription — code, QR, phone or paper photo')}
                                title={L('প্রেসক্রিপশন (F3)', 'Prescription (F3)')}
                            >
                                <FileText className="h-5 w-5" />
                                {wide && <span className="text-sm">{L('প্রেসক্রিপশন', 'Prescription')}</span>}
                            </Button>
                            <Menu
                                title={L('আরও', 'More')}
                                width={280}
                                items={[
                                    careRole && {
                                        key: 'care',
                                        icon: Stethoscope,
                                        label: L('রোগীর সমস্যা? (AI)', 'Patient problem? (AI)'),
                                        hint: aiCare ? undefined : careAllow?.left ? L(`ফ্রি ${careAllow.leftBn}/${careAllow.nBn}`, `free ${careAllow.leftBn}/${careAllow.nBn}`) : '🔒',
                                        onSelect: async () => {
                                            if (aiCare || canRun(careAllow)) return setCareOpen(true);
                                            if (!['owner', 'co_owner'].includes(accessOf(store).role)) return store.notify?.(L('AI কেয়ার বাড়তি সুবিধা — মালিককে সেটিং → প্ল্যান থেকে চালু করতে বলুন।', 'AI Care is an add-on — ask the owner to enable it in Settings → Plan.'));
                                            const ok = await confirmAsk({ title: L('AI কেয়ার চালু করবেন?', 'Enable AI Care?'), body: L(`কাউন্টারে রোগীর সমস্যা শুনে ঠিক প্রশ্ন, বিপদচিহ্ন যাচাই, নিরাপদ OTC আর দরকারে অনলাইন ডাক্তার — সিদ্ধান্ত ফার্মাসিস্টের। ${taka(500)}/মাস`, `Right questions, red flags, safe OTC and online doctor. ${taka(500)}/month`), confirmText: L('চালু করুন', 'Enable') });
                                            if (ok) store.sessionToggleAddon('ai_care', true);
                                        },
                                    },
                                    { key: 'scan', icon: ScanLine, label: L('বারকোড স্ক্যান (ক্যামেরা)', 'Scan barcode (camera)'), onSelect: () => setScanOpen(true) },
                                    { key: 'paste', icon: ClipboardPaste, label: L('WhatsApp / SMS অর্ডার পেস্ট', 'Paste WhatsApp / SMS order'), onSelect: () => setVoiceOpen('paste') },
                                    !wide && { key: 'cust', icon: UserCog, label: customer?.id ? customer.name : L('কাস্টমার বাছুন', 'Pick customer'), onSelect: () => setCustOpen(true) },
                                    !wide && lp && { key: 'last', icon: RotateCcw, label: L('আগের মতো দিন', 'Same as last'), onSelect: () => repeatLast(lp) },
                                ].filter(Boolean)}
                                trigger={({ ref, props, open }) => (
                                    <button ref={ref} type="button" {...props} aria-expanded={open} aria-label={L('আরও', 'More')} title={L('আরও', 'More')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-slate-600 hover:bg-slate-50">
                                        <MoreHorizontal className="h-5 w-5" />
                                    </button>
                                )}
                            />
                        </div>
                        {showCats && !q && <CategoryChips cats={catOpts} value={cat} onChange={setCat} L={L} />}
                    </div>

                    <div className={cx('flex-1 overflow-y-auto px-3 pt-1', wide ? 'pb-4' : 'pb-28')}>
                        {!q ? (
                            <div data-tour="pos-add">
                                <h2 className="sr-only">{L('বেশি বিক্রি হয়', 'Fast movers')}</h2>
                                {tiles}
                                {stockStart && <StockStartSheet onClose={() => setStockStart(false)} />}
                            </div>
                        ) : results.length ? (
                            <div data-tour="pos-add" className="space-y-2" role="listbox" aria-label={L('ফলাফল', 'Results')}>
                                {parsed.qty && (
                                    <div className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">
                                        {L(`${fmtQty(parsed.qty, prefUnit(results[hi] || results[0]))} যোগ হবে — Enter চাপুন`, `Adds ${parsed.qty} — Enter`)}
                                    </div>
                                )}
                                <div className={GRID}>{look.layout === 'list' && <MedRowHead />}{results.map((m, i) => medCard(m, i, { results: true, firstOos: i === firstOosIdx }))}</div>
                                {masterBlock}
                            </div>
                        ) : masterHits.length ? (
                            <div data-tour="pos-add">{masterBlock}</div>
                        ) : billIdIn(q, sales) ? (
                            // a typed bill number / scanned receipt QR is a return, not a missing medicine
                            <Empty
                                icon={Undo2}
                                title={L(`বিল ${billIdIn(q, sales)}`, `Bill ${billIdIn(q, sales)}`)}
                                text={L('কাস্টমার ফেরত দিতে এসেছেন? — Enter চাপুন', 'Customer returning something? — press Enter')}
                                action={<Button onClick={() => (setQ(''), openBillReturn(billIdIn(q, sales)))}>{L('ফেরত / বদল খুলুন', 'Open return')}</Button>}
                            />
                        ) : rxCodeIn(q) ? (
                            // A typed Rx code is not a missing medicine — never offer "শর্ট লিস্টে রাখুন" for it.
                            <Empty
                                icon={FileText}
                                title={L(`প্রেসক্রিপশন ${rxCodeIn(q)}`, `Prescription ${rxCodeIn(q)}`)}
                                text={L('খুললে ওষুধগুলো বাছা অবস্থায় আসবে — Enter চাপুন', 'Opens with the medicines ready to bill — press Enter')}
                                action={<Button onClick={() => openRxCode(rxCodeIn(q))}>{L('প্রেসক্রিপশন খুলুন', 'Open prescription')}</Button>}
                            />
                        ) : (
                            <Empty
                                icon={AlertTriangle}
                                title={L('লিস্টে নেই', 'Not in catalog')}
                                tone="amber"
                                text={L('তাকে আছে কিন্তু লিস্টে তোলা হয়নি? "তবু বিক্রি করুন" — বিল হবে, মালিক পরে লিস্টে যোগ করবেন। দোকানে নেই? শর্ট লিস্টে রাখুন।', 'On the shelf but not in the list? Sell anyway — the owner adds it later. Not in the shop? Keep a request.')}
                                action={
                                    <div className="flex flex-wrap justify-center gap-2">
                                        <Button onClick={() => (searchRef.current?.blur(), setAdHoc(parsed.term))}>{L('তবু বিক্রি করুন', 'Sell anyway')}</Button>
                                        <Button
                                            variant="outline"
                                            // same short form as "চাওয়া রাখুন" (name fixable, qty + unit, customer folded) — owner 2026-11-28
                                            onClick={(e) => openOos({ name: parsed.term, qty: parsed.qty || 1, unit: 'Strip', customer: customer?.id ? customer.name : 'Walk-in', phone: customer?.phone || '', anchor: e.currentTarget })}
                                        >
                                            "{parsed.term}" {L('শর্ট লিস্টে রাখুন', 'request')}
                                        </Button>
                                    </div>
                                }
                            />
                        )}
                    </div>

                    {look.layout === 'table' && <ItemInfo med={active?.med} plan={plan0} stock={active ? stockOf(active.med.id) : 0} showCost={can('view_cost')} showImage={showImages} />}
                    {wide && (
                        <div className="hidden shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-white px-3 py-1.5 text-[11px] text-muted lg:flex">
                            <Keyboard className="h-3.5 w-3.5" />
                            {[
                                ['F2', L('খুঁজুন', 'Search')],
                                ['F3', L('প্রেসক্রিপশন', 'Prescription')],
                                ['F4', L('কাস্টমার', 'Customer')],
                                ['F6', L('ছাড়', 'Discount')],
                                ['F8', L('হোল্ড', 'Hold')],
                                ['F9', L('টাকা নিন', 'Payment')],
                                ['F10', L('টাকা নিন + প্রিন্ট', 'Pay + print')],
                                ['Alt+1/2/3', L('ইউনিট', 'Unit')],
                                ['+/−', L('পরিমাণ', 'Qty')],
                                ['Esc', L('বন্ধ', 'Close')],
                            ].map(([k, t]) => (
                                <span key={k} className="flex items-center gap-1">
                                    <Kbd>{k}</Kbd> {t}
                                </span>
                            ))}
                        </div>
                    )}
                </section>

                {/* RIGHT: cart · totals · payment · Pay (tablet & desktop) */}
                {wide && (
                    <aside className={cx('flex shrink-0 flex-col border-l border-line bg-white', look.layout === 'table' ? 'w-[400px] lg:w-[480px] xl:w-[560px]' : 'w-[340px] lg:w-[400px] xl:w-[440px]')}>
                        <div className="shrink-0 p-3 pb-2">{customerBlock}</div>
                        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-2">
                            {count === 0 ? (
                                <Empty icon={ShoppingBag} title={L('কার্ট খালি', 'Cart is empty')} text={L('বারকোড স্ক্যান করুন, অথবা ওষুধের নাম লিখে Enter চাপুন', 'Scan a barcode or type a name and press Enter')} />
                            ) : (
                                <>
                                    {/* one quiet count instead of a number on every line (the table layout has its own # column) */}
                                    {look.layout !== 'table' && medCount > 1 && <p className="text-[11px] text-muted">{L(`${bnNum(medCount, lang)}টা ওষুধ`, `${priced.lines.length} items`)}</p>}
                                    {serviceRows}
                                    {safety}
                                    {look.layout === 'table' ? (
                                        <CartTable
                                            lines={priced.lines}
                                            availOf={(l) => stockOf(l.medicineId) - (inCartBase(l.medicineId) - l.baseQty) - l.baseQty}
                                            activeKey={active?.key}
                                            onSelect={setActiveKey}
                                            onOpen={(l) => (setActiveKey(l.key), openLineDialog(l))}
                                            onQty={setLineQty}
                                            onUnit={setLineUnit}
                                            onRemove={removeLine}
                                            onEdit={(l, anchor) => (setActiveKey(l.key), setLineEdit({ key: l.key, anchor }))}
                                            onPref={setPreferred}
                                            qtyRef={(k) => (el) => (qtyRefs.current[k] = el)}
                                        />
                                    ) : (
                                        renderLines(false)
                                    )}
                                </>
                            )}
                        </div>
                        {count > 0 && (
                            <div className="max-h-[62%] shrink-0 space-y-2 overflow-y-auto border-t border-line p-3">
                                {totals}
                                {payPanel}
                                <div className="flex gap-2">
                                    <Button
                                        ref={holdBtnRef}
                                        variant="outline"
                                        className="shrink-0 gap-1 px-3 text-xs"
                                        onClick={() => setHoldNote(holdNote === null ? '' : null)}
                                        title={L('হোল্ড (F8)', 'Hold (F8)')}
                                        aria-label={L('হোল্ড (F8)', 'Hold (F8)')}
                                        aria-haspopup="dialog"
                                        aria-expanded={holdNote !== null}
                                    >
                                        <Pause className="h-4 w-4" /> {L('হোল্ড', 'Hold')}
                                    </Button>
                                    <div className="flex min-w-0 flex-1">
                                        {payButton('pos-pay', regClosed ? 'min-w-0 flex-1' : 'min-w-0 flex-1 rounded-r-none')}
                                        {!regClosed && (
                                            <Menu
                                                title={L('টাকা নিলে কী হবে?', 'After payment')}
                                                footer={<p className="px-2.5 pb-1 text-[11px] text-muted">{L('যেটা বাছবেন, এই কাউন্টারে ‘টাকা নিন’ বাটন পরের বার থেকেও সেটাই করবে। দোকানের ডিফল্ট: সেটিং → বিক্রির কাউন্টার।', 'Your pick stays as this counter’s Pay action. Shop default: Settings → POS.')}</p>}
                                                placement="top-end"
                                                width={260}
                                                returnFocus={retFocus}
                                                items={[
                                                    ...PAY_ACTIONS.map((a) => ({
                                                        key: a.v,
                                                        icon: PAY_ICON[a.v],
                                                        label: L(a.bn, a.en),
                                                        hint: a.v === 'sms' || a.v === 'print_sms' ? (customer?.phone ? bnDigits(customer.phone) : L(a.hBn, a.hEn)) : L(a.hBn, a.hEn),
                                                        kbd: a.v === 'print' ? 'F10' : undefined,
                                                        checked: payAction === a.v,
                                                        onSelect: () => (sales_setPosPrefs({ payAction: a.v }), runPay(a.v)),
                                                    })),
                                                ]}
                                                trigger={({ ref, props, open }) => (
                                                    <button
                                                        ref={ref}
                                                        {...props}
                                                        type="button"
                                                        aria-label={L('রসিদের ধরন', 'Receipt options')}
                                                        className={cx('grid h-11 w-10 shrink-0 place-items-center rounded-r-xl border-l border-white/25 bg-brand-700 text-white hover:bg-brand-800', open && 'bg-brand-800')}
                                                    >
                                                        <ChevronUp className="h-4 w-4" />
                                                    </button>
                                                )}
                                            />
                                        )}
                                    </div>
                                    <Button variant="ghost" size="icon" className="w-10 shrink-0 text-rose-600" onClick={clearBill} title={L('বিল বাতিল', 'Clear bill')} aria-label={L('বিল বাতিল', 'Clear bill')}>
                                        <Trash2 className="h-5 w-5" />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </aside>
                )}
            </div>

            {/* PHONE: sticky bottom bar "৫টা · ৳63 — টাকা নিন" */}
            {!wide && (count > 0 || credit > 0) && (
                <div data-sticky-bar="" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white p-2.5">
                    <div className={cx('flex h-14 overflow-hidden rounded-2xl shadow-lg', attnClass(count > 0 && !regClosed))}>
                        <button data-tour="pos-cart" onClick={() => setCartOpen(true)} className="flex min-w-0 flex-1 items-center gap-2 bg-brand-800 px-4 text-left text-white">
                            <ShoppingBag className="h-5 w-5 shrink-0" />
                            <span className="min-w-0 truncate">
                                {/* "২টা ওষুধ" — the number of medicines in the cart, not pieces (a cashier read "১টা" as 1 strip) */}
                                <span className="text-sm">{bnNum(medCount, lang)}{L('টা ওষুধ', ' items')} · </span>
                                <span className="text-lg font-bold tabular-nums">{taka(due)}</span>
                            </span>
                            {needsOverride && <ShieldCheck className="h-4 w-4 shrink-0 text-amber-200" />}
                        </button>
                        <button data-tour="pos-pay-open" onClick={() => (regClosed ? setRegPrompt(true) : setPayOpen(true))} className="flex shrink-0 items-center gap-1 bg-brand-700 px-5 text-lg font-bold text-white">
                            {regClosed ? <Lock className="h-5 w-5" /> : L('টাকা নিন', 'Pay')} <ChevronRight className="h-5 w-5" />
                        </button>
                    </div>
                </div>
            )}

            {/* phone cart sheet */}
            <Modal open={cartOpen && !payOpen} onClose={() => setCartOpen(false)} title={`${L('কার্ট', 'Cart')} (${L(`${bnNum(medCount, lang)}টা ওষুধ`, `${medCount} medicines`)})`} wide mobile="sheet" closeOnOutside footer={count > 0 ? payButton('pos-pay-open', '', () => setPayOpen(true)) : null}>
                <div className="space-y-3">
                    {customerBlock}
                    {count === 0 && <Empty icon={ShoppingBag} title={L('কার্ট খালি', 'Cart is empty')} text={L('বারকোড স্ক্যান করুন, অথবা ওষুধের নাম লিখে Enter চাপুন', 'Scan a barcode or type a name and press Enter')} />}
                    <div className="space-y-2">
                        {serviceRows}
                        {safety}
                        {renderLines(true)}
                    </div>
                    {count > 0 && totals}
                </div>
            </Modal>

            {/* phone pay sheet — payment Modal (bottom sheet on phone; outside tap doesn't lose the payment) */}
            <Modal
                open={payOpen}
                onClose={() => setPayOpen(false)}
                title={L('টাকা নিন', 'Payment')}
                mobile="sheet"
                footer={
                    <Button data-tour="pos-pay" className="h-12 w-full text-base font-bold" onClick={() => runPay()}>
                        {pay.method === 'Due' ? L('বাকিতে দিন', 'Complete on due') : L('বিক্রি শেষ করুন', 'Complete sale')} · {taka(due)}
                    </Button>
                }
            >
                <div className="space-y-3">
                    <div className="rounded-2xl bg-brand-50 p-3 text-center">
                        <div className="text-sm text-brand-800">{L('মোট দিতে হবে', 'To pay')}</div>
                        <div className="text-4xl font-bold tabular-nums text-brand-900">{taka(due)}</div>
                        {credit > 0 && <div className="text-xs text-brand-800">{L(`বদলের জমা ${taka(credit)} বাদ দিয়ে`, `After exchange credit ${taka(credit)}`)}</div>}
                    </div>
                    {payPanel}
                    {customer?.id || pay.method === 'Due' ? null : (
                        <button onClick={() => setCustOpen(true)} className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm text-slate-600 ring-1 ring-line">
                            <UserCog className="h-4 w-4" /> {L('কাস্টমার বাছাই (বাকি / রসিদ SMS)', 'Pick customer (due / SMS)')}
                        </button>
                    )}
                </div>
            </Modal>

            {/* Manager PIN — Modal */}
            <PinModal open={overrideMode !== null} onClose={() => setOverrideMode(null)} title={L('ম্যানেজারের অনুমোদন', 'Manager override')} reasons={overrideReasons.length ? overrideReasons : [L('সীমার বেশি ছাড়', 'Discount above limit')]} onApprove={approve} returnFocus={retFocus} />
            <PinModal
                open={!!linePin}
                onClose={() => setLinePin(null)}
                title={L('দাম বদল — ম্যানেজারের অনুমোদন', 'Price override — approval')}
                reasons={linePin?.reasons || []}
                needReason={false}
                returnFocus={retFocus}
                onApprove={() => {
                    applyLineEdit(linePin.patch, linePin.reason, true, linePin.key);
                    setLinePin(null);
                }}
            />

            {/* line discount / price — Popover at the line's "% ছাড় / দাম" button or its "−৫%" chip */}
            <Popover
                open={!!lineEdit && !!lineByKey(lineEdit.key)}
                onOpenChange={(o) => !o && setLineEdit(null)}
                anchor={lineEdit?.anchor?.isConnected ? lineEdit.anchor : null}
                placement="bottom-end"
                width={320}
                title={L('লাইন ছাড় / দাম', 'Line discount / price')}
                returnFocus={retFocus}
            >
                {lineEdit && lineByKey(lineEdit.key) && (
                    <LineEdit
                        key={lineEdit.key}
                        line={lineByKey(lineEdit.key)}
                        canPrice={can('price_override')}
                        cap={can('discount_cap') ? Infinity : capNow}
                        onApply={applyLineEdit}
                        onNeedPin={(patch, reasons, reason) => {
                            const key = lineEdit.key;
                            setLineEdit(null);
                            setLinePin({ key, patch, reasons, reason });
                        }}
                        onClose={() => setLineEdit(null)}
                    />
                )}
            </Popover>

            <AddDialog
                returnFocus={retFocus}
                data={addDlg}
                avail={addDlg ? stockOf(addDlg.med.id) - (inCartBase(addDlg.med.id) - (addDlg.mode === 'edit' ? (cart.find((x) => x.key === addDlg.key)?.qty || 0) * unitBase(addDlg.med, addDlg.unit) : 0)) : 0}
                canBatch={can('batch_change')}
                offline={offline}
                showImage={showImages}
                onConfirm={confirmAdd}
                onCancel={() => (setAddDlg(null), wide && focusSearch())}
                onRemove={() => (removeLine(addDlg.key), setAddDlg(null))}
                onOos={(m, u, n) => (setAddDlg(null), oosFor(m, u, n))}
                onRequest={keepRequest}
                onSwap={swapAlike}
            />

            {/* not in the shop's list → sell anyway as a non-stock line (owner adds it to the list later) */}
            <AdHocSheet open={adHoc != null || !!adHocEdit} term={adHoc || ''} init={adHocEdit} onClose={() => (setAdHoc(null), setAdHocEdit(null), wide && focusSearch())} onAdd={addAdHoc} />

            <Modal open={!!rxGate} onClose={() => setRxGate(null)} title={L('প্রেসক্রিপশন রেফারেন্স', 'Prescription reference')} wide returnFocus={retFocus}>
                {rxGate && (
                    <RxRefForm med={rxGate.med} initial={rxRef || (rxGate.tab ? { kind: rxGate.tab } : null)} needControlled={!!rxGate.med?.controlled || priced.lines.some((l) => l.med.controlled)} onSave={saveRxRef} onCancel={() => setRxGate(null)} />
                )}
            </Modal>

            <ReceiptSheet receipt={receipt} onClose={() => (setReceipt(null), wide && focusSearch())} L={L} returnFocus={retFocus} />

            {careOpen && <CareFlow onClose={() => setCareOpen(false)} />}
            <PatientLookup
                open={patientOpen}
                initial={rxInitial}
                onClose={() => (setPatientOpen(false), setRxInitial(null))}
                onOos={(m, u, n) => oosFor(m, u, n)}
                // paper instead of a code → the AI scan opens right here, already reading (same allowance rules as before)
                onPaper={(src) => {
                    if (!canRun(rxAllow)) return openRxScan();
                    setPatientOpen(false);
                    setScanStart(src);
                    setRxScanOpen(true);
                }}
                paperHint={rxAllow && !aiScan ? (rxAllow.left ? L(`AI স্ক্যান: ফ্রি ${rxAllow.leftBn}/${rxAllow.nBn} বাকি`, `AI scan: ${rxAllow.leftBn}/${rxAllow.nBn} free left`) : L('ফ্রি AI স্ক্যান শেষ — অ্যাড-অন নিলে সীমা নেই', 'Free AI scans used up')) : null}
            />
            <VoiceSheet
                open={!!voiceOpen}
                mode={voiceOpen || 'voice'}
                onClose={() => setVoiceOpen(false)}
                onAdd={(lines) => {
                    const missing = addMany(lines);
                    notify(L(`${lines.length - missing.length}টা ওষুধ কার্টে`, `${lines.length - missing.length} added`));
                    if (missing.length) setBanner({ tone: 'amber', icon: AlertTriangle, text: L('কিছু ওষুধ স্টকে নেই', 'Some items are out of stock'), missing });
                }}
            />
            <BarcodeScanSheet open={scanOpen} code={scanCode} onClose={() => (setScanOpen(false), setScanCode(null))} onScan={onScan} onBill={openBillReturn} returnFocus={retFocus} />
            <RxCodeSheet open={rxCodeOpen} onClose={() => setRxCodeOpen(false)} returnFocus={retFocus} />
            <RxScanSheet open={rxScanOpen} startWith={scanStart} onClose={() => (setRxScanOpen(false), setScanStart(null))} inCartBase={inCartBase} onAdd={onScanAdd} onOos={(m, base) => oosFor(m, m.pack[m.pack.length - 1].unit, base)} returnFocus={retFocus} />
            {/* customer F4 — desktop: dropdown Popover under the customer field; phone: the picker sheet */}
            {wide ? (
                <Popover open={custOpen} onOpenChange={setCustOpen} anchor={custBtnRef} placement="bottom-start" width={320} title={L('কাস্টমার বাছাই (F4)', 'Select customer (F4)')} returnFocus={retFocus}>
                    {({ close }) => <CustomerPickerBody value={customerId} onPick={chooseCustomer} onDone={close} max={8} />}
                </Popover>
            ) : (
                <CustomerPickerSheet open={custOpen} onClose={() => setCustOpen(false)} value={customerId} onPick={chooseCustomer} />
            )}
            {oosSheet}
            {slipId && (
                <Suspense fallback={null}>
                    <ReturnSlipModal returnId={slipId} onClose={() => (setSlipId(null), focusSearch())} />
                </Suspense>
            )}
            {retInv && (
                <Suspense fallback={null}>
                    <ReturnDrawer key={retInv} open invoiceId={retInv} onClose={() => (setRetInv(null), focusSearch())} onPrint={setSlipId} />
                </Suspense>
            )}
            <SubsPopover open={!!subsFor} orig={subsFor?.orig} subs={subsFor?.subs || []} anchor={subsFor?.anchor} onPick={(sb) => applySubstitute(sb, subsFor.orig)} onClose={() => setSubsFor(null)} />

            {/* customer ledger / history — Drawer */}
            <CustomerLedger open={ledgerOpen && customer?.id > 0} onClose={() => setLedgerOpen(false)} customer={customer} sales={sales} lp={lp} onRepeat={(x) => (repeatLast(x), setLedgerOpen(false))} returnFocus={retFocus} L={L} lang={lang} />

            <Modal
                returnFocus={retFocus}
                open={regPrompt}
                onClose={() => setRegPrompt(false)}
                title={L('ক্যাশ ড্রয়ার বন্ধ — বিক্রির আগে খুলুন', 'Register closed — open to sell')}
            >
                {/* one box: the total in the drawer, filled with what last night's close left (pos/OpeningCash.jsx) */}
                {regPrompt && <OpeningCash user={user} onDone={() => setRegPrompt(false)} />}
                <p className="mt-2 text-xs text-muted">
                    {L('খুলবেন', 'Opened by')}: {user}
                    {user !== L(accessOf(store).roleBn, accessOf(store).roleEn) && ` (${L(accessOf(store).roleBn, accessOf(store).roleEn)})`}
                </p>
            </Modal>

            {/* ⋯ menu: secondary things stay out of the way — Drawer (links, mode, settings) */}
            <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title={L('আরও', 'More')} returnFocus={retFocus}>
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                        {/* same permission keys as the side menu (menu.js) — a cashier without returns no longer lands on a plain
                            bill list (2026-11-27) */}
                        {[
                            { to: '/pharmacy/returns', icon: Undo2, t: L('ফেরত / বদল', 'Returns'), perm: 'pharmacy-returns' },
                            { to: '/pharmacy/quotations', icon: ClipboardList, t: L('কোটেশন / খসড়া', 'Quotations'), perm: 'pharmacy-quotations' },
                            { to: '/pharmacy/sales', icon: History, t: L('বিক্রির ইতিহাস', 'Sales history'), perm: 'pharmacy-invoices' },
                            { to: '/pharmacy/day-close', icon: Lock, t: L('দিনশেষের হিসাব', 'Register / day close'), perm: ['pharmacy-register-close', 'pharmacy-finance'] },
                        ].filter((x) => [].concat(x.perm).some((k) => canMenu(k))).map((x) => (
                            <Link key={x.to} to={x.to} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                                <x.icon className="h-4 w-4 text-slate-500" /> {x.t}
                            </Link>
                        ))}
                        <button onClick={() => (setMenuOpen(false), setHeldOpen(true))} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-left text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                            <Clock className="h-4 w-4 text-slate-500" /> {L('হোল্ড করা বিল', 'Held bills')} ({bnNum(sales_held.length, lang)})
                        </button>
                        <button onClick={() => (setMenuOpen(false), setUserOpen(true))} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-left text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                            <UserCog className="h-4 w-4 text-slate-500" /> {L('ইউজার ও অনুমতি', 'User & permissions')}
                        </button>
                    </div>
                    <div>
                        <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
                            <Hand className="h-4 w-4" /> {L('যোগ করার ধরন (আমার জন্য)', 'Add mode (for me)')}
                        </div>
                        <div data-tour="pos-mode" className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={L('যোগ করার ধরন', 'Add mode')}>
                            {[
                                { v: 'easy', icon: Hand, t: L('সহজ মোড', 'Easy mode'), d: L('প্রতিবার নিশ্চিত করার বক্স', 'Confirm box every time') },
                                { v: 'fast', icon: Zap, t: L('দ্রুত মোড', 'Fast mode'), d: L('চাপলেই কার্টে (দরকার হলে বক্স)', 'Tap adds (box only when needed)') },
                            ].map((x) => (
                                <button
                                    key={x.v}
                                    role="radio"
                                    aria-checked={posMode === x.v}
                                    onClick={() => {
                                        const me = staffOfSession(store);
                                        if (me) stk_updateStaff(me.id, { posMode: x.v });
                                        else notify(L('স্টাফ লিস্টে আপনার নাম নেই — মালিককে যোগ করতে বলুন', 'You are not in the staff list — ask the owner to add you'), 'error');
                                    }}
                                    className={cx('flex min-h-14 flex-col items-start justify-center rounded-xl px-3 py-2 text-left ring-1', posMode === x.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}
                                >
                                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                                        <x.icon className="h-4 w-4" /> {x.t}
                                    </span>
                                    <span className="text-[11px] text-muted">{x.d}</span>
                                </button>
                            ))}
                        </div>
                        <p className="mt-1.5 text-[11px] text-muted">{L('নিয়ন্ত্রিত ওষুধ, নামের মিল, স্টকের বেশি চাইলে বা ৭ দিনে মেয়াদ শেষ হলে দুই মোডেই বক্স খুলবে।','Controlled, look-alike name, more than stock or expiry within 7 days always open the box.')}</p>
                    </div>
                    <button
                        data-tour="pos-net-toggle"
                        onClick={() => sales_setOffline(!sales_offline)}
                        className={cx('flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium ring-1', sales_offline ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'ring-line hover:bg-slate-50')}
                    >
                        {sales_offline ? <Wifi className="h-4 w-4 shrink-0" /> : <WifiOff className="h-4 w-4 shrink-0" />}
                        <span className="min-w-0 flex-1">
                            {sales_offline ? L('নেট চালু করুন', 'Turn internet on') : L('নেট বন্ধ করুন (ডেমো)', 'Turn internet off (demo)')}
                            <span className="block text-[11px] font-normal text-muted">
                                {sales_offline
                                    ? L(`${bnNum(queued, lang)}টা কাজ মিলবে`, `${queued} items will sync`)
                                    : !online
                                      ? L('এই ডিভাইসে এখন সত্যিই নেট নেই', 'This device is offline right now')
                                      : L('অফলাইন বিক্রি দেখে নিন — নেট এলে সব মিলবে', 'Try offline selling — syncs when back')}
                            </span>
                        </span>
                    </button>
                    <div>
                        <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
                            <LayoutGrid className="h-4 w-4" /> {L('পাতা দেখতে কেমন (এই কাউন্টার)', 'Screen look (this counter)')}
                        </div>
                        {look.locked ? (
                            <p className="rounded-xl bg-slate-50 p-3 text-xs text-muted">{L('মালিক সবার জন্য একই চেহারা ঠিক করে দিয়েছেন — বদলাতে সেটিং → বিক্রির কাউন্টার।', 'The owner set one look for everyone — change it in Settings → POS.')}</p>
                        ) : (
                            <LookPicker layout={look.chosenLayout} theme={look.theme} onLayout={(v) => sales_setPosPrefs({ layout: v })} onTheme={(v) => sales_setPosPrefs({ theme: v })} L={L} />
                        )}
                        {!wide && <p className="mt-1.5 text-[11px] text-muted">{L('ফোনে সবসময় কার্ড দেখায় — টেবিল / লিস্ট ট্যাব বা কম্পিউটারে।', 'Phones always show cards — table / list on tablet or PC.')}</p>}
                    </div>
                    <div>
                        <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
                            <CheckCircle2 className="h-4 w-4" /> {L('‘টাকা নিন’ বাটন কী করবে (এই কাউন্টার)', 'What Pay does (this counter)')}
                        </div>
                        <div className="grid gap-1.5" role="radiogroup">
                            {PAY_ACTIONS.map((a) => (
                                <button key={a.v} type="button" role="radio" aria-checked={payAction === a.v} onClick={() => sales_setPosPrefs({ payAction: a.v })} className={cx('flex min-h-10 items-center justify-between gap-2 rounded-xl px-3 text-left text-sm ring-1', payAction === a.v ? 'bg-brand-50 font-medium ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}>
                                    <span>{L(a.bn, a.en)}</span>
                                    <span className="text-[11px] font-normal text-muted">{L(a.hBn, a.hEn)}</span>
                                </button>
                            ))}
                        </div>
                        {sales_posPrefs.payAction && (
                            <button type="button" onClick={() => sales_setPosPrefs({ payAction: undefined })} className="mt-1.5 min-h-9 text-xs font-medium text-brand-700">
                                {L('দোকানের ডিফল্টে ফেরান', 'Use the shop default')}
                            </button>
                        )}
                    </div>
                    <div>
                        <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
                            <Settings2 className="h-4 w-4" /> {L('বিক্রির পাতার সেটিং', 'POS settings')}
                        </div>
                        {/* picture: none / small left / big on top — this counter (the shop default is in Settings) */}
                        <div className={cx('mb-2 rounded-xl p-3 ring-1 ring-line', look.locked && 'opacity-60')} title={look.locked ? L('দোকানের সেটিং-এ সব কাউন্টারে একই চেহারা — মালিক বদলাবেন', 'Locked by the shop setting') : undefined}>
                            <div className="mb-1.5 flex items-center gap-2 text-sm">
                                <ImageIcon className="h-4 w-4 shrink-0 text-slate-500" /> {L('ওষুধের ছবি', 'Medicine pictures')}
                            </div>
                            <div className={look.locked ? 'pointer-events-none' : undefined}>
                                <Segmented value={look.img} onChange={(v) => sales_setPosPrefs({ imgMode: v, images: undefined })} options={IMG_MODES.map((x) => ({ value: x.value, label: L(x.bn, x.en) }))} />
                            </div>
                            <p className="mt-1.5 text-[11px] text-muted">{L('নেই = শুধু লেখা (ধীর PC) · ওপরে বড় = কার্ডের ওপরে বড় ছবি, এক পর্দায় কম ওষুধ', 'None = text only · Big = large picture on cards, fewer per screen')}</p>
                        </div>
                        <div className="divide-y divide-line rounded-xl ring-1 ring-line">
                            {[
                                { k: 'cats', icon: Tags, t: L('ক্যাটাগরি দেখান (বেশি চলে, এলার্জি, গ্যাস্ট্রিক …)', 'Show categories'), on: showCats, off: look.locked, set: (v) => (sales_setPosPrefs({ cats: v }), v || setCat('all')) },
                                { k: 'beep', icon: Volume2, t: L('স্ক্যানে বিপ শব্দ', 'Beep on scan'), on: sales_posPrefs.beep !== false, set: (v) => sales_setPosPrefs({ beep: v }) },
                                { k: 'vibrate', icon: Vibrate, t: L('স্ক্যানে ভাইব্রেট (ফোন)', 'Vibrate on scan (phone)'), on: sales_posPrefs.vibrate !== false, set: (v) => sales_setPosPrefs({ vibrate: v }) },
                            ].map((x) => (
                                <label key={x.k} className="flex min-h-12 items-center gap-3 px-3 text-sm">
                                    <x.icon className="h-4 w-4 shrink-0 text-slate-500" />
                                    <span className="min-w-0 flex-1">{x.t}</span>
                                    <input type="checkbox" className="h-5 w-5 disabled:opacity-50" checked={x.on} disabled={x.off} title={x.off ? L('দোকানের সেটিং-এ সব কাউন্টারে একই চেহারা — মালিক বদলাবেন', 'Locked by the shop setting') : undefined} onChange={(e) => x.set(e.target.checked)} />
                                </label>
                            ))}
                        </div>
                        <Link to="/pharmacy/settings?sec=pos" className="mt-2 flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-slate-50">
                            <Settings2 className="h-4 w-4" />
                            <span className="min-w-0 flex-1">
                                {L('দোকানের সব সেটিং — বিক্রির কাউন্টার', 'All shop settings — POS')}
                                <span className="block text-[11px] font-normal text-muted">{L('ছাড়ের সীমা, হোল্ড, প্রেসক্রিপশন, সবার জন্য চেহারা', 'Discount caps, hold, Rx, look for everyone')}</span>
                            </span>
                            <ChevronRight className="h-4 w-4" />
                        </Link>
                    </div>
                    <details className="rounded-xl bg-slate-50 p-3 text-sm">
                        <summary className="flex min-h-9 cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                            <WifiOff className="h-4 w-4" /> {L('নেট না থাকলে কী হয়?', 'What happens offline?')}
                        </summary>
                        <p className="mt-2 leading-relaxed text-slate-700">{HELP['/pharmacy/pos']?.more}</p>
                    </details>
                    <div className="rounded-xl bg-slate-50 p-3 text-xs text-muted">
                        <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-700">
                            <Keyboard className="h-4 w-4" /> {L('কীবোর্ড', 'Keyboard')}
                        </div>
                        F2 {L('খুঁজুন', 'search')} · F4 {L('কাস্টমার', 'customer')} · F6 {L('ছাড়', 'discount')} · F8 {L('হোল্ড', 'Hold')} · F9 {L('টাকা নিন', 'payment')} · F10 {L('টাকা নিন + প্রিন্ট', 'Pay + print')} · Esc · Enter {L('উপরেরটা যোগ', 'adds top')} · 3*napa · Alt+1/2/3 · +/−
                    </div>
                </div>
            </Drawer>

            <Drawer open={userOpen} onClose={() => setUserOpen(false)} title={L('লগইন করা ইউজার', 'Logged-in user')} returnFocus={retFocus}>
                <div className="space-y-4 text-sm">
                    <div className="rounded-2xl bg-slate-50 p-3">
                        <div className="font-semibold">
                            {user} · {L(accessOf(store).roleBn, accessOf(store).roleEn)}
                        </div>
                        <div className="mt-1 text-xs text-muted">
                            {L('ছাড়ের সীমা', 'Discount cap')} {cap === Infinity ? '∞' : `${bnDigits(cap)}%`} · {L('অনুমতি (স্টাফ → অনুমতি থেকে)', 'Permissions (from Staff)')}:
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {Object.entries(PERM_BN).map(([k, bn]) => (
                                <Badge key={k} tone={can(k) ? 'green' : 'slate'}>
                                    {can(k) ? '✓' : '✕'} {L(bn, k)}
                                </Badge>
                            ))}
                        </div>
                    </div>
                    {/* one phone at the counter, several people (owner 2026-11-25 "sob check"): tap your name + your 4-digit
                        counter PIN (the same PIN as হাজিরা) → bills, discounts and the drawer are in YOUR name */}
                    <CounterSwitch
                        onSwitched={() => {
                            setApproved(null);
                            setUserOpen(false);
                        }}
                    />
                </div>
            </Drawer>

            {/* Hold (F8) — FormPopover above the Hold button: one optional note */}
            <FormPopover
                open={holdNote !== null && count > 0}
                onOpenChange={(o) => !o && setHoldNote(null)}
                anchor={holdBtnRef}
                placement="top-start"
                title={L('বিল হোল্ড করুন', 'Hold bill')}
                saveText={L('হোল্ড করে নতুন বিক্রি ⏎', 'Hold & start new ⏎')}
                onSave={() => doHold(holdNote)}
                returnFocus={retFocus}
            >
                <div className="space-y-2.5 text-sm">
                    <p className="text-xs text-muted">
                        {bnNum(count, lang)} {L('আইটেম', 'items')} · {taka(priced.payable)} — {L('কাস্টমার ও ছাড়সহ সেভ থাকবে, টোকেন পাবেন। স্টক এখনই কাটবে না।', 'Saved with customer & discount; you get a token. Stock is not deducted yet.')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {['টাকা আনতে গেছে', 'আরও ওষুধ খুঁজছে', 'প্রেসক্রিপশন আনবে'].map((n) => (
                            <button key={n} type="button" onClick={() => setHoldNote(n)} className={cx('min-h-11 rounded-full px-3 text-[13px] ring-1', holdNote === n ? ON : 'ring-line')}>
                                {L(n, { 'টাকা আনতে গেছে': 'Gone to get money', 'আরও ওষুধ খুঁজছে': 'Looking for more medicine', 'প্রেসক্রিপশন আনবে': 'Will bring prescription' }[n] || n)}
                            </button>
                        ))}
                    </div>
                    <Input autoFocus value={holdNote || ''} onChange={(e) => setHoldNote(e.target.value)} placeholder={L('নোট (না দিলেও চলবে)', 'Note (optional)')} aria-label={L('নোট (না দিলেও চলবে)', 'Note (optional)')} />
                </div>
            </FormPopover>

            {/* held bills — Popover from the header "হোল্ড" button (also from ⋯) */}
            <Popover open={heldOpen} onOpenChange={setHeldOpen} anchor={heldBtnRef} placement="bottom-start" width={320} title={`${L('হোল্ড করা বিল', 'Held bills')} (${bnNum(sales_held.length, lang)})`} returnFocus={retFocus} sheetMaxH="70vh">
                {sales_held.length === 0 && <Empty compact icon={Clock} title={L('কোনো হোল্ড করা বিল নেই', 'No held bills')} text={L('কাস্টমার টাকা আনতে গেলে "হোল্ড" চাপুন — বিল এখানে থাকবে।', 'Press Hold to park a bill here.')} />}
                <div className="space-y-2">
                    {sales_held.map((h) => (
                        <div key={h.id} className="rounded-xl border border-line p-2">
                            <div className="flex items-center gap-2">
                                <span className="grid h-10 min-w-12 shrink-0 place-items-center rounded-lg bg-brand-50 px-1.5 text-base font-bold tabular-nums text-brand-800">#{bnDigits(h.token || h.id.slice(-3))}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{(h.customerId ? customers.find((c) => c.id === h.customerId)?.name : null) || h.customerName || L('সাধারণ কাস্টমার', 'Walk-in')}</div>
                                    <div className="truncate text-[11px] text-muted">
                                        {timeOf(h.at)} · {bnNum(h.lines.length, lang)} {L('আইটেম', 'items')} · {h.cashier}
                                        {h.note && ` · ${h.note}`}
                                    </div>
                                </div>
                                <b className="shrink-0 tabular-nums">{taka(h.total)}</b>
                            </div>
                            <div className="mt-1.5 flex gap-1.5">
                                <Button size="sm" className="h-11 flex-1" onClick={() => resume(h.id)}>
                                    <Play className="h-4 w-4" /> {L('আবার খুলুন', 'Resume')}
                                </Button>
                                <Button size="sm" variant="ghost" className="h-11 w-11 px-0 text-rose-600" onClick={() => removeHeld(h)} aria-label={L('মুছুন', 'Delete')}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            </Popover>
        </div>
    );
}

/** After sale: big change, queued receipt note, refill prompt, receipt (print / SMS / new). Enter = new sale. */
/** Customer ledger / history beside the sale (DetailDrawer). */
function CustomerLedger({ open, onClose, customer, sales, lp, onRepeat, returnFocus, L, lang }) {
    const navigate = useNavigate();
    const mine = useMemo(() => (customer?.id ? sales.filter((s) => s.customerId === customer.id).slice(-12).reverse() : []), [sales, customer?.id]);
    if (!customer?.id) return null;
    const over = customer.limit && customer.due > customer.limit;
    return (
        <DetailDrawer
            open={open}
            onClose={onClose}
            title={customer.name}
            subtitle={bnDigits(customer.phone)}
            returnFocus={returnFocus}
            badges={[
                { tone: customer.due > 0 ? (over ? 'red' : 'amber') : 'green', label: `${L('বাকি', 'Due')} ${taka(customer.due || 0)}` },
                { tone: 'slate', label: `${L('সীমা', 'Limit')} ${taka(customer.limit || 0)}` },
            ]}
            sections={[
                {
                    key: 'sales',
                    title: L('সাম্প্রতিক কেনা', 'Recent purchases'),
                    content: mine.length ? (
                        <div className="divide-y divide-line rounded-xl ring-1 ring-line">
                            {mine.map((s) => {
                                const due = Math.max(0, (s.total || 0) - (s.paid || 0));
                                return (
                                    <div key={s.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-medium">{s.id}</div>
                                            <div className="text-[11px] text-muted">
                                                {shortDate(s.at)}
                                                {(s.lines || []).length > 0 && ` · ${bnNum(s.lines.length, lang)} ${L('আইটেম', 'items')}`} · {s.split?.length ? s.split.map((p) => `${L(METHOD_BN[p.method] || p.method, p.method)} ${taka(p.amount)}`).join(' + ') : s.method ? L(METHOD_BN[s.method] || s.method, s.method) : '—'}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="font-semibold tabular-nums">{taka(s.total || 0)}</div>
                                            {due > 0.009 && <div className="text-[11px] text-amber-700">{L('বাকি', 'due')} {taka(due)}</div>}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <Empty compact icon={History} title={L('আগের কেনা নেই', 'No earlier sales')} text={L('এই কাস্টমারের আগের কোনো বিক্রি পাওয়া যায়নি (ডেমো)।', 'No earlier sales for this customer (demo).')} />
                    ),
                },
            ]}
            actions={[
                { key: 'all', label: L('পুরো খাতা', 'Full ledger'), onClick: () => navigate('/pharmacy/customers'), variant: 'outline' },
                lp && { key: 'repeat', label: L('আগের মতো দিন', 'Same as last'), icon: RotateCcw, onClick: () => onRepeat(lp) },
            ].filter(Boolean)}
        />
    );
}

function ReceiptSheet({ receipt, onClose, L, returnFocus }) {
    useEffect(() => {
        if (!receipt) return;
        const onKey = (e) => {
            if (e.key === 'Enter' && !['INPUT', 'TEXTAREA', 'BUTTON', 'SELECT'].includes(e.target.tagName)) {
                e.preventDefault();
                onClose();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [receipt, onClose]);
    return (
        // focus the dialog itself (not the SMS field) so Enter = new sale keeps working
        // Print + New sale sit in the fixed footer: the dose slip, refill question and receipt preview scroll above them
        // (field test 2026-11-26: on a phone the buttons were two screens down)
        <Modal
            open={!!receipt}
            onClose={onClose}
            title={`${L('বিক্রি হয়ে গেছে', 'Sale complete')} — ${receipt?.id || ''}`}
            returnFocus={returnFocus}
            data-receipt-modal
            initialFocus={() => document.querySelector('[data-receipt-modal]')}
            footer={
                receipt && (
                    <div className="grid w-full grid-cols-2 gap-2">
                        <Button size="lg" variant="outline" onClick={() => window.print()}>
                            <Printer className="h-5 w-5" /> {L('প্রিন্ট', 'Print')}
                        </Button>
                        <Button size="lg" onClick={onClose}>
                            <Plus className="h-5 w-5" /> {L('নতুন বিক্রি', 'New sale')}
                        </Button>
                    </div>
                )
            }
        >
            {receipt && (
                <div className="space-y-4">
                    {/* the "done" moment — a short pop + drawn tick, then straight to the change / receipt */}
                    <div className="flex items-center justify-center gap-2 text-emerald-700">
                        <span className="anim-success grid h-10 w-10 place-items-center rounded-full bg-emerald-100">
                            <CheckCircle2 className="h-6 w-6" />
                        </span>
                        <span className="text-base font-semibold">{L('বিক্রি হয়ে গেছে · স্টক কমেছে', 'Sale done · stock updated')}</span>
                    </div>
                    {(receipt.change > 0 || receipt.due > 0.009) && (
                        <div className={cx('flex items-center justify-between rounded-2xl p-4', receipt.change > 0 ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200')}>
                            <span className="text-base font-semibold">{receipt.change > 0 ? L('ফেরত দিন', 'Give change') : L('বাকি খাতায় গেছে', 'Added to due')}</span>
                            <span className="text-4xl font-bold tabular-nums">{taka(receipt.change > 0 ? receipt.change : receipt.due)}</span>
                        </div>
                    )}
                    <p className="text-center text-xs text-muted">{L('রসিদ, পয়েন্ট ও রিপোর্ট পেছনে তৈরি হচ্ছে — পরের কাস্টমার নিন।', 'Receipt, loyalty and reports are queued — serve the next customer.')}</p>
                    <DoseSlip sale={{ id: receipt.id, customer: receipt.customer, phone: receipt.phone, rxId: receipt.rxId, lines: receipt.saleLines }} />
                    <RefillPrompt sale={{ id: receipt.id, customerId: receipt.customerId, customer: receipt.customer, phone: receipt.phone, rxId: receipt.rxId, lines: receipt.saleLines }} />
                    <Receipt data={receipt} onNew={onClose} actionsInFooter />
                </div>
            )}
        </Modal>
    );
}


/** "এই ফোনে কে বিক্রি করছেন?" — shared counter device: name → 4-digit counter PIN → that person's session. */
function CounterSwitch({ onSwitched }) {
    const st = useStore();
    const { L, session, stk_staff = [], sessionLogin, notify } = st;
    const [who, setWho] = useState(null);
    const [pin, setPin] = useState('');
    const here = session?.outletId && session.outletId !== 'all' ? session.outletId : 'main';
    const people = stk_staff.filter((u) => u.status === 'active' && (u.outlets || ['main']).includes(here) && String(u.phone || '') !== String(session?.phone || '') && u.name !== session?.userName);
    if (!people.length) return null;
    const go = (p) => {
        const expected = String(who.phone || '').replace(/D/g, '').slice(-4); // real build: the staff's own counter PIN
        if (p !== expected) {
            notify(L('PIN ভুল — আবার দিন', 'Wrong PIN'), 'error');
            setPin('');
            return;
        }
        const u = findStaffUser(st, who.phone);
        if (!u || u.blocked) return notify(L('এই স্টাফ এখন বন্ধ আছেন', 'This staff member is blocked'), 'error');
        sessionLogin(u);
        // the same PIN is the attendance PIN — the first PIN at the counter today is the clock-in (staff forget the
        // separate হাজিরা tap; audit 2026-11-25: Rahim sold and closed the day but showed "আসেননি")
        const clocked = !/owner/i.test(who.role || '') && !attendanceRow(st, who.id, ymd())?.in; // the owner is not on the attendance sheet
        if (clocked) st.wf_clockIn?.(who.id, 'pin');
        notify(L(`এখন বিক্রি করছেন: ${who.name}${clocked ? ' · আজকের হাজিরাও হলো' : ''}`, `Now selling: ${who.name}`));
        onSwitched?.();
    };
    return (
        <div>
            <div className="mb-1.5 text-[13px] font-medium">{who ? L(`${who.name} — নিজের ৪ সংখ্যার PIN`, `${who.name} — your 4-digit PIN`) : L('এই ফোনে কে বিক্রি করছেন?', 'Who is selling on this phone?')}</div>
            {!who ? (
                <div className="grid grid-cols-2 gap-1.5">
                    {people.map((u) => (
                        <button key={u.id} type="button" onClick={() => (setWho(u), setPin(''))} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-left ring-1 ring-line hover:bg-slate-50">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold">{u.name[0]}</span>
                            <span className="min-w-0 truncate">{u.name}</span>
                        </button>
                    ))}
                </div>
            ) : (
                <div className="space-y-2">
                    <input
                        autoFocus
                        inputMode="numeric"
                        type="password"
                        maxLength={4}
                        value={pin}
                        onChange={(e) => {
                            const v = e.target.value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/D/g, '').slice(0, 4);
                            setPin(v);
                            if (v.length === 4) go(v);
                        }}
                        aria-label={L('৪ সংখ্যার PIN', '4-digit PIN')}
                        className="h-14 w-full rounded-xl border border-line text-center text-2xl tracking-[0.6em] outline-none focus:border-brand-500"
                    />
                    <p className="text-xs text-muted">{L('হাজিরার PIN-ই এখানে (ডেমো: মোবাইলের শেষ ৪ সংখ্যা)। ৪টা দিলেই নিজে বদলাবে।', 'Same PIN as attendance (demo: last 4 digits of the mobile).')}</p>
                    <button type="button" onClick={() => setWho(null)} className="min-h-10 text-sm text-brand-700">
                        {L('অন্য নাম', 'Someone else')}
                    </button>
                </div>
            )}
        </div>
    );
}
