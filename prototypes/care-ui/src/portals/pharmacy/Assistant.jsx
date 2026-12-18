// Agent F — AI Business Assistant (≠ AI Healthcare). Every answer is computed by F_engine from store data
// and shows a "হিসাব থেকে" source line; the assistant explains numbers, it never invents them.

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Mic, Trash2, ChevronRight, X, AlertTriangle, Calculator, Lock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { Badge, Button, Card, EmptyState, LinkButton, PageHeader } from '../../ui/kit';
import { cx, fmtTime, fmtNum } from '../../lib/format';
import { answer, alerts, SUGGESTED } from './F_engine';
import { askSure } from './F_ui';
import { useSpeech } from './auto/voice';
import { meter } from '../../lib/usage';
import { FreeLine, FreeUsedUp, canRun, useAllowance } from '../../ui/FreeAllowance';

const TONE = { red: 'border-rose-200 bg-rose-50 text-rose-900', amber: 'border-amber-200 bg-amber-50 text-amber-900', blue: 'border-sky-200 bg-sky-50 text-sky-900', green: 'border-emerald-200 bg-emerald-50 text-emerald-900' };

export default function Assistant() {
    const st = useStore();
    const { L, fin_chat = [], fin_chatPush, fin_chatClear, fin_dismissAlert, notify } = st;
    const acc = accessOf(st);
    const allow = useAllowance('ph:shifa', 'ai:assistant'); // null = add-on; else a few free questions a day
    const [text, setText] = useState('');
    const [typing, setTyping] = useState(false);
    const clearChat = async () => {
        if (await askSure({ title: L('চ্যাট মুছবেন?', 'Clear chat?'), text: L('সব প্রশ্ন-উত্তর মুছে যাবে। হিসাবের ডেটা মুছবে না।', 'All messages will be removed. Business data stays.') })) fin_chatClear();
    };
    const endRef = useRef(null);
    const list = alerts(st);
    // Ask by voice in Bangla: when speaking stops, the heard question is asked.
    const sp = useSpeech('bn-BD');
    const heard = useRef('');
    useEffect(() => {
        if (sp.listening) heard.current = sp.text;
        else if (heard.current || sp.text) {
            const q = (sp.text || heard.current).trim();
            heard.current = '';
            sp.setText('');
            if (q) setText(q);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sp.listening, sp.text]);

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, [fin_chat.length, typing]);

    if (allow && allow.n === 0)
        return (
            <div>
                <PageHeader title="ব্যবসার AI সহকারী" en="AI assistant" />
                <EmptyState
                    icon={Lock}
                    tone="amber"
                    title={L('এই অ্যাড-অন চালু নেই', 'Add-on is off')}
                    text={L('সেটিং → প্ল্যান ও অ্যাড-অন থেকে "AI Business" চালু করলে ব্যবসার হিসাব নিয়ে প্রশ্ন করতে পারবেন।', 'Enable the AI Business add-on in Settings → Plan.')}
                    actionLabel={L('অ্যাড-অন চালু করুন', 'Enable add-on')}
                    to="/pharmacy/settings?sec=subscription"
                />
            </div>
        );

    const ask = (q) => {
        const question = (q ?? text).trim();
        if (!question || typing || !canRun(allow)) return;
        setText('');
        fin_chatPush([{ role: 'user', text: question }]);
        meter('ph:shifa', 'ai:assistant'); // one AI answer (lib/usage.js)
        setTyping(true);
        setTimeout(() => {
            const a = acc.can('view_cost') ? answer(st, question) : { text: L('লাভ/খরচের হিসাব দেখার অনুমতি আপনার নেই।', 'You do not have permission to see profit/cost.'), rows: [], tips: [], source: '—', unknown: true };
            fin_chatPush([{ role: 'ai', text: a.text, answer: a }]);
            setTyping(false);
        }, 450);
    };

    return (
        <div className="flex min-h-[calc(100dvh-9rem)] flex-col pb-28 lg:pb-4">
            <PageHeader
                title="ব্যবসার AI সহকারী"
                en="AI assistant"
                subtitle={L('ব্যবসার হিসাব নিয়ে বাংলায় প্রশ্ন করুন — উত্তর আসে আপনার দোকানের আসল হিসাব থেকে।', 'Ask about your business in plain words — answers come from your own numbers.')}
                actions={
                    fin_chat.length > 0 && (
                        <Button variant="ghost" onClick={clearChat}>
                            <Trash2 className="h-4 w-4" /> {L('চ্যাট মুছুন', 'Clear')}
                        </Button>
                    )
                }
            />

            {list.length > 0 && (
                <div className="mb-4">
                    <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                        <AlertTriangle className="h-4 w-4 text-amber-500" /> {L('আজ যা খেয়াল রাখবেন', 'Things to watch today')} <Badge tone="amber">{fmtNum(list.length)}</Badge>
                    </div>
                    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 xl:grid-cols-3">
                        {list.map((a) => (
                            <div key={a.key} className={cx('relative w-72 shrink-0 rounded-2xl border p-3 sm:w-auto', TONE[a.tone] || TONE.amber)}>
                                <button type="button" className="absolute right-0.5 top-0.5 grid h-11 w-11 place-items-center rounded-full hover:bg-black/5" onClick={() => fin_dismissAlert(a.key)} aria-label={L('লুকান', 'Hide')}>
                                    <X className="h-4 w-4" />
                                </button>
                                <div className="pr-9 text-sm font-semibold">{a.title}</div>
                                <div className="mt-0.5 text-xs leading-relaxed">{a.text}</div>
                                <Link to={a.link} className="-mb-1 mt-0.5 inline-flex min-h-11 items-center text-sm font-medium underline-offset-2 hover:underline">
                                    {L('দেখুন', 'Open')} <ChevronRight className="h-4 w-4" />
                                </Link>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex-1 space-y-3">
                {!fin_chat.length && (
                    <Card className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                <Bot className="h-6 w-6" />
                            </div>
                            <div>
                                <div className="font-semibold">{L('আসসালামু আলাইকুম! আমি আপনার ব্যবসার হিসাব বুঝিয়ে দিই।', 'Hello! I explain your business numbers.')}</div>
                                <div className="text-xs text-emerald-700">{L('বিক্রি, খরচ, স্টক ও বাকির হিসাব যুক্ত আছে', 'Sales, expenses, stock and dues connected')}</div>
                            </div>
                        </div>
                        <p className="mt-2 text-sm text-muted">{L('নিচের যেকোনো প্রশ্নে চাপ দিন, বা নিজে লিখুন। আমি কখনো অনুমান করে সংখ্যা বলি না।', 'Tap a question or type your own. I never guess numbers.')}</p>
                    </Card>
                )}
                {fin_chat.map((m) => (m.role === 'user' ? <UserMsg key={m.id} m={m} /> : <AiMsg key={m.id} m={m} />))}
                {typing && (
                    <div className="flex items-center gap-2 text-sm text-muted">
                        <Bot className="h-4 w-4" /> {L('হিসাব করছি…', 'Calculating…')}
                    </div>
                )}
                <div ref={endRef} />
            </div>

            <div data-sticky-bar="" className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white/95 px-4 pb-2 pt-2 backdrop-blur lg:sticky lg:bottom-0 lg:mt-4 lg:rounded-2xl lg:border">
                <div className="no-scrollbar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
                    {SUGGESTED.map((q) => (
                        <button key={q} type="button" onClick={() => ask(q)} className="h-11 shrink-0 rounded-full bg-brand-50 px-3.5 text-sm text-brand-800 ring-1 ring-brand-100 disabled:opacity-50" disabled={typing}>
                            {q}
                        </button>
                    ))}
                </div>
                {allow && (canRun(allow) ? <FreeLine a={allow} className="mb-2" /> : <FreeUsedUp a={allow} what="প্রশ্ন" paid="AI Business অ্যাড-অন" to="/pharmacy/settings?sec=subscription" className="mb-2" />)}
                <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        ask();
                    }}
                >
                    <Button type="button" variant={sp.listening ? 'primary' : 'outline'} size="icon" className={cx(sp.listening && 'animate-pulse')} onClick={() => (sp.supported ? (sp.listening ? sp.stop() : sp.start()) : notify(L('এই ব্রাউজারে মাইক চলে না — লিখে প্রশ্ন করুন', 'Mic not supported here'), 'info'))} aria-label={L('বলে প্রশ্ন করুন', 'Voice')}>
                        <Mic className="h-5 w-5" />
                    </Button>
                    <input value={text} onChange={(e) => setText(e.target.value)} placeholder={L('যেমন: এই সপ্তাহে লাভ কত?', 'e.g. profit this week?')} className="h-11 min-w-0 flex-1 rounded-xl border border-line px-3 text-[15px] outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" />
                    <Button type="submit" size="icon" disabled={!text.trim() || typing} aria-label={L('পাঠান', 'Send')}>
                        <Send className="h-5 w-5" />
                    </Button>
                </form>
            </div>

        </div>
    );
}

function UserMsg({ m }) {
    return (
        <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-700 px-3.5 py-2 text-[15px] text-white">
                {m.text}
                <div className="mt-0.5 text-right text-[10px] text-white/70">{fmtTime(m.at)}</div>
            </div>
        </div>
    );
}

function AiMsg({ m }) {
    const { L } = useStore();
    const a = m.answer || { text: m.text, rows: [], tips: [] };
    return (
        <div className="flex gap-2">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                <Bot className="h-4 w-4" />
            </div>
            <Card className="min-w-0 max-w-[92%] flex-1 rounded-tl-md p-3.5 sm:max-w-xl">
                <p className="text-[15px] leading-relaxed">{a.text}</p>
                {a.rows?.length > 0 && (
                    <ul className="mt-2 divide-y divide-line rounded-xl bg-slate-50 px-3 text-sm">
                        {a.rows.map(([k, v, tone], i) => (
                            <li key={i} className="flex justify-between gap-3 py-1.5">
                                <span className="min-w-0 text-muted">{k}</span>
                                <b className={cx('shrink-0 text-right tabular-nums', tone === 'green' && 'text-emerald-700', tone === 'red' && 'text-rose-700', tone === 'amber' && 'text-amber-700')}>{v}</b>
                            </li>
                        ))}
                    </ul>
                )}
                {a.tips?.length > 0 && (
                    <div className="mt-2">
                        <div className="text-xs font-semibold text-slate-700">{L('আমার পরামর্শ:', 'Suggestions:')}</div>
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
                            {a.tips.map((t, i) => (
                                <li key={i}>{t}</li>
                            ))}
                        </ul>
                    </div>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                    <span className="flex items-center gap-1 text-[11px] text-muted">
                        <Calculator className="h-3 w-3" /> {a.source}
                    </span>
                    {a.link && (
                        <LinkButton to={a.link} arrow className="-my-2">
                            {L('বিস্তারিত দেখুন', 'Details')}
                        </LinkButton>
                    )}
                </div>
            </Card>
        </div>
    );
}
