// Public lab tests /lab-tests (no login): pick the tests (from the prescription), see what each place charges in
// total — cheapest first, home collection fee added when wanted — then book in the patient app with the same choice.
// Labs listed below. Reads GET /public/lab-tests, /public/lab-quote, /public/labs. URL keeps ?tests=&home=.

import { useStore } from '../mock/store';
import MyPlaceChip from '../ui/MyPlaceChip';
import { Link, useSearchParams } from 'react-router-dom';
import { FlaskConical, Check, Home as HomeIcon, Clock, Star, BadgeCheck, ArrowRight, Droplet, ScanLine } from 'lucide-react';
import { LandingShell } from './parts';
import { PageHead, Chip, SkeletonCards, LoadError, scrollToId } from './publicUi';
import useApi, { useDebounced } from '../mock/api/useApi';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');
const TTL = 10 * 60 * 1000;

export function Rating({ rating, reviews }) {
    if (rating == null) return reviews ? <span className="text-xs text-muted">{n(reviews)}টা রিভিউ</span> : null;
    return <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-700"><Star className="h-3.5 w-3.5 fill-current" /> {n(rating)} <span className="font-normal text-muted">({n(reviews)})</span></span>;
}

export function LabCard({ l }) {
    return (
        <Link to={`/lab/${l.id}`} className="lift flex items-start gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-700"><FlaskConical className="h-6 w-6" /></span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 font-semibold"><span className="truncate">{l.name_bn || l.name}</span>{l.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="যাচাই করা" />}</span>
                <span className="block truncate text-sm text-muted">{l.type_bn} · {l.area_bn || l.area}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="text-slate-600">{n(l.tests_count)}টা টেস্ট</span>
                    {l.home_collection ? <span className="text-emerald-700">বাসা থেকে নমুনা {l.home_fee != null && `· ${taka(l.home_fee)}`}</span> : <span className="text-muted">শুধু ল্যাবে গিয়ে</span>}
                    <Rating rating={l.rating} reviews={l.reviews} />
                </span>
            </span>
        </Link>
    );
}

