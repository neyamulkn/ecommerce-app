// Shared building blocks of the Health Community app.

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    HandHeart, ThumbsUp, MessageCircle, Bookmark, MoreHorizontal, BadgeCheck, ShieldAlert, Flag, Share2, Facebook, Trash2, AlertTriangle,
    Phone, MapPin, Store, Stethoscope, Hospital, Star, CheckCircle2, Clock, Info, Siren, ChevronRight, Truck, BellPlus, Bell, BellOff,
    Camera, Mic, Square, Wand2, RotateCcw, Plus, Check, Lock, ShieldCheck,
} from 'lucide-react';
import { useStore } from '../../mock/store';
import { ActionMenu, Badge, Button, FormPopover } from '../../ui/kit';
import { cx, taka, fmtKm } from '../../lib/format';
import { placeLabel } from '../../lib/names';
import {
    C, TONE, typeOf, who, ago, until, bn, availability, followsOf, privacyOf, JOURNEY_STEPS, supportOf, HELPLINES, FAKE_STATUS,
    hideDose, needByBn, leaderboard, levelOf,
} from './lib';
import { STRIKE_LIMIT } from '../../mock/slices/community';
import { pageUrl } from '../../lib/account';

/** Share a post out (WhatsApp / Facebook via the phone's share sheet; desktop: copy the link). */
export async function sharePost(post, notify) {
    const url = `${window.location.href.split('#')[0]}#${C}/post/${post.id}`;
    const text = `${post.title || ''} — NK Health কমিউনিটি`;
    try {
        if (navigator.share) return await navigator.share({ title: post.title, text, url });
        await navigator.clipboard.writeText(url);
        notify?.('লিংক কপি হয়েছে — WhatsApp বা Facebook-এ পেস্ট করুন');
    } catch {
        /* share sheet closed */
    }
}

/* ---------- context: composer opener ---------- */

export const ComposerCtx = createContext({ compose: () => {} });
export const useComposer = () => useContext(ComposerCtx);

/** Store + resolved current identity. */
export function useCom() {
    const st = useStore();
    const me = useMemo(() => who(st.com_me, st), [st]);
    return { st, me, key: st.com_me };
}

/* ---------- small atoms ---------- */

export function Avatar({ p, size = 'md', anon }) {
    const s = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg', xl: 'h-20 w-20 text-2xl' }[size];
    if (anon) return <div className={cx('grid shrink-0 place-items-center rounded-full bg-slate-200 font-semibold text-slate-500', s)}>?</div>;
    return (
        <div className={cx('relative grid shrink-0 place-items-center rounded-full font-semibold', s, p.tone)}>
            {p.initial}
            {p.verified && (p.kind === 'doctor' || p.kind === 'pharmacy' || p.kind === 'provider') && (
                <BadgeCheck className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-white text-brand-600" />
            )}
        </div>
    );
}

export function RoleBadge({ p }) {
    if (!p.badge) return null;
    const tone = { doctor: 'brand', provider: 'blue', pharmacy: 'green', supplier: 'amber', partner: 'blue' }[p.kind] || 'slate';
    return (
        <Badge tone={tone}>
            {p.verified && ['doctor', 'pharmacy', 'supplier'].includes(p.kind) && <BadgeCheck className="h-3 w-3" />}
            {p.badge}
        </Badge>
    );
}

export function TypeChip({ type, small }) {
    const t = typeOf(type);
    const Icon = t.icon;
    return (
        <span className={cx('inline-flex items-center gap-1 rounded-full font-medium', small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs', TONE[t.tone].chip)}>
            <Icon className="h-3.5 w-3.5" /> {t.bn}
        </span>
    );
}

export function Stars({ value, onChange, size = 'h-5 w-5' }) {
    // Read-only stars render as plain icons so they can sit inside a clickable card.
    if (!onChange) {
        return (
            <span className="inline-flex items-center gap-0.5" aria-label={`${value} / 5`}>
                {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cx(size, n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />)}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} className={cx(onChange && 'p-1')} aria-label={`${n} star`}>
                    <Star className={cx(size, n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
                </button>
            ))}
        </span>
    );
}

export function Switch({ checked, onChange, label }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="grid h-11 w-14 shrink-0 place-items-center">
            <span className={cx('relative h-7 w-12 rounded-full transition', checked ? 'bg-brand-600' : 'bg-slate-300')}>
                <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
            </span>
        </button>
    );
}

