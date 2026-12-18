// Rx Inbox — open a prescription ONLY by Rx Code, QR or patient phone + patient consent (Allow once).
// Never by name. Opened Rx → stock check → POS / Request missing / Stock Network.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    QrCode, Search, Phone, Hash, ShieldCheck, Lock, Send, Smartphone, CheckCircle2, XCircle, ShoppingCart, ClipboardPlus, Network,
    FileText, Stethoscope, BadgeCheck, Camera, AlertTriangle, Inbox, ScanLine,
} from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, Input, LinkButton, PageHeader, Segmented, SectionTitle, StatusBadge, Modal, DetailDrawer } from '../../ui/kit';
import { unitBase, fmtQty, fmtDate, fmtTime, digits as numText, isToday, cx } from '../../lib/format';
import RxOriginal from '../../ui/RxOriginal';
import { RxScanSheet } from './pos/RxScanReview';
import { canRun, useAllowance } from '../../ui/FreeAllowance';
import { rxRemaining } from '../../lib/rxDispense';
import { phDoseLine } from './pos/RxPickBlock';

const digits = (s) => (s || '').replace(/\D/g, '');
const hasAccess = (rx) => (rx.access || []).some((a) => a.grantee === 'shifa');
// the counter's own words: what is left to do for this Rx (a draft never reaches a pharmacy)
const RX_STATUS = { issued: { bn: 'ওষুধ দেওয়া বাকি', en: 'To give', tone: 'blue' }, partial: { bn: 'কিছু দেওয়া বাকি', en: 'Part given', tone: 'amber' }, dispensed: { bn: 'ওষুধ দেওয়া হয়েছে', en: 'Dispensed', tone: 'green' } };
const statusKey = (rx) => (rx.status === 'issued' && rx.partial ? 'partial' : rx.status);
const ISSUED = ['issued', 'dispensed'];
/** This shop gave medicines on it (a dispensed Rx from another shop is not ours to list). */
const givenHere = (rx) => (rx.dispenseLog || []).some((d) => d.pharmacyId === 'shifa');

