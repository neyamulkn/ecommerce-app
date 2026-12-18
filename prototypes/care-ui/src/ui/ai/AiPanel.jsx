// The ONE AI panel every portal uses (owner 2026-11-17): ChatGPT-style — "সব আলাপ" list + the chat. Portals only pass
// their settings (lib/ai/portals.js): topics, wording and buttons differ, the engine (lib/ai/engine.js) is one.
// Layout from the owner's reference: list on the left (title, last line, time) + "নতুন আলাপ +", chat on the right with
// "বাকি N" in the header, "AI ভাবছে…" while it answers, input with 🎤 + photo + camera. Phone: list → chat.
//
//   home  — who (patient app: family member; pharmacy / doctor: search by phone / NK ID) · "কী নিয়ে কথা বলবেন?" · আগের আলাপ
//   pick  — opened for a patient who already has an open talk: "আগেরটা চালিয়ে যান" or "নতুন সমস্যা"
//   chat  — messages, answer cards, buttons inside the answer (book / POS / call), quick replies
// Every button that acts (book, POS, call) needs the person's own tap; AI never books or sells by itself.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Sparkles, ArrowLeft, Send, Mic, Search, HeartPulse, Pill, Stethoscope, FileText, Building2, ClipboardPen, Network, Layers, ChevronRight,
    CheckCircle2, History, Phone, Plus, ShoppingCart, CalendarCheck, Info, ImagePlus, Camera, Database, MicOff, Printer, Share2 } from 'lucide-react';
import { Modal } from '../kit';
import { printText } from '../../lib/support';
import { useStore } from '../../mock/store';
import { cx, digits } from '../../lib/format';
import { DOCTOR_TOOLS, contextFor, patientCode } from '../../lib/ai/engine';
import { canSeeCase } from '../../lib/ai/access';
import { STATUS as CASE_STATUS, complaintLabel } from '../../lib/careEngine';
import { pageAiFor } from '../../lib/ai/pages';
import { useSpeech } from '../../portals/pharmacy/auto/voice';
import { ME } from '../../portals/patient/common';
import { BookSheet } from '../../portals/patient/ConsultBook';
import { allowanceOf } from '../../lib/allowance';
import { meter } from '../../lib/usage';

const TOPIC_ICON = { health: HeartPulse, medicine: Pill, doctor: Stethoscope, report: FileText, business: Building2, order: ClipboardPen, specialist: Network, brands: Layers };
const LV = {
    green: { ring: 'bg-emerald-50 text-emerald-900 ring-emerald-200', dot: 'bg-emerald-500' },
    review: { ring: 'bg-amber-50 text-amber-900 ring-amber-200', dot: 'bg-amber-400' },
    yellow: { ring: 'bg-orange-50 text-orange-900 ring-orange-200', dot: 'bg-orange-500' },
    red: { ring: 'bg-rose-50 text-rose-900 ring-rose-200', dot: 'bg-rose-600' },
};
const STATUS_BN = { open: 'চলছে', doctor: 'ডাক্তার দেখানো', done: 'ভালো হয়েছে' };
const BN = '০১২৩৪৫৬৭৮৯';
const ago = (iso) => {
    const d = Math.floor((Date.now() - new Date(iso)) / 864e5);
    return d <= 0 ? 'আজ' : d === 1 ? 'গতকাল' : `${String(d).replace(/\d/g, (x) => BN[x])} দিন আগে`;
};
const digitsOf = (s) => String(s || '').replace(/\D/g, '');
const lastLine = (s) => [...s.messages].reverse().find((m) => m.text)?.text?.split('\n')[0] || '';
/** A topic that is about one person (patient app: always the picked family member). */
const isPatientTopic = (cfg, topic) => cfg.topics.find((t) => t.k === topic)?.patient || topic === 'health';

/* ------------------------------------------------------------------ answer cards */

function List({ title, items, tone = 'text-slate-700' }) {
    if (!items?.length) return null;
    return (
        <div className="mt-2">
            {title && <div className="text-xs font-semibold text-slate-500">{title}</div>}
            <ul className={cx('mt-0.5 space-y-0.5 text-sm', tone)}>
                {items.map((x) => <li key={x} className="flex gap-1.5"><span aria-hidden="true">•</span><span>{x}</span></li>)}
            </ul>
        </div>
    );
}

