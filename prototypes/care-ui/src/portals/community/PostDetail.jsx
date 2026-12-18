// One post + its discussion: accepted / Verified Doctor / helpful answers, Facebook comments (source kept), reply bar.

import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Check, CheckCircle2, HandHeart, Flag, Send, Facebook, Reply, X, MessageCircle, Stethoscope, Info, Pencil, CornerDownRight, Bell, BellOff, Plus, History } from 'lucide-react';
import { Badge, Button, FormPopover, Segmented } from '../../ui/kit';
import { cx } from '../../lib/format';
import { C, who, ago, bn, recStats, followsOf, privacyOf } from './lib';
import { useCom, PostCard, AvailabilityPanel, AuthorLine, ReportSheet, EmptyHint, FlagNotes, FollowButton } from './ui';

const shortDate = (iso) => new Date(iso).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' });

/** One textarea (answer update, journey update) → FormPopover pointing at its button (`anchor`). Phone: small bottom sheet. */
function TextSheet({ open, onClose, anchor, title, hint, initial = '', cta, onSave }) {
    const [text, setText] = useState(initial);
    useEffect(() => {
        if (open) setText(initial);
    }, [open, initial]);
    return (
        <FormPopover
            open={open}
            onOpenChange={(o) => !o && onClose()}
            anchor={anchor}
            width={320}
            sheetMaxH="80vh"
            title={title}
            saveText={cta}
            saveDisabled={text.trim().length < 3}
            onSave={() => onSave(text.trim())}
        >
            {hint && <p className="mb-2 text-sm text-muted">{hint}</p>}
            <textarea autoFocus data-autofocus value={text} onChange={(e) => setText(e.target.value)} className="min-h-32 w-full rounded-2xl border border-line bg-white p-3 text-[15px] leading-relaxed outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" />
        </FormPopover>
    );
}

