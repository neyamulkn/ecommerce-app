// Admin → Health Community moderation (owner: Agent C2, simplified for non-technical admins by Agent Q).
// ONE work queue (member reports + AI-held posts + fake-medicine reports + local alerts) with big plain buttons,
// a Rules card, members with strikes / bans, and the decision log. Writes com_* only through existing com_ actions.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Flag, Bot, Siren, Users, History, ExternalLink, ShieldAlert, Check, EyeOff, AlertTriangle, Ban, PenLine, Pill, Activity, X, Plus, MapPin, Inbox,
} from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, PageHeader, Modal, FormPopover, Stat, Field, Input, QtyStepper, SubTabs } from '../../ui/kit';
import { cx, fmtNum } from '../../lib/format';
import { STRIKE_LIMIT, aiScreen } from '../../mock/slices/community';
import { FAKE_STATUS, fakeGroups, areaBn, ruleHits } from '../../mock/slices/communityPlus';
import { who, reputation, ago, typeOf, trustRules } from '../community/lib';
import { useTab, DataTable, Toggle } from './common';

const STATUS = {
    open: { label: 'খোলা', tone: 'amber' }, kept: { label: 'ঠিক আছে', tone: 'green' }, removed: { label: 'লুকানো', tone: 'red' },
    warned: { label: 'সতর্ক', tone: 'amber' }, dismissed: { label: 'খারিজ', tone: 'slate' },
};
const LEVEL_BN = { high: 'বেশি ঝুঁকি', medium: 'সতর্ক থাকুন', low: 'জেনে রাখুন' };
const CORRECTION_PRESETS = [
    'অ্যান্টিবায়োটিক ডাক্তারের দেওয়া পুরো কোর্স খেতে হয়, মাঝপথে বন্ধ করবেন না।',
    'ডায়াবেটিসের ইনসুলিন বা ওষুধ নিজে থেকে বন্ধ করবেন না — ডাক্তারের সাথে কথা বলুন।',
    'এই দাবির কোনো বৈজ্ঞানিক প্রমাণ নেই।',
];
const norm = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, '');

/** Big decision button — icon on top, plain word below. */
function BigBtn({ icon: Icon, label, tone, onClick, ...rest }) {
    const tones = {
        green: 'bg-emerald-600 text-white hover:bg-emerald-700',
        slate: 'bg-slate-700 text-white hover:bg-slate-800',
        sky: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100',
        amber: 'bg-amber-500 text-white hover:bg-amber-600',
        red: 'bg-rose-600 text-white hover:bg-rose-700',
        outline: 'bg-white text-ink ring-1 ring-line hover:bg-slate-50',
    };
    return (
        <button type="button" onClick={onClick} {...rest} className={cx('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-sm font-semibold transition active:scale-95', tones[tone])}>
            <Icon className="h-5 w-5" /> {label}
        </button>
    );
}

function TypeTag({ kind }) {
    const k = {
        report: { label: 'সদস্যের রিপোর্ট', tone: 'red', icon: Flag },
        ai: { label: 'AI আটকে রেখেছে', tone: 'violet', icon: Bot },
        fake: { label: 'নকল ওষুধ', tone: 'red', icon: Pill },
        alert: { label: 'এলাকার সতর্কতা', tone: 'amber', icon: Siren },
    }[kind];
    return <Badge tone={k.tone}><k.icon className="h-3 w-3" /> {k.label}</Badge>;
}

/* ---------- queue items ---------- */

