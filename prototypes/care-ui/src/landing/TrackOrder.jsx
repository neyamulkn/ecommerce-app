// Order tracking from a shared link /o/:id?t=… (no login): where the medicine order is now, when each step
// happened, the shop's phone. Family can follow it without the app — no SMS needed (owner's SMS rule).
// Reads GET /public/orders/{id}?t= — refreshes every 30 s while the order is moving.

import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Package, Check, Truck, Store, CircleX, RefreshCw } from 'lucide-react';
import { LandingShell } from './parts';
import { SkeletonCards, CallLink } from './publicUi';
import useApi from '../mock/api/useApi';
import { useStore } from '../mock/store';
import { cx, digits, fmtTime, fmtDate, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');

export default function TrackOrder() {
    const { id } = useParams();
    const [sp] = useSearchParams();
    const st = useStore();
    // demo: refetch when the order moves in the store; live: polling below
    const res = useApi(`/public/orders/${id}`, { t: sp.get('t') || '' }, { deps: [st.orders] });
    const o = res.data;
    const { reload } = res;
    useEffect(() => {
        if (!o || o.stopped || o.status === 'delivered') return undefined;
        const t = setInterval(reload, 30000);
        return () => clearInterval(t);
    }, [o, reload]);

    return (
        <LandingShell title={['অর্ডার ট্র্যাকিং', 'Track order']}>
            <div className="mx-auto max-w-lg space-y-4 px-4 pb-16 pt-8">
                {res.error ? (
                    <div className="rounded-3xl bg-white p-6 text-center shadow-card ring-1 ring-line">
                        <Package className="mx-auto h-10 w-10 text-slate-400" />
                        <h1 className="mt-2 text-[20px] font-bold">অর্ডারটা পাওয়া যায়নি</h1>
                        <p className="mt-1 text-sm text-muted">লিংকটা পুরো কপি হয়েছে কি না দেখুন — শুধু অর্ডার নম্বর দিয়ে দেখা যায় না, এটা গোপন রাখার জন্য।</p>
                        <Link to="/" className="mt-4 inline-flex h-11 items-center rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-800">হোমে যান</Link>
                    </div>
                ) : !o ? (
                    <SkeletonCards n={1} h="h-72" className="sm:grid-cols-1 lg:grid-cols-1" />
                ) : (
                    <>
                        <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs text-muted">অর্ডার {o.id} · {fmtDate(o.placed_at)}</p>
                                    <h1 className="mt-0.5 text-[22px] font-bold leading-tight">
                                        {o.stopped ? (o.status === 'cancelled' ? 'অর্ডার বাতিল' : 'দোকান নিতে পারেনি') : o.steps.find((s) => s.current)?.label || 'অর্ডার পাঠানো'}
                                    </h1>
                                    <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-600">
                                        {o.delivery === 'home' ? <><Truck className="h-4 w-4" /> বাসায় ডেলিভারি{o.area && ` · ${o.area}`}</> : <><Store className="h-4 w-4" /> দোকান থেকে নেবেন</>}
                                    </p>
                                </div>
                                <button type="button" onClick={reload} aria-label="আবার দেখুন" className="grid h-11 w-11 shrink-0 place-items-center rounded-full ring-1 ring-line hover:bg-slate-50"><RefreshCw className={cx('h-4 w-4', res.loading && 'animate-spin')} /></button>
                            </div>

                            {o.stopped ? (
                                <p className="mt-4 flex items-start gap-2 rounded-2xl bg-rose-50 p-3 text-sm text-rose-900"><CircleX className="mt-0.5 h-4 w-4 shrink-0" /> {o.reject_reason || 'অর্ডারটা আর চলছে না।'} অন্য দোকান থেকে আবার অর্ডার দেওয়া যাবে।</p>
                            ) : (
                                <ol className="mt-5 space-y-0" aria-label="অর্ডারের ধাপ">
                                    {o.steps.map((s, i) => (
                                        <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
                                            {i < o.steps.length - 1 && <span className={cx('absolute left-[13px] top-7 h-[calc(100%-1.25rem)] w-0.5', s.done && o.steps[i + 1].done ? 'bg-emerald-500' : 'bg-slate-200')} aria-hidden="true" />}
                                            <span className={cx('relative grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold', s.done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500', s.current && 'ring-4 ring-emerald-100')}>
                                                {s.done ? <Check className="h-4 w-4" /> : n(i + 1)}
                                            </span>
                                            <span className="min-w-0 pt-0.5">
                                                <span className={cx('block text-[15px]', s.current ? 'font-bold' : s.done ? 'font-medium' : 'text-muted')}>{s.label}</span>
                                                {s.at && <span className="block text-xs tabular-nums text-muted">{fmtTime(s.at)}</span>}
                                                {s.key === 'new' && o.off_app && !o.steps[1].done && <span className="block text-xs text-sky-700">দোকানটা অ্যাপে নেই — ফোন করে নিশ্চিত করা হচ্ছে</span>}
                                                {s.key === 'accepted' && s.done && o.confirmed_by === 'phone' && <span className="block text-xs text-muted">ফোনে নিশ্চিত হয়েছে</span>}
                                                {s.key === 'out' && s.current && o.rider && (
                                                    <a href={`tel:${o.rider.phone.replace(/[^\d+]/g, '')}`} className="mt-1 inline-flex min-h-10 items-center gap-1 rounded-lg bg-violet-50 px-2.5 text-xs font-semibold text-violet-900">
                                                        <Truck className="h-3.5 w-3.5" /> রাইডার {o.rider.name} · {o.rider.phone}
                                                    </a>
                                                )}
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </section>

                        {o.pharmacy && (
                            <section className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line">
                                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Store className="h-5 w-5" /></span>
                                <Link to={`/p/${o.pharmacy.id}`} className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold">{o.pharmacy.name_bn || o.pharmacy.name}</span>
                                    <span className="block text-sm text-muted">{o.pharmacy.area_bn || o.pharmacy.area}</span>
                                </Link>
                                <CallLink phone={o.pharmacy.phone} />
                            </section>
                        )}

                        {o.lines.length > 0 && (
                            <section className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line">
                                <h2 className="font-semibold">ওষুধ ({n(o.lines.length)}টা)</h2>
                                <ul className="mt-2 space-y-1 text-sm">
                                    {o.lines.map((l, i) => (
                                        <li key={i} className="flex justify-between gap-2"><span className="truncate">{l.name} × {n(l.qty)} {l.unit}</span>{l.price != null && <span className="tabular-nums">{taka(l.price)}</span>}</li>
                                    ))}
                                    {o.delivery_charge > 0 && <li className="flex justify-between text-muted"><span>ডেলিভারি</span><span className="tabular-nums">{taka(o.delivery_charge)}</span></li>}
                                </ul>
                                <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span>মোট</span><span className="tabular-nums">{taka(o.total)}</span></div>
                            </section>
                        )}
                        <p className="text-center text-xs text-muted">এই পেজ নিজে থেকে আপডেট হয় — আলাদা SMS লাগে না।</p>
                    </>
                )}
            </div>
        </LandingShell>
    );
}
