// Care Circle — a private space for one patient's family and caregivers (max 10). Owner: Agent Q.
// The only place with private messages (no open DMs in the community). Rx / appointments are READ from the patient
// module and only when the patient (or guardian) switches consent on — never copied.

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    HeartHandshake, Plus, Lock, Send, CheckCircle2, Circle as CircleIcon, Pill, Stethoscope, ListTodo, MessageCircle, HelpCircle, Users,
    FileText, CalendarClock, UserPlus, Trash2, ShieldCheck, ChevronRight, Phone, Copy,
} from 'lucide-react';
import { ActionMenu, Badge, Button, Field, FormDrawer, FormPopover, Input, Segmented, confirmAsk } from '../../ui/kit';
import { cx } from '../../lib/format';
import { MAX_CIRCLE } from '../../mock/slices/communityPlus';
import { C, ago, bn, dateBn } from './lib';
import { useCom, Switch, EmptyHint, Chips } from './ui';

const ROLES = {
    patient: { label: 'রোগী', tone: 'red' },
    carer: { label: 'দেখাশোনাকারী', tone: 'brand' },
    family: { label: 'পরিবার', tone: 'blue' },
};
const TODO_KIND = {
    medicine: { label: 'ওষুধ কেনা', icon: Pill, tone: 'bg-teal-50 text-teal-700' },
    doctor: { label: 'ডাক্তার দেখানো', icon: Stethoscope, tone: 'bg-violet-50 text-violet-700' },
    other: { label: 'অন্য কাজ', icon: ListTodo, tone: 'bg-slate-100 text-slate-600' },
};
const EMOJIS = ['💚', '👴', '👵', '🧸', '🤰', '🩸', '❤️', '🌿'];

const isMember = (c, key) => c.members.some((m) => m.key === key && m.status === 'joined');

function Intro() {
    return (
        <div className="flex items-start gap-3 rounded-3xl bg-rose-50 p-4 text-sm text-rose-950 ring-1 ring-rose-100">
            <HeartHandshake className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
            <p>পরিবারের একজনের অসুখে সবাই মিলে খেয়াল রাখার জায়গা — শুধু আপনি যাঁদের যোগ করবেন তাঁরাই দেখবেন।</p>
        </div>
    );
}

/* ---------- create ---------- */