function AnswerCard({ card }) {
    if (!card) return null;
    // a small two-column table (sales, stock, due, shops that have a medicine, my orders …)
    if (card.type === 'rows') {
        return (
            <dl className="mt-2 divide-y divide-line overflow-hidden rounded-xl bg-white text-sm ring-1 ring-line">
                {card.rows.map(([k, v], i) => (
                    <div key={i} className="flex items-start justify-between gap-3 px-3 py-1.5">
                        <dt className="min-w-0 text-slate-700">{k}</dt>
                        <dd className="shrink-0 text-right font-medium">{v}</dd>
                    </div>
                ))}
            </dl>
        );
    }
    if (card.type === 'result' || card.type === 'clinical') {
        const lv = LV[card.level] || LV.green;
        return (
            <div className="mt-2 overflow-hidden rounded-2xl bg-white ring-1 ring-line">
                <div className={cx('flex items-center gap-2 px-3 py-2 text-sm font-semibold ring-1', lv.ring)}>
                    <span aria-hidden="true">{card.emoji}</span> {card.levelBn}
                </div>
                <div className="px-3 pb-3 pt-1">
                    {card.why && <p className="mt-1 text-sm text-slate-700">{card.why}</p>}
                    {card.summary && <p className="mt-1 text-sm text-slate-700">{card.summary}</p>}
                    {card.history && <p className="mt-2 flex gap-1.5 rounded-lg bg-violet-50 px-2 py-1.5 text-xs text-violet-900"><History className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {card.history}</p>}
                    <List title={card.type === 'clinical' ? 'কেন এই স্তর' : 'যা পেয়েছি'} items={card.reasons} />
                    <List title={card.type === 'clinical' ? 'সম্ভাব্য কারণ (differential)' : 'সম্ভাব্য কারণ — নিশ্চিত নয়, ডাক্তার নিশ্চিত করবেন'} items={card.causes?.length ? card.causes : card.differentials} />
                    <List title="পরীক্ষা ভাবতে পারেন" items={card.tests} />
                    <List title="আরও জানা দরকার" items={card.missing} />
                    <List title="সাবধান" items={card.safety} tone="text-rose-800" />
                    <List title="ঘরে যা করবেন" items={card.advice} />
                    {card.otc?.length > 0 && <List title="OTC যা দেওয়া যায় (সিদ্ধান্ত ফার্মাসিস্টের)" items={card.otc.map((o) => `${o.brand} — ${o.why}`)} />}
                    {card.specialty && <p className="mt-2 rounded-lg bg-brand-50 px-2 py-1.5 text-xs text-brand-900"><b>{card.specialty.bn}</b> বিভাগের ডাক্তার — {card.specialty.why}</p>}
                    <List title="এগুলো হলে দেরি না করে ডাক্তার / হাসপাতাল" items={card.danger} tone="text-rose-800" />
                </div>
            </div>
        );
    }
    if (card.type === 'med') {
        return (
            <div className="mt-2 space-y-2">
                {card.rows.map((r) => (
                    <div key={r.title} className="rounded-2xl bg-white p-3 ring-1 ring-line">
                        <div className="text-sm font-semibold">{r.title}</div>
                        {(r.sections || []).map((s) => <List key={s.t} title={s.t} items={s.l} tone={/সাবধান|খাবেন না/.test(s.t) ? 'text-rose-800' : undefined} />)}
                        {r.lines && <List title="" items={r.lines} />}
                    </div>
                ))}
                {card.warn?.map((w) => <p key={w} className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{w}</p>)}
                <p className="text-[11px] text-muted">{card.footer}</p>
            </div>
        );
    }
    if (card.type === 'report') {
        return (
            <div className="mt-2 rounded-2xl bg-white p-3 ring-1 ring-line">
                <ul className="divide-y divide-line text-sm">
                    {card.rows.map((r) => (
                        <li key={r.k} className="flex items-center justify-between gap-2 py-1.5">
                            <span className="min-w-0"><span className="font-medium">{r.k}</span> <span className="text-xs text-muted">({r.ref})</span></span>
                            <span className={cx('shrink-0 text-right text-xs', r.flag === 'low' || r.flag === 'high' ? 'font-semibold text-amber-800' : 'text-emerald-700')}>{r.v} · {r.say}</span>
                        </li>
                    ))}
                </ul>
                <p className="mt-2 text-sm text-slate-700">{card.note}</p>
                {card.demo && <p className="mt-1 text-[11px] text-muted">নমুনা মান</p>}
            </div>
        );
    }
    if (card.type === 'brands') {
        return (
            <ul className="mt-2 divide-y divide-line rounded-2xl bg-white px-3 ring-1 ring-line">
                {card.rows.map((r) => <li key={r.brand} className="flex justify-between gap-2 py-2 text-sm"><span><b>{r.brand}</b> <span className="text-xs text-muted">{r.company}</span></span><span className="tabular-nums">৳{digits(r.mrp, 'bn')}</span></li>)}
                {!card.rows.length && <li className="py-2 text-sm text-muted">লিস্টে অন্য কোম্পানির একই ওষুধ নেই।</li>}
            </ul>
        );
    }
    return null;
}

function DoctorMini({ d }) {
    if (!d) return null;
    return (
        <div className="mt-2 flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700"><Stethoscope className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-semibold">{d.name}</span>
                <span className="block truncate text-xs text-muted">{d.spec} · {d.place} · {d.when}{d.fee ? ` · ৳${digits(d.fee, 'bn')}` : ''}</span>
            </span>
        </div>
    );
}