function ReportItem({ r, onBan }) {
    const st = useStore();
    const post = st.com_posts.find((p) => p.id === r.postId);
    const reply = r.replyId ? post?.replies.find((x) => x.id === r.replyId) : null;
    const authorKey = reply?.author || r.author || post?.author;
    const author = authorKey ? who(authorKey, st) : null;
    const rep = authorKey ? reputation(authorKey, st) : null;
    const same = st.com_reports.filter((x) => x.status === 'open' && x.postId === r.postId && x.replyId === r.replyId);
    const autoHidden = same.filter((x) => !x.auto).length >= (st.cp_rules?.autoHide || 99);
    const banned = authorKey && st.cp_bans?.[authorKey];
    return (
        <Card className="overflow-hidden">
            <div className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                    <TypeTag kind={r.auto ? 'ai' : 'report'} />
                    {same.map((x) => <Badge key={x.id} tone="slate">{x.reason}</Badge>)}
                    {same.length > 1 && <Badge tone="red">{same.length} জন রিপোর্ট করেছে</Badge>}
                    {autoHidden && <Badge tone="red"><EyeOff className="h-3 w-3" /> নিয়ম অনুযায়ী লুকিয়ে রাখা</Badge>}
                    <span className="ml-auto text-xs text-muted">{ago(r.at)}</span>
                </div>
                {post ? (
                    <>
                        <div className="text-xs text-muted">{typeOf(post.type).bn} · {post.area}</div>
                        <div className="text-[16px] font-semibold leading-snug">{post.title}</div>
                        {!reply && post.body && <p className="line-clamp-4 whitespace-pre-line text-sm text-slate-700">{post.body}</p>}
                        {reply && <div className="rounded-xl bg-rose-50 p-3 text-sm"><b>রিপোর্ট করা উত্তর:</b> {reply.body}</div>}
                    </>
                ) : (
                    <p className="text-sm text-slate-700">{r.heldText ? <><b>আটকানো উত্তর:</b> {r.heldText}</> : 'পোস্টটি আর নেই'}</p>
                )}
                {r.note && <p className="text-xs text-muted">রিপোর্টকারীর কথা: {r.note}</p>}
                {author && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <span className="font-medium">{author.name}</span>
                        {post?.anon && !reply && <span className="text-xs text-muted">(পোস্টে নাম গোপন)</span>}
                        <Badge>{author.badge}</Badge>
                        <span className="text-xs text-muted">ভরসা {rep.trust} · Strike {rep.strikes}/{STRIKE_LIMIT}</span>
                        {banned && <Badge tone="red">নিষিদ্ধ</Badge>}
                    </div>
                )}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-line bg-slate-50/60 p-3 sm:grid-cols-5">
                <BigBtn icon={Check} label="ঠিক আছে" tone="green" onClick={() => st.com_moderate(r.id, 'keep')} />
                <BigBtn icon={EyeOff} label="লুকান" tone="slate" onClick={() => st.com_moderate(r.id, 'remove', { note: r.reason })} />
                <CorrectionPopover report={r} />
                <BigBtn icon={AlertTriangle} label="সতর্ক করুন" tone="amber" onClick={() => st.com_moderate(r.id, 'warn', { note: r.reason })} />
                <div className="col-span-2 sm:col-span-1"><BigBtn icon={Ban} label="নিষিদ্ধ" tone="red" onClick={() => onBan({ r, authorKey, name: author?.name })} /></div>
            </div>
        </Card>
    );
}

function AlertItem({ a }) {
    const st = useStore();
    const by = who(a.by, st);
    return (
        <Card className="overflow-hidden">
            <div className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                    <TypeTag kind="alert" />
                    <Badge tone="slate">{LEVEL_BN[a.level] || a.level}</Badge>
                    <Badge tone="slate"><MapPin className="h-3 w-3" /> {a.area}</Badge>
                    <span className="ml-auto text-xs text-muted">{ago(a.at)}</span>
                </div>
                <div className="text-[16px] font-semibold">{a.title}</div>
                <p className="text-sm text-slate-700">{a.body}</p>
                <p className="text-xs text-muted">পাঠিয়েছেন: {by.name} ({by.badge}) · সূত্র: {a.source}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-line bg-slate-50/60 p-3">
                <BigBtn icon={Check} label="অনুমোদন ও প্রকাশ" tone="green" onClick={() => st.com_reviewAlert(a.id, 'approved')} />
                <BigBtn icon={X} label="বাতিল" tone="outline" onClick={() => st.com_reviewAlert(a.id, 'rejected')} />
            </div>
        </Card>
    );
}

