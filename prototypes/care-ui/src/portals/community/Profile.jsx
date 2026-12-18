// Anyone's community profile / page (Facebook-style): who they are, follow, one main action, their posts.
// Pages of doctors, pharmacies, suppliers and labs exist from the moment they joined a portal (lib/account.js) —
// nobody makes a community page by hand. /community/u/:key

import { Link, useParams } from 'react-router-dom';
import { CalendarPlus, Search, PenSquare, Clock, MapPin, Users, FileText, Settings2 } from 'lucide-react';
import { C, who, bn, privacyOf } from './lib';
import { useCom, useComposer, Avatar, RoleBadge, PostCard, EmptyHint, FollowButton } from './ui';
import { accountOfKey } from '../../lib/account';

/** One main action per page: book a doctor, find medicine at a shop. Unverified pages say when it opens. */
function MainAction({ p }) {
    if ((p.kind === 'doctor' || p.kind === 'provider') && p.doctor) {
        return (
            <Link to={`/d/${p.doctor.id}`} className="press inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-[15px] font-semibold text-white hover:bg-brand-800">
                <CalendarPlus className="h-4 w-4" /> সিরিয়াল নিন
            </Link>
        );
    }
    if (p.kind === 'pharmacy') {
        return (
            <Link to="/#hero" className="press inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-[15px] font-semibold text-white hover:bg-brand-800">
                <Search className="h-4 w-4" /> ওষুধ খুঁজুন
            </Link>
        );
    }
    return null;
}

export default function Profile() {
    const { key: raw } = useParams();
    const key = decodeURIComponent(raw || '');
    const { st, key: meKey } = useCom();
    const { compose } = useComposer();
    const p = who(key, st);
    // "mine" = same NK account (a doctor viewing their own page from the patient side still owns it)
    const meAcc = accountOfKey(st, meKey);
    const mine = key === meKey || (!!meAcc && meAcc.id === accountOfKey(st, key)?.id);
    const post = () => {
        if (key !== meKey) st.com_setMe(key, true); // post as this page / profile
        compose({});
    };
    const isPage = p.kind === 'page' || ['doctor', 'provider', 'pharmacy', 'supplier'].includes(p.kind);
    const hidden = !mine && ['patient', 'member'].includes(p.kind) && privacyOf(key, st).show !== 'name';
    const posts = hidden ? [] : st.com_posts.filter((x) => x.author === key && x.status === 'live' && !x.anon).sort((a, b) => b.at.localeCompare(a.at));
    const followers = Object.values(st.com_follows || {}).filter((f) => f?.people?.includes(key)).length;
    const acc = accountOfKey(st, key);
    const since = p.page?.at || p.user?.since || acc?.since;

    if (p.kind === 'system') return <EmptyHint icon={Users} title="এই প্রোফাইল পাওয়া যায়নি" text="লিংকটা পুরোনো হতে পারে।" action={<Link to={C} className="font-medium text-brand-700">ফিডে ফিরুন</Link>} />;

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
                {/* a calm cover band; the avatar sits on its edge like a social profile */}
                <div className="h-20 bg-gradient-to-r from-brand-100 via-emerald-50 to-sky-100 dark:from-brand-900/40 dark:via-transparent dark:to-sky-900/30" aria-hidden="true" />
                <div className="-mt-10 px-5 pb-5">
                    <div className="inline-block rounded-full bg-white p-1">
                        <Avatar p={hidden ? { ...p, initial: '?' } : p} size="xl" anon={hidden} />
                    </div>
                    <h1 className="mt-2 text-[21px] font-bold leading-tight">{hidden ? 'এলাকার সদস্য' : p.name}</h1>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {!hidden && p.kind !== 'member' && p.kind !== 'patient' && <RoleBadge p={p} />}
                        {p.kind === 'page' && !p.verified && <span className="inline-flex items-center gap-1 text-xs text-amber-700"><Clock className="h-3 w-3" /> যাচাই হলে টিক বসবে</span>}
                    </div>
                    <div className="mt-2 space-y-0.5 text-sm text-muted">
                        {p.sub && <div className="truncate">{p.sub}</div>}
                        <div className="flex flex-wrap items-center gap-x-3">
                            {p.area && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {p.area}</span>}
                            <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {bn(followers)} জন ফলো করছেন</span>
                            <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> {bn(posts.length)} পোস্ট</span>
                        </div>
                        {since && <div className="text-xs">যুক্ত হয়েছেন {new Date(since).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' })}</div>}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                        {mine ? (
                            <>
                                <button type="button" onClick={post} className="press inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-[15px] font-semibold text-white hover:bg-brand-800">
                                    <PenSquare className="h-4 w-4" /> পোস্ট করুন
                                </button>
                                <Link to={`${C}/me`} className="press inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-medium ring-1 ring-line">
                                    <Settings2 className="h-4 w-4" /> অ্যাকাউন্ট
                                </Link>
                            </>
                        ) : (
                            <>
                                <MainAction p={p} />
                                {!hidden && <FollowButton kind="people" value={key} />}
                            </>
                        )}
                    </div>
                    {mine && isPage && (
                        <p className="mt-3 rounded-2xl bg-brand-50 p-3 text-sm text-brand-900">
                            এই পেজ নিজে থেকে তৈরি হয়েছে, পোর্টালে যোগ দেওয়ার সময়েই। আপনার পোস্ট, টিপস আর উত্তর এখানে জমা হয় — ফলো করা মানুষ ফিডে দেখেন।
                        </p>
                    )}
                </div>
            </section>

            {hidden ? (
                <EmptyHint icon={Users} title="এই সদস্য নাম দেখান না" text="গোপনীয়তার জন্য তাঁর পোস্ট এখানে দেখানো হয় না।" />
            ) : posts.length ? (
                posts.map((x) => <PostCard key={x.id} post={x} />)
            ) : (
                <EmptyHint
                    icon={FileText}
                    title={mine ? 'প্রথম পোস্টটা করুন' : 'এখনো কোনো পোস্ট নেই'}
                    text={mine ? (isPage ? 'একটা স্বাস্থ্য টিপস বা খবর দিন — ফলো করা মানুষ ফিডে দেখবেন।' : 'প্রশ্ন বা অভিজ্ঞতা শেয়ার করুন।') : 'ফলো করে রাখুন — নতুন পোস্ট দিলে ফিডে দেখবেন।'}
                    action={mine ? <button type="button" onClick={post} className="h-11 rounded-xl bg-brand-700 px-5 font-medium text-white">পোস্ট করুন</button> : null}
                />
            )}
        </div>
    );
}
