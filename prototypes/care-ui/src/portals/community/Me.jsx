// Me: who I am in the community, trust score, points & badges, strikes, my posts / saved / answers.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    BadgeCheck, Bookmark, FileText, MessageCircle, ShieldCheck, ChevronRight, LayoutGrid, RefreshCw, Info, AlertTriangle, BookOpen, Bell, Lock, Eye, MapPin, EyeOff, Check, Camera, Trophy, Stethoscope,
} from 'lucide-react';
import { Badge, Button, Drawer, Popover } from '../../ui/kit';
import { cx } from '../../lib/format';
import { STRIKE_LIMIT } from '../../mock/slices/community';
import { C, IDENTITIES, LEVELS, reputation, perksFor, levelVia, checkQueue, bn, ago, who, followsOf, privacyOf, contributions } from './lib';
import { useCom, useComposer, Avatar, RoleBadge, TrustMeter, PostCard, Chips, EmptyHint, FollowButton } from './ui';
import { HELP_LINKS } from './Layout';
import AccountPortals from '../../ui/AccountPortals';
import { pageUrl } from '../../lib/account';

const PRIVACY = [
    { id: 'name', icon: Eye, label: 'নাম দেখান', hint: 'পোস্টে আপনার নাম ও এলাকা দেখাবে' },
    { id: 'area', icon: MapPin, label: 'শুধু এলাকা দেখান', hint: 'নামের জায়গায় "এলাকার সদস্য" — যেমন Mirpur 10' },
    { id: 'anon', icon: EyeOff, label: 'স্পর্শকাতর পোস্টে নাম গোপন', hint: 'প্রশ্ন, অভিজ্ঞতা, যাত্রা, সাহায্য — শুরুতেই "নাম গোপন" চালু থাকবে' },
];

const SUGGESTED_TOPICS = ['Diabetes', 'Child', 'Dengue', 'Mental Wellness', "Women's Health", 'Senior', 'Nutrition', 'Thyroid'];

