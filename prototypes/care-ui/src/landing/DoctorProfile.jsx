// Public doctor profile — /d/:doctorId (no login). The link a doctor shares on Facebook / WhatsApp / the chamber board.
// Shows who the doctor is (BMDC checked), what they treat, where and when they sit (next free time from the same booking
// engine as every booker — lib/booking.js), the clinic's live serial when it is running, plain promises (refund if the
// doctor does not join, follow-up fee, audio fallback) and one action: "সিরিয়াল নিন" → the patient app booking sheet.
// People who can't book on a phone are told the pharmacy where the doctor sits will book for them.
// Chamber serial WITHOUT login: phone + names (ui/SerialPeople, public mode — never shows who is on a phone), one or
// several, people without a phone of their own too; or call the chamber's serial number (desk / assistant).
// Real build: GET /api/v1/public/doctors/{slug} (cached, SEO meta + JSON-LD Physician); slug = name + short id.

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Modal } from '../ui/kit';
import SerialPeople, { emptyPeople, peopleCount, peopleOf } from '../ui/SerialPeople';
import { fullPhone } from '../lib/contact';
import { BadgeCheck, CalendarClock, Clock, Languages, MapPin, PhoneCall, RotateCcw, Share2, ShieldCheck, Star, Store, Stethoscope, Video, Wifi, ArrowRight, Building2 } from 'lucide-react';
import { LandingShell, useT } from './parts';
import { cx, taka, digits } from '../lib/format';
import { MIN_REVIEWS } from '../lib/facilities';
import { bookingDays, isOnline, nextVisit, serialArrive, takesOnline, whenText, chamberFee, chamberFeeRange, chamberFeeText, chamberPlan } from '../lib/booking';