function FakeItem({ g, onConfirm, onStatus }) {
    const phNames = [...new Set(g.reports.map((r) => r.phName).filter(Boolean))];
    const problems = [...new Set(g.reports.flatMap((r) => String(r.problem || '').split(/,\s*/)).filter(Boolean))];
    return (
        <Card className={cx('overflow-hidden', g.reports.length >= 3 && 'ring-2 ring-rose-200')}>
            <div className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                    <TypeTag kind="fake" />
                    <Badge tone={g.reports.length >= 3 ? 'red' : 'slate'}><Users className="h-3 w-3" /> {g.reports.length} জন জানিয়েছেন</Badge>
                    {g.areas.map((a) => <Badge key={a} tone="slate"><MapPin className="h-3 w-3" /> {areaBn(a)}</Badge>)}
                    <span className="ml-auto text-xs text-muted">{ago(g.latest)}</span>
                </div>
                <div className="text-[16px] font-semibold">{g.medicine} · ব্যাচ {g.batch}</div>
                {problems.length > 0 && <p className="text-sm text-slate-700">{problems.join(' · ')}</p>}
                <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <b>ফার্মেসি (শুধু আপনি দেখছেন):</b> {phNames.length ? phNames.join(', ') : 'নাম দেওয়া হয়নি'}
                </div>
                <p className="text-xs text-muted">নিশ্চিত করার আগে সম্ভব হলে কোম্পানি বা DGDA-র সাথে ব্যাচ মিলিয়ে নিন।</p>
            </div>
            <div className="grid grid-cols-1 gap-2 border-t border-line bg-slate-50/60 p-3 sm:grid-cols-3">
                <div className="sm:col-span-2"><BigBtn icon={Siren} label="নিশ্চিত → এলাকার সতর্কতা পাঠান" tone="red" onClick={() => onConfirm(g)} /></div>
                <BigBtn icon={X} label="ভুল রিপোর্ট" tone="outline" onClick={() => onStatus(g, 'wrong')} />
            </div>
        </Card>
    );
}

/* ---------- sheets ---------- */

/** Moderation decision with a short text → FormPopover anchored to the "সংশোধন যোগ" button. */
function CorrectionPopover({ report }) {
    const st = useStore();
    const [text, setText] = useState('');
    const save = () => {
        if (text.trim().length < 10) {
            st.notify('সংশোধনী লিখুন (অন্তত এক লাইন)', 'error');
            return false;
        }
        st.com_moderate(report.id, 'keep', { correction: text.trim(), note: 'চিকিৎসা-তথ্য সংশোধনী যোগ' });
    };
    return (
        <FormPopover
            title="সংশোধনী যোগ করুন"
            width={320}
            placement="top"
            sheetMaxH="80vh"
            onOpenChange={(o) => o && setText('')}
            saveText="পোস্টের নিচে দেখান"
            onSave={save}
            trigger={({ ref, props }) => <BigBtn ref={ref} {...props} icon={PenLine} label="সংশোধন যোগ" tone="sky" />}
        >
            <div className="space-y-2">
                <p className="text-sm text-muted">পোস্ট থাকবে, তার নিচে সবাই আপনার সংশোধনী দেখবে। সহজ ভাষায় লিখুন।</p>
                <div className="grid gap-1.5">
                    {CORRECTION_PRESETS.map((p) => (
                        <button key={p} type="button" onClick={() => setText(p)} className={cx('min-h-11 rounded-xl px-3 py-2 text-left text-sm ring-1', text === p ? 'bg-sky-50 ring-sky-300' : 'bg-white ring-line')}>{p}</button>
                    ))}
                </div>
                <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="অথবা নিজে লিখুন…" className="min-h-20 w-full rounded-xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" />
            </div>
        </FormPopover>
    );
}

