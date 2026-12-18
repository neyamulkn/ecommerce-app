// Feed (home) and Q&A tabs.

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Siren, HelpCircle, Pill, Stethoscope, MessageCircle, CheckCircle2, BadgeCheck, EyeOff, ChevronRight, Sparkles } from 'lucide-react';
import { cx } from '../../lib/format';
import { C, FEED_FILTERS, FEED_TABS, who, ago, bn, isFollowed, trendScore } from './lib';
import { useCom, useComposer, PostCard, Chips, EmptyHint, Avatar, TypeChip } from './ui';
import { HELP_LINKS } from './Layout';
import { FIND_DOCTOR_PRESET } from './Composer';
import SearchAll from './SearchAll';

const near = (area = '', mine = '') => {
    const city = (a) => (a.includes('Rangpur') ? 'R' : a.includes('Chattogram') ? 'C' : /Mirpur|Pallabi|Kazipara|Kallyanpur/.test(a) ? 'M' : 'D');
    return city(area) === city(mine);
};

/** Posts the current identity may see: live ones + own posts waiting for review. */
export function useVisiblePosts() {
    const { st, key } = useCom();
    return useMemo(() => st.com_posts.filter((p) => p.status === 'live' || (p.status === 'pending' && p.author === key)), [st.com_posts, key]);
}

/**
 * sort: new | near | helpful (old) + foryou | following | trending (need ctx = { key, st }).
 * following / trending also FILTER the list.
 */
export function sortPosts(list, sort, area, ctx) {
    const byTime = (a, b) => b.at.localeCompare(a.at);
    if (sort === 'helpful') return [...list].sort((a, b) => b.helpful.length + b.replies.length - (a.helpful.length + a.replies.length) || byTime(a, b));
    if (sort === 'near') return [...list].sort((a, b) => Number(near(b.area, area)) - Number(near(a.area, area)) || byTime(a, b));
    if (sort === 'trending') return list.filter((p) => trendScore(p) > 0).sort((a, b) => trendScore(b) - trendScore(a) || byTime(a, b));
    if (sort === 'following' && ctx) return list.filter((p) => isFollowed(p, ctx.key, ctx.st)).sort(byTime);
    if (sort === 'foryou' && ctx) {
        const hours = (p) => (Date.now() - new Date(p.at)) / 36e5;
        const score = (p) => (isFollowed(p, ctx.key, ctx.st) ? 6 : 0) + (near(p.area, area) ? 4 : 0) + trendScore(p) / 3 + Math.max(0, 6 - hours(p) / 24);
        return [...list].sort((a, b) => score(b) - score(a) || byTime(a, b));
    }
    return [...list].sort(byTime);
}

const TAB_HINT = {
    foryou: 'আপনার এলাকা, ফলো করা বিষয় আর কাজের পোস্ট আগে',
    following: 'যাদের/যে বিষয় ফলো করেন আর আপনার গ্রুপের পোস্ট',
    near: 'আপনার এলাকার পোস্ট আগে',
    trending: 'গত ৭ দিনে সবচেয়ে বেশি Helpful ও উত্তর',
    new: 'সবচেয়ে নতুন আগে',
};

