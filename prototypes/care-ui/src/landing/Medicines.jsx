// Public medicine search /medicines (no login): name / generic / company, category chips, price per strip, Rx tag.
// Reads GET /public/medicines (useApi — demo: mock/api, live: Laravel). The URL keeps the search (?q=&cat=), so a
// result can be shared or come back after "back".

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pill, FileWarning, ArrowRight, MessagesSquare } from 'lucide-react';
import { LandingShell } from './parts';
import { PageHead, Chip, SkeletonCards, LoadError } from './publicUi';
import useApi, { useDebounced } from '../mock/api/useApi';
import { cx, digits, taka } from '../lib/format';

// Master categories (English in the data) → plain Bangla on screen.
export const CAT_BN = {
    'Pain & Fever': 'জ্বর ও ব্যথা', Gastric: 'গ্যাস্ট্রিক', Allergy: 'অ্যালার্জি', Respiratory: 'সর্দি-কাশি', Antibiotic: 'অ্যান্টিবায়োটিক', Diabetes: 'ডায়াবেটিস',
    Cardiac: 'হার্ট ও প্রেশার', 'Blood Pressure': 'প্রেশার', Vitamin: 'ভিটামিন', Vitamins: 'ভিটামিন', Skin: 'চর্ম', Eye: 'চোখ', Child: 'শিশু', 'Women Health': 'মহিলাদের', General: 'সাধারণ',
};
export const catBn = (c) => CAT_BN[c] || c;
/** "Tablet" after the name — skipped when the name already says it ("Napa Syrup", not "Napa Syrup Syrup"). */
export const formAfter = (m) => (m.form && !m.brand.toLowerCase().includes(m.form.toLowerCase()) ? m.form : '');
const n = (v) => digits(v, 'bn');

/** One medicine row — brand big, generic under it, price on the right. */
export function MedicineCard({ m, extra }) {
    return (
        <Link to={`/m/${m.id}`} className="lift group flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-700"><Pill className="h-6 w-6" /></span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold">{m.brand} <span className="font-normal text-muted">{formAfter(m)}</span></span>
                <span className="block truncate text-sm text-slate-600">{m.generic_bn || m.generic} {m.strength && `· ${m.strength}`}</span>
                <span className="block truncate text-xs text-muted">{m.company}{m.rx_required && <span className="ml-1.5 font-medium text-amber-700">· প্রেসক্রিপশন লাগে</span>}</span>
                {extra}
            </span>
            <span className="shrink-0 text-right">
                <span className="block font-semibold tabular-nums">{taka(m.strip_price ?? m.unit_price)}</span>
                <span className="block text-[11px] text-muted">{m.strip_price ? `প্রতি পাতা (${n(m.strip_size)}টা)` : 'প্রতিটা'}</span>
            </span>
        </Link>
    );
}

export default function Medicines() {
    const [sp, setSp] = useSearchParams();
    const q = sp.get('q') || '';
    const cat = sp.get('cat') || '';
    const [pages, setPages] = useState(1);
    const set = (k, v) => {
        setPages(1);
        setSp((p) => { const x = new URLSearchParams(p); v ? x.set(k, v) : x.delete(k); return x; }, { replace: true });
    };
    const dq = useDebounced(q);
    const cats = useApi('/public/medicine-categories', null, { ttl: 10 * 60 * 1000 });
    const list = useApi('/public/medicines', { q: dq, category: cat, per_page: 24 * pages });

    return (
        <LandingShell title={['ওষুধ খুঁজুন', 'Find medicine']}>
            <PageHead
                title="ওষুধ খুঁজুন"
                text="দাম, জেনেরিক নাম, একই ওষুধের অন্য কোম্পানি — আর কাছের কোন দোকানে আছে। লগইন লাগে না।"
                q={q}
                onQ={(v) => set('q', v)}
                placeholder="ওষুধের নাম, জেনেরিক বা কোম্পানি — যেমন: নাপা, Omeprazole"
                label="ওষুধ খুঁজুন"
            >
                <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
                    <Chip on={!cat} onClick={() => set('cat', '')}>সব</Chip>
                    {(cats.data || []).map((c) => (
                        <Chip key={c.name} on={cat === c.name} onClick={() => set('cat', cat === c.name ? '' : c.name)}>
                            {catBn(c.name)}
                        </Chip>
                    ))}
                </div>
            </PageHead>

            <section className="mx-auto max-w-6xl px-4 py-6">
                {list.error ? (
                    <LoadError error={list.error} onRetry={list.reload} />
                ) : list.loading && !list.data ? (
                    <SkeletonCards />
                ) : (
                    <>
                        <p className="mb-3 text-sm text-muted">
                            {n(list.meta?.total || 0)}টা ওষুধ{q && ` — "${q}"`} · দাম কোম্পানির ঠিক করা (MRP)
                        </p>
                        {list.data?.length ? (
                            <div className={cx('grid gap-3 sm:grid-cols-2 lg:grid-cols-3', list.loading && 'opacity-60')}>
                                {list.data.map((m) => <MedicineCard key={m.id} m={m} />)}
                            </div>
                        ) : (
                            <div className="rounded-3xl bg-white p-6 text-center ring-1 ring-line">
                                <FileWarning className="mx-auto h-10 w-10 text-slate-400" />
                                <p className="mt-2 font-semibold">"{q}" পাওয়া যায়নি</p>
                                <p className="mt-1 text-sm text-muted">বানান একটু বদলে দেখুন, বা জেনেরিক নাম লিখুন (যেমন Paracetamol)।</p>
                                <Link to="/community/qa" className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-800">
                                    <MessagesSquare className="h-4 w-4" /> কমিউনিটিতে জিজ্ঞেস করুন
                                </Link>
                            </div>
                        )}
                        {list.meta && list.meta.total > list.data?.length && 24 * pages < 100 && (
                            <button type="button" onClick={() => setPages((p) => p + 1)} className="mx-auto mt-5 flex h-12 items-center gap-1.5 rounded-xl bg-white px-5 font-medium ring-1 ring-line hover:bg-slate-50">
                                আরও দেখুন <ArrowRight className="h-4 w-4" />
                            </button>
                        )}
                    </>
                )}
            </section>
        </LandingShell>
    );
}
