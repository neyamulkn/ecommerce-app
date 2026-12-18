// Public pharmacy list /pharmacies (no login): nearest first, open now / delivery / 24h filters, verified tick,
// doctors sitting there, call + map. Reads GET /public/pharmacies. Never ranked by money — open, then distance.

import MyPlaceChip from '../ui/MyPlaceChip';
import { Link, useSearchParams } from 'react-router-dom';
import { Store, BadgeCheck, Truck, Stethoscope, ThumbsUp, Clock } from 'lucide-react';
import { LandingShell } from './parts';
import { pickListOf } from '../lib/pickLists';
import { useStore } from '../mock/store';
import { PageHead, Chip, SkeletonCards, LoadError, CallLink, MapLink } from './publicUi';
import useApi, { useDebounced } from '../mock/api/useApi';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');

export function PharmacyCard({ p }) {
    return (
        <article className="flex flex-col rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
            <Link to={`/p/${p.id}`} className="flex items-start gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Store className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[16px] font-semibold">
                        <span className="truncate">{p.name_bn || p.name}</span>
                        {p.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="যাচাই করা" />}
                    </span>
                    <span className="block truncate text-sm text-muted">{[p.area_bn || p.area, p.distance_km != null && `${p.distance_approx ? 'প্রায় ' : ''}${n(p.distance_km)} কিমি`].filter(Boolean).join(' · ')}</span>
                    <span className={cx('mt-1 inline-flex items-center gap-1 text-xs font-semibold', p.open_now ? 'text-emerald-700' : 'text-rose-700')}>
                        <Clock className="h-3.5 w-3.5" /> {p.open_now ? 'এখন খোলা' : 'এখন বন্ধ'} {p.hours_text && <span className="font-normal text-muted">· {p.hours_text}</span>}
                    </span>
                </span>
            </Link>
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                {p.delivery && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-emerald-800"><Truck className="h-3.5 w-3.5" /> ডেলিভারি {p.delivery_charge != null && taka(p.delivery_charge)}</span>}
                {p.doctors > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-1 text-sky-800"><Stethoscope className="h-3.5 w-3.5" /> {n(p.doctors)} জন ডাক্তার বসেন</span>}
                {p.recommendations > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-1 text-violet-800"><ThumbsUp className="h-3.5 w-3.5" /> {n(p.recommendations)} জন সুপারিশ</span>}
                {!p.shares_stock && <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">স্টক দেখায় না</span>}
                {(p.services || []).filter((x) => x !== 'হোম ডেলিভারি' && x !== 'ডাক্তার বসেন').slice(0, 3).map((x) => <span key={x} className="rounded-full bg-slate-100 px-2 py-1 text-slate-700">{x}</span>)}
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
                <Link to={`/p/${p.id}`} className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-800">দোকান দেখুন</Link>
                <CallLink phone={p.phone} />
                <MapLink place={p} />
            </div>
        </article>
    );
}

export default function Pharmacies() {
    const [sp, setSp] = useSearchParams();
    const st = useStore();
    const q = sp.get('q') || '';
    const on = (k) => sp.get(k) === '1';
    const set = (k, v) => setSp((p) => { const x = new URLSearchParams(p); v ? x.set(k, v) : x.delete(k); return x; }, { replace: true });
    const dq = useDebounced(q);
    const list = useApi('/public/pharmacies', { q: dq, open_now: sp.get('open') || '', delivery: sp.get('delivery') || '', open24: sp.get('h24') || '', service: sp.get('service') || '', per_page: 50 }, { deps: [st.networkPharmacies] }); // "আমার এলাকা" changed → distances again
    // services from Admin's list (the same words shops pick on their profile)
    const services = pickListOf(st, 'profile.pharmacyServices');

    return (
        <LandingShell title={['ফার্মেসি', 'Pharmacies']}>
            <PageHead
                title="কাছের ফার্মেসি"
                text="কোন দোকান এখন খোলা, ডেলিভারি দেয় কি না, কোন ডাক্তার বসেন — কাছেরটা আগে। টাকা দিয়ে কেউ ওপরে আসে না।"
                q={q}
                onQ={(v) => set('q', v)}
                placeholder="দোকানের নাম বা এলাকা — যেমন: মিরপুর ২"
                label="ফার্মেসি খুঁজুন"
            >
                {/* where "কাছের" is measured from — GPS or the person's area */}
                <MyPlaceChip className="mt-3" />
                <div className="mt-3 flex flex-wrap gap-2">
                    <Chip on={on('open')} onClick={() => set('open', on('open') ? '' : '1')}>এখন খোলা</Chip>
                    <Chip on={on('delivery')} onClick={() => set('delivery', on('delivery') ? '' : '1')}><Truck className="mr-1 inline h-3.5 w-3.5" /> ডেলিভারি দেয়</Chip>
                    <Chip on={on('h24')} onClick={() => set('h24', on('h24') ? '' : '1')}>২৪ ঘণ্টা</Chip>
                    <select value={sp.get('service') || ''} onChange={(e) => set('service', e.target.value)} aria-label="সার্ভিস" className={cx('h-10 rounded-full px-3 text-sm ring-1', sp.get('service') ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                        <option value="">সার্ভিস: সব</option>
                        {services.map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                </div>
            </PageHead>
            <section className="mx-auto max-w-6xl px-4 py-6">
                {list.error ? (
                    <LoadError error={list.error} onRetry={list.reload} />
                ) : list.loading && !list.data ? (
                    <SkeletonCards h="h-48" />
                ) : (
                    <>
                        <p className="mb-3 text-sm text-muted">{n(list.meta?.total || 0)}টা দোকান · কাছেরটা আগে</p>
                        {list.data?.length ? (
                            <div className={cx('grid gap-3 sm:grid-cols-2 lg:grid-cols-3', list.loading && 'opacity-60')}>
                                {list.data.map((p) => <PharmacyCard key={p.id} p={p} />)}
                            </div>
                        ) : (
                            <p className="rounded-2xl bg-white p-5 text-center text-muted ring-1 ring-line">এই খোঁজে কোনো দোকান নেই — ফিল্টার কমিয়ে দেখুন।</p>
                        )}
                    </>
                )}
            </section>
        </LandingShell>
    );
}
