// care.app/r/:token — the link in the Rx SMS for a patient who is NOT on the app (owner 2026-11-23).
// No login and no OTP (an OTP would be one more paid SMS): the token is long and random, so only the person who got the
// SMS can open it; the 6-letter counter code never opens this page. On top the doctor's own paper (same RxPaper as the
// doctor / patient / pharmacy see), below the same in plain words, then "free reminders in the app" with the same phone.
// Real build: GET /r/{token} → read-only Rx (rate-limited, token revocable, no other records reachable from here).
import { Link, useParams } from 'react-router-dom';
import { Bell, CalendarClock, Printer, ShieldCheck } from 'lucide-react';
import { useStore } from '../mock/store';
import { RxPaperOf, medLookup } from '../ui/RxOriginal';
import { doseLineBn } from '../mock/slices/patient';
import { Button, Card } from '../ui/kit';
import { fmtDate } from '../lib/format';

const bn = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const mask = (phone = '') => {
    const d = String(phone).replace(/\D/g, '');
    return d.length >= 11 ? bn(`${d.slice(0, 3)}••••${d.slice(-3)}`) : '';
};

export default function RxLink() {
    const { token } = useParams();
    const st = useStore();
    const rx = (st.prescriptions || []).find((r) => r.linkToken && r.linkToken === token && ['issued', 'dispensed'].includes(r.status));
    if (!rx)
        return (
            <div className="min-h-screen bg-canvas px-4 py-10">
                <Card className="mx-auto max-w-md p-5 text-center">
                    <div className="font-semibold">লিংকটা কাজ করছে না</div>
                    <p className="mt-1 text-sm text-muted">ডাক্তারের চেম্বারে ফোন করে প্রেসক্রিপশন আবার পাঠাতে বলুন, বা কাগজের প্রেসক্রিপশনটা ফার্মেসিতে দেখান।</p>
                </Card>
            </div>
        );
    const p = (st.patients || []).find((x) => x.id === rx.patientId);
    const doc = (st.doctors || []).find((d) => d.id === rx.doctorId);
    const medOf = medLookup(st);
    const lines = (rx.items || []).filter((it) => !it.stoppedAt);
    const back = rx.followUpDays && rx.issuedAt ? new Date(new Date(rx.issuedAt).getTime() + rx.followUpDays * 864e5) : null;

    return (
        <div className="min-h-screen bg-canvas">
            <div className="mx-auto max-w-2xl space-y-4 px-4 pb-12 pt-6">
                <div className="text-center text-sm font-semibold text-brand-800">NKPharmix · আপনার প্রেসক্রিপশন</div>

                {/* 1) the real paper — the pharmacy and another doctor trust this */}
                <RxPaperOf rx={rx} />

                {/* 2) the same, in plain words: when to take what */}
                <Card className="p-4">
                    <div className="mb-2 font-semibold">কখন কোন ওষুধ</div>
                    <ul className="divide-y divide-line">
                        {lines.map((it, i) => {
                            const m = medOf(it.medicineId);
                            return (
                                <li key={i} className="py-2.5">
                                    <div className="font-medium">
                                        {bn(i + 1)}. {m?.nameBn || it.name || m?.brand}
                                        {m?.genericBn && <span className="ml-1 text-xs font-normal text-muted">({m.genericBn})</span>}
                                    </div>
                                    <div className="text-sm text-slate-700">{doseLineBn(it)}</div>
                                </li>
                            );
                        })}
                    </ul>
                    {back && (
                        <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
                            <CalendarClock className="h-4 w-4 shrink-0" /> আবার দেখাবেন: {fmtDate(back.toISOString())}
                        </p>
                    )}
                    <p className="mt-2 text-xs text-muted">ওষুধ কিনতে যেকোনো ফার্মেসিতে কোডটা বলুন: <b className="font-mono">{rx.code}</b></p>
                </Card>

                {/* 3) the daily invite: same phone → this Rx is already in the app, with free reminders */}
                <Card className="p-4">
                    <div className="flex items-start gap-3">
                        <Bell className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold">ওষুধের সময় মনে করাবে — ফ্রি</div>
                            <p className="text-sm text-muted">{p?.phone ? `এই নম্বর (${mask(p.phone)}) দিয়ে অ্যাপে আসুন — এই প্রেসক্রিপশন সেখানে থাকবে।` : 'অ্যাপে আসুন — এই প্রেসক্রিপশন সেখানে থাকবে।'}</p>
                        </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                        <Link to="/join?as=patient" className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-700 px-3 text-[15px] font-semibold text-white">
                            অ্যাপে আসুন
                        </Link>
                        <Button variant="outline" onClick={() => window.print()}>
                            <Printer className="h-4 w-4" /> প্রিন্ট
                        </Button>
                    </div>
                </Card>

                <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
                    <ShieldCheck className="h-4 w-4" /> এই লিংক শুধু আপনার — অন্যকে দেবেন না। {doc?.name ? `প্রেসক্রিপশন দিয়েছেন ${doc.name}।` : ''}
                </p>
            </div>
        </div>
    );
}
