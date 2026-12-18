// Homepage, the three "real life" doors (owner, 2026-11-17: "১, ২, ৩ করো"):
//   <EmergencyRow/>  ৯৯৯ · অ্যাম্বুলেন্স (calls only, available first) · রক্ত লাগবে · ১৬২৬৩ — one thin row, always near the top.
//   <MedicineHelp/>  left: prescription photo → which nearby shop has ALL of it (GET /public/rx-match);
//                    right: pharmacies open now — after 10 pm it says "রাতেও খোলা" and prefers 24-hour shops.
// Everything reads the demo API (src/mock/api) so the real build only swaps the endpoint. The photo never leaves the
// phone in the prototype; the real build reads it on the server (POST /public/rx-read) and the person checks the list.

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ambulance, Droplet, Phone, PhoneCall, Camera, X, Check, Store, Moon, Sun, ArrowRight, Loader2, ImageUp, Truck, BadgeCheck } from 'lucide-react';
import { useT } from './parts';
import { CallLink } from './publicUi';
import useApi from '../mock/api/useApi';
import { masterById } from '../lib/master';
import { myLocOf } from '../lib/geo';
import { useStore } from '../mock/store';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');

/* ---------------------------------------------------------------- emergency row */

export function EmergencyRow() {
    const [amb, setAmb] = useState(false);
    // the visitor's own place ("আমার এলাকা") — else the demo point
    const me = myLocOf(useStore());
    const list = useApi(amb ? '/public/ambulances' : null, { lat: me.lat, lng: me.lng });
    const btn = 'press flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-3 text-[14px] font-semibold ring-1';
    return (
        <section aria-label="জরুরি সাহায্য" className="mx-auto mt-6 max-w-6xl px-4">
            <div className="rounded-3xl bg-rose-50 p-3 ring-1 ring-rose-200 sm:flex sm:items-center sm:gap-3 sm:p-3.5">
                <div className="mb-2 flex items-center gap-2 px-1 sm:mb-0 sm:w-32 sm:shrink-0">
                    {/* calm on purpose: emergency never pulses or flashes, and only the hero loops on this page (motion §2.3) */}
                    <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />
                    <span className="text-[15px] font-bold text-rose-800">জরুরি?</span>
                </div>
                <div className="grid flex-1 grid-cols-2 gap-2 lg:grid-cols-4">
                    <a href="tel:999" className={cx(btn, 'bg-rose-600 text-white ring-rose-600 hover:bg-rose-700')}>
                        <PhoneCall className="h-4.5 w-4.5" /> ৯৯৯ — এখনই ফোন
                    </a>
                    <button type="button" aria-expanded={amb} onClick={() => setAmb((v) => !v)} className={cx(btn, amb ? 'bg-white text-rose-800 ring-rose-300' : 'bg-white text-rose-800 ring-rose-200 hover:ring-rose-300')}>
                        <Ambulance className="h-4.5 w-4.5" /> অ্যাম্বুলেন্স
                    </button>
                    <Link to="/community/blood" className={cx(btn, 'bg-white text-rose-800 ring-rose-200 hover:ring-rose-300')}>
                        <Droplet className="h-4.5 w-4.5" /> রক্ত লাগবে
                    </Link>
                    <a href="tel:16263" className={cx(btn, 'bg-white text-rose-800 ring-rose-200 hover:ring-rose-300')}>
                        <Phone className="h-4.5 w-4.5" /> ডাক্তারের পরামর্শ ১৬২৬৩
                    </a>
                </div>
            </div>
            {amb && (
                <div className="anim-rise mt-2 rounded-3xl bg-white p-3 shadow-card ring-1 ring-line">
                    <div className="flex items-center justify-between px-1">
                        <div className="text-sm font-semibold">কাছের অ্যাম্বুলেন্স — যেটা এখন পাওয়া যাবে আগে</div>
                        <button type="button" onClick={() => setAmb(false)} className="grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="বন্ধ করুন">
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                    {list.loading && !list.data ? (
                        <div className="flex items-center gap-2 p-3 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> খোঁজা হচ্ছে…</div>
                    ) : list.data?.length ? (
                        <ul className="mt-1 divide-y divide-line">
                            {list.data.slice(0, 3).map((a) => (
                                <li key={a.id} className="flex items-center gap-3 px-1 py-2.5">
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-1 font-semibold">
                                            <span className="truncate">{a.name_bn || a.name}</span>
                                            {a.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="যাচাই করা" />}
                                        </span>
                                        <span className="block text-xs leading-snug text-muted">
                                            {[a.available ? 'এখন পাওয়া যাবে' : 'ব্যস্ত হতে পারে', a.area_bn || a.area, a.distance_km != null && `${n(a.distance_km)} কিমি`, a.fare_from != null && `${taka(a.fare_from)} থেকে`, a.kinds?.[0]].filter(Boolean).join(' · ')}
                                        </span>
                                    </span>
                                    <CallLink phone={a.phone} className="shrink-0 !bg-rose-600 !text-white !ring-rose-600">কল</CallLink>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="p-3 text-sm text-muted">কাছে কোনো অ্যাম্বুলেন্স পাওয়া যায়নি — ৯৯৯-এ ফোন করুন।</p>
                    )}
                    <p className="px-1 pt-1 text-[11px] text-muted">জরুরি অবস্থায় অ্যাপে বুকিং নয় — সরাসরি ফোন। নমুনা লিস্ট।</p>
                </div>
            )}
        </section>
    );
}

/* ---------------------------------------------------------------- medicine help: Rx photo + open now */

export function MedicineHelp() {
    return (
        <section aria-labelledby="medhelp-h" className="mx-auto max-w-6xl px-4 pt-12">
            <h2 id="medhelp-h" className="font-display text-[1.75rem] leading-tight text-ink sm:text-[2.2rem]">ওষুধ লাগবে?</h2>
            <p className="mt-1 text-[15px] text-slate-600">নাম লিখতে হবে না — প্রেসক্রিপশনের ছবি দিন, বা দেখুন কোন দোকান এখন খোলা।</p>
            <div className="mt-6 grid gap-4 lg:grid-cols-2">
                <RxPhotoDoor />
                <OpenNowPharmacies />
            </div>
        </section>
    );
}

// Sample prescription (a chest infection: Azithrocin 500, Monas 10, Ceevit 250) — in the demo data one open shop has
// all three and the others two of three, so the visitor sees both answers.
const SAMPLE_RX = [8, 7, 11];

/** Photo → (read) → the person checks the list → shops that have ALL of it, open + nearest first. */
function RxPhotoDoor() {
    const st = useT();
    const fileRef = useRef(null);
    const [photo, setPhoto] = useState(null); // object URL, or 'sample'
    const [reading, setReading] = useState(false);
    const [meds, setMeds] = useState([]); // master ids the person keeps
    useEffect(() => () => photo && photo !== 'sample' && URL.revokeObjectURL(photo), [photo]);

    const start = (src) => {
        setPhoto(src);
        setReading(true);
        setMeds([]);
        // prototype: the server would read the photo (POST /public/rx-read); here a sample prescription's medicines
        setTimeout(() => {
            setMeds(SAMPLE_RX.filter((id) => masterById(st, id)));
            setReading(false);
        }, 1100);
    };
    const reset = () => {
        setPhoto(null);
        setMeds([]);
        setReading(false);
    };
    const match = useApi(meds.length && !reading ? '/public/rx-match' : null, { meds: meds.join(','), per_page: 3 });
    const best = match.data?.[0];

    return (
        <div className="flex flex-col rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:p-5">
            <div className="flex items-start gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                    <Camera className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                    <h3 className="text-[17px] font-semibold leading-snug">প্রেসক্রিপশনের ছবি দিন</h3>
                    <p className="text-sm text-muted">কোন কাছের দোকানে সব ওষুধ একসাথে আছে, দেখিয়ে দেব</p>
                </div>
            </div>
            <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) start(URL.createObjectURL(f));
                    e.target.value = '';
                }}
            />

            {!photo ? (
                <>
                    <button type="button" onClick={() => fileRef.current?.click()} className="press mt-4 flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-700 text-[16px] font-semibold text-white shadow-sm hover:bg-brand-800">
                        <ImageUp className="h-5 w-5" /> ছবি তুলুন বা গ্যালারি থেকে দিন
                    </button>
                    <button type="button" onClick={() => start('sample')} className="mt-2 min-h-11 text-sm font-medium text-brand-700 underline-offset-2 hover:underline">
                        ছবি নেই? নমুনা প্রেসক্রিপশন দিয়ে দেখুন
                    </button>
                    <p className="mt-auto pt-3 text-[11px] text-muted">ছবি শুধু ওষুধ খুঁজতে কাজে লাগে — লগইন লাগে না।</p>
                </>
            ) : (
                <div className="mt-4">
                    <div className="flex items-center gap-3 rounded-2xl bg-canvas p-2.5">
                        {photo === 'sample' ? (
                            <span className="rx-paper grid h-14 w-12 shrink-0 place-items-center rounded-lg text-lg font-bold text-brand-800" aria-hidden="true">℞</span>
                        ) : (
                            <img src={photo} alt="আপনার দেওয়া প্রেসক্রিপশনের ছবি" className="h-14 w-12 shrink-0 rounded-lg object-cover ring-1 ring-line" />
                        )}
                        <div className="min-w-0 flex-1 text-sm">
                            {reading ? (
                                <span className="flex items-center gap-2 font-medium"><Loader2 className="h-4 w-4 animate-spin text-brand-700" /> ওষুধের নাম পড়া হচ্ছে…</span>
                            ) : (
                                <>
                                    <span className="block font-semibold">{n(meds.length)}টা ওষুধ পেয়েছি — মিলিয়ে নিন</span>
                                    <span className="text-xs text-muted">ভুল থাকলে ✕ চেপে বাদ দিন</span>
                                </>
                            )}
                        </div>
                        <button type="button" onClick={reset} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-white" aria-label="আবার শুরু করুন">
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                    {!reading && (
                        <>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {meds.map((id) => {
                                    const g = masterById(st, id);
                                    return (
                                        <span key={id} className="inline-flex h-9 items-center gap-1 rounded-full bg-brand-50 pl-3 pr-1 text-[13px] font-medium text-brand-800 ring-1 ring-brand-200">
                                            {g?.brand}
                                            <button type="button" onClick={() => setMeds((m) => m.filter((x) => x !== id))} className="grid h-7 w-7 place-items-center rounded-full hover:bg-brand-100" aria-label={`${g?.brand} বাদ দিন`}>
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </span>
                                    );
                                })}
                            </div>
                            {!meds.length ? (
                                <p className="mt-3 text-sm text-muted">কোনো ওষুধ বাকি নেই — আবার ছবি দিন।</p>
                            ) : match.loading && !match.data ? (
                                <div className="mt-3 flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> দোকান খোঁজা হচ্ছে…</div>
                            ) : best ? (
                                <div className="anim-rise mt-3 space-y-2">
                                    {match.data.map((r, i) => {
                                        const all = r.have === r.total;
                                        return (
                                            <div key={r.pharmacy.id} className={cx('rounded-2xl p-3 ring-1', i === 0 && all && r.pharmacy.open_now ? 'bg-emerald-50 ring-emerald-300' : 'bg-white ring-line')}>
                                                {i === 0 && all && r.pharmacy.open_now && <div className="text-xs font-semibold text-emerald-800">সবচেয়ে সহজ — কাছে, খোলা, সব আছে</div>}
                                                <div className="flex items-center gap-2">
                                                    <Link to={`/p/${r.pharmacy.id}`} className="min-w-0 flex-1">
                                                        <span className="block truncate font-semibold">{r.pharmacy.name_bn || r.pharmacy.name}</span>
                                                        <span className="block truncate text-xs text-muted">
                                                            {[r.pharmacy.distance_km != null && `${r.pharmacy.distance_approx ? 'প্রায় ' : ''}${n(r.pharmacy.distance_km)} কিমি`, r.pharmacy.open_now ? 'এখন খোলা' : 'এখন বন্ধ', r.pharmacy.delivery && 'বাসায় দেয়'].filter(Boolean).join(' · ')}
                                                        </span>
                                                    </Link>
                                                    <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', all ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800')}>
                                                        {all ? <Check className="mr-0.5 inline h-3.5 w-3.5" /> : null}
                                                        {n(r.have)}/{n(r.total)} আছে
                                                    </span>
                                                </div>
                                                {!all && <div className="mt-1 text-xs text-amber-800">নেই: {r.missing.join(', ')}</div>}
                                            </div>
                                        );
                                    })}
                                    <Link to="/patient/medicines" className="press flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-brand-700 text-[15px] font-semibold text-white hover:bg-brand-800">
                                        অ্যাপে অর্ডার বা রেখে দিতে বলুন <ArrowRight className="h-4 w-4" />
                                    </Link>
                                </div>
                            ) : (
                                <p className="mt-3 text-sm text-muted">কাছের কোনো দোকান এগুলো দেখাচ্ছে না — দোকানে ফোন করে জিজ্ঞেস করুন।</p>
                            )}
                            <p className="mt-2 text-[11px] text-muted">নমুনা — প্রোটোটাইপে একটা নমুনা প্রেসক্রিপশনের ওষুধ দেখায়; আসল অ্যাপে আপনার ছবি থেকেই নাম পড়া হবে।</p>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

/** After 10 pm (till 7 am) the card turns to "রাতেও খোলা" and prefers 24-hour shops — the real night problem. */
const isNight = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 7;

function OpenNowPharmacies() {
    const night = isNight();
    const [mode, setMode] = useState(night ? 'h24' : 'open'); // open | h24 | delivery
    const q = { open_now: '1', per_page: 3, ...(mode === 'h24' ? { open24: '1' } : {}), ...(mode === 'delivery' ? { delivery: '1' } : {}) };
    const list = useApi('/public/pharmacies', q, { deps: [useStore().networkPharmacies] });
    const modes = [
        ['open', 'এখন খোলা'],
        ['h24', '২৪ ঘণ্টা'],
        ['delivery', 'বাসায় দেয়'],
    ];
    const Icon = night ? Moon : Sun;
    return (
        <div className="flex flex-col rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:p-5">
            <div className="flex items-start gap-3">
                <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-2xl', night ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-600')}>
                    <Icon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                    <h3 className="text-[17px] font-semibold leading-snug">{night ? 'রাতেও খোলা — কাছের ফার্মেসি' : 'এখন খোলা — কাছের ফার্মেসি'}</h3>
                    <p className="text-sm text-muted">কাছেরটা আগে · টাকা দিয়ে কেউ ওপরে আসে না</p>
                </div>
            </div>
            <div className="mt-4 flex gap-1.5" role="group" aria-label="কোন দোকান">
                {modes.map(([k, bn]) => (
                    <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={cx('press h-10 flex-1 rounded-xl text-[13px] font-medium ring-1', mode === k ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-line hover:ring-brand-300')}>
                        {k === 'delivery' && <Truck className="mr-1 inline h-3.5 w-3.5" />}
                        {bn}
                    </button>
                ))}
            </div>
            {list.loading && !list.data ? (
                <div className="mt-3 flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> খোঁজা হচ্ছে…</div>
            ) : list.data?.length ? (
                <ul className={cx('mt-2 divide-y divide-line', list.loading && 'opacity-60')}>
                    {list.data.map((p) => (
                        <li key={p.id} className="flex items-center gap-3 py-2.5">
                            <Link to={`/p/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Store className="h-5 w-5" /></span>
                                <span className="min-w-0">
                                    <span className="flex items-center gap-1 font-semibold">
                                        <span className="truncate">{p.name_bn || p.name}</span>
                                        {p.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="যাচাই করা" />}
                                    </span>
                                    <span className="block truncate text-xs text-muted">
                                        {[p.distance_km != null && `${p.distance_approx ? 'প্রায় ' : ''}${n(p.distance_km)} কিমি`, p.open24 ? '২৪ ঘণ্টা' : p.hours_text, p.delivery && 'বাসায় দেয়'].filter(Boolean).join(' · ')}
                                    </span>
                                </span>
                            </Link>
                            <CallLink phone={p.phone} className="shrink-0">ফোন</CallLink>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-3 text-sm text-muted">এই মুহূর্তে এমন খোলা দোকান পাওয়া যায়নি — ২৪ ঘণ্টার দোকান দেখুন।</p>
            )}
            <Link to={`/pharmacies?open=1${mode === 'h24' ? '&h24=1' : mode === 'delivery' ? '&delivery=1' : ''}`} className="mt-auto pt-3 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">
                সব খোলা দোকান দেখুন →
            </Link>
        </div>
    );
}