/** Big friendly empty state that tells people what to do next. */
export function EmptyHint({ icon: Icon, title, text, action }) {
    return (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            {Icon && <Icon className="mx-auto h-10 w-10 text-slate-300" />}
            <div className="mt-3 text-[16px] font-semibold">{title}</div>
            {text && <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{text}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

/** Pill chips row (scrolls sideways). */
export function Chips({ items, value, onChange }) {
    return (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
            {items.map((i) => (
                <button
                    key={i.value}
                    type="button"
                    aria-pressed={value === i.value}
                    onClick={() => onChange(i.value)}
                    className={cx('flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition', value === i.value ? 'bg-ink text-white' : 'bg-white text-slate-600 ring-1 ring-line hover:bg-slate-50')}
                >
                    {i.label}
                    {i.count != null && <span className={cx('rounded-full px-1.5 text-xs', value === i.value ? 'bg-white/20' : 'bg-slate-100')}>{bn(i.count)}</span>}
                </button>
            ))}
        </div>
    );
}

/** Author line used on posts and answers. */
export function AuthorLine({ authorKey, anon, at, area, extra }) {
    const { st, key } = useCom();
    const p = who(authorKey, st);
    const mine = authorKey === key;
    // Privacy "এলাকা দেখান": patients / members can hide their name everywhere (area still shown, never exact address).
    const areaOnly = !anon && ['patient', 'member'].includes(p.kind) && privacyOf(authorKey, st).show === 'area';
    const hidden = anon || areaOnly;
    // Tap a name → their profile / page (never for hidden names).
    const Name = hidden || p.kind === 'system' ? 'span' : Link;
    const nameProps = Name === Link ? { to: pageUrl(authorKey), onClick: (e) => e.stopPropagation() } : {};
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <Name {...nameProps} className="shrink-0"><Avatar p={p} anon={hidden} size="md" /></Name>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <Name {...nameProps} className="truncate text-[15px] font-semibold hover:underline">{anon ? 'নাম গোপন' : areaOnly ? 'এলাকার সদস্য' : p.name}</Name>
                    {mine && <span className="text-xs text-muted">(আপনি)</span>}
                    {!hidden && p.kind !== 'member' && p.kind !== 'patient' && <RoleBadge p={p} />}
                    {/* Members: a quiet tick once identity is checked — nothing shown for phone-only (no shaming) */}
                    {!hidden && ['member', 'patient'].includes(p.kind) && levelOf(authorKey, st) >= 2 && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700"><ShieldCheck className="h-3 w-3" /> যাচাইকৃত সদস্য</span>
                    )}
                    {anon && mine && <span className="inline-flex items-center gap-0.5 text-[11px] text-muted"><Lock className="h-3 w-3" /> শুধু অ্যাডমিন জানেন</span>}
                </div>
                <div className="truncate text-xs text-muted">
                    {[area || p.area, at && ago(at), extra].filter(Boolean).join(' · ')}
                </div>
            </div>
        </div>
    );
}

/* ---------- linked records (from owning modules) ---------- */

export function DoctorChip({ doctorId }) {
    const { st } = useCom();
    const d = st.doctors.find((x) => x.id === doctorId);
    if (!d) return null;
    return (
        <Link to={`${C}/find?tab=doctors&id=${d.id}`} className="flex items-center gap-3 rounded-2xl bg-violet-50/70 p-3 ring-1 ring-violet-100 active:bg-violet-100">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-violet-700"><Stethoscope className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 truncate text-sm font-semibold">{d.name} {d.verified && <BadgeCheck className="h-4 w-4 text-brand-600" />}</span>
                <span className="block truncate text-xs text-muted">{d.specialty} · {d.degrees}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
        </Link>
    );
}

export function PharmacyChip({ pharmacyId }) {
    const { st } = useCom();
    const ph = st.networkPharmacies.find((x) => x.id === pharmacyId);
    if (!ph) return null;
    return (
        <Link to={`${C}/find?tab=pharmacies&id=${ph.id}`} className="flex items-center gap-3 rounded-2xl bg-emerald-50/70 p-3 ring-1 ring-emerald-100 active:bg-emerald-100">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-emerald-700"><Store className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 truncate text-sm font-semibold">{ph.name} {(ph.live || ph.connected) && <BadgeCheck className="h-4 w-4 text-brand-600" />}</span>
                <span className="block truncate text-xs text-muted">{ph.area} · {ph.delivery ? 'হোম ডেলিভারি আছে' : 'দোকানে গিয়ে নিতে হবে'}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
        </Link>
    );
}

export function HospitalChip({ hospitalId, rating, dept }) {
    const { st } = useCom();
    const h = (st.com_hospitals || []).find((x) => x.id === hospitalId);
    if (!h) return null;
    return (
        <Link to={`${C}/find?tab=hospitals&id=${h.id}`} className="flex items-center gap-3 rounded-2xl bg-orange-50/70 p-3 ring-1 ring-orange-100 active:bg-orange-100">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-orange-700"><Hospital className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{placeLabel(h, st.lang).main}</span>
                <span className="flex items-center gap-1.5 text-xs text-muted">
                    {rating ? <Stars value={rating} size="h-3.5 w-3.5" /> : null} {dept && <span className="truncate">{dept}</span>}
                </span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
        </Link>
    );
}

/* ---------- live medicine availability ---------- */

const STATUS_TONE = {
    available: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    limited: 'bg-amber-50 text-amber-800 ring-amber-200',
    unsure: 'bg-slate-100 text-slate-600 ring-slate-200',
    out: 'bg-rose-50 text-rose-700 ring-rose-200',
};

/** One-line summary for feed cards. */
export function AvailabilitySummary({ post }) {
    const { st } = useCom();
    const { rows, med } = availability(post.medicineId, post.qty, post.unit, st, post.area);
    if (!med) return null;
    const ok = rows.filter((r) => r.status === 'available' || r.status === 'limited');
    return (
        <div className="flex items-center gap-3 rounded-2xl bg-teal-50/70 p-3 ring-1 ring-teal-100">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-teal-700 text-lg">💊</span>
            <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-semibold">{med.brand} · {bn(post.qty)} {post.unit}</span>
                {(post.strength || post.form || post.needBy) && (
                    <span className="block truncate text-[11px] text-muted">{[post.strength, post.form, post.needBy && `লাগবে ${needByBn(post.needBy)}`].filter(Boolean).join(' · ')}</span>
                )}
                <span className={cx('block truncate text-xs', ok.length ? 'text-emerald-700' : 'text-rose-700')}>
                    {ok.length ? `লাইভ স্টক: ${bn(ok.length)}টি ফার্মেসিতে আছে · সবচেয়ে কাছে ${ok[0].ph.name}` : 'এখন কাছের কোনো ফার্মেসিতে নেই'}
                </span>
            </span>
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>
        </div>
    );
}

/** Full live answer with Reserve — pharmacies never need to comment. */
export function AvailabilityPanel({ post }) {
    const { st, key, me } = useCom();
    const navigate = useNavigate();
    const { placeOrder, pat_addWait, notify } = st;
    const { rows, hidden, med } = availability(post.medicineId, post.qty, post.unit, st, post.area);
    const [done, setDone] = useState({});
    if (!med) return null;
    const isPatient = me.kind === 'patient';
    const patientId = isPatient ? key.slice(3) : null;

    const reserve = (r) => {
        if (!isPatient) return notify('রিজার্ভ রোগী অ্যাকাউন্ট থেকে করা যায় — উপরে পরিচয় বদলান', 'error');
        const id = placeOrder({
            patientId, forPatientId: patientId, pharmacyId: r.ph.id, lines: [{ medicineId: med.id, unit: post.unit, qty: post.qty }],
            delivery: 'pickup', payment: 'COD', deliveryCharge: 0, total: r.price, reserveMinutes: 20, source: 'community', communityPostId: post.id,
        });
        setDone((d) => ({ ...d, [r.ph.id]: id || true }));
    };
    const wait = (r) => {
        if (!isPatient) return notify('রোগী অ্যাকাউন্ট থেকে "স্টকে এলে জানাও" চালু করা যায়', 'error');
        pat_addWait?.({ patientId, medicineId: med.id, pharmacyId: r.ph.id, qty: post.qty, unit: post.unit });
        setDone((d) => ({ ...d, [`w-${r.ph.id}`]: true }));
    };

    return (
        <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-teal-200">
            <div className="flex items-center gap-3 bg-gradient-to-r from-teal-600 to-brand-700 px-4 py-3 text-white">
                <span className="text-2xl">💊</span>
                <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{med.brand} — {bn(post.qty)} {post.unit}</div>
                    <div className="text-xs text-white/80">{[med.generic, post.strength || med.strength, post.form || med.form].filter(Boolean).join(' · ')}</div>
                    <div className="text-xs text-white/80">{post.area}{post.needBy ? ` · লাগবে ${needByBn(post.needBy)}` : ''} · ফার্মেসির স্টক থেকে সরাসরি উত্তর</div>
                </div>
                <Badge className="bg-white/20 text-white">LIVE</Badge>
            </div>
            {med.rx && (
                <div className="flex items-center gap-2 border-b border-line bg-amber-50 px-4 py-2 text-xs text-amber-900">
                    <ShieldAlert className="h-4 w-4 shrink-0" /> প্রেসক্রিপশনের ওষুধ — নেওয়ার সময় ফার্মেসিতে Rx দেখাতে হবে
                </div>
            )}
            <ul className="divide-y divide-line">
                {rows.map((r) => (
                    <li key={r.ph.id} className="px-4 py-3">
                        <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold">{r.ph.name}</span>
                                    {(r.ph.live || r.ph.connected) && <BadgeCheck className="h-4 w-4 text-brand-600" />}
                                    {!r.ph.open && <Badge tone="red">বন্ধ</Badge>}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                    <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{r.ph.area}</span>
                                    {r.ph.distanceKm < 50 && <span>{fmtKm(r.ph.distanceKm)}</span>}
                                    {r.ph.delivery && <span className="inline-flex items-center gap-0.5"><Truck className="h-3 w-3" />ডেলিভারি</span>}
                                    <span className="inline-flex items-center gap-0.5"><Clock className="h-3 w-3" />{r.synced}</span>
                                </div>
                            </div>
                            <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1', STATUS_TONE[r.status])}>{r.label}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            {r.canReserve && !done[r.ph.id] && (
                                <Button onClick={() => reserve(r)}>রিজার্ভ · {taka(r.price)}</Button>
                            )}
                            {done[r.ph.id] && (
                                <Button variant="soft" onClick={() => navigate('/patient/orders')}>
                                    <CheckCircle2 className="h-4 w-4" /> ২০ মিনিট রাখা হবে — অর্ডার দেখুন
                                </Button>
                            )}
                            {(r.status === 'unsure' || (!r.canReserve && r.status !== 'out')) && r.ph.phone && (
                                <a href={`tel:${r.ph.phone}`} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium hover:bg-slate-50" onClick={() => notify(`${r.ph.name}-এ কল হচ্ছে (${r.ph.phone})`)}>
                                    <Phone className="h-4 w-4" /> ফোন করুন
                                </a>
                            )}
                            {r.status === 'out' && (r.ph.live || r.ph.connected) && !done[`w-${r.ph.id}`] && (
                                <Button variant="outline" onClick={() => wait(r)}><BellPlus className="h-4 w-4" /> স্টকে এলে জানাও</Button>
                            )}
                            {done[`w-${r.ph.id}`] && <span className="text-xs text-emerald-700">✓ জানানো হবে</span>}
                        </div>
                    </li>
                ))}
            </ul>
            <div className="bg-slate-50 px-4 py-2.5 text-[11px] leading-relaxed text-muted">
                প্রতিটি ফার্মেসি নিজে ঠিক করে কতটুকু দেখাবে (পরিমাণ / আনুমানিক / শুধু আছে-নেই)।{hidden > 0 && ` আরও ${bn(hidden)}টি ফার্মেসি স্টক শেয়ার করে না।`} দাম MRP অনুযায়ী।
            </div>
        </section>
    );
}