const WEEK = [['Sat', 'শনি'], ['Sun', 'রবি'], ['Mon', 'সোম'], ['Tue', 'মঙ্গল'], ['Wed', 'বুধ'], ['Thu', 'বৃহ'], ['Fri', 'শুক্র']];
/** 7 day chips: the days the doctor sits at this place filled, today outlined (online = every listed day). */
export function WeekChips({ doc, ch, className }) {
    const weekly = chamberPlan(doc, ch).weekly || {};
    const today = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
    return (
        <div className={cx('mt-1.5 flex flex-wrap gap-1', className)} aria-label="কোন কোন দিন বসেন">
            {WEEK.map(([k, bn]) => {
                const on = (weekly[k] || []).length > 0;
                return (
                    <span key={k} className={cx('grid h-7 min-w-9 place-items-center rounded-lg px-1.5 text-xs font-medium', on ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-400', k === today && 'ring-2 ring-amber-400 ring-offset-1')}>
                        {bn}
                    </span>
                );
            })}
        </div>
    );
}
import { chamberDayOf, queueOf, isWaiting, paceOf } from '../mock/slices/chamberDay';
import { currentJobs, jobLine, treatsOf } from '../lib/doctorProfile';
import CareerTimeline from '../ui/CareerTimeline';
import { alsoLine } from '../lib/careEngine';
import { doctorAutoServices, doctorKey, seen, servicesOf } from '../lib/profile';

export const SPECIALTY_FULL = { Dental: 'দন্ত চিকিৎসা (দাঁত ও মাড়ি)', Pediatrics: 'শিশু বিশেষজ্ঞ', Medicine: 'মেডিসিন বিশেষজ্ঞ', 'General Physician': 'জেনারেল ফিজিশিয়ান', Gynecology: 'গাইনি ও প্রসূতি বিশেষজ্ঞ', Dermatology: 'চর্মরোগ বিশেষজ্ঞ', Cardiology: 'হৃদরোগ বিশেষজ্ঞ', Ophthalmology: 'চক্ষু বিশেষজ্ঞ', Orthopedics: 'হাড় ও জোড়া বিশেষজ্ঞ', Surgery: 'সার্জন' };

// "যা যা দেখেন" lives in lib/doctorProfile.js (one list; the doctor can set their own) — re-exported for old imports.
export { TREATS } from '../lib/doctorProfile';

/** Lowest first-visit fee ("৳X থেকে") — chamber / video / audio / written review; never the follow-up fee. */
export function fromFee(doc) {
    const f = doc?.fees || {};
    const online = takesOnline(doc);
    const list = [doc?.chambers?.some((c) => !isOnline(c)) && chamberFeeRange(doc)?.min, online && f.video, online && (f.audio ?? f.video), online && f.review].filter((v) => typeof v === 'number');
    return list.length ? Math.min(...list) : null;
}

const initials = (name = '') => name.replace(/^Dr\.?\s*/i, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/** First bookable day of one place: { day, label } — "আজ সন্ধ্যা ৬টা থেকে · ৮টা সিরিয়াল খালি" / "কাল সকাল ১০:১৫". */
function nextOf(doc, ch, appointments) {
    for (const d of bookingDays(doc, ch, appointments)) {
        if (d.leave || !d.free) continue;
        if (d.mode === 'serial') return { iso: serialArrive(d), text: `${whenText(serialArrive(d))} থেকে · ${digits(d.left, 'bn')}টা সিরিয়াল খালি` };
        const s = d.slots.find((x) => !x.taken);
        if (s) return { iso: s.iso, text: `${whenText(s.iso)} · ${digits(d.free, 'bn')}টা সময় খালি` };
    }
    return null;
}

export default function DoctorProfile() {
    const { doctorId } = useParams();
    const st = useT();
    const { doctors = [], appointments = [], notify, L } = st;
    const navigate = useNavigate();
    const doc = doctors.find((d) => d.id === doctorId && d.type !== 'provider' && !d.offApp);
    const [quick, setQuick] = useState(null); // { ch, iso } — serial by phone number, no login

    if (!doc)
        return (
            <LandingShell title={['ডাক্তার পাওয়া যায়নি', 'Doctor not found']}>
                <div className="mx-auto max-w-md px-4 py-20 text-center">
                    <Stethoscope className="mx-auto h-10 w-10 text-brand-600" />
                    <p className="mt-3 text-lg">এই লিংকে কোনো ডাক্তার নেই।</p>
                    <Link to="/doctors" className="press mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-brand-700 px-5 font-medium text-white">
                        ডাক্তার খুঁজুন <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
            </LandingShell>
        );

    const places = doc.chambers.filter((c) => !isOnline(c));
    const online = takesOnline(doc) ? doc.chambers.find(isOnline) : null;
    const next = nextVisit(doc, appointments);
    const spec = SPECIALTY_FULL[doc.specialty] || doc.specialty;
    // the doctor's own profile answers (doctor portal → প্রোফাইল → কে কী দেখে) for the public
    const pk = doctorKey(doc.id);
    const show = (section) => seen(st, 'doctor', pk, section, 'public');
    const services = servicesOf(st, pk, doctorAutoServices(doc, takesOnline(doc)));
    const fees = [
        places.length && { k: 'chamber', icon: Building2, label: 'চেম্বারে', fee: chamberFeeRange(doc)?.min ?? 0, text: chamberFeeText(doc) },
        online && doc.fees?.video != null && { k: 'video', icon: Video, label: 'ভিডিও কল', fee: doc.fees.video },
        online && { k: 'audio', icon: PhoneCall, label: 'শুধু অডিও', fee: doc.fees?.audio ?? doc.fees?.video },
        online && doc.fees?.review != null && { k: 'review', icon: Clock, label: 'লিখে পাঠান (রিপোর্ট দেখানো)', fee: doc.fees.review },
    ].filter(Boolean);
    const minFee = fromFee(doc) ?? Math.min(...fees.map((f) => f.fee));
    const book = () => navigate(`/patient/doctors?doctor=${doc.id}`);
    const share = async () => {
        const url = `${window.location.origin}${window.location.pathname}#/d/${doc.id}`;
        try {
            if (navigator.share) await navigator.share({ title: doc.name, text: `${doc.name} · ${spec}`, url });
            else {
                await navigator.clipboard.writeText(url);
                notify('লিংক কপি হয়েছে — WhatsApp বা Facebook-এ পেস্ট করুন', 'success');
            }
        } catch {
            /* the person closed the share sheet */
        }
    };

    return (
        <LandingShell bottomPad title={[`${doc.name} · ${spec}`, `${doc.name} · ${doc.specialty}`]}>
            <div className="mx-auto max-w-6xl px-4 pb-10 pt-4 sm:pt-6">
                <nav className="mb-3 text-sm text-muted" aria-label="পথ">
                    <Link to="/" className="hover:text-brand-700">হোম</Link> <span aria-hidden="true">›</span>{' '}
                    <Link to="/doctors" className="hover:text-brand-700">ডাক্তার</Link> <span aria-hidden="true">›</span> <span className="text-ink">{doc.name}</span>
                </nav>

                <div className="grid gap-5 lg:grid-cols-12 lg:gap-8">
                    {/* ------------ left: who, what, where ------------ */}
                    <div className="stagger space-y-5 lg:col-span-8">
                        {/* Header — styled like the top of a prescription pad */}
                        <section className="overflow-hidden rounded-[1.75rem] border border-line bg-white shadow-card">
                            <div className="rx-paper relative h-24 sm:h-28">
                                <span aria-hidden="true" className="font-display absolute right-5 top-1 select-none text-[5.5rem] leading-none text-brand-700/15 sm:text-[6.5rem]">℞</span>
                                <button type="button" onClick={share} className="press absolute bottom-3 right-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-sm font-medium text-brand-800 ring-1 ring-brand-200 hover:bg-white">
                                    <Share2 className="h-4 w-4" /> প্রোফাইল শেয়ার
                                </button>
                            </div>
                            <div className="px-5 pb-5 sm:px-7 sm:pb-7">
                                <div className="-mt-11 flex items-end gap-3">
                                    <div className="relative">
                                        {doc.photo ? <img src={doc.photo} alt={doc.name} className="h-[5.5rem] w-[5.5rem] rounded-full object-cover ring-4 ring-white" /> : <div className="grid h-[5.5rem] w-[5.5rem] place-items-center rounded-full bg-brand-100 text-2xl font-semibold text-brand-800 ring-4 ring-white">{initials(doc.name)}</div>}
                                        {doc.verified && (
                                            <span className="absolute bottom-1 right-0 grid h-7 w-7 place-items-center rounded-full bg-brand-700 text-white ring-2 ring-white" title="BMDC যাচাই করা">
                                                <BadgeCheck className="h-4 w-4" />
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <h1 className="mt-3 text-[1.9rem] leading-tight text-ink sm:text-[2.3rem]">{doc.name}</h1>
                                <p className="mt-0.5 text-[15px] text-slate-600">{doc.degrees}</p>
                                <p className="mt-1 text-base font-semibold text-brand-800">{spec}</p>
                                {alsoLine(doc) && <p className="text-sm text-slate-600">{alsoLine(doc)}</p>}
                                {show('jobs') && currentJobs(doc).map((j, i) => <p key={i} className="mt-1 text-sm text-slate-700">বর্তমানে: {jobLine(j)}</p>)}

                                <div className="mt-4 flex flex-wrap gap-2">
                                    {/* the "checked" claim only when it was checked; otherwise the number + "যাচাই চলছে" */}
                                    {doc.bmdc &&
                                        (doc.verified ? (
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-sm text-brand-800 ring-1 ring-brand-200">
                                                <ShieldCheck className="h-4 w-4" /> BMDC {doc.bmdc} · যাচাই করা
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-sm text-slate-700 ring-1 ring-line">BMDC {doc.bmdc} · যাচাই চলছে</span>
                                        ))}
                                    {show('experience') && <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-sm text-slate-700 ring-1 ring-line">{digits(doc.experience, 'bn')} বছরের অভিজ্ঞতা</span>}
                                    {show('mobile') && doc.phone && (
                                        <a href={`tel:${doc.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-sm text-slate-700 ring-1 ring-line">
                                            <PhoneCall className="h-4 w-4" /> {digits(doc.phone, 'bn')}
                                        </a>
                                    )}
                                    {/* stars only after MIN_REVIEWS (same rule as labs) — 1–2 reviews can't judge a doctor */}
                                    {doc.rating && (doc.reviews || 0) >= MIN_REVIEWS ? (
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-sm text-amber-900 ring-1 ring-amber-200">
                                            <Star className="h-4 w-4 fill-current" /> {digits(doc.rating, 'bn')} · {digits(doc.reviews, 'bn')} জন রোগী
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-sm text-slate-700 ring-1 ring-line">নতুন — রিভিউ কম</span>
                                    )}
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-sm text-slate-700 ring-1 ring-line">
                                        <Languages className="h-4 w-4" /> {doc.languages.join(', ')}
                                    </span>
                                </div>
                                {doc.verified && doc.bmdc && (
                                    <p className="mt-4 text-[13px] leading-relaxed text-muted">
                                        যোগ দেওয়ার আগে NKPharmix এই ডাক্তারের BMDC রেজিস্ট্রেশন সরকারি রেজিস্টারে মিলিয়ে দেখেছে।
                                    </p>
                                )}
                            </div>
                        </section>

                        {/* What they treat */}
                        {treatsOf(doc).length > 0 && (
                            <section className="rounded-[1.5rem] border border-line bg-white p-5 shadow-card sm:p-6">
                                <h2 className="text-lg font-semibold">যা যা দেখেন</h2>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {treatsOf(doc).map((t) => (
                                        <span key={t} className="rounded-xl bg-canvas px-3 py-2 text-[15px] ring-1 ring-line">{t}</span>
                                    ))}
                                </div>
                            </section>
                        )}

                        {/* what they offer (the doctor's profile services: auto + picked from Admin's list) */}
                        {services.length > 0 && (
                            <section className="rounded-[1.5rem] border border-line bg-white p-5 shadow-card sm:p-6">
                                <h2 className="text-lg font-semibold">যেসব সেবা দেন</h2>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {services.map((t) => (
                                        <span key={t} className="rounded-xl bg-brand-50 px-3 py-2 text-[15px] text-brand-900 ring-1 ring-brand-100">{t}</span>
                                    ))}
                                </div>
                            </section>
                        )}

                        {(doc.education?.length > 0 || doc.jobs?.length > 0 || doc.trainings?.length > 0) && (
                            <section className="space-y-4 rounded-[1.5rem] border border-line bg-white p-5 shadow-card sm:p-6">
                                {(doc.education?.length > 0 || (show('jobs') && doc.jobs?.length > 0)) && (
                                    <div>
                                        <h2 className="text-lg font-semibold">{show('jobs') ? 'শিক্ষা ও কর্মজীবন' : 'শিক্ষা'}</h2>
                                        {/* কর্মস্থল hidden by the doctor → only the education years */}
                                        <CareerTimeline doctor={show('jobs') ? doc : { ...doc, jobs: [] }} className="mt-3" />
                                    </div>
                                )}
                                {doc.trainings?.length > 0 && (
                                    <div>
                                        <h2 className="text-lg font-semibold">প্রশিক্ষণ ও সদস্যপদ</h2>
                                        <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">
                                            {doc.trainings.map((t, i) => <li key={i}>{t}</li>)}
                                        </ul>
                                    </div>
                                )}
                                {/* honest: only the registration is checked by us; the rest is what the doctor wrote */}
                                <p className="border-t border-line pt-3 text-xs text-muted">
                                    ডাক্তারের নিজের দেওয়া তথ্য{doc.bmdc ? ' — শুধু BMDC নম্বর আমরা যাচাই করেছি' : ''}।
                                </p>
                            </section>
                        )}

                        {/* Where & when */}
                        <section className="rounded-[1.5rem] border border-line bg-white p-5 shadow-card sm:p-6">
                            <h2 className="text-lg font-semibold">কোথায়, কখন বসেন</h2>
                            <ul className="mt-3 space-y-3">
                                {[...places, ...(online ? [online] : [])].map((ch) => {
                                    const net = isOnline(ch);
                                    const nx = nextOf(doc, ch, appointments);
                                    // every chamber — the doctor's own or a pharmacy's — has the same live line today
                                    const today = !net ? chamberDayOf(st, ch.id) : null;
                                    const q = !net ? queueOf(st, doc.id, ch.id) : [];
                                    const live = today?.status === 'arrived';
                                    const inside = q.find((a) => a.status === 'in');
                                    const waiting = q.filter(isWaiting).length;
                                    const showQ = !net && today.status !== 'off' && (live || inside || waiting > 0); // all seen → nothing to track
                                    const Icon = net ? Video : ch.pharmacyId ? Store : Building2;
                                    return (
                                        <li key={ch.id} className="lift rounded-2xl border border-line p-4">
                                            <div className="flex items-start gap-3">
                                                <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', net ? 'bg-sky-50 text-sky-700' : 'bg-brand-50 text-brand-700')}>
                                                    <Icon className="h-5 w-5" />
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                        <span className="font-semibold">{net ? 'অনলাইনে (ভিডিও / অডিও)' : ch.name}</span>
                                                        {live && (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
                                                                <span className="pulse-ring h-2 w-2 rounded-full bg-emerald-500" /> এখন বসছেন
                                                            </span>
                                                        )}
                                                    </div>
                                                    {!net && (
                                                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted">
                                                            <span className="inline-flex items-center gap-1">
                                                                <MapPin className="h-3.5 w-3.5" /> {ch.address}
                                                            </span>
                                                            {/* directions — the first thing people ask on the phone */}
                                                            <a href={ch.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${ch.lat},${ch.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${ch.name} ${ch.address}`)}`} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline decoration-brand-200 underline-offset-2">
                                                                ম্যাপে দেখুন
                                                            </a>
                                                        </div>
                                                    )}
                                                    {/* how long a turn usually takes here (from the real call times) — sets expectations */}
                                                    {!net && (() => {
                                                        const p = paceOf(st, doc, ch);
                                                        return p.from !== 'slot' ? <div className="mt-0.5 text-xs text-muted">সাধারণত ~{digits(p.min, 'bn')} মিনিটে একজন রোগী দেখেন</div> : null;
                                                    })()}
                                                    {/* which days at a glance (sitting days filled, today outlined) + hours */}
                                                    <WeekChips doc={doc} ch={ch} />
                                                    <div className="mt-1 text-sm text-slate-700">
                                                        {digits(ch.time, 'bn')} · {ch.mode === 'serial' ? 'সিরিয়াল ধরে' : 'সময় ধরে'}
                                                    </div>
                                                    <div className={cx('mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm', nx ? 'bg-brand-50 text-brand-800' : 'bg-slate-50 text-muted')}>
                                                        <CalendarClock className="h-4 w-4" /> {nx ? `পরের খালি: ${nx.text}` : 'সামনের ক’দিন খালি নেই'}
                                                    </div>
                                                    {!net && nx && ch.mode === 'serial' && (
                                                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                                            {/* booking itself is in the panel (one action per screen) — here only the call */}
                                                            {ch.serialPhone && show('chamberPhone') && (
                                                                <a href={`tel:${ch.serialPhone}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 underline">
                                                                    <PhoneCall className="h-3.5 w-3.5" /> ফোনে: {digits(ch.serialPhone, 'bn')}
                                                                </a>
                                                            )}
                                                        </div>
                                                    )}
                                                    {today?.status === 'off' && <div className="mt-2 text-sm font-medium text-rose-700">আজ এখানে বসবেন না</div>}
                                                    {showQ && (
                                                        <Link to={`/q/${ch.id}`} className="mt-2 block rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900 ring-1 ring-sky-100">
                                                            <span className="block">
                                                                আজ {inside ? `চলছে ${digits(inside.serial, 'bn')} নম্বর` : live ? 'এখনো কাউকে ডাকা হয়নি' : 'ডাক্তার এখনো আসেননি'} · লাইনে {digits(waiting, 'bn')} জন
                                                            </span>
                                                            <span className="mt-0.5 flex items-center gap-1 font-medium text-brand-700">
                                                                আমার সিরিয়াল দেখুন <ArrowRight className="h-3.5 w-3.5" />
                                                            </span>
                                                        </Link>
                                                    )}
                                                </div>
                                                <div className="shrink-0 text-right">
                                                    <div className="text-lg font-semibold tabular-nums">{taka(chamberFee(doc, ch))}</div>
                                                    <div className="text-xs text-muted">ফি</div>
                                                </div>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                            {!online && <p className="mt-3 text-sm text-muted">এই ডাক্তার অনলাইনে রোগী দেখেন না — শুধু চেম্বারে।</p>}
                        </section>

                        {/* Promises */}
                        <section className="rounded-[1.5rem] border border-line bg-white p-5 shadow-card sm:p-6">
                            <h2 className="text-lg font-semibold">দেখানোর নিয়ম</h2>
                            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                                {[
                                    { icon: RotateCcw, t: 'ডাক্তার না এলে পুরো টাকা ফেরত', s: 'যেভাবে দিয়েছিলেন, সেভাবেই ফেরত যাবে।' },
                                    doc.fees?.followup != null && { icon: CalendarClock, t: `${digits(doc.fees.freeWindowDays || 7, 'bn')} দিনের মধ্যে ফলো-আপ ${taka(doc.fees.followup)}`, s: 'রিপোর্ট দেখাতে আবার পুরো ফি লাগবে না।' },
                                    online && { icon: Wifi, t: 'নেট খারাপ হলে অডিওতে', s: 'ভিডিও না চললে শুধু কথা বলেও দেখানো যায়।' },
                                    { icon: ShieldCheck, t: 'প্রেসক্রিপশন ফোনে থাকে', s: 'যেকোনো ফার্মেসিতে কোড দেখিয়ে ওষুধ নিতে পারবেন।' },
                                ]
                                    .filter(Boolean)
                                    .map((p) => (
                                        <li key={p.t} className="flex gap-3 rounded-2xl bg-canvas p-3.5">
                                            <p.icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                                            <div>
                                                <div className="font-medium leading-snug">{p.t}</div>
                                                <div className="mt-0.5 text-sm text-muted">{p.s}</div>
                                            </div>
                                        </li>
                                    ))}
                            </ul>
                        </section>

                        {/* Someone else can book */}
                        {places.some((c) => c.pharmacyId) && (
                            <section className="rounded-[1.5rem] border border-dashed border-brand-300 bg-brand-50/60 p-5 sm:p-6">
                                <h2 className="text-lg font-semibold text-brand-900">ফোনে বুক করতে পারছেন না?</h2>
                                <p className="mt-1 text-[15px] text-slate-700">
                                    যে ফার্মেসিতে ডাক্তার বসেন, সেখানে গিয়ে বা ফোন করে নাম বলুন — দোকান থেকেই সিরিয়াল দিয়ে দেবে, নম্বরটা ফোনেই বলে দেবে। বাবা-মা বা বাচ্চার নিজের ফোন না থাকলেও আপনার নম্বরে হবে।
                                </p>
                                <ul className="mt-3 flex flex-wrap gap-2">
                                    {places.filter((c) => c.pharmacyId).map((c) => (
                                        <li key={c.id} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-brand-200">
                                            <Store className="h-4 w-4 text-brand-700" /> {c.name.replace(/ Chamber$/, '')} · {c.address}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>

                    {/* ------------ right: book (sticky on desktop) — where → which day → your ticket ------------ */}
                    <aside className="lg:col-span-4" id="book">
                        <BookingPanel doc={doc} places={places} online={online} appointments={appointments} onChamber={(ch, iso) => setQuick({ ch, iso })} onOnline={book} />
                    </aside>
                </div>
            </div>

            {/* phone: price + one action always in reach */}
            <div data-sticky-bar="" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
                <div className="mx-auto flex max-w-6xl items-center gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-xs text-muted">{next ? (next.now ? 'এখনই অনলাইনে' : whenText(next.iso)) : L('খালি নেই', 'No slots')}</div>
                        <div className="text-lg font-semibold tabular-nums">{fees.length > 1 ? `${taka(minFee)} থেকে` : taka(minFee)}</div>
                    </div>
                    {/* phone: jump to the booking panel (place → day → ticket) instead of leaving the page */}
                    <button type="button" onClick={() => document.getElementById('book')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="press inline-flex h-12 items-center gap-2 rounded-xl bg-brand-700 px-5 font-semibold text-white">
                        সিরিয়াল নিন <ArrowRight className="h-4 w-4" />
                    </button>
                </div>
            </div>
            {quick && <PublicSerialSheet doc={doc} ch={quick.ch} iso={quick.iso} onClose={() => setQuick(null)} />}
        </LandingShell>
    );
}

/**
 * Serial from the public page, no login, no OTP SMS (cost): mobile number + names (one or several; father / child
 * without a phone of their own too). Guards are in ch_addSerial — same person twice, max 4 per number, seats left.
 * The number on an app account → it also shows in that app. Done screen: the serials + the live page link.
 */
const DAY_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'];

/**
 * The booking panel — three looks, no login: কোথায় (each chamber with its own fee, and online) → কোন দিন (only the days
 * the doctor sits there; leave and full days shown, not hidden) → your "ticket": place, day, about which serial, when to
 * come, the fee and how it is paid. Chamber → mobile number only (PublicSerialSheet); online → the app (pay first).
 */
function BookingPanel({ doc, places, online, appointments, onChamber, onOnline }) {
    const options = [...places, ...(online ? [online] : [])];
    const firstFree = options.find((c) => bookingDays(doc, c, appointments).some((d) => !d.leave && d.free > 0)) || options[0];
    const [chId, setChId] = useState(firstFree?.id);
    const ch = options.find((c) => c.id === chId) || options[0];
    const net = isOnline(ch);
    const days = ch ? bookingDays(doc, ch, appointments) : [];
    const firstDay = days.findIndex((d) => !d.leave && d.free > 0);
    const [dayPick, setDayPick] = useState(null);
    const di = dayPick != null && days[dayPick] && !days[dayPick].leave && days[dayPick].free > 0 ? dayPick : firstDay;
    const day = di >= 0 ? days[di] : null;
    const fee = chamberFee(doc, ch);
    const arrive = day && !net && day.mode === 'serial' ? serialArrive(day) : day?.slots?.find((s) => !s.taken)?.iso;
    return (
        <div className="anim-rise overflow-hidden rounded-[1.75rem] border border-line bg-white shadow-card lg:sticky lg:top-20">
            <div className="p-5 pb-4">
                <div className="text-[13px] font-semibold uppercase tracking-wide text-brand-700">সিরিয়াল নিন</div>
                <div className="mt-2 text-sm font-medium text-slate-700">কোথায় দেখাবেন?</div>
                <div className="mt-1.5 grid gap-1.5">
                    {options.map((c) => {
                        const on = c.id === ch?.id;
                        const o = isOnline(c);
                        return (
                            <button key={c.id} type="button" aria-pressed={on} onClick={() => (setChId(c.id), setDayPick(null))} className={cx('flex min-h-12 items-center gap-2.5 rounded-xl px-3 py-2 text-left ring-1 transition', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50')}>
                                {o ? <Video className="h-4 w-4 shrink-0" /> : c.pharmacyId ? <Store className="h-4 w-4 shrink-0" /> : <Building2 className="h-4 w-4 shrink-0" />}
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold">{o ? 'অনলাইনে (ভিডিও / অডিও)' : c.name}</span>
                                    {!o && <span className={cx('block truncate text-xs', on ? 'text-white/80' : 'text-muted')}>{areaOf(c)}</span>}
                                </span>
                                <span className="shrink-0 text-sm font-bold tabular-nums">{taka(chamberFee(doc, c))}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="mt-4 text-sm font-medium text-slate-700">কোন দিন?</div>
                {days.length ? (
                    <div className="no-scrollbar -mx-1 mt-1.5 flex gap-1.5 overflow-x-auto px-1 pb-1">
                        {days.map((d, i) => {
                            const dt = new Date(d.date);
                            const off = d.leave || d.free <= 0;
                            return (
                                <button key={d.date} type="button" disabled={off} aria-pressed={i === di} onClick={() => setDayPick(i)} className={cx('flex w-[4.25rem] shrink-0 flex-col items-center rounded-xl px-1 py-2 ring-1', i === di ? 'bg-ink text-white ring-ink' : off ? 'bg-slate-50 text-slate-400 ring-line' : 'bg-white ring-line hover:bg-slate-50')}>
                                    <span className="text-[11px]">{d.offset === 0 ? 'আজ' : d.offset === 1 ? 'কাল' : DAY_BN[dt.getDay()]}</span>
                                    <span className={cx('text-lg font-bold tabular-nums leading-tight', off && 'line-through')}>{digits(dt.getDate(), 'bn')}</span>
                                    <span className={cx('text-[10px] leading-tight', i === di ? 'text-white/80' : off ? '' : 'text-emerald-700')}>{d.leave ? 'ছুটি' : d.free <= 0 ? 'ভর্তি' : `${digits(d.free, 'bn')} খালি`}</span>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <p className="mt-1.5 text-sm text-muted">সামনের ক’দিন এখানে বসেন না</p>
                )}
            </div>

            {/* the ticket — what you get, before you give anything */}
            {day && (
                <div className="relative border-t-2 border-dashed border-line bg-brand-50/50 px-5 pb-5 pt-4">
                    <span aria-hidden="true" className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-canvas ring-1 ring-line" />
                    <span aria-hidden="true" className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-canvas ring-1 ring-line" />
                    <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                            <div className="text-xs text-muted">{net ? 'অনলাইনে' : ch.name}</div>
                            <div className="text-[15px] font-semibold">{arrive ? whenText(arrive) : ''}</div>
                        </div>
                        {!net && day.mode === 'serial' && (
                            <div className="text-right">
                                <div className="text-[10px] uppercase tracking-wide text-muted">সিরিয়াল হবে প্রায়</div>
                                <div className="font-display text-4xl leading-none text-brand-800 tabular-nums">{digits(day.serial, 'bn')}</div>
                            </div>
                        )}
                    </div>
                    <div className="mt-3 flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line">
                        <span>ফি</span>
                        <span className="font-semibold tabular-nums">
                            {taka(fee)} <span className="font-normal text-muted">{net ? '· এখনই bKash / Nagad' : '· চেম্বারে দেবেন'}</span>
                        </span>
                    </div>
                    <button type="button" onClick={() => (net ? onOnline() : onChamber(ch, arrive))} className="press mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 font-semibold text-white">
                        {net ? 'অনলাইনে সময় নিন' : 'সিরিয়াল নিন — শুধু মোবাইল নম্বর'} <ArrowRight className="h-4 w-4" />
                    </button>
                    {!net && ch.serialPhone && (
                        <a href={`tel:${ch.serialPhone}`} className="mt-2 flex items-center justify-center gap-1.5 text-sm font-medium text-brand-700">
                            <PhoneCall className="h-4 w-4" /> অথবা ফোনে: {digits(ch.serialPhone, 'bn')}
                        </a>
                    )}
                    <p className="mt-2 text-center text-[11px] text-muted">{net ? 'ডাক্তার যোগ না দিলে পুরো টাকা ফেরত' : 'লগইন লাগে না · কখন পালা লাইভ দেখবেন · দেরি / বন্ধ হলে জানানো হবে'}</p>
                </div>
            )}
        </div>
    );
}

const areaOf = (c) => String(c?.address || '').split(',')[0].trim();

function PublicSerialSheet({ doc, ch, iso, onClose }) {
    const st = useT();
    const [who, setWho] = useState(emptyPeople);
    const [done, setDone] = useState(null);
    const count = peopleCount(st, who, true);
    const ok = count > 0 && fullPhone(who.phone);
    const save = () => {
        const r = st.ch_addSerial({ doctorId: doc.id, chamberId: ch.id, people: peopleOf(st, who, true), phone: who.phone, via: 'web', date: iso, bookedBy: 'web', bookerType: 'web' });
        if (r) setDone(r);
    };
    return (
        <Modal
            open
            onClose={onClose}
            title={done ? 'সিরিয়াল হয়েছে' : 'সিরিয়াল নিন'}
            subtitle={`${doc.name} · ${ch.name} · ${whenText(iso)}`}
            dirty={!done && (!!who.phone || count > 0)}
            footer={
                done ? (
                    <Link to={`/q/${ch.id}?s=${done.serial}`} className="press flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 font-semibold text-white">
                        কখন পালা — লাইভ দেখুন <ArrowRight className="h-4 w-4" />
                    </Link>
                ) : (
                    <button type="button" disabled={!ok} onClick={save} className="press h-12 w-full rounded-xl bg-brand-700 font-semibold text-white disabled:opacity-40">
                        {count > 1 ? `সিরিয়াল নিন — ${digits(count, 'bn')} জন` : 'সিরিয়াল নিন'} · ফি চেম্বারে {taka(chamberFee(doc, ch))}
                    </button>
                )
            }
        >
            {done ? (
                <div className="space-y-2 text-center">
                    <div className="text-5xl font-bold tabular-nums text-brand-800">{done.serials.map((n) => digits(n, 'bn')).join(' ও ')}</div>
                    <p className="text-sm">{whenText(iso)} · ফি চেম্বারে দেবেন</p>
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-muted">নম্বরটা লিখে রাখুন। কখন পালা — এই ডাক্তারের পাতায় "আমার সিরিয়াল দেখুন"। ডাক্তার দেরি করলে বা না এলে এই নম্বরে জানানো হবে।</p>
                </div>
            ) : (
                <SerialPeople value={who} onChange={setWho} d={doc} ch={ch} isPublic phoneLabel="আপনার মোবাইল নম্বর" />
            )}
        </Modal>
    );
}
