// Public "ডাক্তার খুঁজুন" — /doctors on the main site (no login, Google-findable). The one place most patients will start.
// Learned from the directories people already use (bestdoctor.bd, MediGhor): show every chamber with its days, hours and
// fee, the BM&DC check, no paid ranking — and do NOT hide phone / hours behind a login. What they don't have, we add:
// the next free time, today's live serial, and a serial in one step from the doctor's page (lib/booking.js engine).
// Filters: words (name / specialty / area / what it treats), specialty chips, area, "আজ বসেন", "অনলাইনে দেখেন", fee.
// Order (never paid): sitting today → soonest free → years in practice. URL keeps the search (?q=&sp=&area=…) to share.

import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BadgeCheck, CalendarClock, MapPin, PhoneCall, Search, Video, Building2, Store, ArrowRight, X } from 'lucide-react';
import { LandingShell, useT } from './parts';
import { Chip } from './publicUi';
import { SPECIALTY_FULL, WeekChips } from './DoctorProfile';
import { chamberFee, chamberFeeRange, chamberFeeText, chamberPlan, isOnline, nextVisit, takesOnline, whenText } from '../lib/booking';
import { chamberDayOf, queueOf } from '../mock/slices/chamberDay';
import { cx, digits, taka } from '../lib/format';
import { alsoLine, inSpecialty, specsOf, SPECIALTY_BN } from '../lib/careEngine';
import { treatsOf } from '../lib/doctorProfile';
import { areaBn } from '../lib/names';
import { doctorAutoServices, doctorKey, servicesOf } from '../lib/profile';
import { pickListOf } from '../lib/pickLists';

const FEE_CAPS = [
    { v: '', bn: 'যেকোনো ফি' },
    { v: '500', bn: '৳৫০০ পর্যন্ত' },
    { v: '1000', bn: '৳১,০০০ পর্যন্ত' },
];
const areaOf = (ch) => String(ch.address || '').split(',')[0].trim();
// one quiet colour per department (the signboard band) — helps the eye group a long list
const BAND = { Medicine: 'border-t-brand-600', Pediatrics: 'border-t-sky-500', Gynecology: 'border-t-rose-500', Dermatology: 'border-t-amber-500', Cardiology: 'border-t-red-600', Ophthalmology: 'border-t-violet-500', Orthopedics: 'border-t-slate-500', 'General Physician': 'border-t-emerald-500', Surgery: 'border-t-indigo-500' };
const bandOf = (sp) => BAND[sp] || 'border-t-brand-600';
const todayKey = () => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
const sitsToday = (doc, ch) => (chamberPlan(doc, ch).weekly?.[todayKey()] || []).length > 0;
const norm = (s) => String(s || '').toLowerCase();

