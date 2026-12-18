// One signup door for everyone: phone + OTP → "আপনি কে?" → done. One NK account; the community profile (and a page
// for a doctor / pharmacy / supplier / lab) is made automatically, so nobody signs up twice. The same phone coming
// back just switches on one more portal. /join?as=doctor preselects. Pharmacy goes on to its shop setup.

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Phone, ShieldCheck, Check, ArrowRight, CircleCheck, UserRound, X } from 'lucide-react';
import { useStore } from '../mock/store';
import { Button, Field, Input, Select } from '../ui/kit';
import { cx } from '../lib/format';
import { LandingShell } from './parts';
import { PORTALS, portalOf, accountByPhone, digitsOf, memberCodeOf, pageUrl, DOCTOR_TYPES, doctorType } from '../lib/account';
import { PORTAL_ICON } from '../ui/AccountPortals';
import { bn } from '../portals/community/lib';
import useApi from '../mock/api/useApi';
import DeptPicker, { deptBn } from '../ui/DeptPicker';
import CompanyPick, { noteNewCompanies } from '../ui/CompanyPick';
import LocationPick from '../ui/LocationPick';
import { findLocation } from '../lib/locations';
import { DEMO_OTP } from '../mock/slices/session';

const fmt = (d) => (d.length === 11 ? `${d.slice(0, 5)}-${d.slice(5)}` : d);

// partner referral code (?ref=PTN-RP-0142 from the partner's link / QR, or typed) → { id, name, code } | null
const codeKey = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function partnerByCode(st, code) {
    const k = codeKey(code);
    if (!k) return null;
    const prof = st.ptn_profile;
    const list = (st.adm_partners || []).map((x) => ({ id: x.id, name: x.name, code: x.code || (prof?.id === x.id ? prof.code : '') }));
    if (prof && !list.some((x) => x.id === prof.id)) list.push({ id: prof.id, name: prof.name, code: prof.code });
    return list.find((x) => x.code && codeKey(x.code) === k) || null;
}