/* ---------- v4 post types: poll · journey · need support · fake medicine ---------- */

/** Poll: vote once, then see bars. show 'after_vote' hides results until you vote (author & ended polls always see). */
export function PollBlock({ post }) {
    const { st, key } = useCom();
    const poll = post.poll;
    if (!poll?.options) return null;
    const total = poll.options.reduce((a, o) => a + o.votes.length, 0);
    const mineOpt = poll.options.find((o) => o.votes.includes(key));
    const ended = new Date(poll.endsAt) < new Date();
    const canSee = poll.show === 'always' || !!mineOpt || ended || post.author === key;
    const lead = Math.max(...poll.options.map((o) => o.votes.length));
    return (
        <div className="space-y-2 rounded-2xl bg-fuchsia-50/50 p-3 ring-1 ring-fuchsia-100">
            {poll.options.map((o) => {
                const pc = total ? Math.round((o.votes.length / total) * 100) : 0;
                if (!mineOpt && !ended)
                    return (
                        <div key={o.id} className="relative">
                            <button onClick={() => st.com_vote(post.id, o.id)} className="relative flex min-h-12 w-full items-center gap-3 overflow-hidden rounded-xl bg-white px-3.5 text-left text-[15px] font-medium ring-1 ring-fuchsia-200 active:scale-[0.99]">
                                {canSee && <span className="absolute inset-y-0 left-0 bg-fuchsia-100/70" style={{ width: `${pc}%` }} />}
                                <span className="relative grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ring-fuchsia-300" />
                                <span className="relative flex-1">{o.text}</span>
                                {canSee && <span className="relative text-xs tabular-nums text-muted">{bn(pc)}%</span>}
                            </button>
                        </div>
                    );
                return (
                    <div key={o.id} className="relative min-h-12 overflow-hidden rounded-xl bg-white ring-1 ring-fuchsia-100">
                        <span className={cx('absolute inset-y-0 left-0', o.votes.length === lead && lead > 0 ? 'bg-fuchsia-200' : 'bg-fuchsia-100')} style={{ width: `${pc}%` }} />
                        <span className="relative flex min-h-12 items-center gap-2 px-3.5 text-[15px]">
                            {mineOpt?.id === o.id && <CheckCircle2 className="h-5 w-5 shrink-0 text-fuchsia-700" />}
                            <span className={cx('flex-1', mineOpt?.id === o.id && 'font-semibold')}>{o.text}</span>
                            <span className="text-sm font-semibold tabular-nums">{bn(pc)}%</span>
                        </span>
                    </div>
                );
            })}
            <div className="flex flex-wrap items-center gap-x-2 px-1 text-xs text-muted">
                <span>{bn(total)} জন ভোট দিয়েছেন</span>
                <span>·</span>
                <span>{ended ? 'ভোট শেষ' : `শেষ হবে ${until(poll.endsAt)}`}</span>
                {!canSee && <span className="w-full">ভোট দিলে ফলাফল দেখবেন</span>}
                {mineOpt && !ended && <span className="w-full">একজন একবারই ভোট দিতে পারেন</span>}
            </div>
        </div>
    );
}

