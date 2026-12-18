// Prescription gates at the counter (Agent P1):
//  - RxCodeSheet: enter Rx Code / scan QR → load into POS (rxToPos) only if the patient allowed access, else go to Rx Inbox.
//  - RxRefForm: prescription reference needed before adding Rx-only / controlled medicines
//    (linked Rx code, or paper Rx with prescriber + reg no + patient), controlled also needs pharmacist confirmation.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, QrCode, ShieldAlert, ShieldCheck, Send, ExternalLink, AlertTriangle } from 'lucide-react';
import { pickListOf } from '../../lib/pickLists';
import { shopIdOf } from '../../lib/shop';
import { useStore } from '../../mock/store';
import { CONTROLLED_MAX_BASE } from '../../mock/slices/pharmacySales';
import { DEMO_OTP } from '../../mock/slices/session';
import { Badge, Button, Field, Input, Modal, Segmented, Select } from '../../ui/kit';
import { fmtDate, fmtNum, fmtQty, cx } from '../../lib/format';
import { digits } from './P1_counter';

const OUR = 'shifa';

/** Look up a prescription by code/id. Returns { rx, error, allowed }. */
export function useRxLookup() {
    const { prescriptions = [], doctors = [], patients = [] } = useStore();
    return (raw) => {
        const code = String(raw || '').trim().toUpperCase().replace(/^RX-26-/, '');
        if (!code) return { error: null };
        const rx = prescriptions.find((r) => r.code?.toUpperCase() === code || r.id.toUpperCase() === raw.trim().toUpperCase());
        if (!rx) return { error: 'এই কোডে কোনো প্রেসক্রিপশন পাওয়া যায়নি' };
        if (rx.status === 'draft') return { rx, error: 'প্রেসক্রিপশন এখনো ডাক্তার ইস্যু করেননি' };
        const doctor = doctors.find((d) => d.id === rx.doctorId);
        const patient = patients.find((p) => p.id === rx.patientId);
        const allowed = (rx.access || []).some((a) => a.grantee === OUR);
        return { rx, doctor, patient, allowed, dispensed: rx.status === 'dispensed' };
    };
}

/** Rx items with name + stock (only items not yet dispensed). */
function RxItems({ rx }) {
    const { medicineById, stockOf, L } = useStore();
    const items = (rx.items || []).filter((i) => !i.dispensed);
    return (
        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
            {items.map((i, k) => {
                const m = medicineById(i.medicineId);
                const have = m ? stockOf(m.id) : 0;
                return (
                    <li key={k} className="flex min-h-11 items-center gap-2 px-3 py-1.5 text-sm">
                        <span className="min-w-0 flex-1 truncate">
                            <b>{m?.brand || '—'}</b> <span className="text-muted">· {fmtQty(i.qty, i.unit)}{i.days ? ` · ${fmtNum(i.days)} ${L('দিন', 'days')}` : ''}</span>
                        </span>
                        <span className={cx('shrink-0 text-xs', have > 0 ? 'text-emerald-700' : 'text-rose-600')}>{have > 0 ? L('স্টকে আছে', 'in stock') : L('স্টকে নেই', 'out')}</span>
                    </li>
                );
            })}
        </ul>
    );
}

