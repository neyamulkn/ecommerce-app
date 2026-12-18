// nkpharmix.app/c/:journeyId — the link in the চলমান চিকিৎসা SMS for a patient who is NOT on the app (owner's rule:
// one side off the app = the same work another way). No app, no password: the phone on the treatment gets a code,
// then the same page as in the app — the doctor's chat, the app's questions (one tap), report photos, danger signs.
// Real build: the code is an SMS OTP to that phone only; the session lasts on this browser (30 days), per journey.
import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useStore } from '../mock/store';
import { CareView } from '../portals/patient/MyCare';
import { cx } from '../lib/format';

const KEY = (id) => `care-link-ok-${id}`;
const okHere = (id) => {
    try {
        return sessionStorage.getItem(KEY(id)) === '1';
    } catch {
        return false;
    }
};
const mask = (phone = '') => {
    const d = String(phone).replace(/\D/g, '');
    return d.length >= 11 ? `${d.slice(0, 3)}••••••${d.slice(-2)}`.replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]) : '';
};

function Shell({ children }) {
    return (
        <div className="min-h-screen bg-canvas">
            <div className="mx-auto max-w-md px-4 pb-10 pt-6">
                <div className="mb-4 text-center text-sm font-semibold text-brand-800">NKPharmix · ডাক্তারের সাথে যোগাযোগ</div>
                {children}
            </div>
        </div>
    );
}

export default function CareLink() {
    const { id } = useParams();
    const st = useStore();
    const j = (st.cj_journeys || []).find((x) => x.id === id);
    const p = (st.patients || []).find((x) => x.id === j?.patientId);
    const d = (st.doctors || []).find((x) => x.id === j?.doctorId);
    const [ok, setOk] = useState(() => okHere(id));
    const [sent, setSent] = useState(false);
    const [code, setCode] = useState('');
    const [err, setErr] = useState('');
    if (!j || !p)
        return (
            <Shell>
                <p className="rounded-2xl bg-white p-5 text-center text-sm text-muted ring-1 ring-line">লিংকটা ঠিক নেই বা চিকিৎসা শেষ হয়ে গেছে। ডাক্তারের চেম্বারে ফোন করুন।</p>
            </Shell>
        );
    const verify = () => {
        if (code.replace(/\D/g, '') !== '123456') return setErr('কোড মেলেনি — SMS-এর ৬ সংখ্যা আবার দেখুন');
        try {
            sessionStorage.setItem(KEY(id), '1');
        } catch {
            /* private mode: works for this visit only */
        }
        if (!j.joinedAt) st.cj_set(id, { joinedAt: new Date().toISOString() });
        setOk(true);
    };
    if (ok)
        return (
            <Shell>
                <CareView j={j} who={p.name} />
                <p className="mt-4 text-center text-xs text-muted">
                    অ্যাপ নামালে নোটিশ ফ্রি পাবেন, পরিবারের সবার ওষুধ ও রিপোর্ট এক জায়গায় —{' '}
                    <Link to="/join" className="font-medium text-brand-700 underline">ফ্রি যোগ দিন</Link>
                </p>
            </Shell>
        );
    return (
        <Shell>
            <div className="space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line">
                <div>
                    <div className="text-lg font-semibold">{d?.name || 'ডাক্তার'}</div>
                    <p className="mt-1 text-sm text-slate-600">আপনাকে চলমান চিকিৎসায় রেখেছেন — এখানে সরাসরি মেসেজ, প্রশ্নের উত্তর আর রিপোর্টের ছবি পাঠাতে পারবেন। অ্যাপ লাগবে না।</p>
                </div>
                {!sent ? (
                    <button type="button" onClick={() => setSent(true)} className="min-h-12 w-full rounded-xl bg-brand-700 text-[15px] font-semibold text-white">
                        {mask(p.phone)} নম্বরে কোড পাঠান
                    </button>
                ) : (
                    <div className="space-y-2">
                        <label className="block text-[13px] font-medium text-slate-700" htmlFor="care-code">SMS-এ আসা ৬ সংখ্যার কোড</label>
                        <input id="care-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr(''); }} className={cx('h-12 w-full rounded-xl border px-3 text-center text-lg tracking-[0.4em]', err ? 'border-rose-400' : 'border-line')} placeholder="______" />
                        <p className="text-xs text-muted">নমুনা কোড: 123456</p>
                        {err && <p className="text-sm text-rose-700">{err}</p>}
                        <button type="button" disabled={code.length < 6} onClick={verify} className="min-h-12 w-full rounded-xl bg-brand-700 text-[15px] font-semibold text-white disabled:opacity-40">
                            খুলুন
                        </button>
                    </div>
                )}
                <p className="flex items-center gap-1.5 text-xs text-muted"><ShieldCheck className="h-4 w-4 shrink-0 text-brand-700" /> শুধু এই ফোন নম্বরে কোড যায় — অন্য কেউ লিংক পেলেও খুলতে পারবেন না।</p>
            </div>
        </Shell>
    );
}
