// One lab / diagnostic centre /lab/:id (no login): licence + verified, hours, home collection fee, full price list
// (search, pick → book with the same choice), verified reviews (rating only after 5). Reads GET /public/labs/{id}.

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FlaskConical, BadgeCheck, Clock, Home as HomeIcon, Search, Check, ArrowRight, Star, MessageSquareReply } from 'lucide-react';
import { LandingShell } from './parts';
import { Crumbs, SkeletonCards, LoadError, CallLink, MapLink } from './publicUi';
import { Rating } from './LabTests';
import useApi from '../mock/api/useApi';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');

export default function LabPage() {
    const { id } = useParams();
    const lab = useApi(`/public/labs/${id}`);
    const [q, setQ] = useState('');
    const [picked, setPicked] = useState([]);
    const l = lab.data;
    const rows = (l?.prices || []).filter((t) => !q || `${t.name_bn} ${t.name} ${t.code}`.toLowerCase().includes(q.toLowerCase()));
    const total = (l?.prices || []).filter((t) => picked.includes(t.code)).reduce((a, t) => a + t.price, 0);
    const toggle = (c) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));

    return (
        <LandingShell title={['ল্যাব', 'Lab']} bottomPad>
            <div className="mx-auto max-w-4xl space-y-4 px-4 pb-16 pt-6">
                <Crumbs items={[['ল্যাব টেস্ট', '/lab-tests'], [l ? l.name_bn || l.name : '…']]} />
                {lab.error ? (
                    <LoadError error={lab.error} onRetry={lab.reload} />
                ) : !l ? (
                    <SkeletonCards n={1} h="h-44" className="sm:grid-cols-1 lg:grid-cols-1" />
                ) : (
                    <>
                        <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
                            <div className="flex items-start gap-4">
                                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-700"><FlaskConical className="h-7 w-7" /></span>
                                <div className="min-w-0 flex-1">
                                    <h1 className="flex items-center gap-1.5 text-[24px] font-bold leading-tight">{l.name_bn || l.name} {l.verified && <BadgeCheck className="h-5 w-5 text-brand-600" aria-label="যাচাই করা" />}</h1>
                                    <p className="text-sm text-muted">{l.type_bn} · {l.area_bn || l.area}{l.license && ` · লাইসেন্স ${l.license}`}</p>
                                    {l.address && <p className="text-sm text-slate-700">{l.address}</p>}
                                    {l.week_text && <p className="text-xs text-muted">{l.week_text}</p>}
                                    <div className="mt-1"><Rating rating={l.rating} reviews={l.reviews} /></div>
                                </div>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2 text-sm">
                                {l.hours_text && <span className={cx('inline-flex items-center gap-1 rounded-full px-3 py-1.5', l.open_now === false ? 'bg-rose-50 text-rose-800' : 'bg-slate-100 text-slate-700')}><Clock className="h-4 w-4" /> {l.open_now != null && (l.open_now ? 'এখন খোলা · ' : 'এখন বন্ধ · ')}{l.hours_text}</span>}
                                <span className={cx('inline-flex items-center gap-1 rounded-full px-3 py-1.5', l.home_collection ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600')}>
                                    <HomeIcon className="h-4 w-4" /> {l.home_collection ? `বাসা থেকে নমুনা · ${taka(l.home_fee || 0)}${l.home_areas?.length ? ` · ${l.home_areas.join(', ')}` : ''}` : 'বাসায় আসে না — ল্যাবে যেতে হবে'}
                                </span>
                            </div>
                            <div className="mt-4 flex flex-wrap gap-2">
                                <CallLink phone={l.phone} className="h-12 flex-1" />
                                <MapLink place={{ name: `${l.name} ${l.area}`, lat: l.lat, lng: l.lng }} className="h-12 flex-1" />
                            </div>
                        </section>

                        <section aria-labelledby="prices-h" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:p-5">
                            <h2 id="prices-h" className="text-[18px] font-bold">টেস্টের দাম</h2>
                            <p className="text-sm text-muted">ল্যাব নিজে দাম ঠিক করে · বাছাই করলে মোট দেখাবে</p>
                            <label className="mt-3 flex h-12 items-center gap-2 rounded-xl bg-canvas px-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-brand-500">
                                <Search className="h-4 w-4 text-muted" />
                                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="টেস্টের নাম" aria-label="টেস্ট খুঁজুন" className="h-full min-w-0 flex-1 bg-transparent outline-none" />
                            </label>
                            <ul className="mt-2 divide-y divide-line">
                                {rows.map((t) => {
                                    const on = picked.includes(t.code);
                                    return (
                                        <li key={t.code}>
                                            <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(t.code)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                                                <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-md ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'ring-slate-300')}>{on && <Check className="h-4 w-4" />}</span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block font-medium">{t.name_bn}</span>
                                                    <span className="block text-xs text-muted">রিপোর্ট {t.report_in}{t.fasting && ' · খালি পেটে'}{!t.home && ' · ল্যাবে গিয়ে'}</span>
                                                </span>
                                                <span className="shrink-0 font-semibold tabular-nums">{taka(t.price)}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>

                        {l.latest_reviews?.length > 0 && (
                            <section aria-labelledby="rev-h" className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:p-5">
                                <h2 id="rev-h" className="text-[18px] font-bold">যাঁরা টেস্ট করিয়েছেন</h2>
                                <p className="text-sm text-muted">শুধু যাঁরা সত্যি বুক করে টেস্ট করিয়েছেন, তাঁরাই রিভিউ দিতে পারেন</p>
                                <ul className="mt-2 divide-y divide-line">
                                    {l.latest_reviews.map((r) => (
                                        <li key={r.id} className="py-3 text-sm">
                                            <span className="inline-flex gap-0.5 text-amber-500" aria-label={`৫-এ ${n(r.stars)}`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cx('h-4 w-4', i <= r.stars ? 'fill-current' : 'text-slate-300')} />)}</span>
                                            {r.text && <p className="mt-1 text-slate-700">{r.text}</p>}
                                            {r.reply && <p className="mt-1 flex gap-1 text-muted"><MessageSquareReply className="mt-0.5 h-4 w-4 shrink-0" /> ল্যাবের উত্তর: {r.reply}</p>}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </>
                )}
            </div>

            {/* one main action once something is picked */}
            {picked.length > 0 && (
                <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 p-3 backdrop-blur">
                    <Link to={`/patient/lab?tests=${encodeURIComponent(picked.join(','))}&lab=${id}`} className="mx-auto flex h-12 max-w-4xl items-center justify-between rounded-xl bg-brand-700 px-4 font-semibold text-white">
                        <span>{n(picked.length)}টা টেস্ট · {taka(total)}</span>
                        <span className="inline-flex items-center gap-1">বুক করুন <ArrowRight className="h-4 w-4" /></span>
                    </Link>
                </div>
            )}
        </LandingShell>
    );
}
