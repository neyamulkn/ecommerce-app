// Facility dashboard — what needs doing now (one tap each) + how the place is doing (bookings, rating, who sends patients).
import { Link } from 'react-router-dom';
import { Inbox, FlaskConical, Star, Phone, Tags, ChevronRight, BadgeCheck, Clock, Droplets, Send, FileSignature } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Card, PageHeader, Stat, EmptyState } from '../../ui/kit';
import GlanceCards from '../../ui/GlanceCards';
import { digits, taka } from '../../lib/format';
import { facilityById, hasFeature, reviewStats, typeBn, MIN_REVIEWS, AMBULANCE_KINDS } from '../../lib/facilities';
import { NEXT_STEP, labBookings } from './Bookings';
import { orgAccess } from '../../mock/slices/orgStaff';
import { F } from './paths';

const STEP_ICON = { booked: Inbox, assigned: Droplets, collected: Send, processing: FileSignature };

const monthStart = () => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
};

export default function Dashboard() {
    const st = useStore();
    const fac = facilityById(st, st.fc_current);
    if (!fac) return <EmptyState title="প্রতিষ্ঠান পাওয়া যায়নি" />;
    const rs = reviewStats(st, fac.id);

    if (fac.type === 'ambulance') {
        const calls = (st.fc_calls || []).filter((c) => c.facilityId === fac.id);
        return (
            <div className="mx-auto max-w-4xl space-y-4">
                <PageHeader title={fac.nameBn || fac.name} en={fac.name} subtitle={`${typeBn(fac.type)} · ${fac.hours}`} />
                <Card className={fac.available ? 'border-emerald-200 bg-emerald-50 p-4' : 'border-slate-200 bg-slate-50 p-4'}>
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <div className="font-semibold">{fac.available ? 'এখন গাড়ি খালি — লিস্টে উপরে দেখাচ্ছে' : 'এখন খালি নেই — লিস্টে নিচে'}</div>
                            <div className="text-xs text-muted">রোগী সরাসরি {fac.phone}-এ কল করেন</div>
                        </div>
                        <button type="button" onClick={() => st.fc_update({ available: !fac.available })} className="h-11 rounded-xl bg-white px-4 text-sm font-medium ring-1 ring-line">{fac.available ? 'ব্যস্ত করুন' : 'খালি করুন'}</button>
                    </div>
                </Card>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    <Stat label="অ্যাপ থেকে কল" value={digits(calls.length)} icon={Phone} />
                    <Stat label="শুরুর ভাড়া" value={taka(fac.fare)} />
                    <Stat label="রিভিউ" value={rs.show ? `★ ${digits(rs.avg)}` : 'নতুন'} hint={`${digits(rs.count)}টি যাচাইকৃত`} icon={Star} />
                </div>
                <Card className="p-4">
                    <div className="mb-1 text-sm font-semibold">গাড়ির ধরন</div>
                    <div className="flex flex-wrap gap-1.5">{(fac.fleet || []).map((k) => <Badge key={k}>{AMBULANCE_KINDS.find((x) => x.id === k)?.bn}</Badge>)}</div>
                    <Link to={`${F}/profile`} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">ভাড়া ও গাড়ি বদলান</Link>
                </Card>
            </div>
        );
    }

    const all = labBookings(st, fac.id);
    const todo = all.filter((b) => NEXT_STEP[b.status]);
    const m0 = monthStart();
    const month = all.filter((b) => b.at >= m0 && b.status !== 'cancelled');
    const fromPharmacy = month.filter((b) => b.bookedBy).length;
    const testsListed = Object.keys(fac.prices || {}).length;
    // Each person's "to do" = only the steps their role may press (reception: new bookings, pathologist: reports to sign…).
    const acc = orgAccess(st, 'facility');
    const groups = Object.entries(NEXT_STEP).map(([k, v]) => ({ k, ...v, n: todo.filter((b) => b.status === k).length })).filter((g) => acc.can(g.perm)); // zero stays as a grey ✓ card — same place every day

    return (
        <div className="mx-auto max-w-5xl space-y-4">
            <PageHeader
                title={fac.nameBn || fac.name}
                en={fac.name}
                subtitle={<span className="inline-flex flex-wrap items-center gap-1.5">{typeBn(fac.type)} · {fac.areaBn || fac.area} {fac.verified && <Badge tone="green"><BadgeCheck className="h-3 w-3" /> লাইসেন্স যাচাইকৃত</Badge>}</span>}
            />

            {/* এখন যা করতে হবে — one count card per step this person may press (same steps as the bookings tabs) */}
            <section aria-labelledby="fac-now-h">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                    <h2 id="fac-now-h" className="text-[17px] font-semibold">এখন যা করতে হবে</h2>
                    <Link to={`${F}/bookings`} className="text-xs font-medium text-brand-700">সব বুকিং →</Link>
                </div>
                {groups.length ? (
                    <GlanceCards items={groups.map((g) => ({ key: g.k, to: `${F}/bookings?tab=${g.k}`, icon: STEP_ICON[g.k] || Inbox, tone: g.k === 'booked' ? 'amber' : 'brand', n: g.n, label: g.todo, sub: g.who, urgent: g.k === 'booked' }))} />
                ) : (
                    <p className="rounded-2xl bg-white p-4 text-sm text-muted ring-1 ring-line">সব কাজ শেষ — নতুন বুকিং এলে এখানে আসবে।</p>
                )}
            </section>

            {/* how the place is doing — each number opens its page */}
            <section aria-labelledby="fac-month-h">
                <h2 id="fac-month-h" className="mb-2 text-[17px] font-semibold">এই মাসে</h2>
                <GlanceCards
                    items={[
                        { key: 'month', to: `${F}/bookings`, icon: Inbox, tone: 'brand', n: month.length, label: 'এই মাসের বুকিং', sub: 'বাতিল ছাড়া' },
                        { key: 'pharmacy', to: `${F}/bookings`, icon: FlaskConical, tone: 'violet', n: fromPharmacy, label: 'ফার্মেসি থেকে এসেছে', sub: 'পার্টনার ফার্মেসির কাউন্টার' },
                        { key: 'reviews', to: `${F}/reviews`, icon: Star, tone: 'amber', value: rs.show ? `★ ${digits(rs.avg)}` : 'নতুন', label: 'রিভিউ', sub: rs.show ? `${digits(rs.count)}টি যাচাইকৃত` : `${digits(MIN_REVIEWS)}টি হলে গড় দেখাবে` },
                        { key: 'prices', to: `${F}/prices`, icon: Tags, tone: 'green', n: testsListed, label: 'লিস্টে টেস্ট', sub: 'রোগীরা দাম দেখতে পান' },
                    ]}
                />
            </section>

            {hasFeature(fac, 'tests') && testsListed < 6 && (
                <Link to={`${F}/prices`} className="flex min-h-14 items-center gap-3 rounded-2xl bg-amber-50 px-4 text-sm text-amber-900 ring-1 ring-amber-200">
                    <Clock className="h-5 w-5 shrink-0" />
                    <span className="flex-1">আরও টেস্টের দাম দিন — দাম তুলনায় আপনাকে বেশি রোগী খুঁজে পাবে</span>
                    <ChevronRight className="h-4 w-4" />
                </Link>
            )}
        </div>
    );
}