export default function DoctorFinder() {
    const st = useT();
    const { doctors = [], appointments = [] } = st;
    const [sp, setSp] = useSearchParams();
    const q = sp.get('q') || '';
    const spec = sp.get('sp') || '';
    const area = sp.get('area') || '';
    const today = sp.get('today') === '1';
    const online = sp.get('online') === '1';
    const female = sp.get('female') === '1'; // many women want a woman doctor (gynae, skin, children) — a real filter
    const cap = sp.get('fee') || '';
    const service = sp.get('service') || '';
    // each doctor's services (auto + their own picks) — the same list their profile shows
    const servicesOfDoc = (d) => servicesOf(st, doctorKey(d.id), doctorAutoServices(d, takesOnline(d)));
    const set = (k, v) => {
        const n = new URLSearchParams(sp);
        if (v) n.set(k, v);
        else n.delete(k);
        setSp(n, { replace: true });
    };

    // public list = on-app, real doctors (rural providers live in the community / pharmacy flows); the tick only when BM&DC was checked
    const all = useMemo(() => doctors.filter((d) => d.type !== 'provider' && !d.offApp), [doctors]);
    const specs = [...new Set(all.flatMap(specsOf))];
    const areas = [...new Set(all.flatMap((d) => d.chambers.filter((c) => !isOnline(c)).map(areaOf)))].filter(Boolean).sort();

    // "কম ফিতে / সস্তা" = cheapest first, not a word to match (every doctor with a follow-up fee has "কম ফিতে ফলো-আপ")
    const CHEAP = /কম\s*(ফি(তে|র)?|খরচে?|দামে?)|সস্তায়?|cheap/gi;
    const cheap = new RegExp(CHEAP.source, 'i').test(q);
    const words = q.replace(CHEAP, ' ').trim();
    const feeOf = (d) => chamberFeeRange(d)?.min ?? d.fees?.video ?? 9999;
    const rows = all
        .map((d) => {
            const places = d.chambers.filter((c) => !isOnline(c));
            const next = nextVisit(d, appointments);
            const todayHere = places.filter((c) => sitsToday(d, c) && chamberDayOf(st, c.id).status !== 'off');
            const live = todayHere.map((c) => ({ c, q: queueOf(st, d.id, c.id) })).find((x) => x.q.some((a) => a.status === 'in'));
            return { d, places, next, todayHere, live };
        })
        .filter(({ d, places }) => {
            if (spec && !inSpecialty(d, spec)) return false; // any of the doctor's departments
            if (area && !places.some((c) => areaOf(c) === area)) return false;
            if (online && !takesOnline(d)) return false;
            if (female && d.gender !== 'F') return false;
            if (service && !servicesOfDoc(d).includes(service)) return false;
            if (cap && (chamberFeeRange(d)?.min ?? d.fees?.video ?? 0) > Number(cap)) return false;
            if (words) {
                // Bangla or English words both work ("মিরপুর" finds "Mirpur 10")
                // every department + the doctor's own "যা যা দেখেন" words (ডাক্তার নিজে লিখলে সেটাই খোঁজে আসে)
                const hay = norm([d.name, ...specsOf(d), ...specsOf(d).map((k) => `${SPECIALTY_FULL[k] || ''} ${SPECIALTY_BN[k] || ''}`), d.degrees, ...treatsOf(d), ...(d.jobs || []).map((j) => j.place), ...servicesOfDoc(d), ...places.map((c) => `${c.name} ${c.address} ${areaBn(c.address)}`)].join(' '));
                if (!norm(words).split(/\s+/).every((w) => hay.includes(w))) return false;
            }
            return true;
        })
        .filter((r) => !today || r.todayHere.length)
        .sort((a, b) => (cheap ? feeOf(a.d) - feeOf(b.d) : 0) || (b.todayHere.length ? 1 : 0) - (a.todayHere.length ? 1 : 0) || (a.next ? new Date(a.next.iso) : Infinity) - (b.next ? new Date(b.next.iso) : Infinity) || (b.d.experience || 0) - (a.d.experience || 0));

    const anyFilter = q || spec || area || today || online || cap || female || service;
    return (
        <LandingShell title={['ডাক্তার খুঁজুন', 'Find a doctor']}>
            <section className="border-b border-line/70 bg-gradient-to-b from-brand-50/70 to-canvas">
                <div className="mx-auto max-w-6xl px-4 pb-6 pt-8 sm:pt-12">
                    <h1 className="font-display text-[2rem] leading-tight text-ink sm:text-[2.6rem]">ডাক্তার খুঁজুন</h1>
                    <p className="mt-2 max-w-2xl text-[15px] text-slate-600">কোন চেম্বারে কবে বসেন, কত ফি, পরের খালি সময় — সব খোলা, লগইন লাগে না। সিরিয়াল নিন মোবাইল নম্বর দিয়েই।</p>
                    <label className="mt-5 flex h-14 items-center gap-2 rounded-2xl bg-white px-4 shadow-sm ring-1 ring-line focus-within:ring-2 focus-within:ring-brand-500">
                        <Search className="h-5 w-5 shrink-0 text-brand-700" />
                        <input value={q} onChange={(e) => set('q', e.target.value)} placeholder="নাম, বিশেষজ্ঞ, এলাকা বা সমস্যা — যেমন: শিশুর জ্বর মিরপুর" aria-label="ডাক্তার খুঁজুন" className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
                        {q && (
                            <button type="button" onClick={() => set('q', '')} aria-label="মুছুন" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </label>
                    <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
                        <Chip on={!spec} onClick={() => set('sp', '')}>
                            সব বিশেষজ্ঞ
                        </Chip>
                        {specs.map((s) => (
                            <Chip key={s} on={spec === s} onClick={() => set('sp', spec === s ? '' : s)}>
                                {SPECIALTY_FULL[s] || SPECIALTY_BN[s] || s}
                            </Chip>
                        ))}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <select value={area} onChange={(e) => set('area', e.target.value)} aria-label="এলাকা" className="h-10 rounded-xl border border-line bg-white px-3 text-sm">
                            <option value="">সব এলাকা</option>
                            {areas.map((a) => (
                                <option key={a} value={a}>
                                    {areaBn(a) || a}
                                </option>
                            ))}
                        </select>
                        <Chip on={today} onClick={() => set('today', today ? '' : '1')}>
                            আজ বসেন
                        </Chip>
                        <Chip on={online} onClick={() => set('online', online ? '' : '1')}>
                            <Video className="mr-1 inline h-3.5 w-3.5" /> অনলাইনে দেখেন
                        </Chip>
                        <Chip on={female} onClick={() => set('female', female ? '' : '1')}>
                            মহিলা ডাক্তার
                        </Chip>
                        <select value={service} onChange={(e) => set('service', e.target.value)} aria-label="সেবা" className={cx('h-10 rounded-xl border px-3 text-sm', service ? 'border-ink bg-ink text-white' : 'border-line bg-white')}>
                            <option value="">সেবা: সব</option>
                            {[...new Set([...pickListOf(st, 'profile.doctorServices'), 'অনলাইনে ভিডিও / অডিও পরামর্শ', 'রিপোর্ট দেখে লিখে পরামর্শ', 'কম ফিতে ফলো-আপ', 'বাসায় গিয়ে দেখেন'])].map((x) => (
                                <option key={x} value={x}>
                                    {x}
                                </option>
                            ))}
                        </select>
                        <select value={cap} onChange={(e) => set('fee', e.target.value)} aria-label="ফি" className="h-10 rounded-xl border border-line bg-white px-3 text-sm">
                            {FEE_CAPS.map((f) => (
                                <option key={f.v} value={f.v}>
                                    {f.bn}
                                </option>
                            ))}
                        </select>
                        {anyFilter && (
                            <button type="button" onClick={() => setSp({}, { replace: true })} className="text-sm font-medium text-brand-700 underline">
                                সব মুছুন
                            </button>
                        )}
                    </div>
                </div>
            </section>

            <section className="mx-auto max-w-6xl px-4 py-6">
                <p className="mb-3 text-sm text-muted">
                    {digits(rows.length, 'bn')} জন ডাক্তার · {cheap ? 'কম ফি আগে' : 'আগে যাঁরা আজ বসেন, তারপর যাঁর আগে খালি'} — টাকা দিয়ে কেউ ওপরে আসেন না
                </p>
                {!rows.length && (
                    <div className="rounded-3xl border border-dashed border-line bg-white p-8 text-center">
                        <div className="font-semibold">এই খোঁজে কোনো ডাক্তার পাওয়া যায়নি</div>
                        <p className="mt-1 text-sm text-muted">কম শব্দে খুঁজুন বা ফিল্টার মুছুন।</p>
                    </div>
                )}
                <ul className="grid gap-3 md:grid-cols-2">
                    {rows.map(({ d, places, next, todayHere, live }) => {
                        const callCh = (todayHere.length ? todayHere : places).find((c) => c.serialPhone);
                        return (
                            // a chamber signboard: the specialty's colour band on top, the name in the book font
                            <li key={d.id} className={cx('flex flex-col overflow-hidden rounded-3xl border border-line border-t-[6px] bg-white p-4 shadow-sm', bandOf(d.specialty))}>
                                <Link to={`/d/${d.id}`} className="flex items-start gap-3">
                                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-lg font-bold text-brand-800">{d.name.replace(/^Dr\.?\s*/i, '').slice(0, 1)}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="font-display flex flex-wrap items-center gap-1.5 text-[1.3rem] leading-tight">
                                            {d.name} {d.verified && <BadgeCheck className="h-4 w-4 text-brand-600" aria-label="BM&DC যাচাই করা" />}
                                        </span>
                                        <span className="block text-sm text-slate-700">{SPECIALTY_FULL[d.specialty] || d.specialty}</span>
                                        {alsoLine(d) && <span className="block truncate text-xs text-slate-600">{alsoLine(d)}</span>}
                                        <span className="block truncate text-xs text-muted">
                                            {d.degrees}
                                            {d.bmdc ? ` · BM&DC ${d.bmdc}${d.verified ? '' : ' (যাচাই চলছে)'}` : ''}
                                            {d.experience ? ` · ${digits(d.experience, 'bn')} বছর` : ''}
                                        </span>
                                    </span>
                                </Link>
                                {/* where: each place with its own days and fee — the thing people call around to find out */}
                                <ul className="mt-3 space-y-2">
                                    {places.slice(0, 3).map((c) => (
                                        <li key={c.id} className="rounded-2xl bg-slate-50 p-2.5">
                                            <div className="flex items-start gap-2 text-sm">
                                                {c.pharmacyId ? <Store className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" /> : <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />}
                                                <span className="min-w-0 flex-1">
                                                    <span className="block font-medium">{c.name}</span>
                                                    <span className="flex items-center gap-1 text-xs text-muted">
                                                        <MapPin className="h-3 w-3" /> {c.address} · {digits(c.time, 'bn')}
                                                    </span>
                                                </span>
                                                <span className="shrink-0 font-semibold tabular-nums">{taka(chamberFee(d, c))}</span>
                                            </div>
                                            <WeekChips doc={d} ch={c} className="mt-1.5" />
                                        </li>
                                    ))}
                                    {takesOnline(d) && (
                                        <li className="flex items-center gap-2 rounded-2xl bg-sky-50 p-2.5 text-sm text-sky-900">
                                            <Video className="h-4 w-4 shrink-0" /> <span className="flex-1">অনলাইনে ভিডিও / অডিও</span>
                                            <span className="font-semibold tabular-nums">{taka(d.fees?.video || 0)}</span>
                                        </li>
                                    )}
                                </ul>
                                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                                    {live ? (
                                        <Link to={`/q/${live.c.id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800 ring-1 ring-emerald-200">
                                            <span className="pulse-ring h-2 w-2 rounded-full bg-emerald-500" /> এখন {digits(live.q.find((a) => a.status === 'in').serial, 'bn')} চলছে · {live.c.name}
                                        </Link>
                                    ) : (
                                        <span className={cx('inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1', next ? 'bg-brand-50 text-brand-800' : 'bg-slate-50 text-muted')}>
                                            <CalendarClock className="h-4 w-4" /> {next ? `পরের খালি: ${whenText(next.iso)}${next.online ? ' · অনলাইনে' : ` · ${next.ch?.name || ''}`}` : 'সামনে খালি নেই'}
                                        </span>
                                    )}
                                </div>
                                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                                    <Link to={`/d/${d.id}`} className="press inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white">
                                        সিরিয়াল নিন · প্রোফাইল <ArrowRight className="h-4 w-4" />
                                    </Link>
                                    {callCh && (
                                        <a href={`tel:${callCh.serialPhone}`} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-brand-800 ring-1 ring-line" aria-label={`${callCh.name}-এ ফোন করে সিরিয়াল`}>
                                            <PhoneCall className="h-4 w-4" /> ফোনে
                                        </a>
                                    )}
                                </div>
                                {places.length > 1 && <p className="mt-2 text-[11px] text-muted">চেম্বার ফি: {chamberFeeText(d)} — জায়গা অনুযায়ী আলাদা</p>}
                            </li>
                        );
                    })}
                </ul>
            </section>
        </LandingShell>
    );
}

