// Find → টেস্টের দাম + অ্যাম্বুলেন্স. Both read the facility registry (lab / diagnostic / ambulance portal).
//   LabPrices  — tick tests → every place that does them all, cheapest first, with verified reviews → book in the patient app
//   Ambulances — 999 first, then verified ambulances (free now first, same area first) → one-tap call; a logged call can be reviewed
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, Siren, Building2, Home as HomeIcon, BadgeCheck } from 'lucide-react';
import { LAB_TESTS } from '../../mock/slices/patient';
import { Badge, Button, DetailDrawer } from '../../ui/kit';
import { cx, taka } from '../../lib/format';
import { AMBULANCE_KINDS, facilities, labOptions, priceAt, typeBn } from '../../lib/facilities';
import { ReviewButton, ReviewList, ReviewSummary } from '../../ui/FacilityReviews';
import { bn } from './lib';
import { useCom, Chips, EmptyHint } from './ui';

const COMMON = ['CBC', 'RBS', 'FBS', 'HbA1c', 'Lipid profile', 'TSH', 'Dengue NS1', 'S. Creatinine', 'Urine R/E', 'Chest X-ray', 'ECG'];

export function LabPrices() {
    const { st } = useCom();
    const navigate = useNavigate();
    const [picked, setPicked] = useState(['CBC']);
    const [open, setOpen] = useState(null);
    const list = labOptions(st, picked);
    const toggle = (c) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
    const fac = open && list.find((x) => x.fac.id === open);
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted">টেস্ট বাছুন — কোথায় কত লাগবে আগেই দেখুন। দাম প্রতিষ্ঠান নিজে দেয়।</p>
            <div className="flex flex-wrap gap-2">
                {COMMON.map((c) => (
                    <button key={c} type="button" onClick={() => toggle(c)} aria-pressed={picked.includes(c)} className={cx('min-h-11 rounded-full px-3 text-sm ring-1', picked.includes(c) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{c}</button>
                ))}
            </div>
            {!picked.length ? (
                <EmptyHint title="একটা টেস্ট বাছুন" text="যেমন CBC বা সুগার" />
            ) : !list.length ? (
                <EmptyHint title="এই টেস্টগুলো একসাথে কোথাও হয় না" text="একটা টেস্ট কমিয়ে দেখুন।" />
            ) : (
                <ul className="space-y-2">
                    {list.map(({ fac: f, subtotal, canHome }, i) => (
                        <li key={f.id}>
                            <button type="button" onClick={() => setOpen(f.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left ring-1 ring-line">
                                <Building2 className="h-5 w-5 shrink-0 text-brand-700" />
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1 font-medium">{f.nameBn || f.name} {f.verified && <BadgeCheck className="h-4 w-4 text-brand-600" />}</span>
                                    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">{typeBn(f.type)} · {f.areaBn || f.area} · <ReviewSummary facilityId={f.id} compact /></span>
                                    <span className="text-xs">{canHome ? <><HomeIcon className="mr-0.5 inline h-3 w-3" /> বাসা থেকে +{taka(f.homeFee)}</> : 'শুধু সেন্টারে'}</span>
                                </span>
                                <span className="text-right"><b className="tabular-nums">{taka(subtotal)}</b>{i === 0 && list.length > 1 && <span className="block text-[10px] text-emerald-700">সবচেয়ে কম</span>}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <DetailDrawer open={!!fac} onClose={() => setOpen(null)} title={fac?.fac.nameBn || fac?.fac.name} subtitle={fac && `${typeBn(fac.fac.type)} · ${fac.fac.hours}`}>
                {fac && (
                    <div className="space-y-4">
                        <div className="space-y-1 rounded-2xl bg-slate-50 p-3 text-sm">
                            {picked.map((c) => <div key={c} className="flex justify-between"><span>{LAB_TESTS.find((t) => t.code === c)?.name}</span><span className="tabular-nums">{taka(priceAt(fac.fac, c))}</span></div>)}
                            <div className="flex justify-between border-t border-line pt-1 font-semibold"><span>মোট</span><span className="tabular-nums">{taka(fac.subtotal)}</span></div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <Button onClick={() => navigate('/patient/lab')}>বুক করুন</Button>
                            <a href={`tel:${fac.fac.phone}`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl font-medium ring-1 ring-line"><Phone className="h-4 w-4" /> কল</a>
                        </div>
                        <ReviewSummary facilityId={fac.fac.id} />
                        <ReviewList facilityId={fac.fac.id} limit={4} />
                    </div>
                )}
            </DetailDrawer>
        </div>
    );
}

export function Ambulances() {
    const { st, key, me } = useCom();
    const [kind, setKind] = useState('all');
    const city = (a = '') => (a.includes('Rangpur') ? 'Rangpur' : 'Dhaka');
    const myCity = city(me.area);
    const list = facilities(st)
        .filter((f) => f.type === 'ambulance' && f.active !== false && f.verified)
        .filter((f) => kind === 'all' || (f.fleet || []).includes(kind))
        .sort((a, b) => Number(b.available) - Number(a.available) || Number(city(b.area) === myCity) - Number(city(a.area) === myCity) || a.fare - b.fare);
    const patientId = key.startsWith('pt:') ? key.slice(3) : key;
    const myCalls = (st.fc_calls || []).filter((c) => c.patientId === patientId);
    return (
        <div className="space-y-3">
            <a href="tel:999" className="flex min-h-16 items-center gap-3 rounded-2xl bg-rose-600 px-4 text-white">
                <Siren className="h-6 w-6" />
                <span className="flex-1"><b className="block">জাতীয় জরুরি সেবা ৯৯৯</b><span className="text-xs opacity-90">ফ্রি · ২৪ ঘণ্টা · অ্যাম্বুলেন্স, পুলিশ, ফায়ার</span></span>
                <Phone className="h-5 w-5" />
            </a>
            <Chips items={[{ value: 'all', label: 'সব' }, ...AMBULANCE_KINDS.map((k) => ({ value: k.id, label: k.bn }))]} value={kind} onChange={setKind} />
            {!list.length && <EmptyHint title="এই ধরনের অ্যাম্বুলেন্স লিস্টে নেই" text="৯৯৯-এ কল করুন।" />}
            <ul className="space-y-2">
                {list.map((f) => {
                    const call = myCalls.find((c) => c.facilityId === f.id);
                    return (
                        <li key={f.id} className="rounded-2xl bg-white p-3.5 ring-1 ring-line">
                            <div className="flex items-start gap-3">
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1 font-medium">{f.nameBn || f.name} <BadgeCheck className="h-4 w-4 text-brand-600" /></span>
                                    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">{f.areaBn || f.area} · {f.hours} · <ReviewSummary facilityId={f.id} compact /></span>
                                    <span className="mt-1 flex flex-wrap gap-1">{(f.fleet || []).map((k) => <Badge key={k}>{AMBULANCE_KINDS.find((x) => x.id === k)?.bn}</Badge>)}</span>
                                </span>
                                <span className="text-right">
                                    <b className="tabular-nums">{taka(f.fare)}</b><span className="block text-[10px] text-muted">থেকে</span>
                                    <span className={cx('mt-1 block text-[11px]', f.available ? 'text-emerald-700' : 'text-slate-500')}>{f.available ? '● এখন খালি' : 'ব্যস্ত'}</span>
                                </span>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                                <a href={`tel:${f.phone}`} onClick={() => st.fc_logCall(f.id, patientId)} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 font-medium text-white"><Phone className="h-4 w-4" /> কল করুন</a>
                                {call && <ReviewButton facilityId={f.id} bookingId={call.id} patientId={patientId} label="কেমন ছিল?" />}
                            </div>
                        </li>
                    );
                })}
            </ul>
            <p className="text-center text-[11px] text-muted">ভাড়া দূরত্ব অনুযায়ী বদলায় — রওনা দেওয়ার আগে ফোনে ঠিক করে নিন। লিস্টে শুধু লাইসেন্স যাচাই করা গাড়ি। {bn(list.length)}টি দেখাচ্ছে।</p>
        </div>
    );
}