export default function RxInbox() {
    const store = useStore();
    const { prescriptions, patients, doctors, pc_doctorLinks, L } = store;
    const [query, setQuery] = useState('');
    const [result, setResult] = useState(null); // { type:'rx', rxId } | { type:'phone', patientIds } | { type:'none', msg }
    const [scanOpen, setScanOpen] = useState(false);
    const [openRx, setOpenRx] = useState(null);
    const [tab, setTab] = useState('inbox');

    const connected = new Set((pc_doctorLinks || []).filter((l) => l.status === 'connected').map((l) => l.doctorId));
    const inbox = prescriptions.filter((r) => r.status === 'issued' && (hasAccess(r) || connected.has(r.doctorId)));
    const dispensed = prescriptions.filter((r) => r.status === 'dispensed' && givenHere(r));

    const find = () => {
        const v = query.trim();
        if (!v) return;
        // which one is it? mostly digits (01…, +880…, with - or spaces) = a mobile number; else an Rx code
        const isPhone = /^[+\d\s-]+$/.test(v) && digits(v).length >= 8;
        if (!isPhone) {
            const code = v.toUpperCase().replace(/^RX-26-/, '');
            // a name is never searched (privacy) — also a 6-letter name like "Nasrin" that looks like a code
            const nameWord = (w) => patients.some((p) => String(p.name || '').toLowerCase().split(/\s+/).includes(w.toLowerCase()));
            if (/[ঀ-৿]/.test(v) || (!/\d/.test(v) && (/\s/.test(v) || nameWord(v)))) {
                return setResult({ type: 'none', msg: 'নাম দিয়ে প্রেসক্রিপশন খোঁজা যায় না — Rx কোড, QR বা রোগীর মোবাইল নম্বর দিন।' });
            }
            if (!/^[A-Z0-9]{6}$/.test(code)) {
                return setResult({ type: 'none', msg: 'Rx কোড ৬ অক্ষরের (যেমন 8K4P72), মোবাইল নম্বর ১১ ডিজিটের — আবার দেখে লিখুন।' });
            }
            const rx = prescriptions.find((r) => r.code === code && ISSUED.includes(r.status));
            if (!rx) return setResult({ type: 'none', msg: `${code} — এই কোডে কোনো প্রেসক্রিপশন পাওয়া যায়নি। কোডটা আবার মিলিয়ে দেখুন।` });
            // the patient gave this code → opens at once (same as the POS); logged on the patient's "কে দেখেছে"
            if (!hasAccess(rx)) store.grantRxAccess(rx.id, 'shifa', 'code');
            return setResult({ type: 'rx', rxId: rx.id });
        }
        const d = digits(v).replace(/^880/, '0');
        if (d.length < 11) {
            return setResult({ type: 'none', msg: /\D{3,}/.test(v) ? 'নাম দিয়ে খোঁজা নিষেধ (রোগীর গোপনীয়তা)। পুরো ১১ ডিজিটের মোবাইল নম্বর দিন।' : 'পুরো ১১ ডিজিটের মোবাইল নম্বর দিন।' });
        }
        const ids = patients.filter((p) => digits(p.phone) === d).map((p) => p.id);
        setResult(ids.length ? { type: 'phone', patientIds: ids } : { type: 'none', msg: 'এই নম্বরে কোনো রোগী নিবন্ধিত নেই।' });
    };

    // কাগজের প্রেসক্রিপশন — the same AI scan popup as the POS; confirmed lines go to the sale with the paper Rx details
    const navigate = useNavigate();
    const rxAllow = useAllowance('ph:shifa', 'ai:rx_scan');
    const [paperOpen, setPaperOpen] = useState(false);
    const [params, setParams] = useSearchParams();
    const openPaper = () => (canRun(rxAllow) ? setPaperOpen(true) : store.notify(store.L(`${rxAllow.titleBn} ${rxAllow.nBn}টা ফ্রি প্রেসক্রিপশন স্ক্যান শেষ — ${rxAllow.resetBn} আবার পাবেন। AI স্ক্যান অ্যাড-অন নিলে সীমা নেই।`, 'Free Rx scans used up for now. No limit with the AI scan add-on.'), 'info'));
    useEffect(() => {
        // old links (/pharmacy/rx-scan, notices) land here with ?scan=1 → the popup opens
        if (params.get('scan') === '1') {
            setParams({}, { replace: true });
            openPaper();
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    const paperToSale = ({ lines, rxRef, scan }) => {
        const id = store.pcSaveScan(scan);
        setPaperOpen(false);
        store.sendToPos(lines, { scanId: id, rxRef, customerName: rxRef?.patientName && rxRef.patientName !== 'Walk-in' ? rxRef.patientName : undefined });
        navigate('/pharmacy/pos');
    };

    // a scanned medicine we don't have → straight into চাহিদা (the POS asks more; here one tap is enough)
    const paperOos = (med, base) => {
        const unit = med.pack?.[med.pack.length - 1]?.unit || 'Tablet';
        store.addRequest({ medicineId: med.id, name: med.brand, qty: base, unit, reason: 'out_of_stock', customer: 'Walk-in', phone: '', urgent: false });
        store.notify(`${med.brand} চাহিদায় লেখা হলো`, 'success');
    };

    const onScanned = (code) => {
        setScanOpen(false);
        setQuery(''); // the QR is read, not typed — nothing to show in the box
        const rx = prescriptions.find((r) => r.code === code && ISSUED.includes(r.status));
        if (rx && !hasAccess(rx)) store.grantRxAccess(rx.id, 'shifa', 'qr');
        setResult(rx ? { type: 'rx', rxId: rx.id } : { type: 'none', msg: 'QR পড়া যায়নি' });
    };

    return (
        <div>
            <PageHeader
                title="প্রেসক্রিপশন"
                en="Rx Inbox"
                subtitle={L('কোড / QR / মোবাইল দিয়ে খুলুন, কাগজ হলে ছবি তুলুন — রোগীর অনুমতি ছাড়া নয়', 'Open by Rx Code / QR / phone, or photograph paper — only with patient consent')}
                actions={
                    // paper Rx: a popup over this page (no separate page); "উপলব্ধগুলো কার্টে দিন" goes straight to the sale
                    <Button variant="outline" onClick={openPaper}>
                        <Camera className="h-4 w-4" /> কাগজের প্রেসক্রিপশন স্ক্যান
                    </Button>
                }
            />

            <Card className="mb-4 p-4">
                {/* ONE box like the POS search (owner 2026-11-23): type the Rx code or the patient's mobile — it knows which
                    by itself; QR is the icon beside it. No "কোড / QR / মোবাইল" tabs to pick first. */}
                <div className="flex gap-2">
                    {/* same box as the POS prescription drawer: QR icon on the left (camera), type a code or mobile */}
                    <div className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-xl bg-white pl-1 pr-3 ring-1 ring-line focus-within:ring-brand-500">
                        <button type="button" onClick={() => setScanOpen(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="ক্যামেরায় QR স্ক্যান" title="ক্যামেরায় QR স্ক্যান">
                            <QrCode className="h-5 w-5" />
                        </button>
                        <input
                            className="no-ring h-full w-full min-w-0 bg-transparent uppercase outline-none placeholder:normal-case"
                            aria-label="প্রেসক্রিপশন কোড বা রোগীর মোবাইল"
                            placeholder="Rx কোড বা রোগীর মোবাইল — যেমন 8K4P72"
                            value={query}
                            onChange={(e) => {
                                setQuery(e.target.value);
                                setResult(null);
                            }}
                            onKeyDown={(e) => e.key === 'Enter' && find()}
                            enterKeyHint="search"
                        />
                        {query && (
                            <button type="button" onClick={() => (setQuery(''), setResult(null))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label="মুছুন">
                                <XCircle className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                    <Button onClick={find} className="shrink-0">
                        <Search className="h-4 w-4" /> <span className="hidden sm:inline">খুঁজুন</span>
                    </Button>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                    <ShieldCheck className="h-3.5 w-3.5" /> কোড / QR রোগী দিলে সাথে সাথে খোলে; মোবাইল নম্বরে রোগীর অনুমতি লাগে। নাম দিয়ে খোঁজা যায় না।
                </div>
                {!query && !result && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-muted">ডেমো:</span>
                        {['8K4P72', '3QW9D1'].map((c) => (
                            <button key={c} className="inline-flex min-h-11 items-center rounded-full bg-slate-100 px-3.5 font-mono hover:bg-slate-200" onClick={() => setQuery(c)}>
                                {c}
                            </button>
                        ))}
                        <button className="inline-flex min-h-11 items-center rounded-full bg-slate-100 px-3.5 hover:bg-slate-200" onClick={() => setQuery('01644-112299')}>
                            01644-112299
                        </button>
                    </div>
                )}
            </Card>

            {result?.type === 'none' && (
                <Card className="mb-4 flex items-start gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /> {result.msg}
                </Card>
            )}

            {result?.type === 'rx' && (
                <div className="mb-6">
                    <RxGate key={result.rxId} rxId={result.rxId} onClose={() => setResult(null)} />
                </div>
            )}

            {result?.type === 'phone' && (
                <Card className="mb-6 p-4">
                    <SectionTitle>এই নম্বরের প্রেসক্রিপশন</SectionTitle>
                    <p className="mb-3 text-xs text-muted">বিস্তারিত দেখতে প্রতিটির জন্য রোগীর অনুমতি লাগবে।</p>
                    <div className="space-y-2">
                        {prescriptions
                            .filter((r) => result.patientIds.includes(r.patientId) && ISSUED.includes(r.status))
                            .map((r) => (
                                <RxRow key={r.id} rx={r} patients={patients} doctors={doctors} onOpen={() => setResult({ type: 'rx', rxId: r.id })} />
                            ))}
                        {!prescriptions.some((r) => result.patientIds.includes(r.patientId) && ISSUED.includes(r.status)) && <div className="text-sm text-muted">কোনো প্রেসক্রিপশন নেই</div>}
                    </div>
                </Card>
            )}

            <ChipTabs
                aria-label="প্রেসক্রিপশনের লিস্ট"
                items={[
                    { value: 'inbox', label: 'দোকানে আসা', count: numText(inbox.length) },
                    { value: 'dispensed', label: 'ওষুধ দেওয়া হয়েছে', count: numText(dispensed.length) },
                    { value: 'scans', label: 'কাগজের স্ক্যান', count: numText((store.pc_scans || []).length) },
                ]}
                value={tab}
                onChange={setTab}
            />
            {tab === 'scans' && <PaperScans scans={store.pc_scans || []} medicineById={store.medicineById} onNew={openPaper} />}
            {tab !== 'scans' && (tab === 'inbox' ? inbox : dispensed).length === 0 && (
                <EmptyState
                    icon={Inbox}
                    title={tab === 'inbox' ? 'নতুন কোনো প্রেসক্রিপশন নেই' : 'এখনো কোনো প্রেসক্রিপশনের ওষুধ দেওয়া হয়নি'}
                    text="যুক্ত ডাক্তারের প্রেসক্রিপশন আর রোগী যেগুলো খোলার অনুমতি দিয়েছেন, সেগুলো এখানে আসে।"
                />
            )}
            {tab !== 'scans' && (
                <div className="grid gap-2 md:grid-cols-2">
                    {(tab === 'inbox' ? inbox : dispensed).map((r) => (
                        <RxRow key={r.id} rx={r} patients={patients} doctors={doctors} onOpen={() => setOpenRx(r.id)} />
                    ))}
                </div>
            )}
            <RxScanSheet open={paperOpen} onClose={() => setPaperOpen(false)} inCartBase={() => 0} onAdd={paperToSale} onOos={paperOos} />

            {/* DetailDrawer (wide): Rx detail beside the inbox. */}
            <DetailDrawer open={!!openRx} onClose={() => setOpenRx(null)} title="প্রেসক্রিপশন" subtitle={openRx || ''} wide>
                {openRx && <RxGate key={openRx} rxId={openRx} />}
            </DetailDrawer>

            <QrSheet open={scanOpen} onClose={() => setScanOpen(false)} onScanned={onScanned} />
        </div>
    );
}

function RxRow({ rx, patients, doctors, onOpen }) {
    const p = patients.find((x) => x.id === rx.patientId);
    const d = doctors.find((x) => x.id === rx.doctorId);
    const open = hasAccess(rx);
    const when = rx.dispensedAt || rx.issuedAt;
    return (
        <button className="w-full text-left" onClick={onOpen}>
            <Card className="flex items-center gap-3 p-3.5 transition hover:border-brand-500">
                <div className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', open ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500')}>
                    {open ? <FileText className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold">{rx.code}</span>
                        <StatusBadge status={statusKey(rx)} map={RX_STATUS} />
                    </div>
                    <div className="truncate text-sm">{open ? p?.name : `${p?.name?.[0] ?? '?'}*** · ${p?.phone?.slice(-3) ? '••• ' + numText(p.phone.slice(-3)) : ''}`}</div>
                    <div className="truncate text-xs text-muted">
                        {d?.name} · {when ? (isToday(when) ? fmtTime(when) : fmtDate(when)) : 'এখনো ইস্যু হয়নি'}
                    </div>
                </div>
                {!open && <Badge tone="amber">অনুমতি লাগবে</Badge>}
            </Card>
        </button>
    );
}

/** Shows consent flow until the patient allows, then the full prescription. */
function RxGate({ rxId, onClose }) {
    const { prescriptions, patients, grantRxAccess, notify } = useStore();
    const rx = prescriptions.find((r) => r.id === rxId);
    const [step, setStep] = useState('ask'); // ask | otp | app
    const [otp, setOtp] = useState('');
    if (!rx) return null;
    if (hasAccess(rx)) return <RxView rx={rx} />;
    const p = patients.find((x) => x.id === rx.patientId);
    const masked = p?.phone ? numText(`${p.phone.slice(0, 3)}••••${p.phone.slice(-3)}`) : '—';

    return (
        <Card className="p-4">
            <div className="flex items-start gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-700">
                    <Lock className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">রোগীর অনুমতি দরকার</div>
                    <div className="text-sm text-muted">
                        প্রেসক্রিপশন <span className="font-mono">{rx.code}</span> পাওয়া গেছে। খুলতে রোগীকে ({masked}) একবারের জন্য অনুমতি দিতে হবে।
                    </div>
                </div>
            </div>

            {step === 'ask' && (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <Button
                        onClick={() => {
                            setStep('otp');
                            notify(`${masked} নম্বরে OTP পাঠানো হয়েছে (ডেমো OTP: 4821)`);
                        }}
                    >
                        <Send className="h-4 w-4" /> OTP পাঠান
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => {
                            setStep('app');
                            notify('রোগীর অ্যাপে অনুমতির অনুরোধ গেছে');
                        }}
                    >
                        <Smartphone className="h-4 w-4" /> অ্যাপে অনুমতি চান
                    </Button>
                </div>
            )}

            {step === 'otp' && (
                <div className="mt-4 space-y-2">
                    <div className="text-[13px] font-medium">রোগীর কাছ থেকে OTP নিন</div>
                    <div className="flex gap-2">
                        <Input inputMode="numeric" maxLength={4} placeholder="৪ সংখ্যা" aria-label="OTP" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} className="text-center text-lg tracking-[0.5em]" />
                        <Button
                            disabled={otp.length !== 4}
                            onClick={() => (otp === '4821' ? grantRxAccess(rx.id, 'shifa') : notify('OTP মেলেনি', 'error'))}
                        >
                            যাচাই
                        </Button>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                        <span className="text-muted">ডেমো OTP: 4821</span>
                        <LinkButton onClick={() => notify('OTP আবার পাঠানো হয়েছে')}>আবার পাঠান</LinkButton>
                    </div>
                </div>
            )}

            {step === 'app' && (
                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                    <div className="flex items-center gap-2 text-sm">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" /> রোগীর উত্তরের অপেক্ষায়…
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <Button variant="primary" onClick={() => grantRxAccess(rx.id, 'shifa', 'app')}>
                            <CheckCircle2 className="h-4 w-4" /> রোগী অনুমতি দিয়েছেন (ডেমো)
                        </Button>
                        <Button variant="ghost" onClick={() => { setStep('ask'); notify('রোগী অনুমতি দেননি — প্রেসক্রিপশন খোলা যাবে না', 'error'); }}>
                            রোগী অনুমতি দেননি
                        </Button>
                    </div>
                </div>
            )}
            {onClose && (
                <Button variant="ghost" className="mt-3" onClick={onClose}>
                    বন্ধ করুন
                </Button>
            )}
        </Card>
    );
}

export function RxView({ rx }) {
    const st = useStore();
    const { patients, doctors, medicineById, stockOf, rxToPos, sendToPos, addRequest, notify } = st;
    const navigate = useNavigate();
    const [requested, setRequested] = useState(false);
    const [paper, setPaper] = useState(false);
    const p = patients.find((x) => x.id === rx.patientId);
    const d = doctors.find((x) => x.id === rx.doctorId);

    // What is LEFT to give (another shop / an earlier visit may have given part — rxDispense), in the patient's words
    // (doseLineBn). A line the doctor stopped is shown but never sold. A medicine this shop doesn't keep still shows
    // by its written name (no crash) and counts as "নেই".
    const rows = useMemo(() => {
        const known = [...(st.medicines || []), ...(st.adm_globalMedicines || []), ...(st.adm_customMeds || [])];
        return rxRemaining(rx, known).map((i) => {
            const med = medicineById(i.medicineId) || i.med || { brand: i.name || 'ওষুধ', generic: '', pack: [{ unit: i.unit, base: 1 }], rack: '' };
            const base = unitBase(med, i.leftUnit) || 1;
            const stopped = !!i.stoppedAt;
            const need = stopped ? 0 : i.leftBase;
            const have = medicineById(i.medicineId) ? stockOf(i.medicineId) : 0;
            return { ...i, med, base, need, have, stopped, given: i.doneBase > 0, ok: need === 0 || have >= need };
        });
    }, [rx, medicineById, stockOf, st.medicines, st.adm_globalMedicines, st.adm_customMeds]);
    const missing = rows.filter((r) => !r.ok);
    const draft = rx.status === 'draft';
    const done = rx.status === 'dispensed';

    const toPos = () => {
        if (!missing.length) rxToPos(rx.id);
        else {
            const lines = rows
                .filter((r) => !r.stopped && r.need > 0 && r.have >= r.base)
                .map((r) => ({ medicineId: r.medicineId, unit: r.leftUnit, qty: Math.min(r.leftQty, Math.floor(r.have / r.base)) }));
            if (!lines.length) return notify('কোনো আইটেম স্টকে নেই', 'error');
            sendToPos(lines, { rxId: rx.id, customerName: p?.name, note: `প্রেসক্রিপশন ${rx.code} — কিছু ওষুধ নেই (${numText(missing.length)}টি)` });
        }
        navigate('/pharmacy/pos');
    };

    const requestMissing = () => {
        missing.forEach((r) =>
            addRequest({
                medicineId: r.medicineId,
                name: r.med.brand,
                qty: Math.ceil((r.need - r.have) / r.base),
                unit: r.leftUnit,
                reason: r.have > 0 ? 'low_stock' : 'out_of_stock',
                customer: p?.name || 'Walk-in',
                phone: p?.phone || '',
                urgent: false,
                rxId: rx.id,
            }),
        );
        setRequested(true);
    };

    return (
        <div className="space-y-3">
            <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg font-semibold">{rx.code}</span>
                    <StatusBadge status={statusKey(rx)} map={RX_STATUS} />
                    <Badge tone="green">
                        <ShieldCheck className="h-3 w-3" /> একবার খোলার অনুমতি
                    </Badge>
                    {rx.refill && <Badge tone="violet">আবার নেওয়া যাবে</Badge>}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-3">
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                            <Stethoscope className="h-3.5 w-3.5" /> ডাক্তার
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 font-medium">
                            {d?.name} {d?.verified && <BadgeCheck className="h-4 w-4 text-sky-600" />}
                        </div>
                        <div className="text-xs text-muted">{d?.degrees}</div>
                        {/* a rural provider's paper is a পরামর্শপত্র — prescription-only lines are the pharmacist's call */}
                        {d?.type === 'provider' ? (
                            rx.items?.some((i) => medicineById(i.medicineId)?.controlled) ? (
                                <div className="mt-1 rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-800">পল্লী চিকিৎসকের পরামর্শপত্র — নিয়ন্ত্রিত ওষুধ আছে, ফার্মাসিস্ট দেখে দিন</div>
                            ) : (
                                <div className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">পল্লী চিকিৎসকের পরামর্শপত্র — প্রেসক্রিপশনের ওষুধ থাকলে দেখে দিন</div>
                            )
                        ) : (
                            <div className="text-xs">BMDC: <span className="font-mono">{d?.bmdc}</span></div>
                        )}
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                        <div className="text-xs text-muted">রোগী</div>
                        <div className="mt-0.5 font-medium">{p?.name}</div>
                        <div className="text-xs text-muted">
                            {numText(p?.age ?? '')} বছর · {p?.sex === 'F' ? 'মহিলা' : 'পুরুষ'} · {numText(p?.weight ?? '')} কেজি · {numText(p?.phone ?? '')}
                        </div>
                        {p?.allergies?.length > 0 && (
                            <div className="mt-1">
                                <Badge tone="red">অ্যালার্জি: {p.allergies.join(', ')}</Badge>
                            </div>
                        )}
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap items-start justify-between gap-2 text-sm">
                    <div className="min-w-0">
                        {rx.complaint && (
                            <div>
                                <span className="text-muted">সমস্যা:</span> {rx.complaint}
                            </div>
                        )}
                        {rx.diagnosis && (
                            <div>
                                <span className="text-muted">রোগ নির্ণয়:</span> {rx.diagnosis}
                            </div>
                        )}
                    </div>
                    {/* check it is genuine: the doctor's own paper (name, BMDC, QR) — same view the patient and doctor see */}
                    <Button variant="outline" size="sm" onClick={() => setPaper(true)}>
                        <FileText className="h-4 w-4" /> আসল প্রেসক্রিপশন
                    </Button>
                </div>
                <RxOriginal rx={rx} open={paper} onClose={() => setPaper(false)} />
                {rx.vitals && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {/* only the measurements the doctor actually wrote — no empty "BP:" labels */}
                        {Object.entries(rx.vitals).filter(([, v]) => v !== '' && v != null).map(([k, v]) => (
                            <Badge key={k}>
                                {k.toUpperCase()}: {numText(v)}
                            </Badge>
                        ))}
                    </div>
                )}
            </Card>

            <Card className="overflow-hidden">
                <div className="border-b border-line px-4 py-3 font-semibold">ওষুধ ও স্টক মিলান</div>
                {/* one layout for phone and desktop: name · how to take it (to tell the patient) · to give now · our stock */}
                <div className="divide-y divide-line">
                    {rows.map((r) => (
                        <div key={r.medicineId} className={cx('flex items-start gap-3 px-4 py-3', r.stopped && 'opacity-60')}>
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">
                                    {r.med.brand} <span className="text-xs font-normal text-muted">{r.med.generic}</span>
                                </div>
                                <div className="text-sm text-slate-700">{phDoseLine(r)}</div>
                                {r.stopped ? (
                                    <div className="mt-1 text-xs font-medium text-rose-700">ডাক্তার বন্ধ করেছেন — দেবেন না</div>
                                ) : (
                                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
                                        <span>
                                            দিতে হবে: <b>{r.need ? fmtQty(r.leftQty, r.leftUnit) : 'সব দেওয়া হয়েছে'}</b>
                                            {r.given && r.need > 0 && <span className="text-muted"> (কিছু আগে দেওয়া)</span>}
                                        </span>
                                        <span className={r.ok ? 'text-emerald-700' : 'text-rose-700'}>
                                            আমাদের স্টক: {r.have ? fmtQty(r.have, r.med.pack) : 'নেই'}
                                            {r.med.rack ? ` · ${r.med.rack}` : ''}
                                        </span>
                                    </div>
                                )}
                            </div>
                            {!r.stopped && (r.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />)}
                        </div>
                    ))}
                </div>
                {(rx.tests?.length > 0 || rx.advice) && (
                    <div className="border-t border-line px-4 py-3 text-sm">
                        {rx.tests?.length > 0 && <div><span className="text-muted">পরীক্ষা:</span> {rx.tests.join(', ')}</div>}
                        {rx.advice && <div><span className="text-muted">পরামর্শ:</span> {rx.advice}</div>}
                    </div>
                )}
            </Card>

            {draft && (
                <Card className="border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">ড্রাফট — ডাক্তার এখনো ইস্যু করেননি। ইস্যু না হলে বিক্রি করা যাবে না।</Card>
            )}
            {done && (
                <Card className="border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    {(() => {
                        // who gave it, from the log (dispensedBy is not always set)
                        const last = (rx.dispenseLog || [])[rx.dispenseLog?.length - 1];
                        const at = last?.at || rx.dispensedAt;
                        return `ওষুধ দেওয়া হয়েছে — ${last?.by || rx.dispensedBy || 'ফার্মেসি'}${at ? ` · ${fmtDate(at)} ${fmtTime(at)}` : ''}`;
                    })()}
                </Card>
            )}

            <div className="grid gap-2 sm:grid-cols-3">
                <Button size="lg" disabled={draft || (done && !rx.refill)} onClick={toPos}>
                    <ShoppingCart className="h-4 w-4" /> {missing.length ? 'যা আছে বিক্রিতে দিন' : 'সব বিক্রিতে দিন'}
                </Button>
                <Button size="lg" variant="outline" disabled={!missing.length || requested} onClick={requestMissing}>
                    <ClipboardPlus className="h-4 w-4" /> {requested ? 'চাহিদায় লেখা হয়েছে' : `যা নেই চাহিদায় লিখুন (${numText(missing.length)})`}
                </Button>
                <Link
                    to={missing[0] ? `/pharmacy/stock-network?med=${missing[0].medicineId}` : '/pharmacy/stock-network'}
                    className="inline-flex h-13 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 font-medium text-ink hover:bg-slate-50"
                >
                    <Network className="h-4 w-4" /> কাছের ফার্মেসিতে খুঁজুন
                </Link>
            </div>
        </div>
    );
}

