// One pharmacy /p/:id (no login): open now + hours, delivery, call / map, doctors sitting here (book them), and
// "এই দোকানে ওষুধ খুঁজুন" — what the shop shows as in stock (its sharing level). The community page link = follow.
// Reads GET /public/pharmacies/{id} and …/medicines?q=.

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Store, BadgeCheck, Truck, Clock, MapPin, Search, Stethoscope, ThumbsUp, Users, ArrowRight } from 'lucide-react';
import { LandingShell } from './parts';
import { Crumbs, SkeletonCards, LoadError, CallLink, MapLink, scrollToId } from './publicUi';
import { MedicineCard } from './Medicines';
import useApi, { useDebounced } from '../mock/api/useApi';
import { useStore } from '../mock/store';
import { pageUrl } from '../lib/account';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');

export default function PharmacyPage() {
    const { id } = useParams();
    const st = useStore();
    const ph = useApi(`/public/pharmacies/${id}`);
    const [q, setQ] = useState('');
    const dq = useDebounced(q);
    const stock = useApi(`/public/pharmacies/${id}/medicines`, { q: dq, per_page: 12 }, { deps: [st.batches] });
    const p = ph.data;

    return (
        <LandingShell title={['ফার্মেসি', 'Pharmacy']}>
            <div className="mx-auto max-w-4xl space-y-4 px-4 pb-16 pt-6">
                <Crumbs items={[['ফার্মেসি', '/pharmacies'], [p ? p.name_bn || p.name : '…']]} />
                {ph.error ? (
                    <LoadError error={ph.error} onRetry={ph.reload} />
                ) : !p ? (
                    <SkeletonCards n={1} h="h-44" className="sm:grid-cols-1 lg:grid-cols-1" />
                ) : (
                    <>
                        <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
                            <div className="flex items-start gap-4">
                                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Store className="h-7 w-7" /></span>
                                <div className="min-w-0 flex-1">
                                    <h1 className="flex items-center gap-1.5 text-[24px] font-bold leading-tight">
                                        {p.name_bn || p.name} {p.verified && <BadgeCheck className="h-5 w-5 text-brand-600" aria-label="যাচাই করা" />}
                                    </h1>
                                    {p.name_bn && <p className="text-sm text-muted">{p.name}</p>}
                                    <p className="mt-1 flex items-start gap-1 text-[15px] text-slate-700"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {p.address || p.area}{p.distance_km != null && <span className="text-muted"> · {p.distance_approx ? 'প্রায় ' : ''}{n(p.distance_km)} কিমি</span>}</p>
                                    {/* the shop's week + a coming holiday, from its own hours (lib/hours.js) */}
                                    {p.week_text && <p className="mt-0.5 text-xs text-muted">{p.week_text}</p>}
                                    {p.holiday && <p className="mt-0.5 text-xs font-medium text-amber-800">সামনে {p.holiday.open ? 'আলাদা সময়' : 'বন্ধ'}: {p.holiday.note ? `${p.holiday.note} · ` : ''}{((k) => new Date(k).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' }))(p.holiday.from)}{p.holiday.to !== p.holiday.from ? ` – ${((k) => new Date(k).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' }))(p.holiday.to)}` : ''}</p>}
                                </div>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2 text-sm">
                                <span className={cx('inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold', p.open_now ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>
                                    <Clock className="h-4 w-4" /> {p.open_now ? 'এখন খোলা' : 'এখন বন্ধ'}{p.hours_text && <span className="font-normal"> · {p.hours_text}</span>}
                                </span>
                                <span className={cx('inline-flex items-center gap-1 rounded-full px-3 py-1.5', p.delivery ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600')}>
                                    <Truck className="h-4 w-4" /> {p.delivery ? `ডেলিভারি ${p.delivery_charge != null ? taka(p.delivery_charge) : ''}` : 'ডেলিভারি নেই — দোকান থেকে নিন'}
                                </span>
                                {/* the tick means the drug licence was checked — say which licence, or that the check is pending */}
                                {p.licence_no && (
                                    <span className={cx('inline-flex items-center gap-1 rounded-full px-3 py-1.5', p.verified ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200' : 'bg-slate-100 text-slate-700')}>
                                        {p.verified && <BadgeCheck className="h-4 w-4" />} ড্রাগ লাইসেন্স {p.licence_no} · {p.verified ? 'যাচাই করা' : 'যাচাই চলছে'}
                                    </span>
                                )}
                                {p.recommendations > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1.5 text-violet-800"><ThumbsUp className="h-4 w-4" /> {n(p.recommendations)} জন সুপারিশ করেছেন</span>}
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
                                <button type="button" onClick={() => scrollToId('stock')} className="press col-span-2 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[16px] font-semibold text-white hover:bg-brand-800 sm:col-span-1">
                                    <Search className="h-5 w-5" /> এই দোকানে ওষুধ খুঁজুন
                                </button>
                                <CallLink phone={p.phone} className="h-12" />
                                <MapLink place={p} className="h-12" />
                            </div>
                            {!p.phone && <p className="mt-2 text-xs text-muted">এই দোকান ফোন নম্বর দেখায় না — অ্যাপে মেসেজ বা অর্ডার দিন।</p>}
                            {/* what you can get here (profile studio: auto + the shop's own picks from Admin's list) */}
                            {p.services?.length > 0 && (
                                <div className="mt-3">
                                    <div className="mb-1 text-sm font-semibold">এখানে যা পাবেন</div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {p.services.map((x) => (
                                            <span key={x} className="rounded-full bg-canvas px-3 py-1 text-sm ring-1 ring-line">
                                                {x}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <Link to={pageUrl(p.community_key)} className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-700">
                                <Users className="h-4 w-4" /> কমিউনিটি পেজ — ফলো করুন, অফার আর খবর পান <ArrowRight className="h-4 w-4" />
                            </Link>
                        </section>

                        {/* what this shop shows as in stock */}
                        <section id="stock" aria-labelledby="stock-h" className="scroll-mt-20 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:p-5">
                            <h2 id="stock-h" className="text-[18px] font-bold">এই দোকানে ওষুধ খুঁজুন</h2>
                            {!p.shares_stock ? (
                                <p className="mt-2 rounded-2xl bg-canvas p-4 text-sm text-muted">এই দোকান স্টক দেখায় না — ফোন করে জিজ্ঞেস করুন।</p>
                            ) : (
                                <>
                                    <label className="mt-3 flex h-12 items-center gap-2 rounded-xl bg-canvas px-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-brand-500">
                                        <Search className="h-4 w-4 text-muted" />
                                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ওষুধের নাম — যেমন: নাপা" aria-label="এই দোকানে ওষুধ খুঁজুন" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
                                    </label>
                                    <div className={cx('mt-3 grid gap-2 sm:grid-cols-2', stock.loading && 'opacity-60')}>
                                        {(stock.data || []).map((m) => (
                                            <MedicineCard key={m.id} m={m} extra={<span className={cx('block text-xs font-semibold', m.fresh ? 'text-emerald-700' : 'text-amber-700')}>{m.fresh ? m.stock_label : 'নিশ্চিত নয় — জিজ্ঞেস করুন'}</span>} />
                                        ))}
                                    </div>
                                    {stock.data && !stock.data.length && <p className="mt-3 text-sm text-muted">"{q}" এই দোকানে দেখা যাচ্ছে না।</p>}
                                    {stock.meta?.total > (stock.data?.length || 0) && <p className="mt-2 text-xs text-muted">আরও {n(stock.meta.total - stock.data.length)}টা — নাম লিখে খুঁজুন</p>}
                                </>
                            )}
                        </section>

                        {/* doctors sitting here */}
                        {p.doctors_list?.length > 0 && (
                            <section aria-labelledby="docs-h" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:p-5">
                                <h2 id="docs-h" className="text-[18px] font-bold">এখানে যে ডাক্তার বসেন</h2>
                                <ul className="mt-2 divide-y divide-line">
                                    {p.doctors_list.map((d) => (
                                        <li key={d.chamber_id}>
                                            <Link to={`/d/${d.id}`} className="flex items-center gap-3 py-3">
                                                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700"><Stethoscope className="h-5 w-5" /></span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate font-semibold">{d.name}</span>
                                                    <span className="block truncate text-sm text-muted">{d.specialty} · {d.days} · {d.time}</span>
                                                </span>
                                                <span className="shrink-0 text-sm font-semibold text-brand-700">সিরিয়াল নিন</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </>
                )}
            </div>
        </LandingShell>
    );
}
