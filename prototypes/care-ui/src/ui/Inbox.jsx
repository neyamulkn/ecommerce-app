// <Inbox side="pharmacy|supplier" /> — the ONE "মেসেজ" page of a portal (opened from the 💬 icon in the top bar).
// Buckets (ChipTabs) by who: pharmacy = সব · সাপ্লায়ার · অন্য ফার্মেসি · টিম; supplier = সব · ফার্মেসি · টিম.
// Phone: list → full-screen thread with "← সব মেসেজ"; desktop: list beside the thread. Unread first.
// URL: ?t=<thread key> opens a thread (tc:<id> | mk:<platformId> | p2p:<pharmacyId> | team:<org>), ?b=<bucket>,
// ?about=<title>&to=<path> attaches a "কিসের কথা" card to the next message; legacy supplier links ?o=<outlet> still work.
// Rules: docs/cross/messaging-inbox.md.

import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Smartphone, Users, MessagesSquare } from 'lucide-react';
import { useStore } from '../mock/store';
import { Badge, ChipTabs, EmptyState, PageHeader } from './kit';
import { cx, fmtDate, fmtNum, fmtTime, isToday, lx } from '../lib/format';
import { BUCKETS, inboxThreads } from '../mock/slices/inbox';
import { accessOf } from '../mock/slices/session';
import TradeChat from './TradeChat';
import ThreadChat from './ThreadChat';

const preview = (m) => (m ? `${m.by && m.team ? `${m.by}: ` : ''}${m.kind === 'photo' || (m.img && !m.text) ? `📷 ${lx('ছবি', 'Photo')}` : m.kind === 'voice' ? `🎤 ${m.transcript}` : m.text || (m.card ? `🔗 ${m.card.title}` : '')}` : lx('এখনো কথা হয়নি', 'No messages yet'));

export default function Inbox({ side }) {
    const st = useStore();
    const [params, setParams] = useSearchParams();
    const role = side === 'pharmacy' ? accessOf(st).role : null;
    const rows = useMemo(() => inboxThreads(st, side, role), [st, side, role]);
    const legacy = params.get('o') ? `tc:${params.get('o')}` : null;
    const open = params.get('t') || legacy;
    const bucket = params.get('b') || 'all';
    const about = params.get('about');
    const context = useMemo(() => (about ? { type: 'link', title: about, to: params.get('to') || '#' } : null), [about, params]);
    const current = rows.find((r) => r.key === open);
    const buckets = BUCKETS[side].filter((b) => b.value === 'all' || rows.some((r) => r.bucket === b.value));
    const shown = rows.filter((r) => bucket === 'all' || r.bucket === bucket);
    const count = (b) => rows.filter((r) => (b === 'all' || r.bucket === b) && r.unread).reduce((a, r) => a + r.unread, 0);
    const go = (patch) => setParams(Object.fromEntries(Object.entries({ b: bucket === 'all' ? undefined : bucket, ...patch }).filter(([, v]) => v)));

    return (
        <div>
            <PageHeader title="মেসেজ" en="Messages" subtitle={side === 'pharmacy' ? lx('সাপ্লায়ার, অন্য ফার্মেসি আর দোকানের টিম — সব কথা এক জায়গায়, অর্ডার আর টাকার খবরসহ', 'Suppliers, other pharmacies and your team — all talk in one place, with order and payment news') : lx('দোকানের সাথে সব কথা, ছবি আর ভয়েস — অর্ডার আর টাকার খবরসহ, আর টিমের কথা', 'All talk, photos and voice with shops — with order and payment news, plus team talk')} />
            <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
                <div className={cx('space-y-2', current && 'hidden lg:block')}>
                    {buckets.length > 2 && <ChipTabs value={bucket} onChange={(b) => go({ b: b === 'all' ? undefined : b, t: open || undefined })} items={buckets.map((b) => ({ value: b.value, label: b.label, count: count(b.value) ? fmtNum(count(b.value)) : undefined }))} />}
                    {!shown.length && <EmptyState icon={MessagesSquare} title={lx('এখানে এখনো কথা নেই', 'No conversations here yet')} text={lx('সাপ্লায়ার বা দোকানের কার্ডে “মেসেজ” চাপলে কথা শুরু হয়।', 'Tap “Message” on a supplier or shop card to start.')} compact />}
                    <ul className="divide-y divide-line rounded-2xl bg-white ring-1 ring-line">
                        {shown.map((r) => (
                            <li key={r.key}>
                                <button type="button" onClick={() => go({ t: r.key })} className={cx('flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50', open === r.key && 'bg-brand-50/60')}>
                                    <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold', r.team ? 'bg-violet-100 text-violet-800' : 'bg-brand-100 text-brand-800')}>{r.team ? <Users className="h-4 w-4" /> : r.title?.[0]}</span>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 text-sm font-medium">
                                            <span className="truncate">{r.title}</span>
                                            {r.onApp && !r.team && <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label={lx('অ্যাপে আছে', 'On the app')} />}
                                            {r.key.startsWith('mk:') && <Badge tone="amber">{lx('যুক্ত নন', 'Not connected')}</Badge>}
                                        </div>
                                        <div className={cx('truncate text-xs', r.unread ? 'font-medium text-ink' : 'text-muted')}>{preview(r.last)}</div>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                        {r.last && <span className="text-[11px] text-muted">{isToday(r.last.at) ? fmtTime(r.last.at) : fmtDate(r.last.at)}</span>}
                                        {r.unread > 0 && <Badge tone="brand">{fmtNum(r.unread)}</Badge>}
                                    </div>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
                {current ? (
                    <div>
                        <button type="button" onClick={() => go({})} className="mb-2 flex min-h-11 items-center gap-1 text-sm text-slate-600 lg:hidden">
                            <ArrowLeft className="h-4 w-4" /> {lx('সব মেসেজ', 'All messages')}
                        </button>
                        {current.store === 'tc' ? (
                            <TradeChat key={current.key} supplierId={current.tc.supplierId} outletId={current.tc.outletId} side={side} height="max-h-[55vh]" />
                        ) : (
                            <ThreadChat key={current.key} threadKey={current.key} side={side} row={current} context={context} />
                        )}
                    </div>
                ) : (
                    <div className="hidden place-items-center rounded-2xl bg-slate-50 p-10 text-sm text-muted ring-1 ring-line lg:grid">{lx('বাঁ দিক থেকে একটা কথা বাছুন', 'Pick a conversation on the left')}</div>
                )}
            </div>
        </div>
    );
}
