// Local Health Demand — what an AREA is looking for (never a person). Owner: Agent Q.
// Sources (read, not copied): cp_searches aggregate, com_posts med_avail, the pharmacy's own customer requests,
// approved com_alerts. Pharmacy view (?as=ph or a pharmacy identity) = demand its stock does not cover.

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, Pill, Stethoscope, Siren, ShoppingCart, ShieldCheck, Store, ChevronRight } from 'lucide-react';
import { Badge, Button, Segmented } from '../../ui/kit';
import { cx } from '../../lib/format';
import { AREA_GROUPS, areaBn, areaOf, areaDemand } from '../../mock/slices/communityPlus';
import { C, bn } from './lib';
import { useCom, Chips, EmptyHint } from './ui';

/** Below this, a number could point at one family — keep it hidden. */
const MIN_SHOW = 3;

function RankBars({ rows, tone, unit }) {
    const max = Math.max(1, ...rows.map((r) => r.count));
    return (
        <ol className="space-y-3">
            {rows.map((r, i) => (
                <li key={r.k || r.label}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-[15px]">
                        <span className="min-w-0 truncate"><span className="mr-1.5 text-xs font-semibold text-muted">{bn(i + 1)}</span>{r.name || r.label}</span>
                        <span className="shrink-0 text-sm tabular-nums text-muted">{bn(r.count)} {unit}</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                        <div className={cx('h-full rounded-full', tone)} style={{ width: `${Math.max(6, (r.count / max) * 100)}%` }} />
                    </div>
                </li>
            ))}
        </ol>
    );
}

function Section({ icon: Icon, title, hint, children, tone }) {
    return (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <div className="mb-3 flex items-start gap-2.5">
                <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tone)}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0">
                    <h2 className="text-[16px] font-semibold leading-snug">{title}</h2>
                    {hint && <p className="text-xs text-muted">{hint}</p>}
                </div>
            </div>
            {children}
        </section>
    );
}

function PharmacyGap({ area, demand }) {
    const { st, me } = useCom();
    const navigate = useNavigate();
    const ph = me.pharmacy || st.networkPharmacies.find((p) => p.live);
    const own = !!ph?.live;
    const have = (id) => (id == null ? 0 : ph?.live ? st.stockOf(id) : ph?.stock?.[id] || 0);
    const rows = demand.medicines
        .filter((r) => r.count >= MIN_SHOW)
        .map((r) => {
            const med = r.medicineId != null ? st.medicineById(r.medicineId) : null;
            const qty = have(r.medicineId);
            const low = med ? qty <= (med.reorder || 0) : true;
            return { ...r, med, qty, gap: !med ? 'catalog' : qty <= 0 ? 'out' : low ? 'low' : null };
        })
        .filter((r) => r.gap);
    const buy = () => (own ? navigate('/pharmacy/purchase') : st.notify(`${ph?.name || 'আপনার ফার্মেসি'}-এর পারচেজ স্ক্রিন খুলবে (ডেমো)`));
    return (
        <Section icon={Store} tone="bg-emerald-50 text-emerald-700" title="আপনার এলাকায় যা খোঁজা হচ্ছে কিন্তু আপনার স্টকে নেই" hint={`${ph?.name || 'ফার্মেসি'} · ${areaBn(area)}`}>
            {rows.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted">ভালো খবর — খোঁজা সব ওষুধ আপনার স্টকে আছে।</p>
            ) : (
                <ul className="space-y-2">
                    {rows.map((r) => (
                        <li key={r.k} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                            <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{r.name}</span>
                                <span className="block text-xs text-muted">এই সপ্তাহে {bn(r.count)} বার খোঁজা · {r.med?.generic || 'ক্যাটালগে নেই'}</span>
                            </span>
                            <Badge tone={r.gap === 'out' ? 'red' : r.gap === 'low' ? 'amber' : 'slate'}>{r.gap === 'out' ? 'স্টকে নেই' : r.gap === 'low' ? `অল্প (${bn(r.qty)})` : 'নতুন ওষুধ'}</Badge>
                        </li>
                    ))}
                </ul>
            )}
            <Button className="mt-3 w-full" size="lg" onClick={buy}><ShoppingCart className="h-5 w-5" /> পারচেজে যোগ করুন</Button>
            <p className="mt-2 text-[11px] text-muted">কে খুঁজেছে দেখানো হয় না — শুধু এলাকার মোট সংখ্যা।</p>
        </Section>
    );
}

