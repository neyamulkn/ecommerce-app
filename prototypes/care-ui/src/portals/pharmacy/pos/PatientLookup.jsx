// "রোগী" — one door at the counter (F3). Scan the patient's QR, or type phone / Rx code / NK ID → after the patient
// allows (QR or code = allowed; phone = OTP or tap in the patient app) everything for this patient shows on one
// screen: open prescriptions (only what is still left), "রেখে দিন" pickup orders, the patient's own medicine list.
// One tap → cart. Short stock is decided per line BEFORE the cart: give what we have (the rest stays on the Rx for
// any pharmacy), same-generic substitute (pharmacist confirms, written on the Rx), find nearby, or order it in.
// Name-only search is never allowed (privacy: same names, wrong prescription).

import { useEffect, useMemo, useState } from 'react';
import { QrCode, Phone, ShoppingBag, ListChecks, ShieldCheck, X, Camera, Upload } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Drawer, Input } from '../../../ui/kit';
import { digits, cx } from '../../../lib/format';
import { rxLeftItems, rxRemaining } from '../../../lib/rxDispense';
import RxPickBlock, { Chip, PickLines, courseOf } from './RxPickBlock';
import PatientHistory from '../care/PatientHistory';
import { QrSheet } from '../RxInbox';

const OUR = 'shifa';
const DEMO_OTP = '123456';
const clean = (s) => String(s || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '');

/** What the typed text is: phone, NK member ID, or Rx code. */
export function detect(text, st) {
    const t = String(text || '').trim();
    const d = clean(t);
    if (d.length === 11 && d.startsWith('01')) {
        const ids = st.patients.filter((p) => clean(p.phone) === d).map((p) => p.id);
        return { kind: 'phone', ids, consent: false };
    }
    const up = t.toUpperCase().replace(/[\s-]/g, '');
    if (/^NK\d{6,}$/.test(up)) {
        const p = st.patients.find((x) => x.memberCode === up);
        const fam = p ? st.patients.filter((x) => x.id === p.id || x.guardian === p.id).map((x) => x.id) : [];
        return { kind: 'qr', ids: fam, consent: true };
    }
    // only a GIVEN prescription (a doctor's draft never opens at a counter)
    const rx = st.prescriptions.find((r) => (r.code === up || r.id === up) && ['issued', 'dispensed'].includes(r.status));
    if (rx) return { kind: 'code', ids: [rx.patientId], consent: true, rxId: rx.id };
    return { kind: 'none', ids: [] };
}