/** Health Journey: 5 fixed steps + later updates. Medicine names shown, dose never shown. */
export function JourneyBlock({ post, full }) {
    const j = post.journey;
    if (!j?.steps) return null;
    const steps = JOURNEY_STEPS.map((s) => ({ ...s, text: j.steps.find((x) => x.k === s.k)?.text })).filter((s) => s.text);
    const shown = full ? steps : steps.slice(0, 2);
    return (
        <div className="space-y-2.5">
            <ol className="relative space-y-3 border-l-2 border-cyan-200 pl-4">
                {shown.map((s, i) => (
                    <li key={s.k} className="relative">
                        <span className="absolute -left-[25px] top-0 grid h-4 w-4 place-items-center rounded-full bg-cyan-500 text-[9px] font-bold text-white ring-2 ring-white">{bn(i + 1)}</span>
                        <div className="text-xs font-semibold text-cyan-800">{s.bn}</div>
                        <p className={cx('mt-0.5 text-[15px] leading-relaxed text-slate-700', !full && 'line-clamp-2')}>{hideDose(s.text)}</p>
                    </li>
                ))}
                {full && (j.updates || []).map((u) => (
                    <li key={u.id} className="relative">
                        <span className="absolute -left-[25px] top-0 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white ring-2 ring-white"><Plus className="h-3 w-3" /></span>
                        <div className="text-xs font-semibold text-emerald-700">পরের আপডেট · {ago(u.at)}</div>
                        <p className="mt-0.5 text-[15px] leading-relaxed text-slate-700">{hideDose(u.text)}</p>
                    </li>
                ))}
            </ol>
            {!full && (steps.length > 2 || j.updates?.length > 0) && (
                <div className="text-xs font-medium text-cyan-800">+ আরও {bn(Math.max(0, steps.length - 2))}টি ধাপ{j.updates?.length ? ` · ${bn(j.updates.length)}টি আপডেট` : ''} — পুরোটা পড়ুন</div>
            )}
            {j.meds?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                    {j.meds.map((m) => <span key={m.name} className="inline-flex h-8 items-center gap-1 rounded-full bg-slate-100 px-3 text-xs font-medium">💊 {m.name} <span className="text-muted">· ডোজ গোপন</span></span>)}
                </div>
            )}
            <div className="flex items-start gap-2 rounded-xl bg-cyan-50 px-3 py-2 text-xs text-cyan-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> ব্যক্তিগত অভিজ্ঞতা, চিকিৎসার প্রমাণ নয়। ওষুধ ও ডোজ আপনার ডাক্তার ঠিক করবেন।
            </div>
        </div>
    );
}