export default function Join() {
    const st = useStore();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [step, setStep] = useState('phone');
    const [phone, setPhone] = useState('');
    const [sent, setSent] = useState(false);
    const [code, setCode] = useState('');
    // ?as=rural opens the one doctor card with the পল্লী চিকিৎসক type already picked
    const asKey = params.get('as');
    const [portal, setPortal] = useState(asKey === 'rural' ? 'doctor' : portalOf(asKey)?.key || 'patient');
    const [dtype, setDtype] = useState(asKey === 'rural' ? 'rural' : 'mbbs');
    const [name, setName] = useState('');
    const [area, setArea] = useState('Mirpur 10'); // the place's main name (older data reads names)
    const [areaId, setAreaId] = useState('ar-m10'); // the place itself (lib/locations.js)
    const [info, setInfo] = useState({});
    const [err, setErr] = useState('');
    const [done, setDone] = useState(null);
    // ?ref= from a partner's link; a wrong code goes into the optional field so it can be fixed
    const refCode = params.get('ref') || '';
    const [refOff, setRefOff] = useState(false);
    const [ptnCode, setPtnCode] = useState(() => (partnerByCode(st, refCode) ? '' : refCode));
    const refPartner = refOff ? null : partnerByCode(st, refCode);
    const typedPartner = partnerByCode(st, ptnCode);

    useEffect(() => {
        window.scrollTo(0, 0); // each step starts at the top (phones)
    }, [step]);

    const d = digitsOf(phone);
    const existing = step !== 'phone' ? accountByPhone(st, fmt(d)) : null;
    // the one "ডাক্তার / চিকিৎসক" card + its type → the real role, its fields, checks and page kind
    const dt = portal === 'doctor' ? doctorType(dtype) : null;
    const role = dt ? dt.portal : portal;
    const base = portalOf(role);
    const p = dt ? { ...base, bn: dt.bn, short: dt.bn, ask: dt.ask, check: dt.check, page: dt.page, free: dt.k === 'rural' ? base.free : `ফ্রি: প্রোফাইল, সিরিয়াল, ${dt.paper}, মাসে ২০ SMS` } : base;

    const sendCode = (e) => {
        e.preventDefault();
        if (!/^01\d{9}$/.test(d)) return setErr('১১ সংখ্যার মোবাইল নম্বর দিন, যেমন 01712-345678');
        setErr('');
        setSent(true);
    };
    const verify = (e) => {
        e.preventDefault();
        if (code.trim() !== DEMO_OTP) return setErr('কোড মেলেনি — আবার দেখে লিখুন');
        setErr('');
        setStep('who');
    };
    const finish = (e) => {
        e.preventDefault();
        if (!existing && !name.trim()) return setErr('আপনার নাম লিখুন');
        if (p.ask.some((f) => !String(info[f.k] || '').trim())) return setErr(`${p.ask.map((f) => f.bn).join(' ও ')} লিখুন`);
        // a supplier is found by pharmacies through its companies and the areas it delivers to → both needed
        if (role === 'supplier' && !(info.companies || []).length) return setErr('কোন কোম্পানির ওষুধ দেন — অন্তত একটা বাছুন');
        if (role === 'supplier' && !(info.deliversTo || [area]).length) return setErr('কোন এলাকায় মাল দেন — অন্তত একটা বাছুন');
        const partner = role === 'pharmacy' ? refPartner || typedPartner : null;
        if (role === 'pharmacy' && !refPartner && ptnCode.trim() && !typedPartner) return setErr('পার্টনার কোড মেলেনি — ঠিক করে লিখুন অথবা খালি রাখুন');
        setErr('');
        const r = st.acc_join({ phone: fmt(d), name: name || existing?.name || '', area, portal: role, info: { ...info, locationId: areaId, ...(role === 'supplier' && !info.deliversTo ? { deliversTo: [area], deliversToIds: [areaId] } : {}), ...(dt ? { dtype: dt.k } : {}) }, partnerId: partner?.id });
        if (role === 'supplier') noteNewCompanies(st, info.companies); // names not on Admin's list → Admin's review
        setDone(r);
        setStep('done');
    };
    const go = () => {
        if (portal === 'pharmacy') {
            // the shop's own first-day setup (stock, staff, invoice) — same as the pharmacy login's "new shop"
            // no setup form (owner 2026-11-24) — a new shop starts empty and the app asks for things when they are needed
            st.sessionLogin({ phone: fmt(d), userName: (name || existing?.name || '').trim(), role: 'owner', outlets: ['main'], outletId: 'main', setupDone: true });
            st.sessionStartEmptyShop({ name: info.org?.trim(), owner: (name || existing?.name || '').trim(), phone: fmt(d) });
            return navigate('/pharmacy', { replace: true });
        }
        navigate(st.acc_use(done.accountId, role, true) || p.to);
    };

    return (
        <LandingShell title={['যোগ দিন', 'Join']}>
            <div className="mx-auto max-w-lg px-4 pb-16 pt-8 sm:pt-12">
                {/* 3 steps, always visible so people know how short it is */}
                <ol className="mb-6 flex items-center justify-center gap-2 text-xs font-medium" aria-label="ধাপ">
                    {[['phone', 'ফোন'], ['who', 'আপনি কে'], ['done', 'শেষ']].map(([k, t], i) => {
                        const at = ['phone', 'who', 'done'].indexOf(step);
                        return (
                            <li key={k} className="flex items-center gap-2">
                                <span className={cx('grid h-7 w-7 place-items-center rounded-full', i < at ? 'bg-brand-700 text-white' : i === at ? 'bg-brand-100 text-brand-800 ring-2 ring-brand-500' : 'bg-slate-100 text-slate-500')}>
                                    {i < at ? <Check className="h-4 w-4" /> : bn(i + 1)}
                                </span>
                                <span className={i === at ? 'text-ink' : 'text-muted'}>{t}</span>
                                {i < 2 && <span className="h-px w-6 bg-line" />}
                            </li>
                        );
                    })}
                </ol>

                {step === 'phone' && (
                    <form onSubmit={sent ? verify : sendCode} className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line sm:p-6">
                        <h1 className="text-[22px] font-bold">NK Health-এ যোগ দিন</h1>
                        <p className="mt-1 text-[15px] text-muted">একটা ফোন নম্বরেই সব — রোগী, ডাক্তার, ফার্মেসি, কমিউনিটি। পাসওয়ার্ড লাগে না।</p>
                        <Field label="মোবাইল নম্বর" className="mt-5">
                            <Input inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setSent(false); setErr(''); }} placeholder="01712-345678" />
                        </Field>
                        {sent && (
                            <Field label="SMS-এ আসা ৬ সংখ্যার কোড" hint={`নমুনা কোড: ${DEMO_OTP}`} className="mt-3">
                                <Input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => { setCode(e.target.value); setErr(''); }} placeholder="______" autoFocus />
                            </Field>
                        )}
                        {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
                        <Button type="submit" className="mt-5 w-full">
                            {sent ? <><ShieldCheck className="h-5 w-5" /> যাচাই করুন</> : <><Phone className="h-5 w-5" /> কোড পাঠান</>}
                        </Button>
                        <p className="mt-4 text-center text-sm text-muted">
                            আগে থেকে অ্যাকাউন্ট আছে? একই নম্বর দিন — নতুন করে কিছু খুলতে হবে না।
                        </p>
                    </form>
                )}

                {step === 'who' && (
                    <form onSubmit={finish} className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line sm:p-6">
                        {existing ? (
                            <div className="mb-4 flex items-center gap-3 rounded-2xl bg-brand-50 p-3 text-sm text-brand-900">
                                <UserRound className="h-5 w-5 shrink-0" />
                                <span>আপনার অ্যাকাউন্ট আছে ({existing.memberCode})। শুধু বাছুন, আর কী চালু করবেন।</span>
                            </div>
                        ) : (
                            <h1 className="text-[22px] font-bold">আপনি কে?</h1>
                        )}
                        <p className="text-[15px] text-muted">{existing ? '' : 'যেটা বেশি করেন সেটা বাছুন — পরে এক চাপে বাকিগুলোও চালু করা যায়।'}</p>
                        <div role="radiogroup" aria-label="আপনি কে" className="mt-4 grid grid-cols-2 gap-2">
                            {PORTALS.filter((x) => x.key !== 'rural').map((x) => {
                                const Icon = PORTAL_ICON[x.key];
                                const on = portal === x.key;
                                const had = existing?.roles.some((r) => r.portal === x.key || (x.key === 'doctor' && r.portal === 'rural'));
                                const label = x.key === 'patient' ? 'রোগী, পরিবার বা সাধারণ মানুষ' : x.key === 'doctor' ? 'ডাক্তার / চিকিৎসক' : x.bn;
                                return (
                                    <button
                                        key={x.key}
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        aria-label={label}
                                        onClick={() => { setPortal(x.key); setInfo({}); setErr(''); }}
                                        className={cx('press flex min-h-16 items-center gap-2.5 rounded-2xl p-3 text-left ring-1', on ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-line hover:ring-brand-300', x.key === 'patient' && 'col-span-2')}
                                    >
                                        <Icon className={cx('h-6 w-6 shrink-0', on ? 'text-brand-700' : 'text-slate-500')} />
                                        <span className="min-w-0">
                                            <span className="block text-[15px] font-semibold leading-tight">{label}</span>
                                            {had && <span className="text-[11px] text-emerald-700">চালু আছে</span>}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* one doctor door, then the type: it decides the paper's name, who verifies and what may be written;
                            chamber / online / home visit are settings for every type */}
                        {dt && (
                            <div className="mt-4 rounded-2xl bg-canvas p-3 ring-1 ring-line">
                                <div className="text-sm font-semibold">কোন ধরনের চিকিৎসক?</div>
                                <div role="radiogroup" aria-label="কোন ধরনের চিকিৎসক" className="mt-2 flex flex-wrap gap-2">
                                    {DOCTOR_TYPES.map((t) => (
                                        <button key={t.k} type="button" role="radio" aria-checked={dtype === t.k} onClick={() => { setDtype(t.k); setInfo({}); setErr(''); }} className={cx('min-h-10 rounded-xl px-3 text-sm font-medium ring-1', dtype === t.k ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-line')}>
                                            {t.bn}
                                        </button>
                                    ))}
                                </div>
                                <p className="mt-2 text-xs leading-relaxed text-muted">
                                    কাগজের নাম: <b>{dt.paper}</b>
                                    {dt.k === 'rural' && ' — সব ওষুধ লিখতে পারবেন; প্রেসক্রিপশনের বা নিয়ন্ত্রিত ওষুধে সতর্কবার্তা আসবে, ফার্মাসিস্ট দেখে দেবেন'}
                                    । চেম্বার, অনলাইন বা বাসায় গিয়ে রোগী দেখা — পরে সেটিং থেকে চালু করবেন।
                                </p>
                            </div>
                        )}

                        <div className="mt-4 space-y-3">
                            {!existing && (
                                <>
                                    <Field label="আপনার নাম">
                                        <Input value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} placeholder="যেমন: রহিমা বেগম" autoComplete="name" />
                                    </Field>
                                    <Field label="এলাকা" hint="কাছের ডাক্তার, দোকান আর এলাকার খবর দেখাতে — না পেলে নিজের গ্রাম / বাজার যোগ করুন">
                                        {/* the one location tree (lib/locations.js) — any language / spelling; new places go to Admin */}
                                        <LocationPick value={areaId} allowCreate by={name || 'নতুন ব্যবহারকারী'} onChange={(id, row) => { setAreaId(id); setArea(row?.node?.name || findLocation(st.adm_locations, id)?.node.name || area); setErr(''); }} />
                                    </Field>
                                </>
                            )}
                            {p.ask.map((f) => (
                                <Field key={f.k} label={f.bn}>
                                    {f.k === 'specialty' ? (
                                        // one or more departments from the one list (not free text — search and follow-up use it)
                                        <DeptPicker value={info.specialties || []} skip={['Dental']} onChange={(v) => { setInfo({ ...info, specialties: v, specialty: v.map(deptBn).join(', ') }); setErr(''); }} />
                                    ) : (
                                    <Input value={info[f.k] || ''} onChange={(e) => { setInfo({ ...info, [f.k]: e.target.value }); setErr(''); }} placeholder={f.ph} />
                                    )}
                                </Field>
                            ))}
                            {/* supplier: what pharmacies search by (owner 2026-11-25) — companies from Admin's one list, delivery
                                areas from the one location tree (LocationPick — any level; an upazila covers every area inside it) */}
                            {role === 'supplier' && (
                                <>
                                    <Field label="কোন কোম্পানির ওষুধ দেন" hint="ফার্মেসি এই নাম দিয়েই আপনাকে খুঁজে পাবে">
                                        <CompanyPick value={info.companies || []} onChange={(v) => { setInfo({ ...info, companies: v }); setErr(''); }} />
                                    </Field>
                                    <Field label="কোন এলাকায় মাল দেন" hint="এসব এলাকার দোকান “আমার এলাকায় দেয়” খুঁজলে আপনাকে পাবে">
                                        {/* any level — a whole upazila / district covers every area inside it */}
                                        <LocationPick
                                            multiple
                                            aria-label="কোন এলাকায় মাল দেন"
                                            value={info.deliversToIds || [areaId]}
                                            onChange={(ids) => { setInfo({ ...info, deliversToIds: ids, deliversTo: ids.map((id) => findLocation(st.adm_locations, id)?.node.name).filter(Boolean) }); setErr(''); }}
                                        />
                                    </Field>
                                </>
                            )}
                            {/* the partner who brought the shop (link / QR, or typed) — the shop stays in their name */}
                            {role === 'pharmacy' && (refPartner ? (
                                <div className="flex items-center gap-2 rounded-2xl bg-violet-50 px-3 py-2 text-sm text-violet-900 ring-1 ring-violet-200">
                                    <span className="min-w-0 flex-1">পার্টনার: <b>{refPartner.name}</b> · <span className="font-mono">{refPartner.code}</span></span>
                                    <button type="button" aria-label="পার্টনার বাদ দিন" onClick={() => { setRefOff(true); setErr(''); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl hover:bg-violet-100">
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            ) : (
                                <Field label="পার্টনার কোড (ঐচ্ছিক)" hint={typedPartner ? `পার্টনার: ${typedPartner.name}` : ptnCode.trim() ? 'এই কোডে কোনো পার্টনার নেই' : 'কোনো পার্টনার দোকানে এসে বুঝিয়ে দিলে তাঁর কোড লিখুন'}>
                                    <Input value={ptnCode} onChange={(e) => { setPtnCode(e.target.value); setErr(''); }} placeholder="যেমন: PTN-RP-0142" autoCapitalize="characters" />
                                </Field>
                            ))}
                        </div>
                        <div className="mt-4 rounded-2xl bg-canvas p-3 text-sm">
                            <div className="font-medium">যা ফ্রিতে পাবেন</div>
                            <div className="text-muted">{p.free}</div>
                            {p.check && <div className="mt-1 text-xs text-amber-800">{p.check} — ততক্ষণ পেজে "যাচাই চলছে" লেখা থাকবে।</div>}
                        </div>
                        {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
                        <Button type="submit" className="mt-5 w-full">{existing ? 'চালু করুন' : 'অ্যাকাউন্ট খুলুন'} <ArrowRight className="h-5 w-5" /></Button>
                    </form>
                )}

                {step === 'done' && done && (
                    <div className="rounded-3xl bg-white p-5 text-center shadow-card ring-1 ring-line sm:p-6">
                        <CircleCheck className="mx-auto h-14 w-14 text-emerald-600" />
                        <h1 className="mt-2 text-[22px] font-bold">সব তৈরি</h1>
                        <ul className="mx-auto mt-4 max-w-xs space-y-2 text-left text-[15px]">
                            <li className="flex gap-2"><Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> NK অ্যাকাউন্ট · {memberCodeOf(fmt(d))}</li>
                            <li className="flex gap-2"><Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> {p.page ? 'কমিউনিটিতে আপনার পেজ' : 'কমিউনিটি প্রোফাইল'} — নিজে থেকে তৈরি</li>
                            <li className="flex gap-2"><Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> {p.bn}: {p.free}</li>
                            {done.partner?.status === 'linked' && <li className="flex gap-2"><Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> পার্টনার: {done.partner.name} — দরকারে তিনি সাহায্য করবেন</li>}
                        </ul>
                        {done.partner?.status === 'taken' && <p className="mt-3 text-sm text-amber-800">এই দোকান আগেই অন্য পার্টনারের নামে আছে — কিছু বদলানো হয়নি।</p>}
                        {done.partner?.status === 'old' && <p className="mt-3 text-sm text-amber-800">এই দোকান আগে থেকেই চালু — পার্টনার কোড যোগ হয়নি।</p>}
                        {p.check && <p className="mt-3 text-sm text-amber-800">{p.check}। হলে টিক বসবে, জানিয়ে দেওয়া হবে।</p>}
                        {/* a patient's first real job is the prescription → reminders start (first 5 minutes, owner 2026-11-26) */}
                        {portal === 'patient' && (
                            <Button size="lg" className="mt-5 w-full" onClick={() => (st.acc_use(done.accountId, role, true), navigate('/patient/rx?upload=1'))}>
                                প্রেসক্রিপশনের ছবি দিন — ওষুধের সময় মনে করাবো <ArrowRight className="h-5 w-5" />
                            </Button>
                        )}
                        <Button className={portal === 'patient' ? 'mt-2 w-full' : 'mt-5 w-full'} variant={portal === 'patient' ? 'outline' : undefined} onClick={go}>
                            {portal === 'pharmacy' ? 'দোকান সাজান (৫ মিনিট)' : portal === 'patient' ? 'পরে — হোমে যান' : `${p.short} পাতায় যান`} <ArrowRight className="h-5 w-5" />
                        </Button>
                        <Link to={pageUrl(done.comKey)} className="mt-2 flex h-11 items-center justify-center rounded-xl text-[15px] font-medium text-brand-700 hover:bg-brand-50">
                            কমিউনিটিতে আমার {p.page ? 'পেজ' : 'প্রোফাইল'} দেখুন
                        </Link>
                        <p className="mt-3 text-xs text-muted">অন্য কিছুও করেন (যেমন ডাক্তার হয়েও রোগী)? "আমি" পাতা থেকে এক চাপে চালু করুন — নতুন অ্যাকাউন্ট লাগবে না।</p>
                    </div>
                )}
            </div>
        </LandingShell>
    );
}