export default function PatientLookup({ open, onClose, onOos, onPaper, paperHint, initial }) {
    const st = useStore();
    const { patients, prescriptions, orders = [], medicines, aw_patientLists = {}, sendToPos, grantRxAccess, addRequest, notify, L } = st;
    const [q, setQ] = useState('');
    const [found, setFound] = useState(null); // detect() result
    const [allowed, setAllowed] = useState(false);
    const [otp, setOtp] = useState('');
    const [pid, setPid] = useState(null);

    useEffect(() => {
        if (!open) {
            setQ('');
            setFound(null);
            setAllowed(false);
            setOtp('');
            setPid(null);
        } else if (initial) {
            // a QR / Rx code scanned into the POS medicine search lands here already found
            setQ(initial);
            find(initial);
        }
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
    const [qrOpen, setQrOpen] = useState(false);

    const find = (text = q) => {
        const r = detect(text, st);
        setFound(r);
        setAllowed(!!r.consent);
        setPid(r.ids[0] || null);
        setOtp('');
    };

    const patient = patients.find((p) => p.id === pid);
    const family = (found?.ids || []).map((id) => patients.find((p) => p.id === id)).filter(Boolean);
    const openRx = useMemo(
        () =>
            prescriptions
                .filter((r) => r.patientId === pid && (!found?.rxId || r.id === found.rxId))
                .filter((r) => {
                    if (!['issued', 'dispensed'].includes(r.status)) return false;
                    if (found?.rxId) return true; // the code they handed over: always open it (they may buy again)
                    if (r.status === 'issued' && rxLeftItems(r, medicines).length > 0) return true; // something still to give
                    // fully given, but a long treatment (BP, sugar…) has run out → refill time; this old Rx is the one to use
                    return rxRemaining(r, medicines).some((it) => !it.stoppedAt && it.leftBase <= 0 && (() => { const c = courseOf(r, it); return c && c.long && c.daysLeft <= 2; })());
                })
                .sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt))),
        [prescriptions, pid, medicines, found],
    );
    const pickups = orders.filter((o) => o.pharmacyId === OUR && (o.forPatientId || o.patientId) === pid && o.delivery === 'pickup' && ['new', 'accepted', 'ready'].includes(o.status));
    const myList = aw_patientLists[pid] || [];

    const done = (lines, meta, msg) => {
        sendToPos(lines, { customerName: patient?.name, ...meta });
        notify(msg);
        onClose();
    };
    const sendRx = (rx, lines, requests) => {
        if (!(rx.access || []).some((a) => a.grantee === OUR)) grantRxAccess(rx.id, OUR, found?.kind === 'phone' ? 'otp' : found?.kind || 'code');
        for (const r of requests) {
            const unit = r.it.med.pack[r.it.med.pack.length - 1].unit;
            addRequest({ medicineId: r.it.medicineId, name: r.it.med.brand, qty: r.base, unit, reason: 'out_of_stock', customer: patient?.name || '—', phone: patient?.phone || '', urgent: false, rxId: rx.id });
        }
        if (!lines.length) {
            notify(L(digits(`${requests.length}টা ওষুধ আনিয়ে দেওয়ার লিস্টে উঠেছে`), `${requests.length} medicines added to the to-bring list`));
            return onClose();
        }
        done(lines, { rxId: rx.id }, L(digits(`প্রেসক্রিপশনের ${lines.length}টা ওষুধ কার্টে${requests.length ? ` · ${requests.length}টা আনিয়ে দেব` : ''}`), `${lines.length} prescription medicines in cart${requests.length ? ` · ${requests.length} to bring` : ''}`));
    };

    return (
        <Drawer open={open} onClose={onClose} title={L('প্রেসক্রিপশন / রোগী', 'Prescription / patient')} subtitle={L('Rx কোড, রোগীর QR বা ফোন — কাগজ হলে ছবি তুলুন', 'Rx code, patient QR or phone — paper: take a photo')} wide>
            <div className="space-y-4">
                <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        find();
                    }}
                >
                    <div className="relative flex-1">
                        {/* desk scanner: just scan — it types into this box. Phone / tablet: this icon opens the camera. */}
                        <button type="button" onClick={() => setQrOpen(true)} className="absolute left-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label={L('ক্যামেরায় QR স্ক্যান', 'Scan QR with camera')} title={L('ক্যামেরায় QR স্ক্যান', 'Scan QR with camera')}>
                            <QrCode className="h-5 w-5" />
                        </button>
                        <Input autoFocus value={q} onChange={(e) => (setQ(e.target.value), setFound(null))} placeholder="01XXXXXXXXX · NK… · 8K4P72" className="h-12 pl-12 text-lg" aria-label={L('রোগীর ফোন, QR বা কোড', 'Patient phone, QR or code')} />
                    </div>
                    <Button type="submit" className="h-12" disabled={!q.trim()}>
                        {L('খুঁজুন', 'Search')}
                    </Button>
                </form>
                {!found && (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                        <span className="w-full text-muted">{L('ডেমো:', 'Demo:')}</span>
                        {[
                            ['01711-223344', L('ফোন (Abdul Karim)', 'Phone (Abdul Karim)')],
                            ['NK58300421', L('রোগীর QR (Nasrin)', 'Patient QR (Nasrin)')],
                            ['8K4P72', L('প্রেসক্রিপশন কোড', 'Prescription code')],
                        ].map(([v, l]) => (
                            <button key={v} type="button" onClick={() => (setQ(v), find(v))} className="min-h-9 rounded-full px-3 ring-1 ring-line hover:bg-slate-50">
                                {l}
                            </button>
                        ))}
                    </div>
                )}

                {/* the customer may hand over paper instead — same door, one tap (owner 2026-11-23: no separate page) */}
                {!found && onPaper && (
                    <div className="rounded-2xl border border-dashed border-violet-300 bg-violet-50/60 p-3">
                        <div className="text-sm font-semibold text-violet-900">{L('কাগজের প্রেসক্রিপশন?', 'Paper prescription?')}</div>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                            <Button variant="soft" className="bg-white text-violet-800" onClick={() => onPaper('camera')}>
                                <Camera className="h-4 w-4" /> {L('ছবি তুলুন (AI)', 'Take photo (AI)')}
                            </Button>
                            <Button variant="outline" onClick={() => onPaper('upload')}>
                                <Upload className="h-4 w-4" /> {L('ছবি আপলোড', 'Upload photo')}
                            </Button>
                        </div>
                        {paperHint && <p className="mt-1.5 text-xs text-violet-800">{paperHint}</p>}
                    </div>
                )}

                {found && !found.ids.length && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{L('এই নম্বর/কোডে কোনো রোগী পাওয়া যায়নি। শুধু নাম দিয়ে খোঁজা যায় না — ফোন, QR বা কোড লাগবে।', 'No patient found for this number/code. Name alone cannot be searched — phone, QR or code needed.')}</p>}

                {found?.ids.length > 0 && !allowed && (
                    <div className="space-y-3 rounded-2xl bg-slate-50 p-4">
                        <div className="flex items-center gap-2 font-medium">
                            <Phone className="h-5 w-5 text-brand-700" /> {L('রোগীর ফোনে অনুমতি চাওয়া হয়েছে', "Permission asked on the patient's phone")}
                        </div>
                        <p className="text-sm text-muted">{L('রোগী অ্যাপে "অনুমতি দিন" চাপবেন, অথবা SMS-এ আসা কোড বলবেন।', 'The patient taps "Allow" in the app, or tells the SMS code.')} ({L('ডেমো কোড', 'Demo code')} {L(digits(DEMO_OTP), DEMO_OTP)})</p>
                        <div className="flex gap-2">
                            <Input inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder={L('৬ সংখ্যার কোড', '6-digit code')} className="h-12 text-center text-lg tracking-widest" />
                            <Button className="h-12" disabled={clean(otp) !== DEMO_OTP} onClick={() => setAllowed(true)}>
                                <ShieldCheck className="h-4 w-4" /> {L('মিলিয়ে নিন', 'Verify')}
                            </Button>
                        </div>
                        <button type="button" onClick={() => setAllowed(true)} className="min-h-11 text-sm font-medium text-brand-700">
                            {L('রোগী অ্যাপে অনুমতি দিয়েছেন (ডেমো)', 'Patient allowed in the app (demo)')}
                        </button>
                    </div>
                )}

                {allowed && patient && (
                    <>
                        {family.length > 1 && (
                            <div className="flex flex-wrap gap-1.5">
                                {family.map((p) => (
                                    <Chip key={p.id} on={p.id === pid} onClick={() => setPid(p.id)}>
                                        {p.name}
                                        {p.relation ? ` (${p.relation})` : ''}
                                    </Chip>
                                ))}
                            </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                            <b>{patient.name}</b>
                            <span className="text-muted">{patient.phone}</span>
                            {patient.allergies?.length > 0 && <Badge tone="red">{L('অ্যালার্জি', 'Allergy')}: {patient.allergies.join(', ')}</Badge>}
                        </div>

                        <PatientHistory patientId={patient.id} compact max={3} collapsible />

                        {openRx.map((rx) => (
                            <RxPickBlock key={rx.id} rx={rx} onSend={sendRx} onOos={(m, u, n) => (onClose(), onOos(m, u, n))} />
                        ))}

                        {pickups.map((o) => (
                            <div key={o.id} className="space-y-2 rounded-2xl border border-emerald-200 p-3">
                                <div className="flex items-center gap-2">
                                    <ShoppingBag className="h-5 w-5 text-emerald-700" />
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">{L('রেখে দেওয়া অর্ডার', 'Held order')} {o.id}</div>
                                        <div className="text-xs text-muted">{L('রোগী অ্যাপ থেকে রেখে দিতে বলেছেন — টিক ও পরিমাণ দেখে নিন', 'Patient asked to hold it from the app — check ticks and quantity')}</div>
                                    </div>
                                </div>
                                <PickLines lines={o.lines} onSend={(lines) => done(lines, { rxId: o.rxId || undefined, title: `রোগীর অর্ডার ${o.id} — দোকান থেকে নেওয়া` }, L('অর্ডারের ওষুধ কার্টে', 'Order medicines in cart'))} />
                            </div>
                        ))}

                        {myList.length > 0 && (
                            <div className="space-y-2 rounded-2xl border border-line p-3">
                                <div className="flex items-center gap-2">
                                    <ListChecks className="h-5 w-5 text-brand-700" />
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">{L('রোগীর নিজের লিস্ট', "Patient's own list")}</div>
                                        <div className="text-xs text-muted">{L('রোগী অ্যাপে নিজে বানিয়েছেন', 'Made by the patient in the app')}</div>
                                    </div>
                                </div>
                                {myList.some((l) => medicines.find((m) => m.id === l.medicineId)?.rx) && <p className="text-xs text-amber-800">{L('লিস্টে প্রেসক্রিপশনের ওষুধ আছে — টাকা নেওয়ার সময় প্রেসক্রিপশন দেখাতে বলবে।', 'List has Rx medicines — prescription will be asked at payment.')}</p>}
                                <PickLines lines={myList} onSend={(lines) => done(lines, { title: `${patient.name}-এর নিজের লিস্ট` }, L('লিস্টের ওষুধ কার্টে', 'List medicines in cart'))} />
                            </div>
                        )}

                        {!openRx.length && !pickups.length && !myList.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{L('এই রোগীর খোলা প্রেসক্রিপশন, রেখে দেওয়া অর্ডার বা লিস্ট নেই।', 'This patient has no open prescription, held order or list.')}</p>}
                    </>
                )}
                <p className="flex items-center gap-1 text-[11px] text-muted">
                    <X className="h-3 w-3" /> {L('শুধু নাম দিয়ে খোঁজা বন্ধ — ভুল রোগীর প্রেসক্রিপশন খুলে যেতে পারে।', "Name-only search is off — it could open the wrong patient's prescription.")}
                </p>
            </div>
            <QrSheet open={qrOpen} onClose={() => setQrOpen(false)} onScanned={(code) => (setQrOpen(false), setQ(''), find(code))} />
        </Drawer>
    );
}