/** "সাহায্য দরকার": kind + helplines (tap to call). */
export function SupportBlock({ post, full }) {
    const { st } = useCom();
    const k = supportOf(post.support);
    const lines = [...(HELPLINES[k.id] || []), ...HELPLINES.all];
    return (
        <div className="space-y-2 rounded-2xl bg-pink-50/60 p-3 ring-1 ring-pink-100">
            <div className="flex items-center gap-2 text-sm font-semibold text-pink-800">{k.emoji} {k.bn} সাহায্য চাইছেন <span className="font-normal text-pink-700/80">· আপনি একা নন</span></div>
            <div className="grid gap-1.5">
                {(full ? lines : lines.slice(0, 1)).map((h) => (
                    <a key={h.number} href={`tel:${h.number}`} onClick={() => st.notify(`${h.label}-এ কল হচ্ছে (${h.number})`)} className="flex min-h-12 items-center gap-3 rounded-xl bg-white px-3 ring-1 ring-pink-100 active:bg-pink-50">
                        <Phone className="h-5 w-5 shrink-0 text-pink-700" />
                        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{h.label} · {bn(h.number)}</span><span className="block truncate text-[11px] text-muted">{h.note}</span></span>
                    </a>
                ))}
            </div>
            {!full && lines.length > 1 && <div className="px-1 text-[11px] text-pink-800">আরও {bn(lines.length - 1)}টি হেল্পলাইন ভেতরে</div>}
        </div>
    );
}

/** Fake / adulterated medicine report. Pharmacy name stays private until a moderator confirms. */
export function FakeMedBlock({ post, full }) {
    const { st } = useCom();
    const f = post.fake;
    if (!f) return null;
    const s = FAKE_STATUS[f.status] || FAKE_STATUS.checking;
    const norm = (x) => `${String(x.medicine || '').trim().toLowerCase().replace(/\s+/g, ' ')}|${String(x.batch || '').trim().toUpperCase().replace(/\s+/g, '')}`;
    const same = (st.com_posts || []).filter((p) => p.type === 'fake_med' && p.status !== 'removed' && p.fake && norm(p.fake) === norm(f)).length;
    return (
        <div className="space-y-2 rounded-2xl bg-red-50/60 p-3 ring-1 ring-red-100">
            <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-lg">💊</span>
                <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{f.medicine}</div>
                    <div className="text-xs text-muted">Batch <b className="text-ink">{f.batch || '—'}</b> · {f.phArea}{f.problem ? ` · ${f.problem}` : ''}</div>
                </div>
                <Badge tone={s.tone}>{s.bn}</Badge>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                <Store className="h-4 w-4 shrink-0 text-slate-500" />
                {f.status === 'confirmed' ? <span><b>দোকান:</b> {f.phName || 'নাম দেওয়া হয়নি'}</span> : <span className="text-muted">দোকানের নাম যাচাইয়ের পর দেখানো হবে (ভুল অভিযোগ এড়াতে)</span>}
            </div>
            {full && (
                <div className={cx('flex h-20 items-center justify-center gap-2 rounded-xl border border-dashed text-xs', f.photo ? 'border-red-200 bg-white text-slate-600' : 'border-slate-200 text-muted')}>
                    <Camera className="h-5 w-5" /> {f.photo ? 'মোড়কের ছবি জমা আছে — শুধু মডারেটর দেখবেন' : 'ছবি দেওয়া হয়নি'}
                </div>
            )}
            {same > 1 && <div className="px-1 text-xs font-medium text-red-800">এই ওষুধ ও ব্যাচ নিয়ে মোট {bn(same)}টি রিপোর্ট{same >= 3 ? ' — এলাকার সতর্কতা যাচাই হচ্ছে' : ''}</div>}
            {full && <Link to={`${C}/safety`} className="flex min-h-11 items-center gap-1 px-1 text-sm font-medium text-red-800">আসল ওষুধ কীভাবে চিনবেন <ChevronRight className="h-4 w-4" /></Link>}
        </div>
    );
}