/** Camera QR for a phone / tablet counter (a desk scanner just types the code into the box). Used by the Rx page and the POS drawer. */
export function QrSheet({ open, onClose, onScanned }) {
    // Real scanning: the moment the QR is read, the prescription opens — no code to look at, no "খুলুন" tap
    // (owner 2026-11-23). Demo: "read" after 1.6 s, then opens itself.
    const [state, setState] = useState('scanning');
    useEffect(() => {
        if (!open) return;
        setState('scanning');
        const t = setTimeout(() => setState('found'), 1600);
        return () => clearTimeout(t);
    }, [open]);
    useEffect(() => {
        if (state !== 'found' || !open) return;
        const t = setTimeout(() => onScanned('8K4P72'), 500);
        return () => clearTimeout(t);
    }, [state, open]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        // Modal: camera / QR scan step (must finish or cancel).
        <Modal open={open} onClose={onClose} title="QR স্ক্যান" mobile="sheet">
            <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-2xl bg-slate-900">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_#334155,_#0f172a)]" />
                <div className="absolute inset-10 rounded-xl border-2 border-white/70" />
                {state === 'scanning' ? (
                    <div className="absolute inset-x-10 top-10 h-0.5 animate-bounce bg-emerald-400 shadow-[0_0_12px_#34d399]" />
                ) : (
                    <div className="absolute inset-0 grid place-items-center">
                        <div className="grid h-16 w-16 place-items-center rounded-full bg-emerald-500 text-white">
                            <CheckCircle2 className="h-9 w-9" />
                        </div>
                    </div>
                )}
                <div className="absolute inset-x-0 bottom-3 text-center text-xs text-white/80">{state === 'scanning' ? 'রোগীর অ্যাপ বা প্রেসক্রিপশনের QR ফ্রেমে ধরুন' : 'পড়া হয়েছে — খুলছে…'}</div>
            </div>
            {state === 'scanning' && (
                <Button variant="ghost" className="mt-3 w-full" onClick={() => onScanned('3QW9D1')}>
                    ডেমো: অন্য QR (Abul Kashem)
                </Button>
            )}
        </Modal>
    );
}

