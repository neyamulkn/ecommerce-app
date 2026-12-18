// Owner: Agent X. Phone + OTP login for the Pharmacy portal (demo OTP 123456).
// Phone → OTP → match DEMO_USERS → sessionLogin. Cashier lands on POS; owner with unfinished setup → wizard.

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Store, Phone, ShieldCheck, ArrowLeft, Languages, KeyRound, Sparkles, LayoutGrid } from 'lucide-react';
import { useStore } from './mock/store';
import { DEMO_USERS, DEMO_OTP, ROLE_BN, ROLE_LABEL, findStaffUser, digits } from './mock/slices/session';
import { Button, Badge, Card } from './ui/kit';
import { cx, fmtNum } from './lib/format';

const fmtPhone = (raw) => {
    const d = digits(raw).slice(0, 11);
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

export default function Login() {
    const store = useStore();
    const { L, lang, setLang, sessionLogin, sessionStartEmptyShop, sessionSetPractice, reset, notify } = store;
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const next = params.get('next');
    const [step, setStep] = useState('phone'); // phone | otp | new
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const [err, setErr] = useState('');
    const [timer, setTimer] = useState(0);
    const [shopName, setShopName] = useState('');
    const [ownerName, setOwnerName] = useState('');
    const otpRef = useRef(null);

    useEffect(() => {
        if (timer <= 0) return;
        const t = setTimeout(() => setTimer(timer - 1), 1000);
        return () => clearTimeout(t);
    }, [timer]);

    const validPhone = /^01[3-9]\d{8}$/.test(digits(phone));
    const found = findStaffUser(store, phone); // Staff page decides role + outlets; invited staff can log in
    const user = found?.blocked ? null : found;

    const sendOtp = () => {
        if (!validPhone) return setErr(L('সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (01XXXXXXXXX)', 'Enter a valid 11-digit mobile number (01XXXXXXXXX)'));
        setErr('');
        setOtp('');
        setStep('otp');
        setTimer(30);
        notify(L(`OTP পাঠানো হয়েছে ${fmtPhone(phone)} নম্বরে (ডেমো: ${DEMO_OTP})`, `OTP sent to ${fmtPhone(phone)} (demo: ${DEMO_OTP})`));
        setTimeout(() => otpRef.current?.focus(), 50);
    };

    const landing = (u) => {
        if (u.role === 'cashier' || u.role === 'sales_staff') return '/pharmacy/pos';
        if (u.role === 'owner' && u.setupDone === false) return '/onboarding';
        if (next && (next.startsWith('/pharmacy') || next === '/onboarding')) return next;
        return '/pharmacy';
    };

    const verify = (code = otp) => {
        if (code !== DEMO_OTP) return setErr(L('OTP মেলেনি। ডেমো OTP 123456', 'Wrong OTP. Demo OTP is 123456'));
        setErr('');
        if (found?.blocked) return setErr(L(`${found.userName}-এর অ্যাকাউন্ট বন্ধ — মালিকের সাথে কথা বলুন`, 'This account is suspended — ask the owner'));
        if (!user) {
            setStep('new');
            return;
        }
        const u = { ...user, setupDone: true };
        sessionLogin(u);
        navigate(landing(u), { replace: true });
    };

    // owner 2026-11-24: no setup form — the shop name is enough to start; everything else is asked when it is needed
    // (home "প্রথম দিনের কাজ" + small cards on the pages). Practice = the sample shop, never mixed into a real one.
    const registerNew = (practice = false) => {
        if (!shopName.trim()) return setErr(L('দোকানের নাম দিন', 'Enter the shop name'));
        const owner = ownerName.trim() || L('মালিক', 'Owner');
        if (practice) reset(true); // the practice shop always starts from fresh sample data
        sessionLogin({ phone: fmtPhone(phone), userName: owner, role: 'owner', outlets: ['main'], outletId: 'main', setupDone: true });
        if (practice) sessionSetPractice({ name: shopName.trim(), owner, phone: fmtPhone(phone) });
        else sessionStartEmptyShop({ name: shopName.trim(), owner, phone: fmtPhone(phone) });
        navigate('/pharmacy', { replace: true });
    };

    return (
        <div className="min-h-full bg-gradient-to-b from-brand-50 to-canvas">
            <div className="mx-auto flex min-h-screen max-w-md flex-col px-4 pb-8 pt-6">
                <div className="flex items-center justify-between">
                    <Link to="/portals" className="flex h-11 items-center gap-1.5 rounded-xl px-2 text-sm text-slate-600 hover:bg-white">
                        <LayoutGrid className="h-4 w-4" /> {L('সব পোর্টাল', 'All portals')}
                    </Link>
                    <button type="button" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-white">
                        <Languages className="h-4 w-4" /> {lang === 'bn' ? 'English' : 'বাংলা'}
                    </button>
                </div>

                <div className="mt-8 flex items-center gap-3">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-700 text-white">
                        <Store className="h-6 w-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-semibold">{L('ফার্মেসি পোর্টাল', 'Pharmacy Portal')}</h1>
                        <p className="text-sm text-muted">{L('মালিক · ম্যানেজার · ফার্মাসিস্ট · ক্যাশিয়ার — একটাই লগইন', 'Owner · Manager · Pharmacist · Cashier — one login')}</p>
                    </div>
                </div>

                <Card className="mt-6 p-4 sm:p-5">
                    {step === 'phone' && (
                        <>
                            <label className="block">
                                <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('মোবাইল নম্বর', 'Mobile number')}</span>
                                <div className="flex h-12 items-center gap-2 rounded-xl border border-line px-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
                                    <Phone className="h-5 w-5 text-slate-400" />
                                    <span className="text-sm text-muted">+88</span>
                                    <input
                                        inputMode="tel"
                                        autoComplete="tel"
                                        autoFocus
                                        value={fmtPhone(phone)}
                                        onChange={(e) => { setPhone(e.target.value); setErr(''); }}
                                        onKeyDown={(e) => e.key === 'Enter' && sendOtp()}
                                        placeholder="01XXX-XXXXXX"
                                        className="h-full flex-1 bg-transparent text-lg tabular-nums outline-none"
                                    />
                                </div>
                            </label>
                            {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
                            <Button data-tour="login-send" size="lg" className="mt-4 w-full" onClick={sendOtp}>
                                {L('OTP পাঠান', 'Send OTP')}
                            </Button>
                            <p className="mt-3 text-center text-xs text-muted">{L('পাসওয়ার্ড লাগবে না — প্রতিবার ফোনে কোড যাবে।', 'No password — a code is sent to your phone each time.')}</p>
                        </>
                    )}

                    {step === 'otp' && (
                        <>
                            <button type="button" onClick={() => setStep('phone')} className="-ml-2 mb-2 flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm text-slate-600 hover:bg-slate-50" aria-label={L(`নম্বর বদলান — ${fmtPhone(phone)}`, `Change number — ${fmtPhone(phone)}`)}>
                                <ArrowLeft className="h-4 w-4" /> {fmtPhone(phone)}
                            </button>
                            <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('৬ সংখ্যার OTP', '6-digit OTP')}</span>
                            <input
                                ref={otpRef}
                                data-tour="login-code"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                value={otp}
                                onChange={(e) => {
                                    const v = digits(e.target.value).slice(0, 6);
                                    setOtp(v);
                                    setErr('');
                                    if (v.length === 6) verify(v);
                                }}
                                placeholder="••••••"
                                className="h-14 w-full rounded-xl border border-line text-center text-2xl font-semibold tracking-[0.5em] tabular-nums outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                            />
                            <div className="mt-2 flex items-center justify-between text-xs">
                                <span className="flex items-center gap-1 text-muted"><KeyRound className="h-3.5 w-3.5" /> {L('ডেমো OTP', 'Demo OTP')}: <b className="text-ink">{DEMO_OTP}</b></span>
                                <button type="button" disabled={timer > 0} onClick={sendOtp} className={cx('min-h-11 rounded-lg px-2 font-medium', timer > 0 ? 'text-slate-400' : 'text-brand-700 hover:bg-brand-50')}>
                                    {timer > 0 ? L(`আবার পাঠান — ${fmtNum(timer)} সেকেন্ড`, `Resend in ${timer}s`) : L('আবার পাঠান', 'Resend')}
                                </button>
                            </div>
                            {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
                            <Button size="lg" className="mt-4 w-full" disabled={otp.length !== 6} onClick={() => verify()}>
                                <ShieldCheck className="h-5 w-5" /> {L('যাচাই করে ঢুকুন', 'Verify & sign in')}
                            </Button>
                        </>
                    )}

                    {step === 'new' && (
                        <>
                            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                                {L(`${fmtPhone(phone)} নম্বরে কোনো স্টাফ অ্যাকাউন্ট নেই। স্টাফ হলে মালিককে “স্টাফ” মেনু থেকে যোগ করতে বলুন — অথবা নতুন ফার্মেসি খুলুন।`, `No staff account for ${fmtPhone(phone)}. If you are staff, ask the owner to add you in Staff — or open a new pharmacy.`)}
                            </div>
                            <label className="mt-4 block">
                                <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('ফার্মেসির নাম', 'Pharmacy name')}</span>
                                <input value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="যেমন: মা ফার্মেসি" className="h-11 w-full rounded-xl border border-line px-3 outline-none focus:border-brand-500" />
                            </label>
                            <label className="mt-3 block">
                                <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('আপনার নাম (ঐচ্ছিক)', 'Your name (optional)')}</span>
                                <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="যেমন: মোঃ রফিকুল ইসলাম" className="h-11 w-full rounded-xl border border-line px-3 outline-none focus:border-brand-500" />
                            </label>
                            {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
                            <Button size="lg" className="mt-4 w-full" onClick={() => registerNew(false)}>
                                <Sparkles className="h-5 w-5" /> {L('দোকান খুলুন (১৪ দিন ফ্রি)', 'Open my shop (14 days free)')}
                            </Button>
                            <p className="mt-1.5 text-center text-xs text-muted">{L('কোনো লম্বা ফর্ম নেই — যা লাগবে, অ্যাপ সময়মতো জিজ্ঞেস করবে।', 'No long form — the app asks when something is needed.')}</p>
                            <Button variant="outline" className="mt-3 w-full" onClick={() => registerNew(true)}>
                                {L('আগে অনুশীলন দোকানে দেখুন', 'Try the practice shop first')}
                            </Button>
                            <p className="mt-1.5 text-center text-xs text-muted">{L('নমুনা ওষুধ, বিক্রি, হিসাব সব আছে — যা খুশি চাপুন। আসল দোকানে কিছুই যাবে না।', 'Sample data to play with — nothing goes into your real shop.')}</p>
                            <Button variant="ghost" className="mt-2 w-full" onClick={() => setStep('phone')}>{L('অন্য নম্বর দিন', 'Use another number')}</Button>
                        </>
                    )}
                </Card>

                <div className="mt-6">
                    <div className="mb-2 text-xs font-semibold text-muted">{L('ডেমো ইউজার — ট্যাপ করে নম্বর বসান', 'Demo users — tap to fill the number')}</div>
                    <div data-tour="login-demo-users" className="grid gap-2">
                        {DEMO_USERS.map((u) => (
                            <button
                                key={u.phone}
                                data-tour={`login-${u.role}`}
                                onClick={() => {
                                    setPhone(u.phone);
                                    setStep('phone');
                                    setErr('');
                                }}
                                className={cx('flex min-h-12 items-center gap-3 rounded-2xl border bg-white px-3 py-2 text-left', digits(phone) === digits(u.phone) ? 'border-brand-500' : 'border-line')}
                            >
                                <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{u.userName[0]}</div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{u.userName}</div>
                                    <div className="text-xs tabular-nums text-muted">{u.phone}</div>
                                </div>
                                <Badge tone={u.role === 'owner' ? 'brand' : 'slate'}>{lang === 'en' ? ROLE_LABEL[u.role] : ROLE_BN[u.role]}</Badge>
                            </button>
                        ))}
                    </div>
                    <p className="mt-3 text-xs text-muted">{L('অন্য যেকোনো নম্বর দিলে নতুন দোকান খোলা যাবে — শুধু দোকানের নাম লাগে।', 'Any other number shows the "new pharmacy" flow → setup wizard.')}</p>
                </div>
            </div>
        </div>
    );
}