/** Follow toggle for a person / topic / post. */
export function FollowButton({ kind, value, small, label }) {
    const { st, key } = useCom();
    const on = followsOf(key, st)[kind].includes(value);
    if (kind === 'people' && value === key) return null;
    return (
        <button
            type="button"
            aria-pressed={on}
            onClick={(e) => { e.stopPropagation(); st.com_follow(kind, value); }}
            className={cx('inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full font-medium transition active:scale-95', small ? 'px-3 text-xs' : 'px-4 text-sm', on ? 'bg-slate-100 text-slate-600' : 'bg-brand-50 text-brand-800 ring-1 ring-brand-200')}
        >
            {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {label || (on ? 'ফলো করছেন' : 'ফলো')}
        </button>
    );
}

/** Voice post (demo): fake recording → waveform → "লেখায় রূপান্তর" fills sample text. */
export function VoiceRecorder({ sample, onText }) {
    const [phase, setPhase] = useState('idle'); // idle | rec | done
    const [sec, setSec] = useState(0);
    const timer = useRef(null);
    useEffect(() => () => clearInterval(timer.current), []);
    const start = () => {
        setPhase('rec');
        setSec(0);
        clearInterval(timer.current);
        timer.current = setInterval(() => setSec((x) => (x >= 12 ? x : x + 1)), 250); // demo: reaches 0:12 in ~3s
    };
    const stop = () => {
        clearInterval(timer.current);
        setSec(12);
        setPhase('done');
    };
    const bars = [6, 14, 9, 18, 11, 22, 8, 16, 12, 20, 7, 15, 10, 19, 9, 13, 17, 8, 14, 11];
    if (phase === 'idle')
        return (
            <button type="button" onClick={start} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-slate-50 px-3 text-left ring-1 ring-line active:bg-slate-100">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-500 text-white"><Mic className="h-5 w-5" /></span>
                <span className="flex-1 text-sm"><b>বলে পোস্ট করুন</b><span className="block text-xs text-muted">লিখতে কষ্ট হলে মুখে বলুন (ডেমো)</span></span>
            </button>
        );
    return (
        <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-line">
            <div className="flex items-center gap-3">
                {phase === 'rec' ? (
                    <button type="button" onClick={stop} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose-600 text-white" aria-label="Stop"><Square className="h-4 w-4 fill-current" /></button>
                ) : (
                    <button type="button" onClick={start} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-slate-600 ring-1 ring-line" aria-label="Record again"><RotateCcw className="h-4 w-4" /></button>
                )}
                <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden>
                    {bars.map((h, i) => (
                        <span key={i} className={cx('w-1 rounded-full', phase === 'rec' ? 'animate-pulse bg-rose-400' : i < Math.round((sec / 12) * bars.length) ? 'bg-brand-600' : 'bg-slate-300')} style={{ height: `${h + 4}px`, animationDelay: `${i * 60}ms` }} />
                    ))}
                </div>
                <span className="w-10 text-right text-sm tabular-nums text-muted">০:{bn(String(sec).padStart(2, '0'))}</span>
            </div>
            {phase === 'rec' && <p className="mt-2 text-xs text-rose-700">রেকর্ড হচ্ছে… শেষ হলে ■ চাপুন</p>}
            {phase === 'done' && (
                <Button type="button" variant="soft" className="mt-2.5 w-full" onClick={() => { onText(sample); setPhase('idle'); }}>
                    <Wand2 className="h-4 w-4" /> লেখায় রূপান্তর
                </Button>
            )}
        </div>
    );
}

/* ---------- post card ---------- */

export function FlagNotes({ flags = [], correction }) {
    const emergency = flags.some((f) => f.rule === 'emergency');
    const drug = flags.some((f) => f.rule === 'drug_advice');
    return (
        <>
            {emergency && (
                <a href="tel:999" className="flex items-center gap-3 rounded-2xl bg-rose-600 p-3 text-sm text-white">
                    <Siren className="h-6 w-6 shrink-0" />
                    <span className="flex-1"><b>জরুরি লক্ষণ মনে হচ্ছে।</b> কমেন্টের অপেক্ষা না করে কাছের হাসপাতালে যান বা ৯৯৯-এ কল করুন।</span>
                </a>
            )}
            {drug && (
                <div className="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" /> এখানে ওষুধের ডোজ লেখা আছে — নিজের জন্য ডোজ ঠিক করবেন ডাক্তার বা ফার্মাসিস্ট।
                </div>
            )}
            {correction && (
                <div className="flex items-start gap-2 rounded-2xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span><b>মডারেটরের সংশোধনী:</b> {correction.text}</span>
                </div>
            )}
        </>
    );
}

export function ActionBar({ post }) {
    const { st, key } = useCom();
    const navigate = useNavigate();
    const btn = (on, Icon, label, count, onClick, onTone, aria) => (
        <button type="button" aria-pressed={on} aria-label={aria} onClick={onClick} className={cx('flex h-12 min-w-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13px] font-medium transition active:scale-95', on ? onTone : 'text-slate-600 hover:bg-slate-50')}>
            <Icon className="h-5 w-5" strokeWidth={on ? 2.4 : 2} />
            <span>{label}</span>
            {count > 0 && <span className="tabular-nums">{bn(count)}</span>}
        </button>
    );
    const isRec = ['doctor_rec', 'pharmacy_rec', 'hospital_review'].includes(post.type);
    return (
        <div className="flex items-center gap-1 border-t border-line px-1.5 py-1">
            {btn(post.helpful.includes(key), HandHeart, 'উপকারী', post.helpful.length, () => st.com_react(post.id, 'helpful'), 'bg-rose-50 text-rose-600')}
            {btn(post.recommend.includes(key), ThumbsUp, isRec ? 'সুপারিশ' : 'সমর্থন', post.recommend.length, () => st.com_react(post.id, 'recommend'), 'bg-violet-50 text-violet-700')}
            {btn(false, MessageCircle, 'আলোচনা', post.replies.length + (post.fb?.on ? post.fb.comments?.length || 0 : 0), () => navigate(`${C}/post/${post.id}#reply`))}
            {btn(post.saved.includes(key), Bookmark, '', 0, () => st.com_react(post.id, 'saved'), 'bg-amber-50 text-amber-700', post.saved.includes(key) ? 'সেভ করা আছে' : 'সেভ করুন')}
            {!post.anon && post.status === 'live' && btn(false, Share2, '', 0, () => sharePost(post, st.notify), '', 'শেয়ার করুন')}
        </div>
    );
}

export function PostCard({ post, full }) {
    const { st, key } = useCom();
    const navigate = useNavigate();
    const t = typeOf(post.type);
    const group = (st.com_groups || []).find((g) => g.id === post.groupId);
    const answered = post.replies.some((r) => r.accepted);
    const docAnswered = post.replies.some((r) => r.author.startsWith('doc:') && who(r.author, st).kind === 'doctor');
    const open = () => !full && navigate(`${C}/post/${post.id}`);

    return (
        <article className="relative overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-line">
            <span className={cx('absolute inset-y-0 left-0 w-1', TONE[t.tone].rail)} />
            {post.status === 'pending' && (
                <div className="flex items-center gap-2 bg-amber-100 px-4 py-2 text-xs font-medium text-amber-900">
                    <Clock className="h-4 w-4" /> যাচাই চলছে — শুধু আপনি দেখছেন। মডারেটর অনুমোদন দিলে সবাই দেখবে।
                </div>
            )}
            <div className="space-y-3 px-4 pb-2 pl-5 pt-3.5">
                <div className="flex items-center gap-2">
                    <TypeChip type={post.type} small />
                    {group && (
                        <Link to={`${C}/groups/${group.id}`} className="truncate text-xs font-medium text-muted hover:text-ink">
                            {group.emoji} {group.name}
                        </Link>
                    )}
                    <PostMenu post={post} mine={post.author === key} />
                </div>
                <AuthorLine authorKey={post.author} anon={post.anon} at={post.at} area={post.area} />
                <div onClick={open} className={cx(!full && 'cursor-pointer')}>
                    <h3 className={cx('font-semibold leading-snug', full ? 'text-[19px]' : 'text-[17px]')}>{post.title}</h3>
                    {post.body && <p className={cx('mt-1 whitespace-pre-line text-[15px] leading-relaxed text-slate-700', !full && 'line-clamp-3')}>{post.body}</p>}
                </div>
                {post.type === 'doctor_rec' && <DoctorChip doctorId={post.doctorId} />}
                {post.type === 'pharmacy_rec' && <PharmacyChip pharmacyId={post.pharmacyId} />}
                {post.type === 'hospital_review' && <HospitalChip hospitalId={post.hospitalId} rating={post.rating} dept={post.dept} />}
                {post.type === 'med_avail' && !full && <AvailabilitySummary post={post} />}
                {post.type === 'poll' && <PollBlock post={post} />}
                {post.type === 'journey' && <div onClick={open} className={cx(!full && 'cursor-pointer')}><JourneyBlock post={post} full={full} /></div>}
                {post.type === 'need_support' && <SupportBlock post={post} full={full} />}
                {post.type === 'fake_med' && <FakeMedBlock post={post} full={full} />}
                <FlagNotes flags={post.flags} correction={post.correction} />
                {(answered || docAnswered || post.fb?.on || post.type === 'doctor_answer') && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        {answered && <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> কাজের উত্তর আছে</Badge>}
                        {docAnswered && <Badge tone="brand"><BadgeCheck className="h-3 w-3" /> ডাক্তার উত্তর দিয়েছেন</Badge>}
                        {post.type === 'doctor_answer' && <Badge tone="amber">সাধারণ তথ্য, প্রেসক্রিপশন নয়</Badge>}
                        {post.fb?.on && <Badge tone="blue"><Facebook className="h-3 w-3" /> Facebook-এও · ❤ {bn(post.fb.reactions || 0)}</Badge>}
                    </div>
                )}
            </div>
            <ActionBar post={post} />
        </article>
    );
}

