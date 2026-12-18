// AI খুঁজুন — results for an everyday sentence. Shows what the AI understood as chips (✕ = remove that filter),
// every result says WHY it is shown, and লিস্ট ↔ ম্যাপ shows the same results on a map. Manual browsing stays below.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, X, Phone, Stethoscope, FlaskConical, Hospital, Ambulance, MapPin, Mic } from 'lucide-react';
import { Button } from '../../ui/kit';
import NearbyMap, { ListMapToggle } from '../../ui/NearbyMap';
import { cx, digits, taka } from '../../lib/format';
import { kmText, myLocOf } from '../../lib/geo';
import { dropChip, rankAmbulances, rankDoctors, rankHospitals, rankLabs, AI_EXAMPLES } from '../../lib/aiSearch';
import { SPECIALTY_BN } from '../../lib/careEngine';
import { typeBn } from '../../lib/facilities';
import { ReviewSummary } from '../../ui/FacilityReviews';
import { bn } from './lib';
import { useCom, EmptyHint } from './ui';

/** Mic for the search box (demo: fills a sample sentence; real app: Bangla speech-to-text). */
export function VoiceButton({ onText, sample = 'মিরপুরে বাচ্চার জ্বর, আজ দেখাবো' }) {
    const [on, setOn] = useState(false);
    return (
        <button
            type="button"
            aria-label="বলে খুঁজুন"
            onClick={() => {
                setOn(true);
                setTimeout(() => { setOn(false); onText(sample); }, 1200);
            }}
            className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-1', on ? 'animate-pulse bg-rose-600 text-white ring-rose-600' : 'bg-white text-slate-600 ring-line')}
        >
            <Mic className="h-5 w-5" />
        </button>
    );
}

export function AiExamples({ onPick }) {
    return (
        <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted"><Sparkles className="h-3.5 w-3.5 text-violet-600" /> AI-কে সাধারণ কথায় বলুন, যেমন:</div>
            <div className="flex flex-wrap gap-2">
                {AI_EXAMPLES.map((x) => (
                    <button key={x} type="button" onClick={() => onPick(x)} className="min-h-10 rounded-full bg-violet-50 px-3 text-left text-sm text-violet-900 ring-1 ring-violet-100">{x}</button>
                ))}
            </div>
        </div>
    );
}