/** Follow-up questions under one answer + a small inline box to ask / reply. */
function FollowUps({ post, r }) {
    const { st, key } = useCom();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState('');
    const list = r.followUps || [];
    const send = () => {
        if (text.trim().length < 2) return;
        st.com_followUp(post.id, r.id, text.trim());
        setText('');
        setOpen(false);
    };
    return (
        <>
            {list.length > 0 && (
                <div className="mt-2 space-y-1.5 border-l-2 border-slate-200 pl-3">
                    {list.map((x) => {
                        const p = who(x.author, st);
                        const byAnswerer = x.author === r.author;
                        return (
                            <div key={x.id} className={cx('rounded-2xl p-2.5 text-sm', byAnswerer ? 'bg-brand-50/60' : 'bg-slate-50')}>
                                <div className="flex items-center gap-1.5 text-xs">
                                    <CornerDownRight className="h-3.5 w-3.5 text-slate-400" />
                                    <b>{x.author === post.author && post.anon ? 'প্রশ্নকারী' : p.name}</b>
                                    {byAnswerer && <span className="text-brand-700">· উত্তরদাতা</span>}
                                    <span className="text-muted">· {ago(x.at)}</span>
                                </div>
                                <p className="mt-0.5 text-slate-700">{x.body}</p>
                            </div>
                        );
                    })}
                </div>
            )}
            {open ? (
                <div className="mt-2 flex items-end gap-2">
                    <textarea autoFocus rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={r.author === key ? 'জবাব লিখুন…' : 'এই উত্তর নিয়ে আরও কী জানতে চান?'} className="min-h-11 flex-1 resize-none rounded-xl bg-slate-100 px-3 py-2.5 text-[15px] outline-none focus:bg-white focus:ring-2 focus:ring-brand-200" />
                    <button onClick={send} disabled={!text.trim()} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white disabled:opacity-40" aria-label="Send"><Send className="h-4 w-4" /></button>
                    <button onClick={() => setOpen(false)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500" aria-label="Cancel"><X className="h-4 w-4" /></button>
                </div>
            ) : (
                <button onClick={() => setOpen(true)} className="mt-1 flex h-10 items-center gap-1.5 rounded-xl px-2 text-sm text-slate-600 hover:bg-slate-50">
                    <CornerDownRight className="h-4 w-4" /> {r.author === key ? (list.length ? 'জবাব দিন' : 'কিছু যোগ করুন') : 'আরও জিজ্ঞেস করুন'}
                </button>
            )}
        </>
    );
}

function DoctorAnswerNote({ doctorId }) {
    const navigate = useNavigate();
    return (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-brand-50 px-3 py-2">
            <span className="flex flex-1 items-center gap-1.5 text-xs text-brand-900"><Info className="h-3.5 w-3.5 shrink-0" /> সাধারণ তথ্য, প্রেসক্রিপশন নয়</span>
            <Button size="sm" variant="primary" onClick={() => navigate(`/d/${doctorId}`)}>
                <Stethoscope className="h-4 w-4" /> এই ডাক্তার দেখান
            </Button>
        </div>
    );
}

/** A verified doctor's seal ("✓ ঠিক আছে") or correction on a non-doctor answer. */
function DocCheckNote({ check }) {
    const { st } = useCom();
    if (!check) return null;
    const d = who(check.by, st);
    if (check.verdict === 'ok') return null; // shown as a badge at the top
    return (
        <div className="mt-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <div className="flex items-center gap-1.5 text-xs font-semibold"><Stethoscope className="h-3.5 w-3.5" /> ডাক্তারের সংশোধন · {d.name}</div>
            <p className="mt-1">{check.note}</p>
        </div>
    );
}

/** Verified doctor viewing someone else's answer: one tap ✓, or a short correction. */
function DocCheckBar({ post, r }) {
    const { st, key } = useCom();
    const [fix, setFix] = useState(false);
    const fixRef = useRef(null);
    const mineOk = r.docCheck?.by === key && r.docCheck.verdict === 'ok';
    return (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-brand-50/70 px-3 py-2">
            <span className="flex-1 text-xs text-brand-900">ডাক্তার হিসেবে দেখুন:</span>
            <button onClick={() => st.com_docCheck(post.id, r.id, 'ok')} aria-pressed={mineOk} className={cx('flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium', mineOk ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-700 ring-1 ring-emerald-200')}>
                <Check className="h-4 w-4" /> {mineOk ? 'সিল দিয়েছেন' : 'ঠিক আছে'}
            </button>
            <button ref={fixRef} onClick={() => setFix(true)} aria-expanded={fix} className="flex h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-medium text-amber-800 ring-1 ring-amber-200">
                <Pencil className="h-4 w-4" /> সংশোধন
            </button>
            <TextSheet
                open={fix}
                onClose={() => setFix(false)}
                anchor={fixRef}
                title="সংশোধন দিন"
                hint="এক-দুই লাইনে কী ঠিক নয় — সবাই উত্তরের নিচে দেখবে, লেখককেও জানানো হবে।"
                initial={r.docCheck?.by === key && r.docCheck.verdict === 'fix' ? r.docCheck.note : ''}
                cta="সংশোধন দিন"
                onSave={(t) => { st.com_docCheck(post.id, r.id, 'fix', t); setFix(false); }}
            />
        </div>
    );
}

function Answer({ post, r, canAccept, onReply, isQuestion }) {
    const { st, key, me } = useCom();
    const [report, setReport] = useState(false);
    const [edit, setEdit] = useState(false);
    const [old, setOld] = useState(false);
    const editRef = useRef(null);
    const reportRef = useRef(null);
    const p = who(r.author, st);
    const isDoctor = p.kind === 'doctor' && p.verified;
    const isProvider = p.kind === 'provider';
    const mine = r.author === key;
    const sealOk = r.docCheck?.verdict === 'ok';
    const recThread = post.findDoctor || (post.tags || []).includes('Doctor Recommendation') || ['doctor_rec', 'pharmacy_rec', 'hospital_review'].includes(post.type);
    const canSeal = me.kind === 'doctor' && me.verified && !isDoctor && !mine && r.source !== 'facebook' && !recThread;
    // The doctor / pharmacy a review is about answers as "অফিসিয়াল জবাব".
    const official = (post.doctorId && r.author === `doc:${post.doctorId}`) || (post.pharmacyId && r.author === `ph:${post.pharmacyId}`);
    return (
        <div id={`a-${r.id}`} className={cx('scroll-mt-20 rounded-3xl p-4 ring-1', r.accepted ? 'bg-emerald-50/60 ring-emerald-200' : isDoctor ? 'bg-white ring-brand-200' : 'bg-white ring-line')}>
            {(r.accepted || isDoctor || r.updatedAt || sealOk || official) && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                    {r.accepted && <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> প্রশ্নকারীর কাজে লেগেছে</Badge>}
                    {isDoctor && <Badge tone="brand"><BadgeCheck className="h-3 w-3" /> Verified Doctor উত্তর</Badge>}
                    {sealOk && <Badge tone="green"><Stethoscope className="h-3 w-3" /> ডাক্তার যাচাই করেছেন · {who(r.docCheck.by, st).name}</Badge>}
                    {official && <Badge tone="blue"><BadgeCheck className="h-3 w-3" /> অফিসিয়াল জবাব</Badge>}
                    {r.updatedAt && (
                        <button onClick={() => setOld((x) => !x)} className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-sky-200">
                            <History className="h-3 w-3" /> আপডেট করা হয়েছে · {shortDate(r.updatedAt)}
                        </button>
                    )}
                </div>
            )}
            <AuthorLine authorKey={r.author} anon={!!post.anon && r.author === post.author} at={r.at} area={isDoctor ? p.sub : undefined} />
            <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-slate-800">{r.body}</p>
            {old && (r.history || []).length > 0 && (
                <div className="mt-2 space-y-1.5 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                    <div className="font-semibold">আগের লেখা</div>
                    {[...r.history].reverse().map((h, i) => <p key={i}>{h.body} <span className="text-muted">· {shortDate(h.at)}</span></p>)}
                </div>
            )}
            <FlagNotes flags={r.flags} />
            <DocCheckNote check={r.docCheck} />
            {canSeal && <DocCheckBar post={post} r={r} />}
            {isDoctor && <DoctorAnswerNote doctorId={p.doctor.id} />}
            {isProvider && <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">Healthcare Provider (পল্লী চিকিৎসক) — প্রেসক্রিপশন দেন না, দরকারে ডাক্তারের কাছে পাঠান।</p>}
            <div className="mt-2 flex items-center gap-1">
                <button onClick={() => st.com_replyHelpful(post.id, r.id)} className={cx('flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium', r.helpful.includes(key) ? 'bg-rose-50 text-rose-600' : 'text-slate-600 hover:bg-slate-50')}>
                    <HandHeart className="h-[18px] w-[18px]" /> Helpful {r.helpful.length > 0 && bn(r.helpful.length)}
                </button>
                <button onClick={() => onReply(r)} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm text-slate-600 hover:bg-slate-50">
                    <Reply className="h-[18px] w-[18px]" /> উত্তর
                </button>
                {canAccept && r.author !== key && (
                    <button onClick={() => st.com_accept(post.id, r.id)} className={cx('flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium', r.accepted ? 'text-emerald-700' : 'text-slate-600 hover:bg-slate-50')}>
                        <CheckCircle2 className="h-[18px] w-[18px]" /> {r.accepted ? 'কাজ হয়েছে' : 'এতে কাজ হয়েছে'}
                    </button>
                )}
                {mine && (
                    <button ref={editRef} onClick={() => setEdit(true)} aria-expanded={edit} className="ml-auto flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-sky-700 hover:bg-sky-50">
                        <Pencil className="h-4 w-4" /> আপডেট
                    </button>
                )}
                {!mine && (
                    <button ref={reportRef} onClick={() => setReport(true)} aria-expanded={report} className="ml-auto grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-slate-50" aria-label="Report">
                        <Flag className="h-4 w-4" />
                    </button>
                )}
            </div>
            {r.source !== 'facebook' && <FollowUps post={post} r={r} />}
            <ReportSheet open={report} onClose={() => setReport(false)} anchor={reportRef} postId={post.id} replyId={r.id} />
            <TextSheet
                open={edit}
                onClose={() => setEdit(false)}
                anchor={editRef}
                title="উত্তর আপডেট করুন"
                hint={isQuestion ? 'নতুন তথ্য জানলে উত্তর ঠিক করে দিন — সবাই "আপডেট করা হয়েছে" দেখবে, আগের লেখাও দেখা যাবে।' : 'লেখা ঠিক করে দিন — সবাই "আপডেট করা হয়েছে" দেখবে।'}
                initial={r.body}
                cta="আপডেট সেভ করুন"
                onSave={(t) => st.com_updateReply(post.id, r.id, t)}
            />
        </div>
    );
}

/** Follow this post / its author / its topics — one row under the post. */
function FollowBar({ post }) {
    const { st, key } = useCom();
    const f = followsOf(key, st);
    const on = f.posts.includes(post.id);
    const author = who(post.author, st);
    const person = !post.anon && post.author !== key && privacyOf(post.author, st).show !== 'area';
    const topics = (post.tags || []).filter((t) => /^[A-Za-z'][A-Za-z' ]+$/.test(t) && !['Poll', 'Journey', 'Support', 'Experience'].includes(t)).slice(0, 3);
    return (
        <div className="space-y-2.5 rounded-3xl bg-white p-3.5 ring-1 ring-line">
            <button onClick={() => st.com_follow('posts', post.id)} className={cx('flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left', on ? 'bg-slate-50' : 'bg-brand-50')}>
                {on ? <BellOff className="h-5 w-5 shrink-0 text-slate-500" /> : <Bell className="h-5 w-5 shrink-0 text-brand-700" />}
                <span className="flex-1 text-sm">
                    <b>{on ? 'পোস্ট ফলো করছেন' : 'পোস্ট ফলো করুন'}</b>
                    <span className="block text-xs text-muted">{on ? 'নতুন উত্তর এলে "আমি" ট্যাবে জানাবে · বন্ধ করতে চাপুন' : 'নতুন উত্তর বা আপডেট এলে জানাবে'}</span>
                </span>
            </button>
            {person || topics.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                    {person && <FollowButton kind="people" value={post.author} small label={author.name} />}
                    {topics.map((t) => <FollowButton key={t} kind="topics" value={t} small label={`#${t}`} />)}
                </div>
            ) : null}
        </div>
    );
}

function FbComment({ c, replies, onReply }) {
    const { st } = useCom();
    return (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-sky-100">
            <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-sky-100 text-sm font-semibold text-sky-800">{c.name[0]}</span>
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{c.name}</div>
                    <div className="flex items-center gap-1 text-xs text-sky-700"><Facebook className="h-3 w-3" /> Facebook comment · {ago(c.at)}</div>
                </div>
            </div>
            <p className="mt-2 text-[15px] text-slate-800">{c.body}</p>
            {replies.map((r) => (
                <div key={r.id} className="ml-4 mt-2 rounded-2xl bg-slate-50 p-3 text-sm">
                    <span className="font-semibold">{who(r.author, st).name}</span> <span className="text-xs text-sky-700">· Facebook-এ উত্তর গেছে</span>
                    <p className="mt-0.5 text-slate-700">{r.body}</p>
                </div>
            ))}
            <button onClick={() => onReply(c)} className="mt-1 flex h-10 items-center gap-1.5 rounded-xl px-2 text-sm text-slate-600 hover:bg-slate-50">
                <Reply className="h-[18px] w-[18px]" /> Facebook-এ উত্তর দিন
            </button>
        </div>
    );
}

function RecIntel({ post }) {
    const { st } = useCom();
    if (post.type !== 'doctor_rec' && post.type !== 'pharmacy_rec') return null;
    const target = post.type === 'doctor_rec' ? `doc:${post.doctorId}` : `ph:${post.pharmacyId}`;
    const s = recStats(target, st);
    return (
        <Link to={`${C}/find?tab=${post.type === 'doctor_rec' ? 'doctors' : 'pharmacies'}&id=${target.split(':')[1]}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line">
            <div className="text-sm font-semibold">কমিউনিটির Recommendation</div>
            <div className="mt-2 flex items-end gap-4">
                <div><div className="text-2xl font-bold tabular-nums">{bn(s.total)}</div><div className="text-xs text-muted">জন recommend করেছেন</div></div>
                {post.type === 'doctor_rec' && <div><div className="text-2xl font-bold tabular-nums text-brand-700">{bn(s.verified)}</div><div className="text-xs text-muted">✓ যাচাইকৃত ভিজিট</div></div>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">{s.areas.slice(0, 4).map(([a, n]) => <Badge key={a}>{a} · {bn(n)}</Badge>)}</div>
            <p className="mt-2 text-[11px] text-muted">
                শুধু পরিচয়-যাচাইকৃত সদস্যদের সুপারিশ গোনা হয়{s.waiting > 0 ? ` (আরও ${bn(s.waiting)}টি যাচাইয়ের অপেক্ষায়)` : ''}। সংখ্যা মানেই "সেরা" নয় — যোগ্যতা ও রিভিউ আলাদা দেখুন।
            </p>
        </Link>
    );
}

export default function PostDetail() {
    const { id } = useParams();
    const { st, key, me } = useCom();
    const { hash } = useLocation();
    const navigate = useNavigate();
    const post = st.com_posts.find((p) => p.id === id);
    const [text, setText] = useState('');
    const [replyTo, setReplyTo] = useState(null); // { kind: 'community'|'facebook', id, name }
    const [src, setSrc] = useState('all');
    const [jUpdate, setJUpdate] = useState(false);
    const inputRef = useRef(null);
    const jRef = useRef(null);

    useEffect(() => {
        if (hash === '#reply') setTimeout(() => inputRef.current?.focus(), 150);
        // #a-<replyId> (from the doctor's check list) → scroll to that answer.
        if (hash.startsWith('#a-')) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }, [hash]);

    if (!post || post.status === 'removed' || (post.status === 'pending' && post.author !== key)) {
        return <EmptyHint icon={MessageCircle} title="পোস্টটি পাওয়া যাচ্ছে না" text="মুছে ফেলা হয়েছে বা যাচাই চলছে।" action={<Button onClick={() => navigate(C)}>ফিডে যান</Button>} />;
    }

    const aboutMe = (post.doctorId && key === `doc:${post.doctorId}`) || (post.pharmacyId && key === `ph:${post.pharmacyId}`);
    const rank = (r) => (r.accepted ? 0 : who(r.author, st).kind === 'doctor' ? 1 : r.docCheck?.verdict === 'ok' ? 2 : 3);
    const community = post.replies.filter((r) => r.source !== 'facebook').sort((a, b) => rank(a) - rank(b) || b.helpful.length - a.helpful.length || a.at.localeCompare(b.at));
    const fbReplies = post.replies.filter((r) => r.source === 'facebook');
    const fbComments = post.fb?.on || post.fb?.comments?.length ? post.fb.comments || [] : [];
    const isQuestion = ['question', 'med_discussion'].includes(post.type);
    const canAccept = isQuestion && post.author === key;

    const startReply = (target, kind) => {
        setReplyTo({ kind, id: target.id, name: kind === 'facebook' ? target.name : who(target.author, st).name });
        setTimeout(() => inputRef.current?.focus(), 50);
    };
    const send = () => {
        const body = text.trim();
        if (body.length < 2) return st.notify('কিছু লিখুন', 'error');
        if (replyTo?.kind === 'facebook') st.com_reply(post.id, body, { source: 'facebook', replyTo: replyTo.id });
        else st.com_reply(post.id, replyTo ? `@${replyTo.name} ${body}` : body);
        setText('');
        setReplyTo(null);
    };

    return (
        <div className="space-y-4">
            <PostCard post={post} full />
            {post.type === 'med_avail' && <AvailabilityPanel post={post} />}
            {post.type === 'journey' && post.author === key && (
                <Button ref={jRef} variant="soft" size="lg" className="w-full" aria-expanded={jUpdate} onClick={() => setJUpdate(true)}>
                    <Plus className="h-5 w-5" /> পরের আপডেট যোগ করুন
                </Button>
            )}
            <RecIntel post={post} />
            {post.status === 'live' && <FollowBar post={post} />}

            <section className="space-y-3" id="answers">
                <div className="flex items-center justify-between">
                    <h2 className="text-[16px] font-semibold">{isQuestion ? 'উত্তর' : 'আলোচনা'} · {bn(community.length + fbComments.length)}</h2>
                    {post.fb?.on && <span className="text-xs text-muted">❤ {bn(post.fb.reactions || 0)} Facebook reaction · {bn(post.helpful.length)} Helpful</span>}
                </div>
                {fbComments.length > 0 && (
                    <Segmented
                        value={src}
                        onChange={setSrc}
                        options={[
                            { value: 'all', label: `সব ${bn(community.length + fbComments.length)}` },
                            { value: 'community', label: `Community ${bn(community.length)}` },
                            { value: 'facebook', label: `Facebook ${bn(fbComments.length)}` },
                        ]}
                    />
                )}
                {src !== 'facebook' && community.map((r) => <Answer key={r.id} post={post} r={r} canAccept={canAccept} isQuestion={isQuestion} onReply={(x) => startReply(x, 'community')} />)}
                {src !== 'community' && fbComments.map((c) => <FbComment key={c.id} c={c} replies={fbReplies.filter((r) => r.replyTo === c.id)} onReply={(x) => startReply(x, 'facebook')} />)}
                {community.length + fbComments.length === 0 && (
                    <EmptyHint
                        icon={MessageCircle}
                        title={post.type === 'med_avail' ? 'উপরের লাইভ স্টকই উত্তর' : 'এখনো কেউ উত্তর দেননি'}
                        text={post.type === 'med_avail' ? 'ফার্মেসিকে কমেন্ট করতে হয় না। অন্য কিছু জানার থাকলে নিচে লিখুন।' : 'জানা থাকলে প্রথম উত্তরটি দিন — Helpful পেলে পয়েন্ট পাবেন।'}
                    />
                )}
                {canAccept && community.length > 0 && !community.some((r) => r.accepted) && (
                    <p className="rounded-2xl bg-emerald-50 p-3 text-center text-xs text-emerald-800">যে উত্তরে কাজ হয়েছে সেটিতে "এতে কাজ হয়েছে" চাপুন — অন্যরা সহজে খুঁজে পাবে।</p>
                )}
            </section>

            {/* Reply bar — one thumb */}
            <div className="sticky bottom-[72px] z-20 -mx-4 border-t border-line bg-white/95 px-3 py-2 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-2xl lg:border lg:shadow-sm">
                {replyTo && (
                    <div className="mb-1.5 flex items-center gap-2 px-1 text-xs text-muted">
                        {replyTo.kind === 'facebook' ? <Facebook className="h-3.5 w-3.5 text-sky-700" /> : <Reply className="h-3.5 w-3.5" />}
                        <span className="flex-1 truncate">{replyTo.name}-কে উত্তর{replyTo.kind === 'facebook' ? ' — Facebook থ্রেডে যাবে' : ''}</span>
                        <button onClick={() => setReplyTo(null)} className="grid h-8 w-8 place-items-center" aria-label="Cancel"><X className="h-4 w-4" /></button>
                    </div>
                )}
                {aboutMe && !replyTo ? (
                    <div className="mb-1 px-1 text-[11px] text-sky-800">আপনার সম্পর্কে রিভিউ — জবাব "অফিসিয়াল জবাব" হিসেবে দেখাবে। রিভিউ সরাতে বলা বা কিছু দেওয়ার প্রস্তাব নিষেধ।</div>
                ) : me.kind === 'doctor' && !replyTo && <div className="mb-1 px-1 text-[11px] text-brand-700">Verified Doctor হিসেবে উত্তর — সাধারণ তথ্য দিন, প্রেসক্রিপশন নয়</div>}
                <div data-tour="post-reply" className="flex items-end gap-2">
                    <textarea
                        ref={inputRef}
                        rows={1}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder={isQuestion ? 'আপনার উত্তর লিখুন…' : 'আলোচনায় কিছু লিখুন…'}
                        className="max-h-32 min-h-12 flex-1 resize-none rounded-2xl bg-slate-100 px-4 py-3 text-[15px] outline-none focus:bg-white focus:ring-2 focus:ring-brand-200"
                    />
                    <button onClick={send} disabled={!text.trim()} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-700 text-white disabled:opacity-40" aria-label="Send">
                        <Send className="h-5 w-5" />
                    </button>
                </div>
            </div>
            <TextSheet
                open={jUpdate}
                onClose={() => setJUpdate(false)}
                anchor={jRef}
                title="পরের আপডেট"
                hint='যেমন: "৬ মাস পর রিপোর্ট স্বাভাবিক"। ওষুধের ডোজ লিখলেও সবার জন্য ঢেকে দেওয়া হবে।'
                cta="আপডেট যোগ করুন"
                onSave={(t) => st.com_journeyUpdate(post.id, t)}
            />
        </div>
    );
}