/* ---------- menus & reporting ---------- */

const REPORT_REASONS = ['ভুল চিকিৎসা-তথ্য', 'Spam / বিজ্ঞাপন', 'অপমানজনক / হয়রানি', 'ব্যক্তিগত তথ্য প্রকাশ', 'ভুয়া রিভিউ', 'অন্য কিছু'];

/**
 * Report reason (+ optional note) → FormPopover pointing at `anchor` (the ⋯ / report button). Phone: small bottom sheet.
 * Same props as before (open, onClose, postId, replyId) + anchor (element).
 */
export function ReportSheet({ open, onClose, postId, replyId, anchor }) {
    const { st } = useCom();
    const [reason, setReason] = useState('');
    const [note, setNote] = useState('');
    return (
        <FormPopover
            open={open}
            onOpenChange={(o) => {
                if (o) return;
                setReason('');
                setNote('');
                onClose();
            }}
            anchor={anchor}
            placement="bottom-end"
            width={320}
            sheetMaxH="85vh"
            title="রিপোর্ট করুন"
            saveText="রিপোর্ট পাঠান"
            saveTone="danger"
            saveDisabled={!reason}
            onSave={() => st.com_report(postId, replyId, reason, note)}
        >
            <div className="space-y-2.5">
                <p className="text-sm text-muted">কী সমস্যা? মডারেটর দেখে ব্যবস্থা নেবেন। কে রিপোর্ট করেছে লেখক জানবেন না।</p>
                <div className="grid gap-1.5" role="radiogroup" aria-label="রিপোর্টের কারণ">
                    {REPORT_REASONS.map((r) => (
                        <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => setReason(r)} className={cx('flex min-h-11 items-center justify-between rounded-xl px-3.5 text-left text-[15px] ring-1', reason === r ? 'bg-rose-50 font-medium text-rose-700 ring-rose-300' : 'bg-white ring-line')}>
                            {r} {reason === r && <CheckCircle2 className="h-5 w-5" />}
                        </button>
                    ))}
                </div>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="আরও কিছু বলতে চাইলে লিখুন (ঐচ্ছিক)" className="min-h-16 w-full rounded-xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" />
            </div>
        </FormPopover>
    );
}