/** ফলো করছি: notifications + followed posts / people / topics. */
function Following() {
    const { st, key } = useCom();
    const f = followsOf(key, st);
    const notes = (st.com_notes || []).filter((n) => n.to === key).slice(0, 8);
    const posts = st.com_posts.filter((p) => f.posts.includes(p.id) && p.status === 'live' && p.author !== key);
    // Remember what was unread when the tab opened, so the dots stay visible while marking them read.
    const [fresh] = useState(() => new Set(notes.filter((n) => !n.read).map((n) => n.id)));
    useEffect(() => {
        st.com_readNotes?.();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once when the tab opens
    return (
        <div className="space-y-4">
            <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
                <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Bell className="h-4 w-4" /> নতুন খবর</div>
                {notes.length ? (
                    <ul className="-mx-1 space-y-1">
                        {notes.map((n) => (
                            <li key={n.id}>
                                <Link to={`${C}/post/${n.postId}`} className={cx('flex min-h-12 items-start gap-2 rounded-xl px-2 py-2 text-sm active:bg-slate-50', fresh.has(n.id) && 'bg-brand-50/60')}>
                                    {fresh.has(n.id) && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                                    <span className="min-w-0 flex-1">{n.text}<span className="block text-[11px] text-muted">{ago(n.at)}</span></span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : <p className="text-sm text-muted">এখনো কিছু নেই — পোস্ট ফলো করলে নতুন উত্তর এখানে আসবে।</p>}
            </section>

            <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
                <div className="mb-2 text-sm font-semibold">বিষয় / রোগ</div>
                <div className="flex flex-wrap gap-2">
                    {[...new Set([...f.topics, ...SUGGESTED_TOPICS])].map((t) => <FollowButton key={t} kind="topics" value={t} small label={`#${t}`} />)}
                </div>
            </section>

            <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
                <div className="mb-2 text-sm font-semibold">মানুষ · {bn(f.people.length)}</div>
                {f.people.length ? (
                    <ul className="space-y-2">
                        {f.people.map((k) => {
                            const p = who(k, st);
                            return (
                                <li key={k} className="flex items-center gap-2.5">
                                    <Avatar p={p} size="sm" />
                                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-[11px] text-muted">{p.badge} · {p.area}</span></span>
                                    <FollowButton kind="people" value={k} small />
                                </li>
                            );
                        })}
                    </ul>
                ) : <p className="text-sm text-muted">কারো পোস্ট খুলে নামের পাশে "ফলো" চাপুন।</p>}
            </section>

            <section className="space-y-3">
                <div className="px-1 text-sm font-semibold">ফলো করা পোস্ট · {bn(posts.length)}</div>
                {posts.length ? posts.map((p) => <PostCard key={p.id} post={p} />) : <p className="px-1 text-sm text-muted">পোস্টের ⋯ মেনু থেকে "পোস্ট ফলো করুন"।</p>}
            </section>
        </div>
    );
}

/** অবদান: what I gave back — counts only; the ranking lives on its own page. */
function Contribution() {
    const { st, key, me } = useCom();
    const c = contributions(key, st);
    const r = reputation(key, st);
    const rows = [
        { emoji: '📝', label: 'পোস্ট ও প্রশ্ন', hint: 'নাম গোপন রাখা পোস্টও এখানে গোনা হয় (শুধু আপনি দেখেন)', n: r.posts },
        { emoji: '💬', label: 'উত্তর দিয়েছেন', hint: 'অন্যের প্রশ্নে বা আলোচনায়', n: r.replies },
        { emoji: '🤝', label: 'কাজে লাগা উত্তর', hint: 'যে উত্তরে কেউ Helpful দিয়েছেন বা প্রশ্নকারীর কাজে লেগেছে', n: c.helpfulAnswers },
        { emoji: '🩺', label: 'ডাক্তার-যাচাইকৃত উত্তর', hint: 'যে উত্তরে ডাক্তার "ঠিক আছে" সিল দিয়েছেন', n: r.docChecked },
        ...(me.kind === 'doctor' ? [{ emoji: '🔍', label: 'অন্যের উত্তর যাচাই করেছেন', hint: '"ঠিক আছে" বা সংশোধন দিয়েছেন', n: r.checksGiven }] : []),
        { emoji: '👍', label: 'Recommend করেছেন', hint: 'ডাক্তার, ফার্মেসি, হাসপাতাল ও পোস্ট', n: c.recommends },
        { emoji: '🛡️', label: 'সঠিক রিপোর্ট', hint: 'যে রিপোর্ট মডারেটর ঠিক বলে মেনেছেন (নকল ওষুধসহ)', n: c.correctReports },
        { emoji: '🩸', label: 'রক্ত দিয়ে সাহায্য', hint: '"আমি দিতে পারি" বলেছেন', n: c.bloodHelp },
        { emoji: '🗳️', label: 'ভোট দিয়েছেন', hint: 'জরিপে মত দিয়েছেন', n: c.votes },
    ];
    return (
        <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
            {rows.map((r) => (
                <div key={r.label} className="flex min-h-16 items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                    <span className="text-2xl">{r.emoji}</span>
                    <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{r.label}</span><span className="block text-xs text-muted">{r.hint}</span></span>
                    <span className="text-xl font-bold tabular-nums text-brand-700">{bn(r.n)}</span>
                </div>
            ))}
            <Link to={`${C}/top`} className="flex min-h-14 items-center gap-3 border-t border-line px-4 active:bg-slate-50">
                <Trophy className="h-5 w-5 text-amber-600" />
                <span className="flex-1 text-[15px] font-medium">সেরা অবদানকারীর লিস্টে আপনি কোথায়</span>
                <ChevronRight className="h-5 w-5 text-slate-300" />
            </Link>
            <p className="bg-slate-50 px-4 py-2.5 text-[11px] text-muted">ধন্যবাদ — আপনার প্রতিটি সাহায্য কারো কাজে লাগছে।</p>
        </div>
    );
}

/** Doctors: 3 answers picked for you — one tap ✓, or open to correct. */
function CheckQueue() {
    const { st, key } = useCom();
    const list = checkQueue(key, st);
    if (!list.length) return null;
    return (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-brand-200">
            <div className="flex items-center gap-1.5 text-sm font-semibold"><Stethoscope className="h-4 w-4 text-brand-700" /> এক মিনিটে সাহায্য করুন</div>
            <p className="mb-3 text-xs text-muted">সাধারণ সদস্যদের {bn(list.length)}টি উত্তর — ঠিক থাকলে শুধু ✓ চাপুন। ভুল থাকলে খুলে সংশোধন দিন।</p>
            <ul className="space-y-2">
                {list.map(({ p, r }) => (
                    <li key={r.id} className="rounded-2xl bg-slate-50 p-3">
                        <Link to={`${C}/post/${p.id}#a-${r.id}`} className="block">
                            <div className="truncate text-xs font-medium text-muted">{p.title}</div>
                            <p className="mt-0.5 line-clamp-2 text-sm text-slate-800">{r.body}</p>
                        </Link>
                        <div className="mt-2 flex gap-2">
                            <Button size="sm" onClick={() => st.com_docCheck(p.id, r.id, 'ok')}><Check className="h-4 w-4" /> ঠিক আছে</Button>
                            <Link to={`${C}/post/${p.id}#a-${r.id}`} className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-amber-800 ring-1 ring-amber-200 sm:h-9">সংশোধন দিন</Link>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** Which ladder steps apply to this kind of account. */
const stepsFor = (kind) => (['pharmacy', 'supplier'].includes(kind) ? [1, 4] : ['doctor', 'provider'].includes(kind) ? [1, 3] : kind === 'partner' ? [1, 2] : [1, 2, 3]);

/** যাচাই: easy sign-up (phone only), optional next step, and what each step unlocks. */
function VerifyCard({ r }) {
    const { st, key, me } = useCom();
    const [open, setOpen] = useState(false);
    const [nid, setNid] = useState('');
    const [selfie, setSelfie] = useState(false);
    const perks = perksFor(key, st, r);
    const via = levelVia(key, st);
    const steps = LEVELS.filter((l) => stepsFor(me.kind).includes(l.n));
    const canAskId = r.level < 2 && ['patient', 'member'].includes(me.kind);
    const allDone = steps.every((l) => r.level >= l.n);
    const locked = perks.filter((p) => !p.on);
    // Busy professionals: fully verified → one quiet line, nothing to read.
    if (allDone && !locked.length) {
        return (
            <section className="flex items-center gap-3 rounded-3xl bg-emerald-50/60 p-4 ring-1 ring-emerald-200">
                <ShieldCheck className="h-6 w-6 shrink-0 text-emerald-700" />
                <span className="flex-1 text-sm"><b>{steps[steps.length - 1].label} সম্পূর্ণ</b><span className="block text-xs text-muted">কমিউনিটির সব সুবিধা চালু আছে</span></span>
            </section>
        );
    }
    return (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-brand-700" /> যাচাই</div>
            <p className="mb-3 text-xs text-muted">রেজিস্ট্রেশন শুধু ফোন নম্বরে। বাকি ধাপ ঐচ্ছিক — করলে আপনার কথার ওজন বাড়ে আর বেশি কাজ করা যায়।</p>
            <ol className="space-y-2">
                {steps.map((l) => {
                    const done = r.level >= l.n;
                    const next = !done && steps.find((x) => r.level < x.n)?.n === l.n;
                    return (
                        <li key={l.n} className={cx('flex items-start gap-3 rounded-2xl p-3 ring-1', done ? 'bg-emerald-50/60 ring-emerald-200' : next ? 'bg-white ring-brand-300' : 'bg-slate-50 ring-line')}>
                            <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold', done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600')}>{done ? <Check className="h-4 w-4" /> : bn(l.n)}</span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-[15px] font-medium">{l.label}</span>
                                <span className="block text-xs text-muted">{done && l.n === 2 && via ? `হয়েছে ${via}` : l.how}</span>
                            </span>
                            {next && l.n === 2 && canAskId && <Button size="sm" onClick={() => setOpen(true)}>যাচাই করুন</Button>}
                            {next && l.n !== 2 && <span className="self-center text-[11px] text-muted">অ্যাডমিন করেন</span>}
                        </li>
                    );
                })}
            </ol>
            <div className="mt-4 text-sm font-semibold">আপনি যা করতে পারেন</div>
            <ul className="mt-2 space-y-1.5">
                {perks.map((p) => (
                    <li key={p.id} className="flex items-start gap-2 text-sm">
                        {p.on ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                        <span className={cx('flex-1', !p.on && 'text-slate-500')}>{p.label}{!p.on && <span className="block text-[11px] text-muted">লাগবে: {p.need}</span>}</span>
                    </li>
                ))}
            </ul>

            <Drawer open={open} onClose={() => setOpen(false)} title="পরিচয় যাচাই">
                <div className="space-y-4">
                    <p className="text-sm text-slate-700">যাচাই হলে আপনার সুপারিশ ও রিভিউ সবার কাছে গোনা হবে, নামের পাশে <b>যাচাইকৃত সদস্য</b> দেখাবে। আপনার NID কারো কাছে দেখানো হয় না।</p>
                    <label className="block">
                        <span className="mb-1 block text-sm font-medium">NID-এর শেষ ৪টা সংখ্যা <span className="text-xs font-normal text-muted">(ডেমো — আসল অ্যাপে পুরো NID ও জন্মতারিখ)</span></span>
                        <input inputMode="numeric" maxLength={4} value={nid} onChange={(e) => setNid(e.target.value.replace(/\D/g, '').slice(0, 4))} className="h-12 w-full rounded-xl border border-line px-3 text-lg tracking-widest outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" placeholder="১২৩৪" />
                    </label>
                    <button type="button" onClick={() => setSelfie(true)} className={cx('flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left ring-1', selfie ? 'bg-emerald-50 ring-emerald-300' : 'bg-white ring-line')}>
                        {selfie ? <Check className="h-5 w-5 text-emerald-600" /> : <Camera className="h-5 w-5 text-slate-600" />}
                        <span className="flex-1 text-[15px]">{selfie ? 'সেলফি তোলা হয়েছে' : 'একটা সেলফি তুলুন'}<span className="block text-xs text-muted">NID-এর ছবির সাথে মিলিয়ে দেখা হয়</span></span>
                    </button>
                    <Button className="w-full" size="lg" disabled={nid.length !== 4 || !selfie} onClick={() => { st.com_verifyId(nid); setOpen(false); }}>যাচাইয়ের জন্য পাঠান</Button>
                    <p className="text-center text-[11px] text-muted">অন্য উপায়: নেটওয়ার্কের কোনো ডাক্তার বা ফার্মেসিতে সেবা নিলে নিজে থেকেই যাচাই হয়ে যায়।</p>
                </div>
            </Drawer>
        </section>
    );
}

function PrivacyCard() {
    const { st, key, me } = useCom();
    const cur = privacyOf(key, st).show;
    if (!['patient', 'member'].includes(me.kind)) return null;
    return (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold"><Lock className="h-4 w-4" /> গোপনীয়তা</div>
            <p className="mb-2 text-xs text-muted">আপনার সঠিক ঠিকানা কখনো দেখানো হয় না — শুধু এলাকা। নিরাপত্তার জন্য অ্যাডমিন সবসময় জানেন কে লিখেছেন।</p>
            <div className="grid gap-2">
                {PRIVACY.map((o) => (
                    <button key={o.id} onClick={() => cur !== o.id && st.com_setPrivacy({ show: o.id })} className={cx('flex min-h-14 items-center gap-3 rounded-xl px-3 text-left ring-1', cur === o.id ? 'bg-brand-50 ring-brand-400' : 'bg-white ring-line')}>
                        <o.icon className="h-5 w-5 shrink-0 text-slate-600" />
                        <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{o.label}</span><span className="block text-xs text-muted">{o.hint}</span></span>
                        {cur === o.id && <Check className="h-5 w-5 text-brand-700" />}
                    </button>
                ))}
            </div>
        </section>
    );
}

const GUIDE = [
    'সম্মান রেখে কথা বলুন — কাউকে অপমান বা হয়রানি নয়।',
    'নিজের বা অন্যের ফোন নম্বর, ঠিকানা, রিপোর্ট প্রকাশ্যে দেবেন না।',
    'ওষুধের ডোজ বা ওষুধ বদলানোর সিদ্ধান্ত ডাক্তার/ফার্মাসিস্ট নেবেন।',
    'ডাক্তারের উত্তর সাধারণ তথ্য — প্রেসক্রিপশন নয়।',
    'বিজ্ঞাপন, "১০০% গ্যারান্টি" দাবি ও ভুয়া রিভিউ নিষেধ।',
    'জরুরি লক্ষণে পোস্টের অপেক্ষা নয় — ৯৯৯ বা কাছের হাসপাতাল।',
    `নিয়ম ভাঙলে Strike — ${bn(STRIKE_LIMIT)}টি Strike হলে পোস্ট করা সাময়িক বন্ধ।`,
];

export default function Me() {
    const { st, me, key } = useCom();
    const { compose } = useComposer();
    const [tab, setTab] = useState('posts');
    const [guide, setGuide] = useState(false);
    const r = reputation(key, st);
    const back = IDENTITIES.find((i) => i.key === key)?.back || '/';
    const mine = st.com_posts.filter((p) => p.author === key && p.status !== 'removed').sort((a, b) => b.at.localeCompare(a.at));
    const saved = st.com_posts.filter((p) => p.status === 'live' && p.saved.includes(key));
    const answers = st.com_posts.filter((p) => p.status === 'live').flatMap((p) => p.replies.filter((x) => x.author === key).map((x) => ({ x, p })));
    const unread = (st.com_notes || []).filter((n) => n.to === key && !n.read).length;

    return (
        <div className="space-y-4">
            <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
                <Link to={pageUrl(key)} className="flex items-center gap-4">
                    <Avatar p={me} size="xl" />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-[19px] font-bold">{me.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1.5"><RoleBadge p={me} /></div>
                        <div className="mt-1 truncate text-xs text-muted">{me.sub || me.area}</div>
                        <div className="mt-1 text-xs font-medium text-brand-700">{me.kind === 'page' || ['doctor', 'pharmacy', 'supplier'].includes(me.kind) ? 'আমার পেজ দেখুন' : 'আমার প্রোফাইল দেখুন'} →</div>
                    </div>
                </Link>
                {me.verified && ['doctor', 'pharmacy'].includes(me.kind) && (
                    <div className="mt-3 flex items-center gap-2 rounded-2xl bg-brand-50 p-3 text-sm text-brand-900">
                        <BadgeCheck className="h-5 w-5 shrink-0" />
                        {me.kind === 'doctor' ? `BMDC ${me.doctor?.bmdc} যাচাইকৃত — আপনার উত্তরে "Verified Doctor" ব্যাজ দেখাবে` : 'লাইসেন্স যাচাইকৃত ফার্মেসি — Medicine availability-তে আপনার স্টক নিজে থেকেই উত্তর দেয়'}
                    </div>
                )}
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-2xl bg-slate-50 py-2.5"><div className="text-xl font-bold tabular-nums text-brand-700">{bn(r.points)}</div><div className="text-[11px] text-muted">পয়েন্ট</div></div>
                    <div className="rounded-2xl bg-slate-50 py-2.5"><div className="text-xl font-bold tabular-nums">{bn(r.helpfulGot)}</div><div className="text-[11px] text-muted">Helpful পেয়েছেন</div></div>
                    <div className="rounded-2xl bg-slate-50 py-2.5"><div className="text-xl font-bold tabular-nums">{bn(r.accepted)}</div><div className="text-[11px] text-muted">কাজের উত্তর</div></div>
                </div>
                {/* how points / trust work → Popover next to the meter (phone: small bottom sheet) */}
                <Popover
                    title="পয়েন্ট ও Trust score"
                    width={320}
                    sheetMaxH="70vh"
                    trigger={({ ref, props }) => (
                        <button ref={ref} {...props} type="button" className="mt-4 block w-full text-left">
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                                <span className="font-medium">Trust score <Badge tone={r.band.tone}>{r.band.label}</Badge></span>
                                <span className="tabular-nums font-semibold">{bn(r.trust)}/১০০</span>
                            </div>
                            <TrustMeter value={r.trust} />
                            <div className="mt-1 flex items-center gap-1 text-[11px] text-muted"><Info className="h-3 w-3" /> কীভাবে হিসাব হয় দেখুন</div>
                        </button>
                    )}
                >
                    <div className="space-y-3 text-sm">
                        <div className="text-xs font-semibold text-muted">আপনার Trust score</div>
                        <div className="space-y-1.5 rounded-2xl bg-slate-50 p-3">
                            <div className="flex justify-between"><span>যাচাই ({LEVELS.find((l) => l.n === r.level)?.label || '—'})</span><b>+{bn(r.parts.base)}</b></div>
                            <div className="flex justify-between"><span>অবদান (সর্বোচ্চ ২৫)</span><b>+{bn(r.parts.activity)}</b></div>
                            <div className="flex justify-between"><span>কতদিন আছেন (সর্বোচ্চ ১০)</span><b>+{bn(r.parts.age)}</b></div>
                            {r.parts.visit > 0 && <div className="flex justify-between"><span>যাচাইকৃত ভিজিট</span><b>+{bn(r.parts.visit)}</b></div>}
                            {r.parts.strikes < 0 && <div className="flex justify-between text-rose-700"><span>Strike</span><b>−{bn(-r.parts.strikes)}</b></div>}
                        </div>
                        <div className="text-xs font-semibold text-muted">পয়েন্ট যেভাবে আসে</div>
                        <div className="space-y-1.5 rounded-2xl bg-slate-50 p-3">
                            <div className="flex justify-between"><span>পোস্ট</span><b>+৫</b></div>
                            <div className="flex justify-between"><span>উত্তর</span><b>+৩</b></div>
                            <div className="flex justify-between"><span>প্রতিটি Helpful পেলে</span><b>+২</b></div>
                            <div className="flex justify-between"><span>উত্তরে কাজ হলে</span><b>+১০</b></div>
                            <div className="flex justify-between"><span>ডাক্তার "ঠিক আছে" বললে</span><b>+৫</b></div>
                            <div className="flex justify-between"><span>Recommend পেলে</span><b>+১</b></div>
                        </div>
                        <p className="text-muted">Like গোনা হয় না — শুধু কাজে লাগা (Helpful), সুপারিশ আর কাজের উত্তর। টাকা দিয়ে পয়েন্ট বা রিভিউ কেনা যায় না।</p>
                    </div>
                </Popover>
                {r.badges.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                        {r.badges.map((b) => <span key={b.id} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-amber-50 px-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">{b.emoji} {b.label}</span>)}
                    </div>
                )}
                {r.strikes > 0 && (
                    <div className={cx('mt-4 rounded-2xl p-3 text-sm ring-1', r.strikes >= STRIKE_LIMIT ? 'bg-rose-50 text-rose-900 ring-rose-200' : 'bg-amber-50 text-amber-900 ring-amber-200')}>
                        <div className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" /> {bn(r.strikes)}/{bn(STRIKE_LIMIT)} Strike</div>
                        {r.warnings.map((w, i) => <div key={i} className="mt-1 text-xs">• {w}</div>)}
                        <button onClick={() => st.notify('Appeal জমা হয়েছে — মডারেটর ৪৮ ঘণ্টার মধ্যে জানাবেন')} className="mt-2 h-10 rounded-xl bg-white px-3 text-sm font-medium ring-1 ring-current/20">Appeal করুন</button>
                    </div>
                )}
            </div>

            {/* one account, every portal — turn on more for free, no second signup */}
            <AccountPortals />

            {me.kind === 'doctor' && r.level >= 3 && <CheckQueue />}
            <VerifyCard r={r} />

            <Chips
                items={[
                    { value: 'posts', label: 'আমার পোস্ট', count: mine.length },
                    { value: 'answers', label: 'উত্তর', count: answers.length },
                    { value: 'saved', label: 'Saved', count: saved.length },
                    { value: 'following', label: unread ? `ফলো করছি • ${bn(unread)} নতুন` : 'ফলো করছি' },
                    { value: 'contrib', label: 'অবদান' },
                ]}
                value={tab}
                onChange={setTab}
            />
            {tab === 'following' && <Following />}
            {tab === 'contrib' && <Contribution />}
            {tab === 'posts' && (mine.length ? <div className="space-y-3">{mine.map((p) => <PostCard key={p.id} post={p} />)}</div> : <EmptyHint icon={FileText} title="এখনো কিছু পোস্ট করেননি" text="প্রশ্ন, অভিজ্ঞতা বা ভালো ডাক্তারের কথা শেয়ার করুন।" action={<button onClick={() => compose({})} className="h-11 rounded-xl bg-brand-700 px-5 font-medium text-white">প্রথম পোস্ট</button>} />)}
            {tab === 'saved' && (saved.length ? <div className="space-y-3">{saved.map((p) => <PostCard key={p.id} post={p} />)}</div> : <EmptyHint icon={Bookmark} title="কিছু সেভ করা নেই" text="পরে পড়তে চান এমন পোস্টে 🔖 চাপুন — এখানে জমা থাকবে।" />)}
            {tab === 'answers' && (answers.length ? (
                <div className="space-y-2">
                    {answers.map(({ x, p }) => (
                        <Link key={x.id} to={`${C}/post/${p.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line">
                            <div className="text-sm font-semibold">{p.title}</div>
                            <p className="mt-1 line-clamp-2 text-sm text-slate-600">{x.body}</p>
                            <div className="mt-1.5 flex gap-2 text-xs text-muted">{ago(x.at)} · {bn(x.helpful.length)} Helpful {x.accepted && <Badge tone="green">কাজের উত্তর</Badge>}</div>
                        </Link>
                    ))}
                </div>
            ) : <EmptyHint icon={MessageCircle} title="এখনো উত্তর দেননি" text="প্রশ্নোত্তর ট্যাবে 'উত্তর বাকি' প্রশ্নগুলো দেখুন।" action={<Link to={`${C}/qa`} className="inline-flex h-11 items-center rounded-xl bg-brand-700 px-5 font-medium text-white">প্রশ্ন দেখুন</Link>} />)}

            <PrivacyCard />

            <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
                {HELP_LINKS.map((h) => (
                    <Link key={h.to} to={h.to} className="flex min-h-14 items-center gap-3 border-b border-line px-4 last:border-0 active:bg-slate-50">
                        <span className={cx('grid h-9 w-9 place-items-center rounded-xl', h.tone)}><h.icon className="h-5 w-5" /></span>
                        <span className="flex-1 text-[15px] font-medium">{h.label}</span>
                        <ChevronRight className="h-5 w-5 text-slate-300" />
                    </Link>
                ))}
                <button onClick={() => setGuide(true)} className="flex min-h-14 w-full items-center gap-3 border-t border-line px-4 text-left active:bg-slate-50">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-600"><BookOpen className="h-5 w-5" /></span>
                    <span className="flex-1 text-[15px] font-medium">কমিউনিটির নিয়ম</span>
                    <ChevronRight className="h-5 w-5 text-slate-300" />
                </button>
                <Link to={back} className="flex min-h-14 items-center gap-3 border-t border-line px-4 active:bg-slate-50">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-600"><LayoutGrid className="h-5 w-5" /></span>
                    <span className="flex-1 text-[15px] font-medium">পোর্টালে ফিরুন</span>
                    <ChevronRight className="h-5 w-5 text-slate-300" />
                </Link>
            </div>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted"><RefreshCw className="h-3 w-3" /> পরিচয় বদলাতে উপরের ছবিতে চাপুন (ডেমো)</p>

            <Drawer open={guide} onClose={() => setGuide(false)} title="কমিউনিটির নিয়ম">
                <ol className="space-y-2.5">
                    {GUIDE.map((g, i) => (
                        <li key={i} className="flex gap-3 rounded-2xl bg-slate-50 p-3 text-[15px]"><span className="font-bold text-brand-700">{bn(i + 1)}</span>{g}</li>
                    ))}
                </ol>
            </Drawer>
        </div>
    );
}
