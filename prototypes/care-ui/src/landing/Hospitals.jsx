// Public hospitals + ambulances /hospitals (no login). Emergency first: 999 and the ambulances that are free now
// (call — no forms in an emergency), then hospitals with their departments, call + map, community recommendations.
// Reads GET /public/ambulances and /public/hospitals.

import { Link, useSearchParams } from 'react-router-dom';
import { Siren, Ambulance, Hospital, Phone, BadgeCheck, ThumbsUp, Users } from 'lucide-react';
import { LandingShell } from './parts';
import { PageHead, SkeletonCards, LoadError, CallLink, MapLink } from './publicUi';
import { Rating } from './LabTests';
import useApi, { useDebounced } from '../mock/api/useApi';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');

export default function Hospitals() {
    const [sp, setSp] = useSearchParams();
    const q = sp.get('q') || '';
    const dq = useDebounced(q);
    const amb = useApi('/public/ambulances', { q: dq });
    const hos = useApi('/public/hospitals', { q: dq });

    return (
        <LandingShell title={['হাসপাতাল ও অ্যাম্বুলেন্স', 'Hospitals & ambulances']}>
            <PageHead
                title="হাসপাতাল ও অ্যাম্বুলেন্স"
                text="জরুরি হলে আগে ফোন — এখন খালি অ্যাম্বুলেন্স ওপরে। নিচে হাসপাতাল, কোন বিভাগ আছে।"
                q={q}
                onQ={(v) => setSp(v ? { q: v } : {}, { replace: true })}
                placeholder="হাসপাতাল, এলাকা বা বিভাগ — যেমন: শিশু, মিরপুর"
                label="হাসপাতাল খুঁজুন"
            />
            <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
                {/* emergency: one tap */}
                <a href="tel:999" className="press flex items-center gap-3 rounded-3xl bg-rose-600 p-4 text-white shadow-card">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/20"><Siren className="h-6 w-6" /></span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-[18px] font-bold">জরুরি? এখনই ৯৯৯</span>
                        <span className="block text-sm text-rose-100">বুকে ব্যথা, শ্বাসকষ্ট, অজ্ঞান, বড় দুর্ঘটনা — দেরি করবেন না</span>
                    </span>
                    <Phone className="h-6 w-6" />
                </a>

                <section aria-labelledby="amb-h">
                    <h2 id="amb-h" className="mb-3 text-[20px] font-bold">অ্যাম্বুলেন্স</h2>
                    {amb.error ? <LoadError error={amb.error} onRetry={amb.reload} /> : amb.loading && !amb.data ? <SkeletonCards n={3} h="h-28" /> : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {amb.data.map((a) => (
                                <article key={a.id} className={cx('rounded-2xl bg-white p-4 shadow-card ring-1', a.available ? 'ring-line' : 'opacity-75 ring-line')}>
                                    <div className="flex items-start gap-3">
                                        <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-2xl', a.available ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500')}><Ambulance className="h-6 w-6" /></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-center gap-1 font-semibold"><span className="truncate">{a.name_bn || a.name}</span>{a.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="যাচাই করা" />}</span>
                                            <span className="block text-sm text-muted">{a.area_bn || a.area} · {a.hours_text}</span>
                                            <span className={cx('mt-1 inline-block text-xs font-semibold', a.available ? 'text-emerald-700' : 'text-slate-500')}>{a.available ? 'এখন খালি' : 'এখন ব্যস্ত'}</span>
                                        </span>
                                    </div>
                                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                                        {a.kinds.map((k) => <span key={k} className="rounded-full bg-slate-100 px-2 py-1 text-slate-700">{k}</span>)}
                                        {a.fare_from != null && <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-800">{taka(a.fare_from)} থেকে (ঢাকার ভেতরে)</span>}
                                        <Rating rating={a.rating} reviews={a.reviews} />
                                    </div>
                                    <CallLink phone={a.phone} className={cx('mt-3 w-full', a.available && 'bg-rose-600 text-white ring-rose-600 hover:bg-rose-700')}>ফোন করুন</CallLink>
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                <section aria-labelledby="hos-h">
                    <h2 id="hos-h" className="mb-3 text-[20px] font-bold">হাসপাতাল</h2>
                    {hos.error ? <LoadError error={hos.error} onRetry={hos.reload} /> : hos.loading && !hos.data ? <SkeletonCards n={3} h="h-32" /> : hos.data.length ? (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {hos.data.map((h) => (
                                <article key={h.id} className="flex flex-col rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
                                    <div className="flex items-start gap-3">
                                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-50 text-sky-700"><Hospital className="h-6 w-6" /></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-semibold leading-snug">{h.name_bn}</span>
                                            <span className="block text-sm text-muted">{h.type_bn} · {h.area_bn || h.area}</span>
                                            {h.recommendations > 0 && <span className="mt-1 inline-flex items-center gap-1 text-xs text-violet-700"><ThumbsUp className="h-3.5 w-3.5" /> {n(h.recommendations)} জন সুপারিশ</span>}
                                        </span>
                                    </div>
                                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">{h.departments.map((d) => <span key={d} className="rounded-full bg-slate-100 px-2 py-1 text-slate-700">{d}</span>)}</div>
                                    <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
                                        <CallLink phone={h.phone} />
                                        <MapLink place={{ name: `${h.name} ${h.area}` }} />
                                    </div>
                                    <Link to="/community/find?tab=hospitals" className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs font-medium text-brand-700"><Users className="h-3.5 w-3.5" /> কমিউনিটির রিভিউ ও অভিজ্ঞতা</Link>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <p className="rounded-2xl bg-white p-5 text-center text-muted ring-1 ring-line">"{q}" নামে হাসপাতাল পাওয়া যায়নি।</p>
                    )}
                </section>
            </div>
        </LandingShell>
    );
}