/** Rx by patient phone + OTP (patient consents by reading the OTP) → their open prescriptions. */
function RxByPhone({ onLoad }) {
    const { patients = [], prescriptions = [], doctors = [], notify, L } = useStore();
    const [phone, setPhone] = useState('');
    const [sent, setSent] = useState(false);
    const [otp, setOtp] = useState('');
    const [ok, setOk] = useState(false);
    const ph = digits(phone);
    const pts = ph.length === 11 ? patients.filter((p) => digits(p.phone) === ph) : [];
    const list = prescriptions.filter((r) => pts.some((p) => p.id === r.patientId) && r.status === 'issued');
    return (
        <div className="space-y-3">
            <div className="flex gap-2">
                <Input autoFocus inputMode="tel" value={phone} onChange={(e) => (setPhone(e.target.value), setSent(false), setOk(false))} placeholder="01XXXXXXXXX" className="h-12 text-lg" />
                <Button
                    className="h-12"
                    disabled={ph.length !== 11}
                    onClick={() => {
                        if (!pts.length) return notify(L('এই নম্বরে কোনো রোগী নেই', 'No patient with this number'), 'error');
                        setSent(true);
                        notify(L(`${phone}-এ OTP গেছে (ডেমো ${DEMO_OTP})`, `OTP sent (demo ${DEMO_OTP})`), 'info');
                    }}
                >
                    OTP
                </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {L('ডেমো:', 'Demo:')}
                {['01711-223344', '01644-112299'].map((p) => (
                    <button key={p} onClick={() => (setPhone(p), setSent(false), setOk(false))} className="h-9 rounded-full px-3 font-mono ring-1 ring-line hover:bg-slate-50">
                        {p}
                    </button>
                ))}
            </div>
            {sent && !ok && (
                <div className="flex gap-2">
                    <Input
                        autoFocus
                        inputMode="numeric"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        onKeyDown={(e) => e.key === 'Enter' && (otp === DEMO_OTP ? setOk(true) : notify(L('OTP ভুল', 'Wrong OTP'), 'error'))}
                        placeholder={`OTP (${DEMO_OTP})`}
                        className="h-12 text-center text-lg tracking-[0.4em]"
                    />
                    <Button className="h-12" disabled={otp.length < 6} onClick={() => (otp === DEMO_OTP ? setOk(true) : notify(L('OTP ভুল', 'Wrong OTP'), 'error'))}>
                        {L('যাচাই', 'Verify')}
                    </Button>
                </div>
            )}
            {ok && !list.length && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">{L('এই রোগীর খোলা (না-দেওয়া) প্রেসক্রিপশন নেই।', 'No open prescription for this patient.')}</div>}
            {ok &&
                list.map((rx) => {
                    const doc = doctors.find((d) => d.id === rx.doctorId);
                    const pt = patients.find((p) => p.id === rx.patientId);
                    return (
                        <div key={rx.id} className="space-y-2 rounded-2xl border border-line p-3">
                            <div className="text-sm">
                                <b className="font-mono">{rx.code}</b> · {pt?.name} · {doc?.name} · {rx.issuedAt && fmtDate(rx.issuedAt)}
                            </div>
                            <RxItems rx={rx} />
                            <Button className="w-full" onClick={() => onLoad(rx, true)}>
                                {L('কার্টে আনুন', 'Load into cart')}
                            </Button>
                        </div>
                    );
                })}
        </div>
    );
}

/** Rx Code / phone-OTP lookup → Modal (phone: bottom sheet). `returnFocus`: POS passes its search box. */
export function RxCodeSheet({ open, onClose, returnFocus = true }) {
    const { rxToPos, grantRxAccess, notify, L } = useStore();
    const lookup = useRxLookup();
    const [mode, setMode] = useState('code');
    const [code, setCode] = useState('');
    const [res, setRes] = useState(null);
    const check = (c = code) => setRes(lookup(c));
    const close = () => {
        setCode('');
        setRes(null);
        setMode('code');
        onClose();
    };
    const load = (rx, viaOtp) => {
        if (viaOtp && !(rx.access || []).some((a) => a.grantee === OUR)) grantRxAccess(rx.id, OUR);
        rxToPos(rx.id);
        close();
    };
    return (
        <Modal open={open} onClose={close} title={L('প্রেসক্রিপশন কোড / QR', 'Rx Code / QR')} mobile="sheet" closeOnOutside returnFocus={returnFocus}>
            <Segmented
                className="mb-3"
                value={mode}
                onChange={setMode}
                options={[
                    { value: 'code', label: L('কোড / QR', 'Code / QR') },
                    { value: 'phone', label: L('ফোন + OTP', 'Phone + OTP') },
                ]}
            />
            {mode === 'phone' ? (
                <RxByPhone onLoad={load} />
            ) : (
            <div className="space-y-3">
                <p className="text-sm text-muted">{L('রোগীর অ্যাপ/SMS-এর ৬ অক্ষরের প্রেসক্রিপশন কোড লিখুন বা QR স্ক্যান করুন। রোগী অনুমতি দিলে তবেই খুলবে।', 'Enter the 6-char Rx code or scan QR. Opens only with patient permission.')}</p>
                <div className="flex gap-2">
                    <Input autoFocus value={code} onChange={(e) => (setCode(e.target.value.toUpperCase()), setRes(null))} onKeyDown={(e) => e.key === 'Enter' && check()} placeholder="যেমন 3QW9D1" className="h-12 font-mono text-lg tracking-widest uppercase" maxLength={14} />
                    <Button className="h-12" onClick={() => check()} disabled={!code.trim()}>
                        {L('খুঁজুন', 'Find')}
                    </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <QrCode className="h-4 w-4" /> {L('ডেমো QR:', 'Demo QR:')}
                    {['3QW9D1', '8K4P72'].map((c) => (
                        <button key={c} onClick={() => (setCode(c), check(c))} className="h-9 rounded-full px-3 font-mono ring-1 ring-line hover:bg-slate-50">
                            {c}
                        </button>
                    ))}
                </div>

                {res?.error && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200">{res.error}</div>}
                {res?.rx && !res.error && (
                    <div className="space-y-3 rounded-2xl border border-line p-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <FileText className="h-4 w-4 text-violet-600" />
                            <b className="font-mono">{res.rx.code}</b>
                            {res.allowed ? <Badge tone="green">{L('অনুমতি আছে', 'Access')}</Badge> : <Badge tone="red">{L('অনুমতি নেই', 'No access')}</Badge>}
                            {res.dispensed && <Badge tone="amber">আগেই দেওয়া হয়েছে</Badge>}
                        </div>
                        {res.allowed ? (
                            <>
                                <div className="text-sm">
                                    {res.patient?.name} · {res.doctor?.name} ({res.doctor?.type === 'provider' ? L('পল্লী চিকিৎসকের পরামর্শপত্র', 'rural provider advice') : res.doctor?.bmdc || '—'}) · {res.rx.issuedAt && fmtDate(res.rx.issuedAt)}
                                    <div className="text-xs text-muted">{fmtNum(res.rx.items.length)}{L('টি ওষুধ', ' items')} · {res.rx.diagnosis}</div>
                                </div>
                                {!res.dispensed && <RxItems rx={res.rx} />}
                                <Button className="w-full" disabled={res.dispensed} onClick={() => load(res.rx, false)}>
                                    {L('কার্টে আনুন', 'Load into cart')}
                                </Button>
                            </>
                        ) : (
                            <>
                                <p className="text-sm text-slate-700">{L('রোগী এখনো এই ফার্মেসিকে প্রেসক্রিপশন দেখার অনুমতি দেননি। কোড জানা থাকলেও অনুমতি ছাড়া খোলা যাবে না।', 'Patient has not allowed this pharmacy yet.')}</p>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    <Button variant="soft" onClick={() => notify(`${res.patient?.name || 'রোগী'}-এর অ্যাপে অনুমতির অনুরোধ ও OTP SMS গেছে`)}>
                                        <Send className="h-4 w-4" /> {L('অনুমতি চান', 'Request access')}
                                    </Button>
                                    <Link to="/pharmacy/prescriptions" className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-[15px] font-medium">
                                        <ExternalLink className="h-4 w-4" /> {L('প্রেসক্রিপশন ইনবক্স', 'Rx Inbox')}
                                    </Link>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
            )}
        </Modal>
    );
}

/** needControlled: true when a controlled medicine is involved. */
/** One-tap reasons when the patient has no prescription with them (Rx-only medicine, never controlled). */
export const NO_RX_REASONS = ['প্রেসক্রিপশন আনেননি', 'নিয়মিত খান — আগের প্রেসক্রিপশন', 'ডাক্তার ফোনে বলেছেন', 'জরুরি — পরে দেখাবেন'];

export function RxRefForm({ med, initial, needControlled, onSave, onCancel }) {
    const { stk_staff = [], session, stk_settings, L, reg_dispensing = [] } = useStore();
    // the same few doctors write most papers — pick from the ones already in the register; the BMDC number fills itself
    const knownDocs = [...new Map(reg_dispensing.filter((r) => r.prescriber && r.prescriberReg && r.prescriber !== '—').map((r) => [r.prescriber, r.prescriberReg])).entries()].slice(0, 30);
    // Shop setting (Settings → POS): allow Rx-only sale without a prescription, with a reason. Controlled drugs: never.
    const canSkip = stk_settings?.pos?.rxSkip !== false && !needControlled && !med?.controlled;
    const [noRx, setNoRx] = useState(null); // reason chosen → sale without prescription
    // reasons: Admin → সেটিংস → ড্রপডাউন লিস্ট → POS + this shop's own (typed once, offered next time)
    const pst = useStore();
    const noRxReasons = pickListOf(pst, 'pos.noRx', shopIdOf(pst));
    const [otherWhy, setOtherWhy] = useState(null); // null = closed · '' = typing
    const lookup = useRxLookup();
    const [kind, setKind] = useState(initial?.kind || 'paper');
    const [code, setCode] = useState(initial?.rxCode && initial.kind === 'linked' ? initial.rxCode : '');
    const [linked, setLinked] = useState(null);
    const [f, setF] = useState({
        prescriber: (initial?.kind === 'paper' && initial.prescriber) || '', // the cart's "কাগজের প্রেসক্রিপশন" opens with { kind } only
        prescriberReg: (initial?.kind === 'paper' && initial.prescriberReg) || '',
        patientName: initial?.patientName || '',
        patientPhone: initial?.patientPhone || '',
    });
    const pharmacists = [...new Set([...(session?.role === 'pharmacist' ? [session.userName] : []), ...stk_staff.filter((u) => ['Pharmacist', 'Owner'].includes(u.role) && u.status === 'active').map((u) => u.name)])];
    const [pharmacist, setPharmacist] = useState(initial?.pharmacist || pharmacists[0] || '');
    const [confirmed, setConfirmed] = useState(!!initial?.controlledOk);

    const linkedOk = linked?.rx && linked.allowed && !linked.error;
    // a rural provider's পরামর্শপত্র may carry Rx-only / controlled medicines (owner 2026-11-17) — allowed, with a clear alert
    const linkedRural = linked?.doctor?.type === 'provider';
    const ruralNote = kind === 'linked' ? (linkedOk ? linkedRural : !!initial?.rural) : false;
    const paperOk = f.prescriber.trim() && f.prescriberReg.trim() && f.patientName.trim() && digits(f.patientPhone).length === 11;
    const ok = (kind === 'linked' ? linkedOk : paperOk) && (!needControlled || (pharmacist && confirmed));

    const skip = () =>
        onSave({ kind: 'none', rxId: null, rxCode: 'প্রেসক্রিপশন ছাড়া', prescriber: '—', prescriberReg: '—', patientName: f.patientName, patientPhone: f.patientPhone, noRx: true, noRxReason: noRx, pharmacist: session?.userName || pharmacist, controlledOk: false });

    const save = () => {
        const ref =
            kind === 'linked'
                ? { kind, rxId: linked.rx.id, rxCode: linked.rx.code, prescriber: linked.doctor?.name || '—', prescriberReg: linkedRural ? 'পল্লী চিকিৎসক' : linked.doctor?.bmdc || '—', rural: linkedRural, patientName: linked.patient?.name || '', patientPhone: linked.patient?.phone || '' }
                : { kind, rxId: null, rxCode: 'Paper Rx', ...f };
        onSave({ ...ref, pharmacist, controlledOk: needControlled ? confirmed : !!initial?.controlledOk });
    };

    return (
        <div className="space-y-4">
            {med && (
                <div className={cx('flex items-start gap-2 rounded-2xl p-3 text-sm ring-1', med.controlled ? 'bg-rose-50 text-rose-800 ring-rose-200' : 'bg-violet-50 text-violet-800 ring-violet-200')}>
                    {med.controlled ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <FileText className="mt-0.5 h-4 w-4 shrink-0" />}
                    <div>
                        <b>{med.brand}</b> {med.controlled ? L('নিয়ন্ত্রিত ওষুধ — প্রেসক্রিপশন, ফার্মাসিস্টের নিশ্চয়তা ও পরিমাণ সীমা লাগবে।', 'Controlled drug — Rx, pharmacist check and qty limit.') : L('শুধু প্রেসক্রিপশনে বিক্রি হয়।', 'Prescription-only medicine.')}
                        <div className="text-xs opacity-80">{L('এই বিক্রি DGDA-র ওষুধ বিক্রির খাতায় (রেজিস্টার) উঠবে।', 'Recorded in the DGDA dispensing register.')}</div>
                    </div>
                </div>
            )}
            {ruralNote && (
                <div className="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{L('পল্লী চিকিৎসকের পরামর্শপত্র — দেওয়ার আগে ফার্মাসিস্ট ওষুধ আর পরিমাণ দেখে নিন। খাতায় "পল্লী চিকিৎসক" লেখা থাকবে।', 'Rural provider advice — pharmacist checks medicine and qty. Register shows "rural provider".')}</span>
                </div>
            )}
            <Segmented
                value={kind}
                onChange={setKind}
                options={[
                    { value: 'linked', label: L('অ্যাপের প্রেসক্রিপশন (কোড)', 'Linked Rx') },
                    { value: 'paper', label: L('কাগজের প্রেসক্রিপশন', 'Paper Rx') },
                ]}
            />
            {kind === 'linked' ? (
                <div className="space-y-2">
                    <div className="flex gap-2">
                        <Input value={code} onChange={(e) => (setCode(e.target.value.toUpperCase()), setLinked(null))} onKeyDown={(e) => e.key === 'Enter' && setLinked(lookup(code))} placeholder={L('প্রেসক্রিপশন কোড', 'Rx Code')} className="font-mono tracking-widest uppercase" />
                        <Button variant="soft" onClick={() => setLinked(lookup(code))} disabled={!code.trim()}>
                            {L('যাচাই', 'Verify')}
                        </Button>
                    </div>
                    {linked?.error && <p className="text-sm text-rose-600">{linked.error}</p>}
                    {linked?.rx && !linked.error && !linked.allowed && <p className="text-sm text-rose-600">{L('রোগীর অনুমতি নেই — প্রেসক্রিপশন ইনবক্স থেকে অনুমতি নিন বা কাগজের প্রেসক্রিপশন দেখুন।', 'No patient permission.')}</p>}
                    {linkedOk && (
                        <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
                            {linked.patient?.name} · {linked.doctor?.name} ({linkedRural ? L('পল্লী চিকিৎসক', 'rural provider') : linked.doctor?.bmdc})
                            {med && !linked.rx.items.some((i) => i.medicineId === med.id) && (
                                <div className="mt-1 flex items-center gap-1 text-xs text-amber-800">
                                    <AlertTriangle className="h-3.5 w-3.5" /> {L('এই ওষুধ প্রেসক্রিপশনে নেই — নিশ্চিত হয়ে দিন', 'Not on this Rx — double-check')}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={L('ডাক্তারের নাম', 'Prescriber')}>
                        <Input
                            value={f.prescriber}
                            list="rx-known-docs"
                            onChange={(e) => {
                                const v = e.target.value;
                                const hit = knownDocs.find(([n]) => n === v);
                                setF({ ...f, prescriber: v, ...(hit && !f.prescriberReg ? { prescriberReg: hit[1] } : {}) });
                            }}
                            placeholder="Dr. …"
                            aria-label={L('ডাক্তারের নাম', 'Prescriber')}
                        />
                        <datalist id="rx-known-docs">
                            {knownDocs.map(([n, r]) => (
                                <option key={n} value={n}>
                                    {r}
                                </option>
                            ))}
                        </datalist>
                    </Field>
                    <Field label={L('BMDC রেজি. নং', 'BMDC reg no')} hint={L('পল্লী চিকিৎসকের কাগজ হলে লিখুন "পল্লী চিকিৎসক"', 'Rural provider paper: write "rural provider"')}>
                        <Input value={f.prescriberReg} onChange={(e) => setF({ ...f, prescriberReg: e.target.value.toUpperCase() })} placeholder="A-12345" aria-label={L('BMDC রেজি. নং', 'BMDC reg no')} />
                    </Field>
                    <Field label={L('রোগীর নাম', 'Patient name')}>
                        <Input value={f.patientName} onChange={(e) => setF({ ...f, patientName: e.target.value })} />
                    </Field>
                    <Field label={L('রোগীর মোবাইল', 'Patient phone')}>
                        <Input inputMode="tel" value={f.patientPhone} onChange={(e) => setF({ ...f, patientPhone: e.target.value })} placeholder="01XXXXXXXXX" />
                    </Field>
                </div>
            )}

            {needControlled && (
                <div className="space-y-3 rounded-2xl border border-rose-200 p-3">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-rose-800">
                        <ShieldCheck className="h-4 w-4" /> {L('ফার্মাসিস্টের নিশ্চয়তা', 'Pharmacist confirmation')}
                    </div>
                    <Field label={L('ফার্মাসিস্ট', 'Pharmacist')}>
                        <Select value={pharmacist} onChange={(e) => setPharmacist(e.target.value)}>
                            {pharmacists.map((p) => (
                                <option key={p}>{p}</option>
                            ))}
                        </Select>
                    </Field>
                    <label className="flex min-h-11 items-start gap-3 text-sm">
                        <input type="checkbox" className="mt-1 h-5 w-5" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                        <span>{L('মূল প্রেসক্রিপশন দেখেছি, রোগী/প্রতিনিধির পরিচয় যাচাই করেছি।', 'I saw the original Rx and verified identity.')} {L(`এক বিলে সর্বোচ্চ ${fmtNum(CONTROLLED_MAX_BASE)} ট্যাবলেট।`, `Max ${CONTROLLED_MAX_BASE} tablets per sale.`)}</span>
                    </label>
                </div>
            )}

            {canSkip && (
                <div className="space-y-2 rounded-2xl border border-dashed border-amber-300 p-3">
                    <div className="text-sm font-medium text-amber-900">{L('প্রেসক্রিপশন নেই? কারণ বেছে দিন', 'No prescription? Pick a reason')}</div>
                    <div className="flex flex-wrap gap-1.5">
                        {noRxReasons.map((r) => (
                            <button key={r} type="button" onClick={() => setNoRx(noRx === r ? null : r)} aria-pressed={noRx === r} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', noRx === r ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                {r}
                            </button>
                        ))}
                        {otherWhy == null && (
                            <button type="button" onClick={() => setOtherWhy('')} className="min-h-9 rounded-full px-3 text-xs text-brand-700 ring-1 ring-brand-300">
                                + {L('অন্য কারণ', 'Other reason')}
                            </button>
                        )}
                    </div>
                    {otherWhy != null && (
                        <div className="flex gap-1.5">
                            <input autoFocus value={otherWhy} onChange={(e) => setOtherWhy(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && otherWhy.trim()) { e.preventDefault(); const t = pst.pick_addCustom(shopIdOf(pst), 'pos.noRx', otherWhy); if (t) setNoRx(t); setOtherWhy(null); } }} placeholder={L('কারণ লিখুন — পরের বার চিপ হয়ে আসবে', 'Type a reason')} aria-label={L('অন্য কারণ', 'Other reason')} className="h-9 min-w-0 flex-1 rounded-lg border border-line px-2 text-sm outline-none focus:border-brand-500" />
                            <Button size="sm" disabled={!otherWhy.trim()} onClick={() => { const t = pst.pick_addCustom(shopIdOf(pst), 'pos.noRx', otherWhy); if (t) setNoRx(t); setOtherWhy(null); }}>{L('বসান', 'Set')}</Button>
                        </div>
                    )}
                    {med?.category === 'Antibiotic' && <p className="flex items-start gap-1 text-xs text-rose-700"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {L('অ্যান্টিবায়োটিক — আইনে প্রেসক্রিপশন লাগে। দিলে মালিকের "নজরে রাখুন"-এ আলাদা দেখাবে।', 'Antibiotic — the law needs an Rx. Shown to the owner.')}</p>}
                    <p className="text-[11px] text-muted">{L('রেজিস্টারে "প্রেসক্রিপশন ছাড়া" + কারণ + আপনার নাম লেখা থাকবে। রোগীর নাম/ফোন জানলে উপরে দিন।', 'Recorded as "no prescription" with reason and your name.')}</p>
                </div>
            )}

            {/* sticky at the bottom of the Modal body — on a phone the long form hid the confirm button (2026-11-26) */}
            <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex gap-2 border-t border-line bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
                <Button variant="outline" className="flex-1" onClick={onCancel}>
                    {L('বাতিল', 'Cancel')}
                </Button>
                {noRx && canSkip ? (
                    <Button className="flex-[2]" variant="soft" onClick={skip}>
                        {L('প্রেসক্রিপশন ছাড়া যোগ করুন', 'Add without prescription')}
                    </Button>
                ) : (
                <Button className="flex-[2]" disabled={!ok} onClick={save}>
                    <ShieldCheck className="h-4 w-4" /> {L('রেফারেন্স সেভ করে যোগ করুন', 'Save reference & add')}
                </Button>
                )}
            </div>
        </div>
    );
}