const Reasons = ({ list }) => (
    <div className="mt-1.5 flex flex-wrap gap-1">
        {list.map((r) => <span key={r} className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">✓ {r}</span>)}
    </div>
);

export default function AiFind({ query, onOpenDoctor }) {
    const { st } = useCom();
    const navigate = useNavigate();
    const [q, setQ] = useState(query);
    const [view, setView] = useState('list');
    const [sel, setSel] = useState(null);
    useEffect(() => setQ(query), [query]);

    const rows =
        q.kind === 'doctor'
            ? rankDoctors(st, q).map((x) => ({
                  id: x.d.id, icon: Stethoscope, name: x.d.name, sub: `${SPECIALTY_BN[x.d.specialty] || x.d.specialty} · ${x.d.degrees}`, reasons: x.reasons, warn: x.warn, right: x.fee ? `${taka(x.fee)}` : '', rightSub: 'ফি', km: x.distanceKm, geo: x.geo,
                  actions: [{ label: 'প্রোফাইল', run: () => onOpenDoctor(x.d.id) }, { label: 'বুক করুন', primary: true, run: () => navigate(`/d/${x.d.id}`) }],
              }))
            : q.kind === 'lab'
              ? rankLabs(st, q).map((x) => ({
                    id: x.fac.id, icon: FlaskConical, name: x.fac.nameBn || x.fac.name, sub: `${typeBn(x.fac.type)} · ${x.fac.areaBn || x.fac.area}`, review: x.fac.id, reasons: x.reasons, right: taka(x.subtotal), rightSub: 'টেস্টের দাম', km: x.distanceKm, geo: x.geo,
                    actions: [{ label: 'কল', href: `tel:${x.fac.phone}` }, { label: 'বুক করুন', primary: true, run: () => navigate('/patient/lab') }],
                }))
              : q.kind === 'ambulance'
                ? rankAmbulances(st, q).map((x) => ({
                      id: x.f.id, icon: Ambulance, name: x.f.nameBn || x.f.name, sub: `${x.f.areaBn || x.f.area} · ${x.f.hours}`, review: x.f.id, reasons: x.reasons, right: taka(x.f.fare), rightSub: 'থেকে', km: x.distanceKm, geo: x.geo,
                      actions: [{ label: 'কল করুন', primary: true, href: `tel:${x.f.phone}`, run: () => st.fc_logCall(x.f.id, st.com_me?.replace('pt:', '')) }],
                  }))
                : rankHospitals(st, q).map((x) => ({
                      id: x.h.id, icon: Hospital, name: x.h.nameBn || x.h.name, sub: `${x.h.type} · ${x.h.areaBn || x.h.area}`, reasons: (x.h.depts || []).slice(0, 3), right: '', km: x.distanceKm, geo: x.geo,
                      actions: [{ label: 'কল', primary: true, href: `tel:${x.h.phone}` }],
                  }));

    const mapItems = rows.filter((r) => r.geo).map((r) => ({ id: r.id, name: r.name, lat: r.geo.lat, lng: r.geo.lng, status: 'info', pinLabel: r.right || '', distanceKm: r.km, open: true, area: r.sub, raw: r }));

    return (
        <section className="space-y-3 rounded-3xl bg-white p-4 ring-1 ring-violet-200">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-violet-900"><Sparkles className="h-4 w-4" /> AI বুঝেছে — ভুল হলে ✕ চেপে সরান</div>
            <div className="flex flex-wrap gap-1.5">
                {q.chips.map((c) => (
                    <span key={c.key} className="inline-flex h-9 items-center gap-1 rounded-full bg-violet-50 pl-3 pr-1 text-sm text-violet-900 ring-1 ring-violet-200">
                        {c.label}
                        {!c.fixed && <button type="button" aria-label={`${c.label} সরান`} onClick={() => setQ(dropChip(q, c.key))} className="grid h-8 w-8 place-items-center rounded-full hover:bg-violet-100"><X className="h-3.5 w-3.5" /></button>}
                        {c.fixed && <span className="w-2" />}
                    </span>
                ))}
            </div>

            <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted">{bn(rows.length)}টি মিলেছে · কাছের আর বেশি মিল আগে</span>
                <ListMapToggle value={view} onChange={setView} />
            </div>

            {!rows.length && <EmptyHint title="ঠিক এমন কিছু পাওয়া যায়নি" text="একটা চিপ সরিয়ে দেখুন, বা নিচের লিস্ট থেকে নিজে বাছুন।" />}

            {view === 'map' && rows.length > 0 && (
                <NearbyMap
                    height={360}
                    legend={null}
                    ariaLabel="খোঁজার ফলাফলের ম্যাপ"
                    searchArea={false}
                    items={mapItems}
                    me={{ ...myLocOf(st), label: 'আপনি এখানে' }}
                    selectedId={sel}
                    onSelect={setSel}
                    actions={(it) => it.raw.actions.map((a, i) => ({ key: i, label: a.label, primary: a.primary, href: a.href, onClick: a.run }))}
                    note={mapItems.length < rows.length ? `${bn(rows.length - mapItems.length)}টি অনলাইন — ম্যাপে নেই` : null}
                />
            )}

            {view === 'list' && (
                <ul className="space-y-2">
                    {rows.map((r) => (
                        <li key={r.id} className="rounded-2xl p-3 ring-1 ring-line">
                            <div className="flex items-start gap-3">
                                <r.icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{r.name}</div>
                                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                                        <span>{r.sub}</span>
                                        {r.km != null && <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" /> {digits(kmText(r.km)).replace('km', 'কিমি')}</span>}
                                        {r.review && <ReviewSummary facilityId={r.review} compact />}
                                    </div>
                                    <Reasons list={r.reasons} />
                                    {r.warn?.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{r.warn.map((w) => <span key={w} className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900">! {w}</span>)}</div>}
                                </div>
                                {r.right && <div className="text-right"><b className="tabular-nums">{r.right}</b><span className="block text-[10px] text-muted">{r.rightSub}</span></div>}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {r.actions.map((a) =>
                                    a.href ? (
                                        <a key={a.label} href={a.href} onClick={a.run} className={cx('inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-medium', a.primary ? 'bg-brand-700 text-white' : 'ring-1 ring-line')}><Phone className="h-4 w-4" /> {a.label}</a>
                                    ) : (
                                        <Button key={a.label} variant={a.primary ? 'primary' : 'outline'} onClick={a.run}>{a.label}</Button>
                                    ),
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            <p className="text-[11px] text-muted">AI শুধু কোন ধরনের ডাক্তার বা জায়গা লাগবে তা বাছে — "সেরা ডাক্তার" বলে না। টাকা দিয়ে উপরে ওঠা যায় না।</p>
        </section>
    );
}