export default function Demand() {
    const { st, me } = useCom();
    const [params] = useSearchParams();
    const isPharmacy = me.kind === 'pharmacy';
    const [view, setView] = useState(params.get('as') === 'ph' || isPharmacy ? 'ph' : 'all');
    const [area, setArea] = useState(() => {
        const a = areaOf(me.area);
        return AREA_GROUPS.some((g) => g.id === a) ? a : 'Mirpur';
    });
    const demand = areaDemand(st, area);
    const meds = demand.medicines.filter((r) => r.count >= MIN_SHOW).slice(0, 6);
    const hiddenMeds = demand.medicines.filter((r) => r.count < MIN_SHOW).length;
    const specs = demand.specialties.filter((r) => r.count >= MIN_SHOW).slice(0, 5);

    return (
        <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-3xl bg-indigo-50 p-4 text-sm text-indigo-950 ring-1 ring-indigo-100">
                <BarChart3 className="mt-0.5 h-6 w-6 shrink-0 text-indigo-600" />
                <p>আপনার এলাকায় মানুষ কোন ওষুধ ও ডাক্তার খুঁজছেন — শুধু মোট সংখ্যা, কারো নাম বা ঠিকানা নয়।</p>
            </div>

            {(isPharmacy || view === 'ph') && (
                <Segmented className="h-11" value={view} onChange={setView} options={[{ value: 'all', label: 'সবার জন্য' }, { value: 'ph', label: 'ফার্মেসির চোখে' }]} />
            )}

            <Chips value={area} onChange={setArea} items={AREA_GROUPS.map((g) => ({ value: g.id, label: g.bn }))} />

            {view === 'ph' && <PharmacyGap area={area} demand={demand} />}

            <Section icon={Pill} tone="bg-teal-50 text-teal-700" title="সবচেয়ে বেশি খোঁজা, কিন্তু পাওয়া যাচ্ছে না" hint={`${areaBn(area)} · গত ৭ দিন`}>
                {meds.length ? <RankBars rows={meds} tone="bg-teal-500" unit="বার" /> : <p className="py-3 text-center text-sm text-muted">এই এলাকায় এখনো যথেষ্ট তথ্য নেই</p>}
                {hiddenMeds > 0 && <p className="mt-3 text-[11px] text-muted">আরও {bn(hiddenMeds)}টি ওষুধ খুব কম খোঁজা — গোপনীয়তার জন্য দেখানো হয়নি।</p>}
                <Link to="/patient/medicines" className="mt-3 flex h-11 items-center justify-center gap-1 rounded-xl bg-slate-50 text-sm font-medium text-slate-700">ওষুধ খুঁজুন <ChevronRight className="h-4 w-4" /></Link>
            </Section>

            <Section icon={Stethoscope} tone="bg-violet-50 text-violet-700" title="যে ধরনের ডাক্তার মানুষ খুঁজছেন" hint={`${areaBn(area)} · প্রশ্ন ও খোঁজ থেকে`}>
                {specs.length ? <RankBars rows={specs.map((s) => ({ ...s, k: s.label }))} tone="bg-violet-500" unit="জন" /> : <p className="py-3 text-center text-sm text-muted">এখনো যথেষ্ট তথ্য নেই</p>}
                <Link to={`${C}/find?tab=doctors`} className="mt-3 flex h-11 items-center justify-center gap-1 rounded-xl bg-slate-50 text-sm font-medium text-slate-700">ডাক্তার খুঁজুন <ChevronRight className="h-4 w-4" /></Link>
            </Section>

            <Section icon={Siren} tone="bg-amber-50 text-amber-700" title="এই এলাকার সক্রিয় সতর্কতা">
                {demand.alerts.length === 0 ? (
                    <EmptyHint icon={ShieldCheck} title="এখন কোনো সতর্কতা নেই" />
                ) : (
                    <div className="space-y-2">
                        {demand.alerts.map((a) => (
                            <Link key={a.id} to={`${C}/alerts`} className="block rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
                                <div className="font-medium text-amber-950">{a.title}</div>
                                <div className="text-xs text-amber-800">{a.area}</div>
                            </Link>
                        ))}
                    </div>
                )}
            </Section>
        </div>
    );
}