export default function LabTests() {
    const [sp, setSp] = useSearchParams();
    const q = sp.get('q') || '';
    const picked = (sp.get('tests') || '').split(',').filter(Boolean);
    const home = sp.get('home') !== '0';
    const set = (k, v) => setSp((p) => { const x = new URLSearchParams(p); v ? x.set(k, v) : x.delete(k); return x; }, { replace: true });
    const toggle = (code) => set('tests', (picked.includes(code) ? picked.filter((c) => c !== code) : [...picked, code]).join(','));

    const dq = useDebounced(q);
    const tests = useApi('/public/lab-tests', { q: dq }, { ttl: TTL });
    const quote = useApi(picked.length ? '/public/lab-quote' : null, { tests: picked.join(','), home: home ? '1' : '0' }, { deps: [useStore().my_place] }); // home visit depends on the person's area
    const labs = useApi('/public/labs', null, { ttl: TTL });
    const fasting = (tests.data || []).filter((t) => picked.includes(t.code) && t.fasting);
    const bookUrl = (labId) => `/patient/lab?tests=${encodeURIComponent(picked.join(','))}&lab=${labId}&home=${home ? 1 : 0}`;

    return (
        <LandingShell title={['ল্যাব টেস্ট', 'Lab tests']} bottomPad>
            <PageHead
                title="ল্যাব টেস্টের দাম"
                text="প্রেসক্রিপশনের টেস্টগুলো বাছুন — কোথায় মোট কত পড়বে, বাসা থেকে নমুনা নেবে কি না, এক নজরে। সস্তাটা আগে।"
                q={q}
                onQ={(v) => set('q', v)}
                placeholder="টেস্টের নাম — যেমন: সুগার, থাইরয়েড, CBC"
                label="টেস্ট খুঁজুন"
            >
                {/* the person's area → which labs come home to collect (lab's "কোন এলাকায় নমুনা নিতে যান") */}
                <MyPlaceChip className="mt-3" />
                <div className="mt-3 flex flex-wrap gap-2">
                    <Chip on={home} onClick={() => set('home', home ? '0' : '')}><HomeIcon className="mr-1 inline h-3.5 w-3.5" /> বাসা থেকে নমুনা নিক</Chip>
                    {picked.length > 0 && <Chip on={false} onClick={() => set('tests', '')}>বাছাই মুছুন</Chip>}
                </div>
            </PageHead>

            <div className="mx-auto grid max-w-6xl gap-5 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
                {/* tests to pick */}
                <section aria-labelledby="tests-h">
                    <h2 id="tests-h" className="mb-3 text-sm text-muted">{picked.length ? `${n(picked.length)}টা টেস্ট বাছাই করা` : 'এক বা একাধিক টেস্ট বাছুন'}</h2>
                    {tests.error ? (
                        <LoadError error={tests.error} onRetry={tests.reload} />
                    ) : tests.loading && !tests.data ? (
                        <SkeletonCards n={6} h="h-24" className="lg:grid-cols-2" />
                    ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                            {tests.data.map((t) => {
                                const on = picked.includes(t.code);
                                return (
                                    <button key={t.code} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(t.code)} className={cx('press flex items-start gap-3 rounded-2xl p-3.5 text-left ring-1 transition', on ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-line hover:ring-brand-300')}>
                                        <span className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-slate-300')}>{on && <Check className="h-4 w-4" />}</span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-semibold leading-snug">{t.name_bn}</span>
                                            <span className="block text-sm text-slate-600">{t.what_for}</span>
                                            <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                                                <span className="inline-flex items-center gap-1">{t.sample === 'imaging' ? <ScanLine className="h-3.5 w-3.5" /> : <Droplet className="h-3.5 w-3.5" />} রিপোর্ট {t.report_in}</span>
                                                {t.fasting && <span className="font-medium text-amber-700">খালি পেটে {n(t.fasting_hours || 8)} ঘণ্টা</span>}
                                                {!t.home && <span>ল্যাবে গিয়ে করাতে হয়</span>}
                                            </span>
                                        </span>
                                        <span className="shrink-0 text-right">
                                            <span className="block font-semibold tabular-nums">{t.from_price != null ? taka(t.from_price) : '—'}</span>
                                            <span className="block text-[11px] text-muted">থেকে · {n(t.places)} জায়গায়</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* where it costs what */}
                <aside id="quote" aria-labelledby="quote-h" className="scroll-mt-20 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line lg:sticky lg:top-24">
                    <h2 id="quote-h" className="text-[18px] font-bold">কোথায় মোট কত</h2>
                    {!picked.length ? (
                        <p className="mt-2 text-sm text-muted">বাম দিক থেকে টেস্ট বাছুন — যেসব জায়গায় সবগুলো হয়, তাদের মোট দাম এখানে আসবে।</p>
                    ) : quote.loading && !quote.data ? (
                        <SkeletonCards n={2} h="h-20" className="mt-3 sm:grid-cols-1 lg:grid-cols-1" />
                    ) : quote.data?.length ? (
                        <>
                            {fasting.length > 0 && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{fasting.map((t) => t.name_bn).join(', ')} — আগের রাত থেকে খালি পেটে থাকতে হবে।</p>}
                            <ol className="mt-3 space-y-2">
                                {quote.data.map((o, i) => (
                                    <li key={o.lab.id} className={cx('rounded-2xl p-3 ring-1', i === 0 ? 'bg-emerald-50/60 ring-emerald-200 dark:bg-emerald-950/30' : 'ring-line')}>
                                        <div className="flex items-start justify-between gap-2">
                                            <Link to={`/lab/${o.lab.id}`} className="min-w-0">
                                                <span className="block truncate font-semibold">{o.lab.name_bn || o.lab.name}</span>
                                                <span className="block text-xs text-muted">{o.lab.area_bn || o.lab.area}{o.lab.reviews > 0 && <> · <Rating rating={o.lab.rating} reviews={o.lab.reviews} /></>}</span>
                                            </Link>
                                            <span className="shrink-0 text-right">
                                                <span className="block text-[18px] font-bold tabular-nums">{taka(o.total)}</span>
                                                {i === 0 && <span className="text-[11px] font-semibold text-emerald-700">সবচেয়ে কম</span>}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-xs text-muted">
                                            টেস্ট {taka(o.subtotal)}
                                            {home && (o.home_available ? ` + বাসায় আসা ${taka(o.home_fee)}` : ' · বাসায় আসে না, ল্যাবে যেতে হবে')}
                                        </p>
                                        <Link to={bookUrl(o.lab.id)} className="mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-700 text-sm font-semibold text-white hover:bg-brand-800">
                                            বুক করুন <ArrowRight className="h-4 w-4" />
                                        </Link>
                                    </li>
                                ))}
                            </ol>
                        </>
                    ) : (
                        <p className="mt-2 text-sm text-muted">এই সবগুলো টেস্ট এক জায়গায় হয় না — একটা কমিয়ে দেখুন।</p>
                    )}
                </aside>

                {/* labs */}
                <section aria-labelledby="labs-h" className="lg:col-span-2">
                    <h2 id="labs-h" className="mb-3 text-[20px] font-bold">ল্যাব ও ডায়াগনস্টিক সেন্টার</h2>
                    {labs.loading && !labs.data ? <SkeletonCards n={3} h="h-24" /> : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{(labs.data || []).map((l) => <LabCard key={l.id} l={l} />)}</div>
                    )}
                </section>
            </div>

            {/* phone: the total follows you while you pick */}
            {picked.length > 0 && quote.data?.[0] && (
                <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 p-3 backdrop-blur lg:hidden">
                    <button type="button" onClick={() => scrollToId('quote')} className="flex h-12 w-full items-center justify-between rounded-xl bg-brand-700 px-4 font-semibold text-white">
                        <span>{n(picked.length)}টা টেস্ট · {taka(quote.data[0].total)} থেকে</span>
                        <span className="inline-flex items-center gap-1">কোথায় কত <ArrowRight className="h-4 w-4" /></span>
                    </button>
                </div>
            )}
        </LandingShell>
    );
}