function CreateSheet({ open, onClose }) {
    const { st, key, me } = useCom();
    const navigate = useNavigate();
    const myPid = key.startsWith('pt:') ? key.slice(3) : null;
    const mine = myPid ? st.patients.find((p) => p.id === myPid) : null;
    const options = mine ? [mine, ...(mine.family || []).map((id) => st.patients.find((p) => p.id === id)).filter(Boolean)] : [];
    const [f, setF] = useState({ name: '', emoji: '💚', who: options[1]?.id || options[0]?.id || 'other', other: '' });
    const set = (p) => setF((x) => ({ ...x, ...p }));
    const submit = () => {
        const p = st.patients.find((x) => x.id === f.who);
        const patientName = p ? p.name : f.other.trim();
        if (!patientName) {
            st.notify('কার জন্য সার্কেল — নাম লিখুন', 'error');
            return false; // FormDrawer stays open
        }
        const id = st.cp_createCircle({ name: f.name.trim() || `${patientName}-এর যত্ন`, emoji: f.emoji, patientKey: p ? `pt:${p.id}` : null, patientName });
        onClose();
        navigate(`${C}/circles/${id}`);
        return false; // already closed + navigated
    };
    return (
        <FormDrawer open={open} onClose={onClose} title="নতুন Care Circle" saveText="সার্কেল খুলুন" dirty={!!(f.name.trim() || f.other.trim())} onSave={submit}>
            <div className="space-y-4">
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">কার যত্নের জন্য?</div>
                    <div className="grid gap-2">
                        {options.map((p) => (
                            <button key={p.id} type="button" onClick={() => set({ who: p.id })} className={cx('flex min-h-12 items-center justify-between rounded-xl px-4 text-left ring-1', f.who === p.id ? 'bg-brand-50 font-medium ring-brand-400' : 'bg-white ring-line')}>
                                <span>{p.name} <span className="text-xs text-muted">{p.id === myPid ? '(আমি নিজে)' : p.relation ? `(${p.relation})` : ''}</span></span>
                                {f.who === p.id && <CheckCircle2 className="h-5 w-5 text-brand-700" />}
                            </button>
                        ))}
                        <button type="button" onClick={() => set({ who: 'other' })} className={cx('flex min-h-12 items-center justify-between rounded-xl px-4 text-left ring-1', f.who === 'other' ? 'bg-brand-50 font-medium ring-brand-400' : 'bg-white ring-line')}>
                            অন্য কেউ {f.who === 'other' && <CheckCircle2 className="h-5 w-5 text-brand-700" />}
                        </button>
                    </div>
                    {f.who === 'other' && <Input className="mt-2" value={f.other} onChange={(e) => set({ other: e.target.value })} placeholder="রোগীর নাম, যেমন: নানু" />}
                    {!mine && <p className="mt-1.5 text-xs text-muted">{me.name} হিসেবে খুলছেন। রোগীর রেকর্ড যুক্ত করতে রোগী অ্যাকাউন্ট থেকে খুলুন।</p>}
                </div>
                <Field label="সার্কেলের নাম (ঐচ্ছিক)"><Input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="যেমন: আম্মার যত্ন" /></Field>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">একটা চিহ্ন বাছুন</div>
                    <div className="grid grid-cols-8 gap-1.5">
                        {EMOJIS.map((e) => (
                            <button key={e} type="button" onClick={() => set({ emoji: e })} className={cx('h-11 rounded-xl text-xl ring-1', f.emoji === e ? 'bg-brand-50 ring-brand-400' : 'bg-white ring-line')}>{e}</button>
                        ))}
                    </div>
                </div>
            </div>
        </FormDrawer>
    );
}

/* ---------- list ---------- */