/** কাগজের স্ক্যান — past AI reads of paper prescriptions (was the "আগের স্ক্যান" list on its own page). Tap → the lines. */
const scanSrc = (s) => (s === 'camera' ? 'ক্যামেরা' : 'আপলোড');
const scanWhen = (at) => (isToday(at) ? fmtTime(at) : fmtDate(at));
function PaperScans({ scans, medicineById, onNew }) {
    const [view, setView] = useState(null);
    // the shop's OWN paper scans → searchable by patient name / phone / medicine ("আগের কাগজটা দেখি"); app prescriptions
    // above stay code / QR / consent only
    const [q, setQ] = useState('');
    if (!scans.length) return <EmptyState icon={ScanLine} title="এখনো কোনো স্ক্যান নেই" text="কাগজের প্রেসক্রিপশনের ছবি তুললে এখানে তার হিসাব থাকে।" actionLabel="কাগজের প্রেসক্রিপশন স্ক্যান" onAction={onNew} />;
    return (
        <>
            {scans.length > 6 && (
                <input
                    type="search"
                    className="mb-2 h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-brand-500"
                    placeholder="রোগীর নাম, মোবাইল বা ওষুধ লিখে খুঁজুন"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    aria-label="কাগজের স্ক্যান খুঁজুন"
                />
            )}
            <div className="grid gap-2 md:grid-cols-2">
                {scans
                    .filter((s) => {
                        const t = q.trim().toLowerCase();
                        if (!t) return true;
                        const meds = (s.lines || []).map((l) => (l.medicineId ? medicineById(l.medicineId)?.brand : l.name || l.text) || '');
                        return [s.patient, s.phone, s.id, ...meds].some((v) => String(v || '').toLowerCase().includes(t));
                    })
                    .map((s) => (
                    <button key={s.id} type="button" className="text-left" onClick={() => setView(s)}>
                        <Card className="flex items-center gap-3 p-3.5 hover:border-brand-500">
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700">
                                <ScanLine className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{s.patient === 'Walk-in' ? 'সরাসরি আসা রোগী' : s.patient} · {numText(s.lines.length)} লাইন</div>
                                <div className="text-xs text-muted">{s.id} · {scanWhen(s.at)} · {scanSrc(s.source)}</div>
                            </div>
                            <Badge tone={s.status === 'sent' ? 'green' : 'slate'}>{s.status === 'sent' ? 'বিক্রিতে গেছে' : 'বাতিল'}</Badge>
                        </Card>
                    </button>
                ))}
            </div>
            <DetailDrawer
                open={!!view}
                onClose={() => setView(null)}
                title={view ? `${view.id} — ${view.patient === 'Walk-in' ? 'সরাসরি আসা রোগী' : view.patient}` : ''}
                subtitle={view ? `${scanWhen(view.at)} · ${scanSrc(view.source)}` : ''}
            >
                {view && (
                    <div className="space-y-2">
                        {view.lines.map((l, i) => {
                            const med = l.medicineId ? medicineById(l.medicineId) : null;
                            return (
                                <div key={i} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                                    <div className="min-w-0">
                                        <div className="font-medium">
                                            {med?.brand ?? 'অমিল'} · {fmtQty(l.qty, l.unit)}
                                        </div>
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
        </>
    );
}
