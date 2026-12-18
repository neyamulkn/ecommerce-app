// One medicine /m/:id (no login): price, Rx or not, which nearby shop has it (each shop's sharing rule), the same
// medicine from other companies (cheapest first), what it is for (reviewed facts, never a dose). One main action:
// order (patient app, the medicine already in the cart). Reads GET /public/medicines/{id}, …/availability, …/alternatives.

import { Link, useParams } from 'react-router-dom';
import { Pill, ShoppingBag, BadgeCheck, Truck, Clock, FileWarning, Info, MessagesSquare, ArrowRight, TriangleAlert } from 'lucide-react';
import { LandingShell, SampleTag } from './parts';
import { Crumbs, SkeletonCards, LoadError, CallLink, scrollToId } from './publicUi';
import { MedicineCard, catBn, formAfter } from './Medicines';
import useApi from '../mock/api/useApi';
import { useStore } from '../mock/store';
import { cx, digits, taka } from '../lib/format';

const n = (v) => digits(v, 'bn');
const km = (v) => (v == null ? '' : `${n(v)} কিমি`);

function Section({ id, title, sub, children }) {
    return (
        <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:p-5">
            <h2 id={`${id}-h`} className="text-[18px] font-bold">{title}</h2>
            {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
            <div className="mt-3">{children}</div>
        </section>
    );
}

function List({ items, tone = 'text-slate-700' }) {
    if (!items?.length) return null;
    return (
        <ul className={cx('space-y-1 text-[15px]', tone)}>
            {items.map((x) => <li key={x} className="flex gap-2"><span aria-hidden="true">•</span> {x}</li>)}
        </ul>
    );
}

export default function MedicinePage() {
    const { id } = useParams();
    const st = useStore();
    const med = useApi(`/public/medicines/${id}`);
    // stock changes as the shops sell — refetch when the demo database moves
    const shops = useApi(`/public/medicines/${id}/availability`, null, { deps: [st.batches, st.networkPharmacies] });
    const alts = useApi(`/public/medicines/${id}/alternatives`);
    const m = med.data;

    return (
        <LandingShell title={['ওষুধ', 'Medicine']}>
            <div className="mx-auto max-w-4xl space-y-4 px-4 pb-16 pt-6">
                <Crumbs items={[['ওষুধ', '/medicines'], [m ? m.brand : '…']]} />
                {med.error ? (
                    <LoadError error={med.error} onRetry={med.reload} />
                ) : !m ? (
                    <SkeletonCards n={1} h="h-44" className="sm:grid-cols-1 lg:grid-cols-1" />
                ) : (
                    <>
                        {/* head: what it is, price, Rx — and the one main action */}
                        <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
                            <div className="flex items-start gap-4">
                                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-700"><Pill className="h-7 w-7" /></span>
                                <div className="min-w-0 flex-1">
                                    <h1 className="text-[24px] font-bold leading-tight">{m.brand} <span className="text-[17px] font-normal text-muted">{m.strength} {formAfter(m)}</span></h1>
                                    <p className="mt-0.5 text-[15px] text-slate-700">{m.generic_bn || m.generic}{m.generic_bn && <span className="text-muted"> ({m.generic})</span>}</p>
                                    <p className="text-sm text-muted">{m.company}{m.category && ` · ${catBn(m.category)}`}</p>
                                </div>
                            </div>
                            <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2">
                                <div>
                                    <div className="text-[26px] font-bold tabular-nums text-brand-800">{taka(m.strip_price ?? m.unit_price)}</div>
                                    <div className="text-xs text-muted">{m.strip_price ? `প্রতি পাতা (${n(m.strip_size)}টা) · প্রতিটা ${taka(m.unit_price)}` : `প্রতি ${m.unit === 'Bottle' ? 'বোতল' : 'টা'}`} · কোম্পানির দাম (MRP)</div>
                                </div>
                                <div className={cx('inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium', m.rx_required ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200')}>
                                    {m.rx_required ? <><FileWarning className="h-4 w-4" /> প্রেসক্রিপশন লাগে — অর্ডারে ছবি দিন</> : <><BadgeCheck className="h-4 w-4" /> প্রেসক্রিপশন ছাড়াই পাওয়া যায়</>}
                                </div>
                            </div>
                            <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
                                <Link to={`/patient/medicines?add=${m.id}`} className="press inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-[16px] font-semibold text-white hover:bg-brand-800">
                                    <ShoppingBag className="h-5 w-5" /> অর্ডার দিন
                                </Link>
                                <button type="button" onClick={() => scrollToId('shops')} className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                                    কাছের দোকানে আছে? {shops.data && <span className="rounded-full bg-emerald-100 px-2 text-emerald-800">{n(shops.data.length)}</span>}
                                </button>
                            </div>
                        </section>

                        {/* where it is in stock now — open shops first, then the nearest */}
                        <Section id="shops" title="কাছের কোন দোকানে আছে" sub="দোকান যতটুকু দেখাতে রাজি, ততটুকুই দেখানো হয় · মিরপুর ১০ থেকে দূরত্ব">
                            {shops.loading && !shops.data ? (
                                <SkeletonCards n={2} h="h-20" className="sm:grid-cols-1 lg:grid-cols-1" />
                            ) : shops.data?.length ? (
                                <ul className="divide-y divide-line">
                                    {shops.data.map(({ pharmacy: p, stock_label, fresh }) => (
                                        <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                                            <Link to={`/p/${p.id}`} className="min-w-0 flex-1">
                                                <span className="flex items-center gap-1 font-semibold">{p.name_bn || p.name} {p.verified && <BadgeCheck className="h-4 w-4 text-brand-600" aria-label="যাচাই করা" />}</span>
                                                <span className="block text-sm text-muted">
                                                    {[p.area_bn || p.area, (p.distance_approx && p.distance_km != null ? 'প্রায় ' : '') + km(p.distance_km), p.open_now ? 'এখন খোলা' : 'এখন বন্ধ'].filter(Boolean).join(' · ')}
                                                    {p.delivery && <span className="ml-1 inline-flex items-center gap-0.5 text-emerald-700"><Truck className="h-3.5 w-3.5" /> ডেলিভারি</span>}
                                                </span>
                                            </Link>
                                            <span className={cx('rounded-full px-2.5 py-1 text-xs font-semibold', fresh ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800')}>
                                                {fresh ? stock_label : <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> নিশ্চিত নয় — ফোনে জিজ্ঞেস করুন</span>}
                                            </span>
                                            <CallLink phone={p.phone} />
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <div className="rounded-2xl bg-canvas p-4 text-sm">
                                    <p className="font-medium">কাছের দোকানে এখন দেখা যাচ্ছে না।</p>
                                    <p className="mt-1 text-muted">নিচের একই ওষুধ অন্য কোম্পানির দেখুন, বা অর্ডার দিন — যে দোকান আনতে পারবে সে জানাবে।</p>
                                </div>
                            )}
                        </Section>

                        {/* same medicine, other companies */}
                        {alts.data?.length > 0 && (
                            <Section id="alts" title="একই ওষুধ, অন্য কোম্পানি" sub={`একই জেনেরিক (${m.generic}), একই মাত্রা — ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করে বদলাবেন`}>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {alts.data.map((x) => (
                                        <MedicineCard
                                            key={x.id}
                                            m={x}
                                            extra={x.saving_per_unit > 0 ? <span className="block text-xs font-semibold text-emerald-700">প্রতিটায় {taka(x.saving_per_unit)} কম</span> : null}
                                        />
                                    ))}
                                </div>
                            </Section>
                        )}

                        {/* reviewed facts in plain words — never a dose */}
                        {m.info && (
                            <Section id="info" title="ওষুধটা কী কাজে লাগে" sub={m.info.group}>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <h3 className="mb-1 text-sm font-semibold text-muted">যে কাজে দেওয়া হয়</h3>
                                        <List items={m.info.uses} />
                                    </div>
                                    <div>
                                        <h3 className="mb-1 text-sm font-semibold text-muted">সাধারণ পার্শ্বপ্রতিক্রিয়া</h3>
                                        <List items={m.info.common_side_effects} />
                                    </div>
                                    {m.info.call_doctor_if?.length > 0 && (
                                        <div className="rounded-2xl bg-rose-50 p-3 sm:col-span-2 dark:bg-rose-950/30">
                                            <h3 className="mb-1 flex items-center gap-1 text-sm font-semibold text-rose-800 dark:text-rose-300"><TriangleAlert className="h-4 w-4" /> সাবধান</h3>
                                            <List items={m.info.call_doctor_if} tone="text-rose-900 dark:text-rose-200" />
                                        </div>
                                    )}
                                    {m.info.food && <p className="text-sm text-slate-700"><b>খাবার:</b> {m.info.food}</p>}
                                    {m.info.pregnancy && <p className="text-sm text-slate-700"><b>গর্ভাবস্থায়:</b> {m.info.pregnancy}</p>}
                                </div>
                                <p className="mt-4 flex items-start gap-1.5 text-xs text-muted">
                                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> ডোজ নিজে বদলাবেন না — ডাক্তারের লেখা মতো খান। তথ্য ফার্মাসিস্টের যাচাই করা <SampleTag />
                                </p>
                            </Section>
                        )}

                        {/* the community door — a question about this medicine */}
                        <Link to="/community/qa" className="press flex items-center gap-3 rounded-3xl bg-brand-50 p-4 ring-1 ring-brand-200">
                            <MessagesSquare className="h-6 w-6 shrink-0 text-brand-700" />
                            <span className="min-w-0 flex-1">
                                <span className="block font-semibold text-brand-900">{m.brand} নিয়ে প্রশ্ন আছে?</span>
                                <span className="block text-sm text-brand-800">কমিউনিটিতে জিজ্ঞেস করুন — যাচাই করা ডাক্তার ও ফার্মাসিস্ট উত্তর দেন</span>
                            </span>
                            <ArrowRight className="h-5 w-5 text-brand-700" />
                        </Link>
                    </>
                )}
            </div>
        </LandingShell>
    );
}