function Thinking() {
    return (
        <div className="flex items-center gap-2 text-sm text-muted" role="status">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-100 text-violet-700" aria-hidden="true"><Sparkles className="h-4 w-4" /></span>
            AI ভাবছে
            <span className="flex gap-0.5" aria-hidden="true">
                {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400" style={{ animationDelay: `${i * 0.15}s` }} />)}
            </span>
        </div>
    );
}

/** "সব আলাপ" — title, last line, when; the open one highlighted. */
function SessionList({ items, current, onOpen, onNew, compact, head = true }) {
    return (
        <div className="flex h-full min-h-0 flex-col">
            {head && (
                <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-3">
                    <h2 className="text-[15px] font-semibold">সব আলাপ</h2>
                    <span className="text-xs text-muted">{digits(items.length, 'bn')}টা</span>
                </div>
            )}
            <ul className="min-h-0 flex-1 overflow-y-auto">
                {items.map((s) => (
                    <li key={s.id}>
                        <button type="button" onClick={() => onOpen(s)} className={cx('flex w-full items-start gap-2.5 border-l-[3px] px-3 py-2.5 text-left hover:bg-slate-50', s.id === current ? 'border-brand-600 bg-brand-50/60' : 'border-transparent')}>
                            <span className={cx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', (LV[s.level] || { dot: 'bg-slate-300' }).dot)} aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                                <span className="flex items-baseline justify-between gap-2">
                                    <span className="truncate text-sm font-medium">{s.title || 'নতুন আলাপ'}</span>
                                    <span className="shrink-0 text-[11px] text-muted">{ago(s.updatedAt)}</span>
                                </span>
                                {!compact && <span className="block truncate text-xs text-muted">{lastLine(s)}</span>}
                                <span className="block text-[11px] text-muted">{STATUS_BN[s.status] || s.status}{s.demo ? ' · নমুনা' : ''}</span>
                            </span>
                        </button>
                    </li>
                ))}
                {!items.length && <li className="px-3 py-2 text-sm text-muted">এখনো কোনো আলাপ নেই।</li>}
            </ul>
            {onNew && (
                <div className="shrink-0 p-3">
                    <button type="button" onClick={onNew} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-white">
                        নতুন আলাপ <Plus className="h-4 w-4" />
                    </button>
                </div>
            )}
        </div>
    );
}

/**
 * Pharmacy / doctor "আগের আলাপ": by patient, not by chat name (ai-agent.md §১০.২) — 50–100 patients a day, so the
 * list is searched by phone, name or ID; each patient shows their problems with the case step. Talks with no patient
 * (medicine, shop books) sit at the end.
 */
function ByPatient({ st, items, current, onOpen }) {
    const [q, setQ] = useState('');
    const groups = useMemo(() => {
        const d = digitsOf(q);
        const t = q.trim().toLowerCase();
        const map = new Map();
        for (const s of items) {
            const p = s.patientId ? (st.patients || []).find((x) => x.id === s.patientId) : null;
            if (q && !(p && ((d.length >= 4 && digitsOf(p.phone).includes(d)) || p.name.toLowerCase().includes(t) || patientCode(st, p).toLowerCase().includes(t)))) continue;
            const k = p?.id || '_none';
            if (!map.has(k)) map.set(k, { p, talks: [] });
            map.get(k).talks.push(s);
        }
        return [...map.values()].sort((a, b) => (!a.p) - (!b.p));
    }, [items, q, st]);
    const caseOf = (s) => (s.caseId ? (st.careCases || []).find((c) => c.id === s.caseId) : null);
    return (
        <div>
            <div className="sticky top-0 z-10 bg-white p-3">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ফোন, নাম বা রোগীর ID" aria-label="রোগী খুঁজুন" className="h-11 w-full rounded-xl bg-slate-50 pl-9 pr-3 text-[15px] ring-1 ring-line outline-none focus:ring-brand-500" />
                </div>
            </div>
            {groups.map(({ p, talks }) => (
                <section key={p?.id || 'none'} className="border-t border-line">
                    <div className="flex items-baseline justify-between gap-2 px-3 pb-1 pt-2.5">
                        <span className="truncate text-sm font-semibold">{p ? p.name : 'রোগী ছাড়া (ওষুধ, হিসাব)'}</span>
                        {p && <span className="shrink-0 text-[11px] text-muted">{patientCode(st, p)} · {digits(p.age, 'bn')} বছর</span>}
                    </div>
                    <ul>
                        {talks.map((s) => {
                            const c = caseOf(s);
                            const what = p ? (s.title || '').split(' · ').slice(1).join(' · ') || complaintLabel(s.complaints || []) || 'নতুন আলাপ' : s.title || 'নতুন আলাপ';
                            return (
                                <li key={s.id}>
                                    <button type="button" onClick={() => onOpen(s)} className={cx('flex w-full items-center gap-2.5 border-l-[3px] px-3 py-2 text-left hover:bg-slate-50', s.id === current ? 'border-brand-600 bg-brand-50/60' : 'border-transparent')}>
                                        <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', (LV[s.level] || { dot: 'bg-slate-300' }).dot)} aria-hidden="true" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm">{what}</span>
                                            <span className="block text-[11px] text-muted">{c ? `কেস: ${CASE_STATUS[c.status] || c.status}` : STATUS_BN[s.status] || s.status}{s.demo ? ' · নমুনা' : ''}</span>
                                        </span>
                                        <span className="shrink-0 text-[11px] text-muted">{ago(s.updatedAt)}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ))}
            {!groups.length && <p className="p-4 text-sm text-muted">{q ? 'এই নামে / নম্বরে কোনো আলাপ নেই।' : 'এখনো কোনো আলাপ নেই।'}</p>}
        </div>
    );
}

/* ------------------------------------------------------------------ the panel */

/**
 * cfg = aiPortalFor(home, st). start = { topic, patientId, ask } (openAi / the page).
 * split = a page (patient app /patient/ai): list + chat side by side on big screens. inDrawer hides our own title.
 */
export default function AiPanel({ cfg, start, inDrawer = false, split = false, onNavigate }) {
    const st = useStore();
    const navigate = useNavigate();
    const sessions = useMemo(() => (st.ai_sessions || []).filter((s) => s.by === cfg.by).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [st.ai_sessions, cfg.by]);
    const family = useMemo(() => {
        if (cfg.key !== 'patient') return [];
        const me = (st.patients || []).find((p) => p.id === ME);
        return [me, ...(me?.family || []).map((id) => st.patients.find((p) => p.id === id))].filter(Boolean);
    }, [cfg.key, st.patients]);
    const [patientId, setPatientId] = useState(start?.patientId || (cfg.key === 'patient' ? st.pat_member || ME : null));
    const [view, setView] = useState('home');
    const [sid, setSid] = useState(null);
    const [q, setQ] = useState('');
    const [text, setText] = useState('');
    const [waiting, setWaiting] = useState(null); // the message being answered ("AI ভাবছে…")
    const [booking, setBooking] = useState(null);
    const [shareCode, setShareCode] = useState(null); // patient app: the case code shown big
    const endRef = useRef(null);
    const fileRef = useRef(null);
    const sess = sessions.find((s) => s.id === sid) || null;
    // 🎤 — speech becomes text in the box (Chrome, bn-BD); the person checks it and sends
    const voice = useSpeech('bn-BD');
    useEffect(() => {
        if (voice.listening || voice.text) setText(voice.text);
    }, [voice.text, voice.listening]);

    const go = (to) => {
        navigate(to);
        onNavigate?.();
    };
    const openTalkOf = (pid) => sessions.find((s) => s.patientId === pid && s.topic === 'health' && s.status !== 'done' && s.complaints?.length && Date.now() - new Date(s.updatedAt) < 30 * 864e5);
    const pendingAsk = useRef(null);
    useEffect(() => {
        const p = pendingAsk.current;
        if (!p || !(st.ai_sessions || []).some((s) => s.id === p.id)) return;
        pendingAsk.current = null;
        st.ai_send(cfg, p.id, p.text);
    }, [st.ai_sessions]); // eslint-disable-line react-hooks/exhaustive-deps
    const begin = (topic, opts = {}) => {
        // the same person already has an open problem → ask first: continue it or a new one (no lost history)
        if (opts.caseId) {
            // a case already talked about here → open that talk (the case's earlier AI help), else a new one with the case's answers
            const had = sessions.find((s) => s.caseId === opts.caseId);
            if (had && !opts.ask) return openSession(had);
        }
        if (topic === 'health' && !opts.followOf && !opts.fresh && !opts.caseId && patientId && openTalkOf(patientId)) return setView('pick');
        const id = st.ai_start(cfg, { topic, patientId: isPatientTopic(cfg, topic) || (topic === 'page' && cfg.key === 'patient') ? patientId : null, self: patientId === ME, ...opts });
        setSid(id);
        setView('chat');
        // the first question is sent once the new chat is in the store (a timer could run before it is saved)
        if (opts.ask) pendingAsk.current = { id, text: opts.ask };
    };
    // the first words decide the topic (no "pick a topic" step); unsure → health, where medicine and site-data
    // questions are answered too (lib/ai/engine.js)
    const guessTopic = (v) => {
        const has = (k) => cfg.topics.some((t) => t.k === k && !t.to);
        if (/রিপোর্ট|report|cbc|টেস্টের ফল|রক্তের পরীক্ষা/i.test(v) && has('report')) return 'report';
        if (/ডাক্তার (খুঁজ|দেখা|লাগ)|সিরিয়াল|বুক কর|appointment/i.test(v) && has('doctor')) return 'doctor';
        if (cfg.mode === 'pharmacy' && /বিক্রি|লাভ|খরচ|বাকি|পাওনা|স্টক|মেয়াদ|কী অর্ডার|কিনব|ক্যাশ|হিসাব|ব্যবসা/.test(v) && has('shop')) return 'shop';
        if (cfg.mode === 'supplier' && /বিক্রি|লাভ|খরচ|বাকি|পাওনা|আদায়|অর্ডার দেয়নি|অনেকদিন|স্টক|গুদাম|হিসাব|ব্যবসা/.test(v) && has('biz')) return 'biz';
        if (/কী কাজ|কি কাজ|পার্শ্ব|সাইড|ডোজ|খাওয়া যাবে|খাব\?|একসাথে|বিকল্প|অন্য কোম্পানি/i.test(v) && has('medicine')) return 'medicine';
        return has('health') ? 'health' : cfg.topics.find((t) => !t.to)?.k || 'medicine';
    };
    const startFrom = (v) => {
        const t = String(v || '').trim();
        if (!t) return;
        voice.stop?.();
        setText('');
        begin(guessTopic(t), { ask: t, fresh: true });
    };
    const openSession = (s) => {
        st.ai_resume(s.id); // an old open problem: AI first asks "এখন কেমন আছেন?"
        setSid(s.id);
        if (s.patientId) setPatientId(s.patientId);
        setView('chat');
    };

    // opened for something specific (a patient page, a medicine, the Rx pad) — or from the header ✨ on a page that has
    // its own questions (lib/ai/pages.js): straight into that page's chat
    useEffect(() => {
        if (start?.topic) return begin(start.topic, { ask: start.ask, fresh: !!start.ask, caseId: start.caseId }); // a question = a new chat
        const pg = start?.page ? pageAiFor(start.page, cfg.key, st) : null;
        if (pg?.topic) begin(pg.topic);
        else if (pg) begin('page', { page: pg.key });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        endRef.current?.scrollIntoView({ block: 'end' });
    }, [sess?.messages.length, view, waiting]);

    const usageKey = cfg.usage?.[sess?.topic] || null;
    const allow = usageKey ? allowanceOf(st, cfg.account, usageKey) : null;
    const blocked = !!allow && allow.left <= 0 && sess?.topic !== 'health'; // health / safety questions are never blocked
    const send = (t) => {
        const v = String(t ?? text).trim();
        if (!v || !sess || blocked || waiting) return;
        if (usageKey) meter(cfg.account, usageKey);
        setText('');
        setWaiting(v);
        const id = sess.id;
        setTimeout(() => {
            st.ai_send(cfg, id, v);
            setWaiting(null);
        }, 650);
    };
    const act = (a) => {
        if (a.kind === 'link') return go(a.to);
        if (a.kind === 'human') return sess && st.ai_handoff(cfg, sess.id);
        if (a.kind === 'pos') {
            st.sendToPos(a.lines, { title: 'AI-র পরামর্শ — ফার্মাসিস্ট দেখে দিন' });
            return go('/pharmacy/pos');
        }
        if (a.kind === 'book') return setBooking({ doc: st.doctors.find((d) => d.id === a.doctorId), online: a.online, caseId: sess?.caseId });
        if (a.kind === 'print') return printText(a.title || 'NKPharmix', a.text) || st.notify('প্রিন্টের জানালা খোলেনি — ব্রাউজারে pop-up চালু করুন', 'info');
        if (a.kind === 'snooze') return st.pat_snoozeRefill?.(a.key, 3); // "এখনো আছে" — refill nudges stop for 3 days (app + pharmacy list)
        return null;
    };

    const p = (st.patients || []).find((x) => x.id === (sess?.patientId || patientId)) || null;
    const ctx = useMemo(() => (p ? contextFor(st, p.id, sess?.id, cfg) : null), [p, st, sess?.id, cfg]);
    const found = useMemo(() => {
        const d = digitsOf(q);
        const t = q.trim().toLowerCase();
        if (!cfg.search || (d.length < 4 && t.length < 2)) return [];
        return (st.patients || []).filter((x) => (d.length >= 4 && digitsOf(x.phone).includes(d)) || (d.length < 4 && x.name.toLowerCase().includes(t)) || patientCode(st, x).toLowerCase() === t).slice(0, 6);
    }, [q, cfg.search, st]);
    // this patient's open cases that this pharmacy / doctor may see — "আগের কেস চালান" (newest first, max 3)
    const pCases = useMemo(
        () => (cfg.search && p ? (st.careCases || []).filter((c) => c.patientId === p.id && !['closed', 'referred', 'draft'].includes(c.status) && canSeeCase(st, c, cfg)).sort((a, b) => String(b.openedAt || '').localeCompare(String(a.openedAt || ''))).slice(0, 3) : []),
        [cfg, p, st],
    );

    let body;
    if (view === 'chat' && sess) {
        const last = [...sess.messages].reverse().find((m) => m.role === 'ai');
        const docTools = (cfg.mode === 'doctor' || cfg.mode === 'provider') && !!sess.patientId && sess.topic === 'health';
        const chips = (last?.chips || []).filter((c) => !docTools || !DOCTOR_TOOLS.includes(c));
        body = (
            <div className="flex h-full min-h-0 flex-col">
                <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
                    <button type="button" onClick={() => setView('home')} className={cx('flex h-10 items-center gap-1 rounded-xl px-2 text-sm font-medium text-slate-700 hover:bg-slate-100', split && 'lg:hidden')} aria-label="সব আলাপ">
                        <ArrowLeft className="h-4 w-4" /> সব আলাপ
                    </button>
                    <span className={cx('hidden h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700', split && 'lg:grid')}><Sparkles className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{sess.title || cfg.title}</div>
                        {/* "বাকি N" like the reference header — only when this topic is metered */}
                        {allow && <div className={cx('text-[11px]', allow.left ? 'text-violet-700' : 'text-amber-700')}>{allow.left ? `${allow.perBn} বাকি ${allow.leftBn}/${allow.nBn}` : `${allow.titleBn} শেষ — ${allow.resetBn} আবার`}</div>}
                    </div>
                    {/* patient: show the pharmacy / doctor this problem — a code, only the answers (ai-agent.md §১০.৫) */}
                    {cfg.key === 'patient' && sess.caseId && (
                        <button type="button" onClick={() => setShareCode(st.ai_caseCode(sess.caseId))} className="flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200">
                            <Share2 className="h-3.5 w-3.5" /> দেখান
                        </button>
                    )}
                    {sess.topic === 'health' && sess.status !== 'done' && sess.complaints?.length > 0 && (
                        <button type="button" onClick={() => st.ai_setStatus(sess.id, 'done')} className="flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                            <CheckCircle2 className="h-3.5 w-3.5" /> ভালো হয়েছে
                        </button>
                    )}
                </div>
                {p && sess.patientId && (
                    <details className="shrink-0 border-b border-line bg-slate-50 px-3 py-2 text-xs">
                        <summary className="cursor-pointer list-none">
                            <span className="font-medium text-slate-700">কথা হচ্ছে: {p.name}</span> <span className="text-muted">· {patientCode(st, p)} · AI যা জানে ({digits(ctx?.knows.length || 0, 'bn')}) ▾</span>
                        </summary>
                        <div className="mt-1.5 flex flex-wrap gap-1">{ctx?.knows.map((k) => <span key={k} className="rounded-full bg-white px-2 py-0.5 text-slate-700 ring-1 ring-line">{k}</span>)}</div>
                    </details>
                )}
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50/40 px-3 py-3" aria-live="polite">
                    {sess.demo && <p className="text-center text-[11px] text-muted">নমুনা আলাপ</p>}
                    {sess.messages.map((m, i) =>
                        m.role === 'user' ? (
                            <div key={i} className="flex justify-end">
                                <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-brand-700 px-3 py-2 text-sm text-white">{m.text}</p>
                            </div>
                        ) : (
                            <div key={i} className="flex gap-2">
                                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-100 text-violet-700" aria-hidden="true"><Sparkles className="h-4 w-4" /></span>
                                <div className="min-w-0 max-w-[92%] flex-1">
                                    <p className="whitespace-pre-line text-sm text-ink">{m.text}</p>
                                    <AnswerCard card={m.card} />
                                    <DoctorMini d={m.extra} />
                                    {/* where the answer came from — site data is never a guess */}
                                    {m.source && (
                                        <p className={cx('mt-1.5 flex items-start gap-1 text-[11px]', m.unknown ? 'text-amber-700' : 'text-muted')}>
                                            <Database className="mt-0.5 h-3 w-3 shrink-0" /> উৎস: {m.source}
                                        </p>
                                    )}
                                    {m.actions?.length > 0 && (
                                        <div className="mt-2 flex flex-wrap gap-2">
                                            {m.actions.map((a) =>
                                                a.kind === 'call' ? (
                                                    <a key={a.label} href={a.to} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-sm font-semibold text-white"><Phone className="h-4 w-4" /> {a.label}</a>
                                                ) : (
                                                    <button key={a.label} type="button" onClick={() => act(a)} className={cx('inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium', a.quiet ? 'bg-white text-brand-700 ring-1 ring-line' : 'bg-brand-700 text-white')}>
                                                        {a.kind === 'book' ? <CalendarCheck className="h-4 w-4" /> : a.kind === 'pos' ? <ShoppingCart className="h-4 w-4" /> : a.kind === 'print' ? <Printer className="h-4 w-4" /> : null} {a.label}
                                                    </button>
                                                ),
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ),
                    )}
                    {waiting && (
                        <>
                            <div className="flex justify-end"><p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-brand-700 px-3 py-2 text-sm text-white">{waiting}</p></div>
                            <Thinking />
                        </>
                    )}
                    <div ref={endRef} />
                </div>
                <div className="shrink-0 border-t border-line bg-white px-3 pb-3 pt-2">
                    {/* doctor: Clinical Assistant — three one-tap jobs, always here while a patient is in the talk */}
                    {docTools && !waiting && (
                        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5" aria-label="Clinical Assistant">
                            {DOCTOR_TOOLS.map((k) => <button key={k} type="button" onClick={() => send(k)} className="min-h-9 shrink-0 rounded-lg bg-white px-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50">{k}</button>)}
                        </div>
                    )}
                    {!waiting && chips.length > 0 && (
                        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
                            {chips.map((c) => <button key={c} type="button" onClick={() => send(c)} className="min-h-9 shrink-0 rounded-full bg-violet-50 px-3 text-sm text-violet-900 ring-1 ring-violet-200 hover:bg-violet-100">{c}</button>)}
                        </div>
                    )}
                    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="rounded-2xl border border-line bg-white p-1.5 focus-within:border-brand-500">
                        <div className="flex items-end gap-1.5">
                            <button type="button" onClick={() => (voice.listening ? voice.stop() : voice.supported ? voice.start() : st.notify('এই ব্রাউজারে ভয়েস নেই — Chrome-এ চলবে। এখন লিখে পাঠান।', 'info'))} className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', voice.listening ? 'animate-pulse bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-100')} aria-label={voice.listening ? 'থামান' : 'বলে লিখুন'}>
                                {voice.listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                            </button>
                            <textarea
                                rows={1}
                                value={text}
                                disabled={blocked}
                                onChange={(e) => setText(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                                placeholder={blocked ? 'আজকের ফ্রি শেষ — প্ল্যান থেকে বাড়ান' : 'লিখুন বা 🎤 চেপে বলুন…'}
                                aria-label="মেসেজ"
                                className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-[15px] outline-none"
                            />
                            <button type="submit" disabled={!text.trim() || blocked || !!waiting} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-700 text-white disabled:opacity-40" aria-label="পাঠান">
                                <Send className="h-5 w-5" />
                            </button>
                        </div>
                        {/* report / prescription / skin photo — the real build reads it (vision); the demo says so */}
                        <div className="mt-1 flex gap-1 px-1">
                            <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { if (e.target.files?.[0]) send('📷 ছবি পাঠালাম'); e.target.value = ''; }} />
                            <button type="button" onClick={() => fileRef.current?.click()} className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-slate-600 ring-1 ring-line hover:bg-slate-50"><ImagePlus className="h-3.5 w-3.5" /> ছবি / রিপোর্ট</button>
                            <button type="button" onClick={() => fileRef.current?.click()} className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-slate-600 ring-1 ring-line hover:bg-slate-50"><Camera className="h-3.5 w-3.5" /> ক্যামেরা</button>
                        </div>
                    </form>
                    <p className="mt-1.5 text-center text-[11px] text-muted">{cfg.disclaimer}</p>
                </div>
                {shareCode && (
                    <Modal open onClose={() => setShareCode(null)} title="ফার্মেসি বা ডাক্তারকে দেখান" mobile="sheet">
                        <div className="space-y-3 text-center">
                            <p className="text-sm text-slate-700">এই কোডটা বলুন বা স্ক্রিনটা দেখান।</p>
                            <div className="rounded-2xl bg-brand-50 py-4 font-mono text-4xl font-bold tracking-[0.3em] text-brand-800">{shareCode}</div>
                            <div className="rounded-xl bg-slate-50 p-3 text-left text-sm">
                                <div className="font-semibold">{p?.name} · {sess.firstText || complaintLabel(sess.complaints || [])}</div>
                                {sess.result?.reasons?.length > 0 && <div className="mt-1 text-xs text-muted">{sess.result.reasons.slice(0, 3).join(' · ')}</div>}
                            </div>
                            <p className="text-xs text-muted">তাঁরা শুধু আপনার উত্তরগুলো দেখবেন, পুরো চ্যাট নয়। আবার জিজ্ঞেস করতে হবে না।</p>
                        </div>
                    </Modal>
                )}
                {booking?.doc && <BookSheet doc={booking.doc} online={booking.online} caseId={booking.caseId} onClose={() => setBooking(null)} onBooked={() => setBooking(null)} />}
            </div>
        );
    } else if (view === 'pick') {
        const prev = openTalkOf(patientId);
        body = (
            <div className="space-y-3 p-4">
                <button type="button" onClick={() => setView('home')} className="flex h-10 items-center gap-1 rounded-xl px-1 text-sm font-medium text-slate-700"><ArrowLeft className="h-4 w-4" /> ফিরুন</button>
                <p className="text-sm text-slate-700"><b>{p?.id === ME ? 'আপনার' : `${p?.name}-এর`}</b> আগের একটা সমস্যার আলাপ এখনো খোলা আছে।</p>
                {prev && (
                    <button type="button" onClick={() => openSession(prev)} className="flex w-full items-center gap-3 rounded-2xl bg-brand-700 p-4 text-left text-white">
                        <History className="h-6 w-6 shrink-0" />
                        <span className="min-w-0 flex-1"><span className="block font-semibold">আগেরটা চালিয়ে যান</span><span className="block truncate text-sm opacity-90">{prev.title} · {ago(prev.updatedAt)}</span></span>
                        <ChevronRight className="h-5 w-5" />
                    </button>
                )}
                <button type="button" onClick={() => begin('health', { fresh: true })} className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-line">
                    <Plus className="h-6 w-6 shrink-0 text-brand-700" />
                    <span className="min-w-0 flex-1"><span className="block font-semibold">নতুন সমস্যা</span><span className="block text-sm text-muted">আগের সব তথ্য AI মনে রাখবে</span></span>
                </button>
            </div>
        );
    } else if (view === 'history') {
        // 🕘 earlier talks — out of the way until asked for (owner: one box first)
        body = (
            <div className="flex h-full min-h-0 flex-col">
                <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
                    <button type="button" onClick={() => setView('home')} className="flex h-10 items-center gap-1 rounded-xl px-1 text-sm font-medium text-slate-700"><ArrowLeft className="h-4 w-4" /> ফিরুন</button>
                    <span className="font-semibold">আগের আলাপ</span>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                    {cfg.search ? (
                        <ByPatient st={st} items={sessions} current={sid} onOpen={openSession} />
                    ) : sessions.length ? (
                        <SessionList items={sessions} current={sid} onOpen={openSession} head={false} />
                    ) : (
                        <p className="p-4 text-sm text-muted">এখনো কোনো আলাপ নেই।</p>
                    )}
                </div>
            </div>
        );
    } else {
        // One box first (owner 2026-11-18): write, 🎤 say or 📷 show — the topic is guessed from the words; or one tap on a
        // big button. No "pick a topic" step, no patient search first (asked only when it helps), history behind 🕘.
        const openPrev = patientId ? openTalkOf(patientId) : null;
        const starters = cfg.topics.filter((t) => !t.to || t.k === 'specialist').slice(0, 4);
        const EMOJI = { health: '🤒', medicine: '💊', report: '📄', doctor: '👨‍⚕️', shop: '🧾', brands: '🏷️', specialist: '🔎', order: '📦' };
        body = (
            <div className="h-full space-y-4 overflow-y-auto p-4">
                <div className="flex items-center gap-2">
                    {!inDrawer ? (
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-violet-100 text-violet-700"><Sparkles className="h-5 w-5" /></span>
                            <h1 className="truncate text-lg font-semibold">{cfg.title}</h1>
                        </div>
                    ) : (
                        <span className="flex-1" />
                    )}
                    <button type="button" onClick={() => setView('history')} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm text-slate-600 ring-1 ring-line hover:bg-slate-50" aria-label="আগের আলাপ">
                        <History className="h-4 w-4" /> আগের আলাপ{sessions.length ? ` (${digits(sessions.length, 'bn')})` : ''}
                    </button>
                </div>

                {/* who it is about: patient app = family chips; pharmacy / doctor = optional, shown only if already picked */}
                {cfg.key === 'patient' && family.length > 1 && (
                    <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="radiogroup" aria-label="কার জন্য">
                        <span className="shrink-0 self-center whitespace-nowrap text-xs text-muted">কার জন্য:</span>
                        {family.map((m) => (
                            <button key={m.id} type="button" role="radio" aria-checked={patientId === m.id} onClick={() => setPatientId(m.id)} className={cx('min-h-9 shrink-0 rounded-full px-3 text-sm ring-1', patientId === m.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                {m.id === ME ? 'আমি' : `${m.name} (${m.relation || 'পরিবার'})`}
                            </button>
                        ))}
                    </div>
                )}
                {/* pharmacy / doctor: patient first (ai-agent.md §১০.২) — phone, name or ID; then that patient's open cases */}
                {cfg.search && p && (
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm">
                            <span className="min-w-0 flex-1 truncate">রোগী: <b>{p.name}</b> · {digits(p.age, 'bn')} বছর · {patientCode(st, p)}</span>
                            <button type="button" onClick={() => setPatientId(null)} className="text-sm font-medium text-brand-700">বদলান</button>
                        </div>
                        {pCases.map((c) => (
                            <button key={c.id} type="button" onClick={() => begin('health', { caseId: c.id })} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-white px-3 text-left text-sm ring-1 ring-line hover:ring-brand-300">
                                <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', (LV[c.urgency] || { dot: 'bg-slate-300' }).dot)} aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate">কেস: {c.complaint || complaintLabel(c.complaints || [])} <span className="text-muted">· {CASE_STATUS[c.status] || c.status}</span></span>
                                <span className="shrink-0 text-xs font-medium text-brand-700">AI-তে খুলুন</span>
                            </button>
                        ))}
                    </div>
                )}
                {cfg.search && !p && (
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="রোগী: ফোন, নাম বা ID (ঐচ্ছিক)" aria-label="রোগী খুঁজুন" className="h-11 w-full rounded-xl bg-white pl-9 pr-3 text-[15px] ring-1 ring-line outline-none focus:ring-brand-500" />
                        {found.length > 0 && (
                            <ul className="mt-1 overflow-hidden rounded-xl bg-white ring-1 ring-line">
                                {found.map((x) => (
                                    <li key={x.id}>
                                        <button type="button" onClick={() => (setPatientId(x.id), setQ(''))} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-slate-50">
                                            <span className="min-w-0 flex-1 truncate"><b>{x.name}</b> · {digits(x.age, 'bn')} বছর</span>
                                            <span className="shrink-0 text-xs text-muted">{patientCode(st, x)}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                {/* the box: text · 🎤 voice · 📷 photo */}
                <form onSubmit={(e) => { e.preventDefault(); startFrom(text); }} className="rounded-3xl bg-white p-3 ring-2 ring-violet-200 focus-within:ring-violet-400">
                    <textarea
                        rows={2}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); startFrom(text); } }}
                        placeholder={voice.listening ? 'শুনছি… বলুন' : cfg.mode === 'pharmacy' ? 'কী জানতে চান? যেমন: "রোগীর ৩ দিন জ্বর", "Napa কী কাজ করে", "আজ কত বিক্রি"' : cfg.mode === 'doctor' || cfg.mode === 'provider' ? 'কী জানতে চান? যেমন: "৫৫ বছর, বুকে চাপ, ঘাম", "Metformin-এর ডোজ"' : 'কী জানতে চান? যেমন: "৩ দিন ধরে জ্বর", "Napa কী কাজ করে"'}
                        aria-label="কী জানতে চান"
                        className="w-full resize-none bg-transparent text-[16px] outline-none"
                    />
                    <div className="mt-2 flex items-center gap-2">
                        <button type="button" onClick={() => (voice.listening ? voice.stop() : voice.supported ? voice.start() : st.notify('এই ব্রাউজারে ভয়েস নেই — Chrome-এ চলবে। এখন লিখে দিন।', 'info'))} className={cx('flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium', voice.listening ? 'animate-pulse bg-rose-600 text-white' : 'bg-violet-50 text-violet-800 ring-1 ring-violet-200')}>
                            {voice.listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />} {voice.listening ? 'থামান' : 'বলুন'}
                        </button>
                        <input ref={fileRef} type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={(e) => { if (e.target.files?.[0]) begin(cfg.topics.some((t) => t.k === 'report') ? 'report' : 'health', { ask: '📷 ছবি পাঠালাম', fresh: true }); e.target.value = ''; }} />
                        <button type="button" onClick={() => fileRef.current?.click()} className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-slate-700 ring-1 ring-line hover:bg-slate-50">
                            <Camera className="h-5 w-5" /> ছবি
                        </button>
                        <button type="submit" disabled={!text.trim()} className="ml-auto grid h-11 w-11 place-items-center rounded-xl bg-brand-700 text-white disabled:opacity-40" aria-label="পাঠান">
                            <Send className="h-5 w-5" />
                        </button>
                    </div>
                </form>

                {/* an open problem of this person — one line, not a list */}
                {openPrev && (
                    <button type="button" onClick={() => openSession(openPrev)} className="flex w-full items-center gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 text-left text-sm ring-1 ring-amber-200">
                        <History className="h-4 w-4 shrink-0 text-amber-700" />
                        <span className="min-w-0 flex-1 truncate">আগের "{openPrev.title || 'সমস্যা'}" আলাপ চলছে — চালিয়ে যাবেন?</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" />
                    </button>
                )}

                {/* or one tap — for people who would rather not write */}
                <div>
                    <div className="mb-1.5 text-xs text-muted">বা এক চাপে শুরু করুন</div>
                    <div className="grid grid-cols-2 gap-2">
                        {starters.map((t) => (
                            <button key={t.k} type="button" onClick={() => (t.to ? go(t.to) : begin(t.k, { fresh: true }))} className="press flex min-h-16 items-center gap-2.5 rounded-2xl bg-white p-3 text-left font-medium ring-1 ring-line hover:ring-brand-300">
                                <span className="text-2xl" aria-hidden="true">{EMOJI[t.k] || '✨'}</span>
                                <span className="min-w-0 flex-1 text-sm leading-snug">{t.bn}</span>
                            </button>
                        ))}
                    </div>
                </div>
                <p className="flex items-start gap-1.5 text-[11px] text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {cfg.disclaimer} বুকিং, বিক্রি — শেষ চাপ সবসময় আপনার।</p>
            </div>
        );
    }

    if (!split) return <div className="flex h-full min-h-0 flex-col">{body}</div>;
    return (
        <div className="grid h-full min-h-0 overflow-hidden rounded-3xl bg-white ring-1 ring-line lg:grid-cols-[300px_minmax(0,1fr)]">
            <aside className="hidden min-h-0 border-r border-line bg-slate-50/60 lg:block">
                <SessionList items={sessions} current={view === 'chat' ? sid : null} onOpen={openSession} onNew={() => setView('home')} />
            </aside>
            <div className="min-h-0">{body}</div>
        </div>
    );
}