/** ⋯ on a post → Menu (follow, share, Facebook, report, delete). Report opens a FormPopover at the same button. */
export function PostMenu({ post, mine }) {
    const { st, key } = useCom();
    const [report, setReport] = useState(false);
    const btnRef = useRef(null);
    const following = followsOf(key, st).posts.includes(post.id);
    const page = st.com_fbPages?.[post.author];
    const share = () => {
        try {
            navigator.clipboard?.writeText(`${location.origin}${location.pathname}#${C}/post/${post.id}`);
        } catch {
            /* ignore */
        }
        st.notify('লিংক কপি হয়েছে — WhatsApp/Messenger-এ পাঠাতে পারেন');
    };
    const items = [
        {
            key: 'follow',
            icon: following ? BellOff : Bell,
            label: following ? 'পোস্ট আনফলো করুন' : 'পোস্ট ফলো করুন',
            hint: following ? 'নতুন উত্তরের খবর আর আসবে না' : 'নতুন উত্তর এলে "আমি" ট্যাবে জানাবে',
            onSelect: () => st.com_follow('posts', post.id),
        },
        { key: 'share', icon: Share2, label: 'লিংক শেয়ার করুন', hint: 'WhatsApp, Messenger বা SMS-এ', onSelect: share },
        mine && page && {
            key: 'fb',
            icon: Facebook,
            label: post.fb?.on ? 'Facebook Page থেকে সরান' : 'Facebook Page-এও পোস্ট করুন',
            hint: `${page} · Community-ই আসল রেকর্ড থাকবে`,
            onSelect: () => st.com_fbToggle(post.id),
        },
        mine && !page && { key: 'fbshare', icon: Facebook, label: 'Facebook-এ শেয়ার', hint: 'নিজের টাইমলাইনে শেয়ার (লিংক)', onSelect: () => st.notify('Facebook শেয়ার খুলবে — লিংক কপি হয়েছে') },
        !mine && { key: 'report', icon: Flag, label: 'রিপোর্ট করুন', hint: 'ভুল তথ্য, Spam বা অপমানজনক', danger: true, confirm: false, onSelect: () => setReport(true) },
        mine && { key: 'delete', icon: Trash2, label: 'পোস্ট মুছুন', danger: true, confirm: { title: 'পোস্ট মুছবেন?', body: 'পোস্ট ও এর সব উত্তর মুছে যাবে।', confirmText: 'হ্যাঁ, মুছুন' }, onSelect: () => st.com_deletePost(post.id) },
    ];
    return (
        <>
            <ActionMenu
                title="পোস্ট"
                label="More"
                width={280}
                items={items}
                trigger={({ ref, props }) => (
                    <button
                        ref={(el) => {
                            ref(el);
                            btnRef.current = el;
                        }}
                        {...props}
                        type="button"
                        className="-mr-2 ml-auto grid h-11 w-11 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                        aria-label="More"
                    >
                        <MoreHorizontal className="h-5 w-5" />
                    </button>
                )}
            />
            <ReportSheet open={report} onClose={() => setReport(false)} anchor={btnRef} postId={post.id} />
        </>
    );
}

/* ---------- reputation strip ---------- */

export function TrustMeter({ value }) {
    const tone = value >= 75 ? 'bg-emerald-500' : value >= 50 ? 'bg-amber-500' : 'bg-rose-500';
    return (
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className={cx('h-full rounded-full', tone)} style={{ width: `${value}%` }} />
        </div>
    );
}

/** Top contributors this month (side panel) — same ranking as the সেরা অবদানকারী page. */
export function TopContributors({ limit = 5 }) {
    const { st } = useCom();
    const list = leaderboard(st, { days: 30, limit: STRIKE_LIMIT }).slice(0, limit);
    return (
        <ul className="space-y-2.5">
            {list.map((r) => (
                <li key={r.key} className="flex items-center gap-2.5">
                    <span className="w-4 text-center text-xs font-semibold text-muted">{bn(r.rank)}</span>
                    <Avatar p={r.p} size="sm" />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{r.p.name}</div>
                        <div className="truncate text-[11px] text-muted">{bn(r.answers)} উত্তর · {bn(r.accepted)} কাজের</div>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-brand-700">{bn(r.score)}</span>
                </li>
            ))}
        </ul>
    );
}

export const Warn = AlertTriangle;