export default function Feed() {
    const { st, me, key } = useCom();
    const { compose } = useComposer();
    const posts = useVisiblePosts();
    const [filter, setFilter] = useState('all');
    const [sort, setSort] = useState('foryou');
    const f = FEED_FILTERS.find((x) => x.value === filter) || FEED_FILTERS[0];
    const list = sortPosts(posts.filter((p) => !f.types || f.types.includes(p.type)), sort, me.area, { key, st });
    const alert = st.com_alerts.find((a) => a.status === 'approved' && near(a.area, me.area));
    const openBlood = st.com_blood.filter((b) => b.status === 'open').length;

    return (
        <div className="space-y-4">
            {/* One search for everything — the existing answer first, a new question only if nothing fits. */}
            <SearchAll />
            {alert && (
                <Link to={`${C}/alerts`} className="flex items-center gap-3 rounded-3xl bg-gradient-to-r from-amber-400 to-orange-400 p-3.5 text-amber-950 shadow-sm">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/70"><Siren className="h-6 w-6" /></span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-80">আপনার এলাকার সতর্কতা</span>
                        <span className="block truncate font-semibold">{alert.title}</span>
                    </span>
                    <ChevronRight className="h-5 w-5" />
                </Link>
            )}

            {/* Help strip — the "why open the app today" row */}
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 lg:hidden">
                {HELP_LINKS.map((h) => (
                    <Link key={h.to} to={h.to} className="flex w-[84px] shrink-0 flex-col items-center gap-1.5 text-center">
                        <span className={cx('relative grid h-14 w-14 place-items-center rounded-2xl ring-1 ring-black/5', h.tone)}>
                            <h.icon className="h-6 w-6" />
                            {h.to.endsWith('blood') && openBlood > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">{bn(openBlood)}</span>}
                        </span>
                        <span className="text-[11px] font-medium leading-tight text-slate-700">{h.label}</span>
                    </Link>
                ))}
            </div>

            {/* Composer prompt */}
            <div className="rounded-3xl bg-white p-3.5 ring-1 ring-line">
                <button type="button" onClick={() => compose({})} className="flex w-full items-center gap-3 text-left">
                    <Avatar p={me} />
                    <span className="flex h-12 flex-1 items-center rounded-2xl bg-slate-100 px-4 text-[15px] text-slate-500">কী জানতে বা জানাতে চান?</span>
                </button>
                <div className="mt-3 grid grid-cols-3 gap-2">
                    {[
                        { key: 'q', preset: { type: 'question' }, label: 'প্রশ্ন করুন', icon: HelpCircle, tone: 'text-sky-700 bg-sky-50' },
                        { key: 'm', preset: { type: 'med_avail' }, label: 'ওষুধ কোথায়', icon: Pill, tone: 'text-teal-700 bg-teal-50' },
                        { key: 'd', preset: FIND_DOCTOR_PRESET, label: 'ডাক্তার খুঁজি', icon: Stethoscope, tone: 'text-violet-700 bg-violet-50' },
                    ].map((q) => (
                        <button key={q.key} type="button" onClick={() => compose(q.preset)} className={cx('flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium leading-tight active:scale-95', q.tone)}>
                            <q.icon className="h-4 w-4 shrink-0" /> {q.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-2.5">
                <div role="tablist" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 lg:mx-0 lg:px-0">
                    {FEED_TABS.map((t) => (
                        <button
                            key={t.value}
                            role="tab"
                            aria-selected={sort === t.value}
                            onClick={() => setSort(t.value)}
                            className={cx('relative h-11 shrink-0 px-3 text-[15px] font-medium transition', sort === t.value ? 'text-ink' : 'text-slate-500')}
                        >
                            {t.value === 'trending' && '🔥 '}{t.label}
                            {sort === t.value && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-brand-600" />}
                        </button>
                    ))}
                </div>
                <p className="px-1 text-xs text-muted">{TAB_HINT[sort]}</p>
                <Chips items={FEED_FILTERS} value={filter} onChange={setFilter} />
            </div>

            {list.length === 0 ? (
                sort === 'following' ? (
                    <EmptyHint icon={MessageCircle} title="এখানে এখনো কিছু নেই" text="পোস্টের ⋯ মেনু থেকে পোস্ট ফলো করুন, কারো নামের পাশে বা বিষয়ের পাশে 'ফলো' চাপুন।" action={<button onClick={() => setSort('trending')} className="h-11 rounded-xl bg-white px-5 font-medium ring-1 ring-line">ট্রেন্ডিং দেখুন</button>} />
                ) : (
                    <EmptyHint icon={MessageCircle} title="এই বিভাগে এখনো পোস্ট নেই" text="প্রথম পোস্টটি আপনিই করুন — এলাকার মানুষ উত্তর দেবেন।" action={<button onClick={() => compose({})} className="h-11 rounded-xl bg-brand-700 px-5 font-medium text-white">পোস্ট করুন</button>} />
                )
            ) : (
                <div className="stagger space-y-3">
                    {list.map((p) => <PostCard key={p.id} post={p} />)}
                </div>
            )}
        </div>
    );
}

/* ---------- Q&A ---------- */

function QuestionRow({ p }) {
    const { st } = useCom();
    const accepted = p.replies.find((r) => r.accepted);
    const doc = p.replies.find((r) => who(r.author, st).kind === 'doctor');
    const best = accepted || doc || [...p.replies].sort((a, b) => b.helpful.length - a.helpful.length)[0];
    const asker = who(p.author, st);
    return (
        <Link to={`${C}/post/${p.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line active:bg-slate-50">
            <div className="flex items-center gap-2 text-xs text-muted">
                {p.anon ? <span className="inline-flex items-center gap-1"><EyeOff className="h-3.5 w-3.5" /> নাম গোপন</span> : <span>{asker.name}</span>}
                <span>·</span><span>{p.area}</span><span>·</span><span>{ago(p.at)}</span>
                {p.status === 'pending' && <span className="ml-auto rounded-full bg-amber-100 px-2 text-amber-800">যাচাই চলছে</span>}
            </div>
            <h3 className="mt-1.5 text-[16px] font-semibold leading-snug">{p.title}</h3>
            {best ? (
                <div className={cx('mt-2.5 rounded-2xl p-3 text-sm', accepted ? 'bg-emerald-50' : doc ? 'bg-brand-50' : 'bg-slate-50')}>
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
                        {accepted ? <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> কাজের উত্তর</> : doc ? <><BadgeCheck className="h-4 w-4 text-brand-700" /> Verified Doctor</> : 'সবচেয়ে Helpful'}
                        <span className="font-normal text-muted">— {who(best.author, st).name}</span>
                    </div>
                    <p className="line-clamp-2 text-slate-700">{best.body}</p>
                </div>
            ) : (
                <div className="mt-2.5 rounded-2xl border border-dashed border-sky-300 bg-sky-50/50 p-3 text-sm text-sky-800">এখনো উত্তর নেই — আপনি জানলে প্রথম উত্তরটি দিন</div>
            )}
            <div className="mt-2.5 flex items-center gap-3 text-xs text-muted">
                <span>{bn(p.replies.length)}টি উত্তর</span>
                <span>{bn(p.helpful.length)} জন Helpful</span>
                {doc && !accepted && <span className="text-brand-700">ডাক্তার উত্তর দিয়েছেন</span>}
            </div>
        </Link>
    );
}

export function QA() {
    const { key } = useCom();
    const { compose } = useComposer();
    const posts = useVisiblePosts();
    const navigate = useNavigate();
    const { st } = useCom();
    const [tab, setTab] = useState('all');
    const qs = posts.filter((p) => ['question', 'med_discussion'].includes(p.type));
    const isDoc = (p) => p.replies.some((r) => who(r.author, st).kind === 'doctor');
    const lists = {
        all: qs,
        open: qs.filter((p) => !p.replies.length),
        doctor: qs.filter(isDoc),
        mine: qs.filter((p) => p.author === key),
    };
    const list = [...lists[tab]].sort((a, b) => b.at.localeCompare(a.at));

    return (
        <div className="space-y-4">
            <div data-tour="qa-ask" className="overflow-hidden rounded-3xl bg-gradient-to-br from-sky-600 to-brand-700 p-5 text-white">
                <div className="flex items-center gap-2 text-sm text-white/80"><Sparkles className="h-4 w-4" /> ডাক্তার, ফার্মাসিস্ট ও অভিজ্ঞ মানুষের উত্তর</div>
                <div className="mt-1 text-[20px] font-bold leading-snug">স্বাস্থ্য নিয়ে যেকোনো প্রশ্ন করুন</div>
                <p className="mt-1 text-sm text-white/80">স্পর্শকাতর বিষয়? নাম গোপন রেখেও জিজ্ঞেস করা যায়।</p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                    <button onClick={() => compose({ type: 'question' })} className="h-12 rounded-2xl bg-white font-semibold text-brand-800 active:scale-95">প্রশ্ন করুন</button>
                    <button onClick={() => compose({ type: 'question', anon: true })} className="flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-white/15 font-medium ring-1 ring-white/30 active:scale-95">
                        <EyeOff className="h-4 w-4" /> নাম গোপন রেখে
                    </button>
                </div>
            </div>

            {/* Before asking: is it already answered? */}
            <SearchAll />

            <Chips
                items={[
                    { value: 'all', label: 'সব প্রশ্ন', count: lists.all.length },
                    { value: 'open', label: 'উত্তর বাকি', count: lists.open.length },
                    { value: 'doctor', label: 'ডাক্তারের উত্তর', count: lists.doctor.length },
                    { value: 'mine', label: 'আমার প্রশ্ন', count: lists.mine.length },
                ]}
                value={tab}
                onChange={setTab}
            />

            {list.length === 0 ? (
                <EmptyHint
                    icon={HelpCircle}
                    title={tab === 'mine' ? 'আপনি এখনো প্রশ্ন করেননি' : tab === 'open' ? 'সব প্রশ্নের উত্তর দেওয়া হয়েছে 🎉' : 'কিছু পাওয়া যায়নি'}
                    text={tab === 'mine' ? 'যা জানতে চান লিখুন — সাধারণত কয়েক ঘণ্টার মধ্যে উত্তর আসে।' : undefined}
                    action={tab === 'mine' ? <button onClick={() => compose({ type: 'question' })} className="h-11 rounded-xl bg-brand-700 px-5 font-medium text-white">প্রশ্ন করুন</button> : tab === 'open' ? <button onClick={() => navigate(C)} className="h-11 rounded-xl bg-white px-5 font-medium ring-1 ring-line">ফিডে যান</button> : null}
                />
            ) : (
                <div data-tour="qa-list" className="stagger space-y-3">{list.map((p) => <QuestionRow key={p.id} p={p} />)}</div>
            )}
            <div className="flex items-center justify-center gap-2 pb-2 text-center text-xs text-muted">
                <TypeChip type="doctor_answer" small /> ডাক্তারের উত্তর সাধারণ তথ্য, প্রেসক্রিপশন নয়
            </div>
        </div>
    );
}