/** Ban = big, hard-to-undo decision with a reason → Modal (no outside-click close). */
function BanSheet({ target, onClose }) {
    const st = useStore();
    const [reason, setReason] = useState('বারবার ওষুধ বিক্রির বিজ্ঞাপন');
    if (!target) return null;
    const ban = () => {
        st.com_moderate(target.r.id, 'remove', { note: `নিষিদ্ধ: ${reason}` });
        st.cp_ban(target.authorKey, reason);
        onClose();
    };
    return (
        <Modal
            open
            onClose={onClose}
            title="সদস্য নিষিদ্ধ করবেন?"
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={onClose}>না</Button>
                    <Button className="flex-[2]" variant="danger" disabled={!reason.trim()} onClick={ban}><Ban className="h-5 w-5" /> হ্যাঁ, নিষিদ্ধ করুন</Button>
                </div>
            }
        >
            <div className="space-y-3">
                <p className="text-[15px]"><b>{target.name || 'এই সদস্য'}</b> আর পোস্ট বা উত্তর দিতে পারবেন না, আর এই পোস্টটি লুকিয়ে যাবে। পরে "সদস্য" ট্যাব থেকে তুলে নিতে পারবেন।</p>
                <Field label="কারণ (সদস্য দেখবেন)"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

/* ---------- rules ---------- */

const Row = ({ title, hint, children }) => (
    <div className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0">
        <div className="min-w-0 flex-1"><div className="text-[15px] font-medium">{title}</div>{hint && <div className="text-xs text-muted">{hint}</div>}</div>
        {children}
    </div>
);
function RulesCard() {
    const st = useStore();
    const rules = st.cp_rules;
    const tr = trustRules(st);
    const [word, setWord] = useState('');
    const [test, setTest] = useState('');
    const hits = test.trim() ? [...ruleHits(test, rules), ...aiScreen(test).map((f) => `AI: ${f.label}`)] : [];
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
                <h3 className="mb-1 text-[16px] font-semibold">নিয়ম</h3>
                <p className="text-sm text-muted">এই নিয়মগুলো সব পোস্ট ও উত্তরে নিজে থেকেই খাটে।</p>
                <Row title="কতগুলো রিপোর্ট হলে নিজে থেকেই লুকাবে" hint="আপনি পরে দেখে ঠিক করবেন">
                    <div className="w-36"><QtyStepper min={2} value={rules.autoHide} onChange={(v) => st.cp_setRules({ autoHide: Math.max(2, v) })} /></div>
                </Row>
                <Row title={`নতুন সদস্যের প্রথম ${rules.newMemberPosts}টি পোস্ট অনুমোদন লাগবে`} hint="Spam ও ভুয়া অ্যাকাউন্ট আটকাতে">
                    <Toggle on={rules.newMemberApproval} onChange={(v) => st.cp_setRules({ newMemberApproval: v })} label="New member approval" />
                </Row>
                <Row title={`Trust ${tr.dailyBelow}-এর নিচে দিনে কতটা পোস্ট`} hint="নতুন অ্যাকাউন্ট থেকে একসাথে অনেক Spam আটকায়; উত্তর দেওয়া সবসময় চালু">
                    <div className="w-36"><QtyStepper min={1} value={tr.dailyPosts} onChange={(v) => st.cp_setRules({ trust: { ...tr, dailyPosts: Math.max(1, v) } })} /></div>
                </Row>
                <Row title="লিংক দিতে কত Trust লাগবে" hint="এর নিচে লিংক থাকলে পোস্ট/উত্তর যাচাইয়ে যায়">
                    <div className="w-36"><QtyStepper min={0} value={tr.linksFrom} onChange={(v) => st.cp_setRules({ trust: { ...tr, linksFrom: Math.min(100, Math.max(0, v)) } })} /></div>
                </Row>
                <Row title="নিজেকে ডাক্তার বললে Verified ব্যাজ লাগবে" hint="ব্যাজ ছাড়া 'আমি ডাক্তার' লেখা পোস্ট আটকে থাকবে">
                    <Toggle on={rules.doctorClaimBadge} onChange={(v) => st.cp_setRules({ doctorClaimBadge: v })} label="Doctor claim" />
                </Row>
                <div className="pt-3">
                    <div className="text-[15px] font-medium">নিষিদ্ধ শব্দ</div>
                    <div className="text-xs text-muted">এগুলো থাকলে পোস্ট আটকে যাবে। ফোন নম্বর দিয়ে বিজ্ঞাপনও আটকায়।</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {rules.blockedWords.map((w) => (
                            <span key={w} className="inline-flex h-10 items-center gap-1 rounded-full bg-rose-50 pl-3 text-sm text-rose-800 ring-1 ring-rose-200">
                                {w}
                                <button onClick={() => st.cp_removeBlockedWord(w)} className="grid h-10 w-10 place-items-center" aria-label="সরান"><X className="h-4 w-4" /></button>
                            </span>
                        ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                        <Input value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { st.cp_addBlockedWord(word); setWord(''); } }} placeholder="নতুন শব্দ, যেমন: বিকাশে টাকা দিন" />
                        <Button className="shrink-0" onClick={() => { st.cp_addBlockedWord(word); setWord(''); }}><Plus className="h-4 w-4" /> যোগ</Button>
                    </div>
                </div>
            </Card>
            <div className="space-y-4">
                <Card className="p-4">
                    <h3 className="mb-1 text-[16px] font-semibold">একটা লেখা পরীক্ষা করুন</h3>
                    <p className="text-sm text-muted">লিখে দেখুন নিয়ম ও AI কী ধরবে।</p>
                    <textarea value={test} onChange={(e) => setTest(e.target.value)} placeholder="যেমন: ক্যাশ অন ডেলিভারি, কল করুন 01711223344" className="mt-2 min-h-24 w-full rounded-xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" />
                    {test.trim() && (
                        hits.length ? (
                            <ul className="mt-2 space-y-1">{hits.map((h) => <li key={h} className="flex items-center gap-1.5 text-sm text-rose-700"><ShieldAlert className="h-4 w-4" /> {h}</li>)}</ul>
                        ) : <p className="mt-2 flex items-center gap-1.5 text-sm text-emerald-700"><Check className="h-4 w-4" /> কোনো নিয়মে আটকাবে না</p>
                    )}
                </Card>
                <Card className="p-4 text-sm">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold"><Bot className="h-4 w-4 text-violet-600" /> AI কী করে</div>
                    <p className="text-muted">ধাপ: Spam → ভুল চিকিৎসা দাবি → ডোজ পরামর্শ → জরুরি লক্ষণ। Spam ও ভুল দাবি প্রকাশের আগে আটকে রাখে; ডোজ ও জরুরি লক্ষণে শুধু সতর্কবার্তা দেখায়। AI নিজে কিছু মুছে না — সিদ্ধান্ত আপনার।</p>
                </Card>
            </div>
        </div>
    );
}

/* ---------- page ---------- */

export default function CommunityModeration() {
    const st = useStore();
    const [tab, setTab] = useTab('queue');
    const [filter, setFilter] = useState('all');
    const [ban, setBan] = useState(null);
    const { com_alerts, com_reviewAlert } = st;
    const reports = st.com_reports || [];
    const open = reports.filter((r) => r.status === 'open');
    // One card per post/reply (all its open reports are decided together).
    const firstOf = new Map();
    for (const r of open) { const k = `${r.postId}|${r.replyId || ''}`; if (!firstOf.has(k)) firstOf.set(k, r); }
    const cards = [...firstOf.values()];
    const userReports = cards.filter((r) => !r.auto);
    const aiHeld = cards.filter((r) => r.auto);
    const alerts = (com_alerts || []).filter((a) => a.status === 'pending' && !a.cpAuto);
    const groups = fakeGroups(st);
    const fakeOpen = groups.filter((g) => g.status === 'checking').sort((a, b) => b.reports.length - a.reports.length);
    const resolved = reports.filter((r) => r.status !== 'open');
    const members = Object.entries(st.com_rep || {}).filter(([, v]) => (v.strikes || 0) > 0).map(([k]) => ({ id: k, p: who(k, st), r: reputation(k, st) }));
    const bans = Object.entries(st.cp_bans || {}).map(([k, v]) => ({ id: k, p: who(k, st), ...v }));
    const postOf = (r) => st.com_posts.find((p) => p.id === r.postId);
    const total = userReports.length + aiHeld.length + alerts.length + fakeOpen.length;

    // Confirmed fake medicine → the area alert goes out at once (no second approval step).
    useEffect(() => {
        const confirmed = groups.filter((g) => g.status === 'confirmed');
        for (const a of com_alerts || []) {
            if (a.status === 'pending' && a.fakeKey && confirmed.some((g) => norm(a.fakeKey).includes(norm(g.batch)))) com_reviewAlert(a.id, 'approved');
        }
    }, [com_alerts, groups, com_reviewAlert]);

    /** One decision for a whole medicine+batch group: com_posts reports via P's com_fakeStatus, fallback cp_ reports via ours. */
    const setFakeStatus = (g, status) => {
        const post = g.reports.find((r) => r.source === 'post');
        if (post && st.com_fakeStatus) st.com_fakeStatus(post.id, status, { alert: status === 'confirmed' });
        st.cp_reviewFakeGroup(g.key, status, { silent: !!post });
        return !!post;
    };

    const confirmFake = (g) => {
        const viaPost = setFakeStatus(g, 'confirmed');
        const already = (com_alerts || []).some((a) => a.fakeKey && norm(a.fakeKey).includes(norm(g.batch)) && a.status !== 'rejected');
        if (!viaPost && !already) {
            // Only fallback cp_ reports: send the area alert ourselves and publish it straight away.
            const phName = g.reports.find((r) => r.phName)?.phName;
            const id = st.com_submitAlert({
                area: g.areas.join(', '), level: 'high', fakeKey: g.key, cpAuto: true,
                title: `নকল ওষুধ সতর্কতা: ${g.medicine} (ব্যাচ ${g.batch})`,
                body: `এই ব্যাচের ${g.medicine} নকল/ভেজাল বলে নিশ্চিত হয়েছে। খাবেন না, কেনা থাকলে রসিদসহ ফেরত দিন।${phName ? ` বিক্রি হয়েছে: ${phName}।` : ''}`,
                source: `${g.reports.length} জন সদস্যের রিপোর্ট — মডারেটর যাচাইকৃত`,
            }, true);
            if (id) com_reviewAlert(id, 'approved');
        }
    };

    const queue = [
        ...fakeOpen.map((g) => ({ kind: 'fake', id: `f-${g.key}`, at: g.latest, weight: g.reports.length >= 3 ? 3 : 1, g })),
        ...userReports.map((r) => ({ kind: 'report', id: r.id, at: r.at, weight: 2, r })),
        ...aiHeld.map((r) => ({ kind: 'ai', id: r.id, at: r.at, weight: 2, r })),
        ...alerts.map((a) => ({ kind: 'alert', id: a.id, at: a.at, weight: a.level === 'high' ? 2 : 1, a })),
    ]
        .filter((x) => filter === 'all' || x.kind === filter)
        .sort((a, b) => b.weight - a.weight || b.at.localeCompare(a.at));

    const chips = [
        { value: 'all', label: 'সব', count: total },
        { value: 'report', label: 'সদস্যের রিপোর্ট', count: userReports.length },
        { value: 'ai', label: 'AI আটকানো', count: aiHeld.length },
        { value: 'fake', label: 'নকল ওষুধ', count: fakeOpen.length },
        { value: 'alert', label: 'সতর্কতা', count: alerts.length },
    ];

    return (
        <div>
            <PageHeader
                title="কমিউনিটি মডারেশন"
                en="Moderation"
                subtitle="যা দেখা দরকার সব এক লিস্টে — প্রতিটিতে একটা বাটন চাপুন"
                actions={
                    <>
                        <Link to="/admin/community/pulse" className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-medium"><Activity className="h-4 w-4" /> কমিউনিটির হালচাল</Link>
                        <Link to="/community" className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-medium"><ExternalLink className="h-4 w-4" /> কমিউনিটি খুলুন</Link>
                    </>
                }
            />
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="দেখা বাকি" value={fmtNum(total)} icon={Inbox} tone={total ? 'red' : 'green'} />
                <Stat label="সদস্যের রিপোর্ট" value={fmtNum(userReports.length)} icon={Flag} tone={userReports.length ? 'amber' : 'default'} />
                <Stat label="নকল ওষুধ রিপোর্ট" value={fmtNum(fakeOpen.length)} icon={Pill} tone={fakeOpen.length ? 'red' : 'default'} />
                <Stat label="সতর্কতা অনুমোদন বাকি" value={fmtNum(alerts.length)} icon={Siren} tone={alerts.length ? 'amber' : 'default'} />
            </div>
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'queue', label: 'কাজের লিস্ট', count: fmtNum(total) },
                    { value: 'rules', label: 'নিয়ম' },
                    { value: 'members', label: 'সদস্য / স্ট্রাইক', count: fmtNum(members.length + bans.length) },
                    { value: 'log', label: 'সিদ্ধান্তের লগ' },
                ]}
            />

            {tab === 'queue' && (
                <div className="space-y-3">
                    <SubTabs aria-label="ধরন" value={filter} onChange={setFilter} max={5} items={chips.map((c) => ({ ...c, count: fmtNum(c.count) }))} className="mb-0" />
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-muted">
                        <b>ঠিক আছে</b> = পোস্ট থাকবে · <b>লুকান</b> = সবার থেকে সরবে + Strike · <b>সংশোধন যোগ</b> = পোস্টের নিচে সঠিক তথ্য · <b>সতর্ক করুন</b> = শুধু Strike · <b>নিষিদ্ধ</b> = আর পোস্ট করতে পারবে না। {STRIKE_LIMIT}টি Strike হলে পোস্ট দেওয়া নিজে থেকেই বন্ধ।
                    </p>
                    {queue.length === 0 && <Card><EmptyState icon={Check} title="সব দেখা শেষ" text="নতুন রিপোর্ট বা আটকানো পোস্ট এলে এখানে দেখাবে।" /></Card>}
                    {queue.map((x) =>
                        x.kind === 'fake' ? <FakeItem key={x.id} g={x.g} onConfirm={confirmFake} onStatus={setFakeStatus} />
                            : x.kind === 'alert' ? <AlertItem key={x.id} a={x.a} />
                                : <ReportItem key={x.id} r={x.r} onBan={setBan} />,
                    )}
                    {groups.some((g) => g.status !== 'checking') && (
                        <Card className="p-4">
                            <div className="mb-2 text-sm font-semibold">নকল ওষুধ — আগের সিদ্ধান্ত</div>
                            <div className="space-y-1.5">
                                {groups.filter((g) => g.status !== 'checking').map((g) => (
                                    <div key={g.key} className="flex flex-wrap items-center gap-2 text-sm">
                                        <span className="font-medium">{g.medicine} · {g.batch}</span>
                                        <Badge tone={FAKE_STATUS[g.status].tone}>{FAKE_STATUS[g.status].label}</Badge>
                                        <Button variant="link" className="ml-auto" onClick={() => setFakeStatus(g, 'checking')}>আবার যাচাই</Button>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>
            )}

            {tab === 'rules' && <RulesCard />}

            {tab === 'members' && (
                <div className="space-y-4">
                    <DataTable
                        rows={members}
                        empty="কোনো সদস্য Strike পাননি"
                        columns={[
                            { key: 'name', label: 'সদস্য', render: (m) => <span className="font-medium">{m.p.name}</span> },
                            { key: 'badge', label: 'ধরন', render: (m) => m.p.badge },
                            { key: 'trust', label: 'ভরসা', render: (m) => m.r.trust },
                            { key: 'strikes', label: 'Strike', render: (m) => <Badge tone={m.r.strikes >= STRIKE_LIMIT ? 'red' : 'amber'}>{m.r.strikes}/{STRIKE_LIMIT}{m.r.strikes >= STRIKE_LIMIT ? ' · বন্ধ' : ''}</Badge> },
                            { key: 'w', label: 'কারণ', render: (m) => <span className="text-xs">{m.r.warnings.at(-1)}</span>, hideMobile: true },
                            { key: 'act', label: 'কাজ', className: 'text-right', render: (m) => <Button variant="outline" onClick={() => st.com_clearStrikes(m.id)}>স্ট্রাইক মুছুন</Button> },
                        ]}
                    />
                    <h3 className="text-[15px] font-semibold">নিষিদ্ধ সদস্য</h3>
                    <DataTable
                        rows={bans}
                        empty="কেউ নিষিদ্ধ নন"
                        columns={[
                            { key: 'name', label: 'সদস্য', render: (b) => <span className="font-medium">{b.p.name}</span> },
                            { key: 'reason', label: 'কারণ', render: (b) => <span className="text-xs">{b.reason}</span> },
                            { key: 'at', label: 'কখন', render: (b) => ago(b.at), hideMobile: true },
                            { key: 'act', label: 'কাজ', className: 'text-right', render: (b) => <Button variant="outline" onClick={() => st.cp_unban(b.id)}>নিষেধ তুলুন</Button> },
                        ]}
                    />
                </div>
            )}

            {tab === 'log' && (
                <DataTable
                    rows={resolved}
                    empty="এখনো কোনো সিদ্ধান্ত নেই"
                    columns={[
                        { key: 'post', label: 'পোস্ট', render: (r) => postOf(r)?.title || r.postId },
                        { key: 'reason', label: 'কারণ', render: (r) => r.reason },
                        { key: 'status', label: 'সিদ্ধান্ত', render: (r) => <Badge tone={STATUS[r.status]?.tone}>{STATUS[r.status]?.label}</Badge> },
                        { key: 'note', label: 'নোট', render: (r) => <span className="text-xs">{r.note || '—'}</span>, hideMobile: true },
                        { key: 'at', label: 'কখন', render: (r) => (r.resolvedAt ? ago(r.resolvedAt) : '—') },
                    ]}
                />
            )}

            <BanSheet key={`b-${ban?.r.id || 'none'}`} target={ban} onClose={() => setBan(null)} />
            <p className="mt-6 flex items-center gap-1.5 text-xs text-muted"><History className="h-3.5 w-3.5" /> প্রতিটি সিদ্ধান্ত লগে থাকে; লেখক Appeal করতে পারেন।</p>
        </div>
    );
}
