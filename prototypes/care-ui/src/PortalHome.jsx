import { Link } from 'react-router-dom';
import { Store, ShieldCheck, Truck, Stethoscope, HeartPulse, Handshake, ArrowRight, Languages, LogIn, FlaskConical } from 'lucide-react';
import { Badge } from './ui/kit';
import { useStore } from './mock/store';
import { ROLE_BN, ROLE_LABEL } from './mock/slices/session';
import { TourPromo } from './tour/Tour';

const portals = [
    { key: 'pharmacy', to: '/pharmacy', icon: Store, name: 'Pharmacy', bn: 'ফার্মেসি', who: ['মালিক · ম্যানেজার · ফার্মাসিস্ট · ক্যাশিয়ার', 'Owner · Manager · Pharmacist · Cashier'], phase: ['ফেজ ১', 'Phase 1'], ready: true },
    { key: 'admin', to: '/admin', icon: ShieldCheck, name: 'Platform Admin', bn: 'অ্যাডমিন', who: ['ওষুধের লিস্ট · যাচাই · সাবস্ক্রিপশন', 'Medicine Master · Verification · Subscription'], phase: ['ফেজ ১', 'Phase 1'], ready: true },
    { key: 'supplier', to: '/supplier?ws=team', icon: Truck, name: 'Supplier', bn: 'সাপ্লায়ার', who: ['ডিস্ট্রিবিউটর · কোম্পানি · MR', 'Distributor · Company · MR'], phase: ['ফেজ ২', 'Phase 2'], ready: true },
    { key: 'partner', to: '/partner', icon: Handshake, name: 'Partner', bn: 'পার্টনার', who: ['জেলা/উপজেলা এজেন্ট', 'District / upazila agents'], phase: ['ফেজ ২', 'Phase 2'], ready: true },
    { key: 'doctor', to: '/doctor', icon: Stethoscope, name: 'Doctor', bn: 'ডাক্তার', who: ['পল্লী চিকিৎসক · MBBS · বিশেষজ্ঞ', 'Rural provider · MBBS · Specialist'], phase: ['ফেজ ৩', 'Phase 3'], ready: true },
    { key: 'patient', to: '/patient', icon: HeartPulse, name: 'Patient', bn: 'রোগী', who: ['প্রেসক্রিপশন · ওষুধ খোঁজা · রিমাইন্ডার', 'Prescriptions · Find medicine · Reminders'], phase: ['ফেজ ৩–৪', 'Phase 3–4'], ready: true },
    { key: 'facility', to: '/facility', icon: FlaskConical, name: 'Lab · Diagnostic · Ambulance', bn: 'ল্যাব · ডায়াগনস্টিক · অ্যাম্বুলেন্স', who: ['টেস্টের দাম · বুকিং · রিপোর্ট · রিভিউ (ক্লিনিক/হাসপাতাল শীঘ্রই)', 'Test prices · Bookings · Reports · Reviews (clinic/hospital soon)'], phase: ['ফেজ ২', 'Phase 2'], ready: true },
];

export default function PortalHome() {
    const { L, lang, setLang, session } = useStore();
    const en = lang === 'en';
    const loggedIn = session?.loggedIn;

    return (
        <div className="min-h-full bg-gradient-to-b from-brand-50 to-canvas">
            <div className="mx-auto max-w-5xl px-4 pb-16 pt-6 sm:pt-12">
                <div className="flex items-center justify-between gap-2">
                    <Badge tone="brand">{L('UI প্রোটোটাইপ · নকল ডেটা', 'UI Prototype · static data')}</Badge>
                    <button type="button" onClick={() => setLang(en ? 'bn' : 'en')} className="flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-white">
                        <Languages className="h-4 w-4" /> {en ? 'বাংলা' : 'English'}
                    </button>
                </div>
                <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-4xl">{L('NKPharmix — সব পোর্টাল (ডেমো)', 'NKPharmix — all portals (demo)')}</h1>
                <p className="mt-2 max-w-2xl text-muted">
                    {L(
                        'আলোচনায় ঠিক হওয়া ৬টি পোর্টাল। ডেটা নকল কিন্তু আচরণ আসলের মতো — বিক্রি করলে স্টক কমে, কিনলে বাড়ে। মোবাইলে খুলে দেখুন।',
                        'The six portals agreed in the discussions. Data is fake but behaves like the real thing — sales reduce stock, purchases add it. Try it on a phone.',
                    )}
                </p>
                <TourPromo />
                <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {portals.map((p) => {
                        const Icon = p.icon;
                        const isPharmacy = p.key === 'pharmacy';
                        const to = isPharmacy && !loggedIn ? '/login' : p.to;
                        const body = (
                            <div className={`flex h-full flex-col rounded-2xl border bg-white p-5 transition ${p.ready ? 'border-brand-200 shadow-sm hover:shadow-md' : 'border-line opacity-70'}`}>
                                <div className="flex items-center justify-between">
                                    <div className={`grid h-11 w-11 place-items-center rounded-xl ${p.ready ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-500'}`}>
                                        <Icon className="h-5 w-5" />
                                    </div>
                                    <Badge tone={p.ready ? 'green' : 'slate'}>{p.phase[en ? 1 : 0]}</Badge>
                                </div>
                                <div className="mt-4 text-lg font-semibold">
                                    {en ? p.name : p.bn} <span className="text-base font-normal text-muted">· {en ? p.bn : p.name}</span>
                                </div>
                                <div className="mt-1 flex-1 text-sm text-muted">{p.who[en ? 1 : 0]}</div>
                                {isPharmacy && loggedIn && (
                                    <div className="mt-2 text-xs text-slate-500">
                                        {L('লগইন করা', 'Signed in')}: <b>{session.userName}</b> · {en ? ROLE_LABEL[session.role] : ROLE_BN[session.role]}
                                    </div>
                                )}
                                {p.ready && (
                                    <div className="mt-4 flex items-center gap-1 text-sm font-medium text-brand-700">
                                        {isPharmacy && !loggedIn ? (
                                            <>
                                                <LogIn className="h-4 w-4" /> {L('লগইন (ফোন + OTP)', 'Sign in (phone + OTP)')}
                                            </>
                                        ) : (
                                            <>
                                                {L('খুলুন', 'Open')} <ArrowRight className="h-4 w-4" />
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                        return p.ready ? (
                            <div key={p.key} className="relative">
                                <Link to={to} className="block h-full">
                                    {body}
                                </Link>
                                {isPharmacy && loggedIn && (
                                    <Link to="/login" className="absolute bottom-3 right-3 flex h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-100">
                                        <LogIn className="h-3.5 w-3.5" /> {L('অন্য ইউজার', 'Other user')}
                                    </Link>
                                )}
                            </div>
                        ) : (
                            <div key={p.key}>{body}</div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
