// Health Groups: condition circles + local communities, join/leave, group feed.

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Users, Check, Plus, MessageCircle, ChevronRight } from 'lucide-react';
import { Button } from '../../ui/kit';
import { cx, fmtNum } from '../../lib/format';
import { C, bn } from './lib';
import { useCom, useComposer, Chips, EmptyHint, PostCard } from './ui';
import { useVisiblePosts, sortPosts } from './Feed';

function GroupRow({ g }) {
    const { st, key } = useCom();
    const joined = g.memberKeys.includes(key);
    const posts = st.com_posts.filter((p) => p.status === 'live' && p.groupId === g.id).length;
    return (
        <div className="flex items-center gap-3 rounded-3xl bg-white p-3 ring-1 ring-line">
            <Link to={`${C}/groups/${g.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <span className={cx('grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl', g.kind === 'local' ? 'bg-sky-50' : 'bg-rose-50')}>{g.emoji}</span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{g.name}</span>
                    <span className="block truncate text-xs text-muted">{fmtNum(g.base + g.memberKeys.length)} সদস্য · {bn(posts)}টি পোস্ট</span>
                    {g.desc && <span className="mt-0.5 line-clamp-1 block text-xs text-slate-600">{g.desc}</span>}
                </span>
            </Link>
            <button
                type="button"
                aria-pressed={joined}
                aria-label={joined ? `${g.name} — যুক্ত আছেন, চাপলে বের হবেন` : `${g.name} গ্রুপে যোগ দিন`}
                onClick={() => st.com_joinGroup(g.id)}
                className={cx('flex h-11 shrink-0 items-center gap-1 rounded-xl px-3.5 text-sm font-medium', joined ? 'bg-white text-slate-600 ring-1 ring-line' : 'bg-brand-700 text-white')}
            >
                {joined ? <><Check className="h-4 w-4" /> যুক্ত</> : <><Plus className="h-4 w-4" /> যোগ দিন</>}
            </button>
        </div>
    );
}

export default function Groups() {
    const { st, key } = useCom();
    const [tab, setTab] = useState('mine');
    const mine = st.com_groups.filter((g) => g.memberKeys.includes(key));
    const list = tab === 'mine' ? mine : st.com_groups.filter((g) => g.kind === tab);
    // Discovery: popular groups the member hasn't joined yet — always one tap ("যোগ দিন") away.
    const suggest = st.com_groups.filter((g) => !g.memberKeys.includes(key)).sort((a, b) => b.base + b.memberKeys.length - (a.base + a.memberKeys.length)).slice(0, 5);
    return (
        <div className="space-y-3">
            <Chips
                items={[
                    { value: 'mine', label: 'আমার গ্রুপ', count: mine.length },
                    { value: 'condition', label: 'রোগ ও স্বাস্থ্য' },
                    { value: 'local', label: 'এলাকাভিত্তিক' },
                ]}
                value={tab}
                onChange={setTab}
            />
            {tab === 'local' && <p className="px-1 text-xs text-muted">এলাকার গ্রুপে যোগ দেওয়া ঐচ্ছিক — আপনার সঠিক ঠিকানা কখনো দেখানো হয় না।</p>}
            {list.length === 0 && tab !== 'mine' && <EmptyHint icon={Users} title="এখানে কোনো গ্রুপ নেই" />}
            {list.length === 0 && tab === 'mine' && (
                <div className="rounded-3xl bg-brand-50/60 p-4 ring-1 ring-brand-100">
                    <div className="flex items-center gap-2 font-semibold"><Users className="h-5 w-5 text-brand-700" /> এখনো কোনো গ্রুপে যোগ দেননি</div>
                    <p className="mt-1 text-sm text-muted">নিজের রোগ বা এলাকার গ্রুপে যোগ দিলে কাজের পোস্ট আগে দেখবেন। নিচের যেকোনোটায় “যোগ দিন” চাপুন।</p>
                </div>
            )}
            {list.length > 0 && <div className="space-y-2">{list.map((g) => <GroupRow key={g.id} g={g} />)}</div>}
            {tab === 'mine' && suggest.length > 0 && (
                <section aria-labelledby="grp-suggest" className="space-y-2 pt-2">
                    <h2 id="grp-suggest" className="px-1 text-[15px] font-semibold">আরও গ্রুপ — যোগ দিন</h2>
                    {suggest.map((g) => <GroupRow key={g.id} g={g} />)}
                    <button type="button" onClick={() => setTab('condition')} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-xl text-sm font-medium text-brand-700 hover:bg-brand-50">
                        সব গ্রুপ দেখুন <ChevronRight className="h-4 w-4" />
                    </button>
                </section>
            )}
        </div>
    );
}

export function GroupPage() {
    const { id } = useParams();
    const { st, key, me } = useCom();
    const { compose } = useComposer();
    const navigate = useNavigate();
    const posts = useVisiblePosts();
    const g = st.com_groups.find((x) => x.id === id);
    if (!g) return <EmptyHint icon={Users} title="গ্রুপ পাওয়া যায়নি" action={<Button onClick={() => navigate(`${C}/groups`)}>সব গ্রুপ</Button>} />;
    const joined = g.memberKeys.includes(key);
    const list = sortPosts(posts.filter((p) => p.groupId === g.id), 'new', me.area);
    return (
        <div className="space-y-4">
            <div className={cx('overflow-hidden rounded-3xl p-5', g.kind === 'local' ? 'bg-gradient-to-br from-sky-500 to-brand-700 text-white' : 'bg-gradient-to-br from-rose-400 to-violet-600 text-white')}>
                <div className="text-4xl">{g.emoji}</div>
                <h1 className="mt-2 text-[22px] font-bold leading-tight">{g.name}</h1>
                <p className="mt-1 text-sm text-white/85">{g.desc}</p>
                <div className="mt-1 text-xs text-white/75">{fmtNum(g.base + g.memberKeys.length)} সদস্য · {g.en}</div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                    <button type="button" aria-pressed={joined} onClick={() => st.com_joinGroup(g.id)} className={cx('h-12 rounded-2xl font-semibold active:scale-95', joined ? 'bg-white/15 ring-1 ring-white/40' : 'bg-white text-brand-800')}>
                        {joined ? '✓ যুক্ত আছেন' : 'যোগ দিন'}
                    </button>
                    <button onClick={() => compose({ groupId: g.id })} className="flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-white/15 font-medium ring-1 ring-white/40 active:scale-95">
                        <MessageCircle className="h-4 w-4" /> এখানে পোস্ট
                    </button>
                </div>
            </div>
            <div className="rounded-2xl bg-white p-3 text-xs text-muted ring-1 ring-line">
                গ্রুপের নিয়ম: সম্মান রেখে কথা বলুন · ব্যক্তিগত তথ্য শেয়ার করবেন না · ওষুধের ডোজ ডাক্তার ঠিক করবেন · বিজ্ঞাপন নিষেধ
            </div>
            {list.length === 0 ? (
                <EmptyHint icon={MessageCircle} title="এই গ্রুপে এখনো পোস্ট নেই" text="প্রথম প্রশ্ন বা অভিজ্ঞতাটি আপনি শেয়ার করুন।" action={<Button onClick={() => compose({ groupId: g.id })}>পোস্ট করুন</Button>} />
            ) : (
                <div className="space-y-3">{list.map((p) => <PostCard key={p.id} post={p} />)}</div>
            )}
            <Link to={`${C}/groups`} className="flex min-h-11 items-center justify-center gap-1 rounded-xl text-sm font-medium text-brand-700 hover:bg-brand-50">সব গ্রুপ <ChevronRight className="h-4 w-4" /></Link>
        </div>
    );
}