export function Circles() {
    const { st, key } = useCom();
    const [create, setCreate] = useState(false);
    const mine = (st.cp_circles || []).filter((c) => isMember(c, key));
    return (
        <div className="space-y-4">
            <Intro />
            <Button className="w-full" size="lg" onClick={() => setCreate(true)}><Plus className="h-5 w-5" /> নতুন Care Circle খুলুন</Button>
            {mine.length === 0 && <EmptyHint icon={HeartHandshake} title="এখনো কোনো সার্কেল নেই" text="বাবা-মা, সন্তান বা নিজের জন্য একটি সার্কেল খুলে ভাই-বোনদের ফোন নম্বর দিয়ে যোগ করুন।" />}
            {mine.map((c) => {
                const open = c.todos.filter((t) => !t.done).length;
                const last = c.chat.at(-1);
                return (
                    <Link key={c.id} to={`${C}/circles/${c.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line active:bg-slate-50">
                        <div className="flex items-center gap-3">
                            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-rose-50 text-2xl">{c.emoji}</span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[16px] font-semibold">{c.name}</span>
                                <span className="block truncate text-xs text-muted">রোগী: {c.patientName} · {bn(c.members.length)} জন সদস্য</span>
                            </span>
                            <ChevronRight className="h-5 w-5 text-slate-300" />
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                            <Badge tone="slate"><Lock className="h-3 w-3" /> প্রাইভেট</Badge>
                            {open > 0 && <Badge tone="amber">{bn(open)}টি কাজ বাকি</Badge>}
                            {c.consent?.rx && <Badge tone="green">Rx দেখার অনুমতি আছে</Badge>}
                        </div>
                        {last && <p className="mt-2 truncate text-sm text-slate-600"><b>{last.name}:</b> {last.text}</p>}
                    </Link>
                );
            })}
            <p className="px-2 text-[11px] leading-relaxed text-muted">কমিউনিটিতে কাউকে সরাসরি মেসেজ করা যায় না — শুধু নিজের Care Circle-এর ভেতরে। ডাক্তারের সাথে কথা বলতে পেইড কনসাল্ট বুক করুন।</p>
            <CreateSheet key={String(create)} open={create} onClose={() => setCreate(false)} />
        </div>
    );
}

/* ---------- one circle ---------- */

function ChatTab({ c }) {
    const { st, key } = useCom();
    const [text, setText] = useState('');
    const send = () => {
        const t = text.trim();
        if (!t) return;
        st.cp_sendChat(c.id, t);
        setText('');
    };
    return (
        <div className="space-y-3">
            <p className="flex items-center gap-1.5 px-1 text-xs text-muted"><Lock className="h-3.5 w-3.5" /> শুধু এই সার্কেলের সদস্যরা দেখবেন</p>
            <div className="space-y-2">
                {c.chat.length === 0 && <p className="py-8 text-center text-sm text-muted">প্রথম মেসেজটি লিখুন — যেমন আজকের প্রেশার/সুগার</p>}
                {c.chat.map((m) => {
                    const mine = m.by === key;
                    return (
                        <div key={m.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                            <div className={cx('max-w-[82%] rounded-2xl px-3.5 py-2', mine ? 'rounded-br-md bg-brand-700 text-white' : 'rounded-bl-md bg-white ring-1 ring-line')}>
                                {!mine && <div className="text-xs font-semibold text-brand-800">{m.name}</div>}
                                <div className="whitespace-pre-line text-[15px] leading-snug">{m.text}</div>
                                <div className={cx('mt-0.5 text-right text-[10px]', mine ? 'text-white/70' : 'text-muted')}>{ago(m.at)}</div>
                            </div>
                        </div>
                    );
                })}
            </div>
            <div data-sticky-bar="" className="sticky bottom-[72px] z-10 flex gap-2 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-line lg:bottom-4">
                <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && send()}
                    placeholder="মেসেজ লিখুন…"
                    className="h-11 min-w-0 flex-1 rounded-xl bg-slate-50 px-3 text-[15px] outline-none"
                />
                <Button size="icon" onClick={send} aria-label="পাঠান"><Send className="h-5 w-5" /></Button>
            </div>
        </div>
    );
}

function TodoTab({ c }) {
    const { st } = useCom();
    const [f, setF] = useState({ text: '', kind: 'medicine', due: '' });
    const todo = c.todos.filter((t) => !t.done);
    const done = c.todos.filter((t) => t.done);
    const add = () => {
        if (f.text.trim().length < 3) {
            st.notify('কী করতে হবে লিখুন', 'error');
            return false; // popover stays open
        }
        st.cp_addTodo(c.id, { ...f, text: f.text.trim(), due: f.due.trim() });
        setF({ text: '', kind: f.kind, due: '' });
    };
    const row = (t) => {
        const K = TODO_KIND[t.kind] || TODO_KIND.other;
        return (
            <div key={t.id} className="flex items-center gap-2 rounded-2xl bg-white p-2 ring-1 ring-line">
                <button onClick={() => st.cp_toggleTodo(c.id, t.id)} className="grid h-11 w-11 shrink-0 place-items-center" aria-label="শেষ">
                    {t.done ? <CheckCircle2 className="h-7 w-7 text-emerald-600" /> : <CircleIcon className="h-7 w-7 text-slate-300" />}
                </button>
                <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', K.tone)}><K.icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                    <span className={cx('block text-[15px] font-medium leading-snug', t.done && 'text-muted line-through')}>{t.text}</span>
                    <span className="block text-xs text-muted">{[K.label, t.due].filter(Boolean).join(' · ')}</span>
                </span>
                <button onClick={() => st.cp_removeTodo(c.id, t.id)} className="grid h-11 w-11 place-items-center text-slate-400" aria-label="মুছুন"><Trash2 className="h-4 w-4" /></button>
            </div>
        );
    };
    return (
        <div className="space-y-3">
            {/* 3 short fields → FormPopover under the button (phone: small bottom sheet) */}
            <FormPopover
                title="নতুন কাজ"
                width={320}
                sheetMaxH="75vh"
                saveText="যোগ করুন"
                onSave={add}
                trigger={({ ref, props }) => <Button ref={ref} {...props} className="w-full" size="lg"><Plus className="h-5 w-5" /> কাজ যোগ করুন</Button>}
            >
                <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                        {Object.entries(TODO_KIND).map(([k, K]) => (
                            <button key={k} type="button" onClick={() => setF((x) => ({ ...x, kind: k }))} className={cx('flex h-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium ring-1', f.kind === k ? 'bg-brand-50 text-brand-800 ring-brand-400' : 'bg-white ring-line')}>
                                <K.icon className="h-5 w-5" /> {K.label}
                            </button>
                        ))}
                    </div>
                    <Field label="কী করতে হবে"><Input autoFocus data-autofocus value={f.text} onChange={(e) => setF((x) => ({ ...x, text: e.target.value }))} placeholder={f.kind === 'medicine' ? 'যেমন: Comet 500 — ৬০টা' : f.kind === 'doctor' ? 'যেমন: চোখের ডাক্তার দেখানো' : 'যেমন: রিপোর্ট আনা'} /></Field>
                    <Field label="কবের মধ্যে (ঐচ্ছিক)"><Input value={f.due} onChange={(e) => setF((x) => ({ ...x, due: e.target.value }))} placeholder="যেমন: শুক্রবার" /></Field>
                </div>
            </FormPopover>
            {todo.length === 0 && <p className="py-4 text-center text-sm text-muted">সব কাজ শেষ 🎉</p>}
            {todo.map(row)}
            {done.length > 0 && <h3 className="px-1 pt-2 text-sm font-semibold text-muted">শেষ হয়েছে</h3>}
            {done.map(row)}
        </div>
    );
}

function QuestionsTab({ c }) {
    const { st } = useCom();
    const [text, setText] = useState('');
    const pending = c.questions.filter((q) => !q.asked);
    const add = () => {
        if (text.trim().length < 5) return st.notify('প্রশ্নটি একটু খুলে লিখুন', 'error');
        st.cp_addQuestion(c.id, text.trim());
        setText('');
    };
    const copy = () => {
        const list = pending.map((q, i) => `${i + 1}. ${q.text}`).join('\n');
        try { navigator.clipboard?.writeText(list); } catch { /* ignore */ }
        st.notify('প্রশ্নের লিস্ট কপি হয়েছে — ডাক্তারের কাছে দেখান');
    };
    return (
        <div className="space-y-3">
            <p className="px-1 text-sm text-muted">ডাক্তারের কাছে গিয়ে প্রশ্ন ভুলে যাবেন না — সবাই মিলে এখানে লিখে রাখুন।</p>
            <div className="flex gap-2">
                <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="যেমন: ওষুধ কতদিন চলবে?" className="h-12" />
                <Button size="icon" className="h-12 w-12 shrink-0" onClick={add} aria-label="যোগ"><Plus className="h-5 w-5" /></Button>
            </div>
            {c.questions.length === 0 && <p className="py-4 text-center text-sm text-muted">এখনো কোনো প্রশ্ন নেই</p>}
            <ol className="space-y-2">
                {c.questions.map((q, i) => (
                    <li key={q.id} className="flex items-start gap-2 rounded-2xl bg-white p-3 ring-1 ring-line">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-50 text-xs font-bold text-violet-700">{bn(i + 1)}</span>
                        <span className={cx('flex-1 pt-0.5 text-[15px]', q.asked && 'text-muted line-through')}>{q.text}</span>
                        <button onClick={() => st.cp_toggleAsked(c.id, q.id)} className={cx('h-11 shrink-0 rounded-xl px-3 text-xs font-medium ring-1', q.asked ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-white ring-line')}>
                            {q.asked ? '✓ জিজ্ঞেস করেছি' : 'জিজ্ঞেস করেছি'}
                        </button>
                    </li>
                ))}
            </ol>
            {pending.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={copy}><Copy className="h-4 w-4" /> লিস্ট কপি</Button>
                    <Link to="/doctors" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-violet-600 text-[15px] font-medium text-white"><Stethoscope className="h-4 w-4" /> কনসাল্ট বুক</Link>
                </div>
            )}
        </div>
    );
}

function MembersTab({ c }) {
    const { st, key } = useCom();
    const [invite, setInvite] = useState(false);
    const [f, setF] = useState({ name: '', phone: '', role: 'family' });
    const owner = c.ownerKey === key;
    const full = c.members.length >= MAX_CIRCLE;
    // returns false → FormDrawer stays open
    const send = () => {
        if (f.name.trim().length < 2) return (st.notify('নাম লিখুন', 'error'), false);
        if (f.phone.replace(/\D/g, '').length !== 11) return (st.notify('১১ সংখ্যার মোবাইল নম্বর দিন', 'error'), false);
        if (!st.cp_invite(c.id, { ...f, name: f.name.trim() })) return false;
        setF({ name: '', phone: '', role: 'family' });
    };
    // role / call / remove for one member → Menu at its "বদলান" button
    const memberItems = (m) => [
        ...Object.entries(ROLES).map(([value, r]) => ({ key: value, label: r.label, checked: m.role === value, onSelect: () => st.cp_setRole(c.id, m.id, value) })),
        { key: 'd1', divider: true },
        m.status === 'invited' && { key: 'joined', icon: CheckCircle2, label: 'যোগ দিয়েছেন (ডেমো)', onSelect: () => st.cp_markJoined(c.id, m.id) },
        { key: 'call', icon: Phone, label: 'কল করুন', onSelect: () => { st.notify(`${m.name}-কে কল হচ্ছে`); window.location.href = 'tel:01700000000'; } },
        { key: 'remove', icon: Trash2, label: 'সার্কেল থেকে সরান', danger: true, confirm: { title: `${m.name}-কে সরাবেন?`, body: 'তিনি আর এই সার্কেলের কিছু দেখতে পারবেন না।', confirmText: 'হ্যাঁ, সরান' }, onSelect: () => st.cp_removeMember(c.id, m.id) },
    ];
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between px-1 text-sm">
                <span className="font-semibold">{bn(c.members.length)} / {bn(MAX_CIRCLE)} জন</span>
                <span className="text-xs text-muted">রোগী · দেখাশোনাকারী · পরিবার</span>
            </div>
            <Button className="w-full" size="lg" disabled={full} onClick={() => setInvite(true)}><UserPlus className="h-5 w-5" /> {full ? 'সার্কেল পূর্ণ' : 'ফোন নম্বর দিয়ে যোগ করুন'}</Button>
            {c.members.map((m) => (
                <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100 font-semibold text-slate-600">{m.name[0]}</span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{m.name}{m.key === key && <span className="text-xs text-muted"> (আপনি)</span>}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            <Badge tone={ROLES[m.role]?.tone}>{ROLES[m.role]?.label}</Badge>
                            {m.status === 'invited' ? <Badge tone="amber">আমন্ত্রণ পাঠানো</Badge> : null}
                            <span>{m.phone}</span>
                        </span>
                    </span>
                    {owner && m.key !== key && (
                        <ActionMenu
                            title={m.name}
                            label="বদলান"
                            items={memberItems(m)}
                            trigger={({ ref, props }) => <button ref={ref} {...props} type="button" className="h-11 shrink-0 rounded-xl px-3 text-sm font-medium text-brand-700 ring-1 ring-line">বদলান</button>}
                        />
                    )}
                </div>
            ))}
            {!owner && <Button variant="ghost" className="w-full" onClick={async () => { if (await confirmAsk({ title: 'সার্কেল ছেড়ে দেবেন?', body: 'আবার যোগ দিতে কাউকে আপনার নম্বর দিয়ে যোগ করতে হবে।', confirmText: 'হ্যাঁ, ছেড়ে দিন', tone: 'danger' })) st.cp_leaveCircle(c.id); }}>সার্কেল ছেড়ে দিন</Button>}

            <FormDrawer open={invite} onClose={() => setInvite(false)} title="সদস্য যোগ করুন" dirty={!!(f.name.trim() || f.phone.trim())} saveText={<><Send className="h-4 w-4" /> SMS-এ আমন্ত্রণ পাঠান</>} onSave={send}>
                <div className="space-y-4">
                    <Field label="নাম"><Input value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} placeholder="যেমন: রাশেদ (ভাই)" /></Field>
                    <Field label="মোবাইল নম্বর" hint="সার্কেলের অন্যরা নম্বরের শুধু শেষ কয়েক ঘর দেখবেন"><Input inputMode="tel" value={f.phone} onChange={(e) => setF((x) => ({ ...x, phone: e.target.value }))} placeholder="01XXXXXXXXX" /></Field>
                    <div>
                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">ভূমিকা</div>
                        <Segmented className="h-11" value={f.role} onChange={(v) => setF((x) => ({ ...x, role: v }))} options={Object.entries(ROLES).map(([value, r]) => ({ value, label: r.label }))} />
                    </div>
                </div>
            </FormDrawer>
        </div>
    );
}

function RecordsTab({ c }) {
    const { st, key } = useCom();
    const pid = c.patientKey?.startsWith('pt:') ? c.patientKey.slice(3) : null;
    const patient = pid ? st.patients.find((p) => p.id === pid) : null;
    if (!patient) {
        return <EmptyHint icon={FileText} title="রোগীর রেকর্ড যুক্ত নেই" text="রোগী নিজের অ্যাকাউন্ট থেকে সার্কেল খুললে প্রেসক্রিপশন ও অ্যাপয়েন্টমেন্ট এখানে (অনুমতি দিলে) দেখা যাবে।" />;
    }
    const canChange = key === c.patientKey || key === `pt:${patient.guardian}`;
    const consent = c.consent || {};
    const rx = (st.prescriptions || []).filter((r) => r.patientId === pid && r.status !== 'draft').sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)));
    const appts = (st.appointments || []).filter((a) => a.patientId === pid && a.status !== 'cancelled').sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const docName = (id) => st.doctors.find((d) => d.id === id)?.name || 'ডাক্তার';
    return (
        <div className="space-y-3">
            <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
                <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-brand-700" /> রোগীর অনুমতি</div>
                <p className="mt-1 text-sm text-muted">{patient.name}-এর তথ্য সার্কেলের সদস্যরা শুধু দেখতে পারবেন — বদলাতে বা ডাউনলোড করতে পারবেন না। যেকোনো সময় বন্ধ করা যায়।</p>
                <div className="mt-2 divide-y divide-line">
                    <label className="flex items-center gap-3 py-1">
                        <span className="flex-1 text-[15px]">প্রেসক্রিপশন দেখাতে দিন</span>
                        <Switch checked={!!consent.rx} onChange={(v) => (canChange ? st.cp_setConsent(c.id, { rx: v }) : st.notify('শুধু রোগী বা অভিভাবক বদলাতে পারেন', 'error'))} label="Rx" />
                    </label>
                    <label className="flex items-center gap-3 py-1">
                        <span className="flex-1 text-[15px]">অ্যাপয়েন্টমেন্ট দেখাতে দিন</span>
                        <Switch checked={!!consent.appts} onChange={(v) => (canChange ? st.cp_setConsent(c.id, { appts: v }) : st.notify('শুধু রোগী বা অভিভাবক বদলাতে পারেন', 'error'))} label="Appointments" />
                    </label>
                </div>
                {!canChange && <p className="mt-1 text-xs text-muted">শুধু রোগী বা তাঁর অভিভাবক এই অনুমতি বদলাতে পারেন।</p>}
                {consent.at && <p className="mt-1 text-xs text-muted">শেষ বদল: {ago(consent.at)}</p>}
            </div>

            {consent.appts && (
                <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
                    <h3 className="mb-2 flex items-center gap-1.5 font-semibold"><CalendarClock className="h-5 w-5 text-sky-600" /> অ্যাপয়েন্টমেন্ট</h3>
                    {appts.length === 0 && <p className="text-sm text-muted">কোনো অ্যাপয়েন্টমেন্ট নেই</p>}
                    {appts.slice(0, 4).map((a) => (
                        <Link key={a.id} to="/patient" className="flex min-h-12 items-center gap-3 border-t border-line py-2 first:border-0">
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{docName(a.doctorId)}</span>
                                <span className="block text-xs text-muted">{dateBn(a.at)} · {a.mode === 'video' ? 'ভিডিও কল' : 'চেম্বার'}</span>
                            </span>
                            <Badge tone={a.status === 'done' ? 'green' : 'blue'}>{a.status === 'done' ? 'হয়ে গেছে' : 'সামনে'}</Badge>
                        </Link>
                    ))}
                </section>
            )}

            {consent.rx && (
                <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
                    <h3 className="mb-2 flex items-center gap-1.5 font-semibold"><FileText className="h-5 w-5 text-brand-700" /> প্রেসক্রিপশন</h3>
                    {rx.length === 0 && <p className="text-sm text-muted">কোনো প্রেসক্রিপশন নেই</p>}
                    {rx.slice(0, 3).map((r) => (
                        <Link key={r.id} to="/patient/rx" className="block border-t border-line py-2.5 first:border-0">
                            <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-medium">{docName(r.doctorId)}</span>
                                <span className="shrink-0 text-xs text-muted">{ago(r.issuedAt)}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                                {r.items.map((it, i) => <Badge key={i} tone="slate">{st.medicineById(it.medicineId)?.brand || 'ওষুধ'} · {it.timing}</Badge>)}
                            </div>
                        </Link>
                    ))}
                    <p className="mt-1 text-[11px] text-muted">শুধু দেখার জন্য। ওষুধ বদলাবেন শুধু ডাক্তার।</p>
                </section>
            )}
            {!consent.rx && !consent.appts && <p className="px-1 text-center text-sm text-muted">অনুমতি বন্ধ — সদস্যরা কিছু দেখছেন না।</p>}
        </div>
    );
}

const CIRCLE_TABS = [
    { value: 'chat', label: 'কথা', icon: MessageCircle },
    { value: 'todo', label: 'কাজ', icon: ListTodo },
    { value: 'ask', label: 'ডাক্তারকে প্রশ্ন', icon: HelpCircle },
    { value: 'members', label: 'সদস্য', icon: Users },
    { value: 'records', label: 'Rx ও অ্যাপয়েন্টমেন্ট', icon: FileText },
];

export function CirclePage() {
    const { id } = useParams();
    const { st, key } = useCom();
    const navigate = useNavigate();
    const [tab, setTab] = useState('chat');
    const c = (st.cp_circles || []).find((x) => x.id === id);
    if (!c) return <EmptyHint icon={HeartHandshake} title="সার্কেলটি পাওয়া যায়নি" action={<Button onClick={() => navigate(`${C}/circles`)}>আমার সার্কেল</Button>} />;
    if (!isMember(c, key)) return <EmptyHint icon={Lock} title="এটি একটি প্রাইভেট সার্কেল" text="শুধু সদস্যরা দেখতে পারেন। যোগ দিতে সার্কেলের কাউকে আপনার নম্বর দিয়ে যোগ করতে বলুন।" action={<Button onClick={() => navigate(`${C}/circles`)}>আমার সার্কেল</Button>} />;
    const counts = { todo: c.todos.filter((t) => !t.done).length, ask: c.questions.filter((q) => !q.asked).length, members: c.members.length };
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-3xl bg-gradient-to-br from-rose-500 to-rose-700 p-4 text-white">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20 text-3xl">{c.emoji}</span>
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[19px] font-bold">{c.name}</div>
                    <div className="truncate text-sm text-white/85">রোগী: {c.patientName} · {bn(c.members.length)} জন</div>
                </div>
                <Lock className="h-5 w-5 text-white/70" />
            </div>
            <Chips value={tab} onChange={setTab} items={CIRCLE_TABS.map((t) => ({ value: t.value, label: t.label, count: counts[t.value] || null }))} />
            {tab === 'chat' && <ChatTab c={c} />}
            {tab === 'todo' && <TodoTab c={c} />}
            {tab === 'ask' && <QuestionsTab c={c} />}
            {tab === 'members' && <MembersTab c={c} />}
            {tab === 'records' && <RecordsTab c={c} />}
        </div>
    );
}
