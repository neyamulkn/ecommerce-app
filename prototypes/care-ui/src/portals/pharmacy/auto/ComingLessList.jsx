// Customers → আসা কমেছে: regular customers who stopped / slowed down, most money first. One card each with the plain
// story ("আগে প্রতি ~১০ দিনে আসতেন · শেষ এসেছেন ৩৮ দিন আগে"), what they usually buy, a বাকি hint, and three actions:
// ফোন (free, personal — the main one), SMS (preview first, uses SMS credit) and "কী হলো?" (takes them off the list).
// Calculation: comingLess.js. Doc: docs/pharmacy/customers-dues-loyalty.md §আসা কমেছে.

import { useMemo } from 'react';
import { Phone, MessageSquare, UserX, ChevronDown, Undo2 } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { shopOf } from '../../../lib/shop';
import { Badge, Card, EmptyState, FormPopover, ActionMenu, LinkButton } from '../../../ui/kit';
import { taka, digits, cx } from '../../../lib/format';
import { comingLess, STATUS_BN, MARK_BN, smsText, RULES } from './comingLess';

const dg = (s) => String(s || '').replace(/\D/g, '');

export default function ComingLessList() {
    const st = useStore();
    const { L, cw_mark, cw_unmark, sales_sendSms, cw_marks = {} } = st;
    const list = useMemo(() => comingLess(st), [st]);
    const marked = useMemo(() => comingLess(st, { includeMarked: true }).filter((r) => cw_marks[r.c.id] && !list.some((x) => x.c.id === r.c.id)), [st, list, cw_marks]);
    const shop = shopOf(st)?.name || 'ফার্মেসি';
    const lost = list.reduce((a, r) => a + r.monthSpend, 0);

    return (
        <div className="space-y-3">
            <p className="text-xs text-muted">
                {L(
                    `যাঁরা গত ৬ মাসে অন্তত ${digits(RULES.minVisits)} বার এসেছেন, কিন্তু এখন স্বাভাবিকের চেয়ে অনেক দেরি বা কম আসছেন। যাঁদের রিফিল আসছে তাঁরা "রিফিল আসছে"-তে — এখানে নেই। একটা ফোনই সবচেয়ে কাজের।`,
                    'Regular customers coming much less than usual. Refill people are in the refill tab.',
                )}
            </p>
            {list.length > 0 && (
                <Card className="flex flex-wrap items-center gap-3 border-amber-200 bg-amber-50/50 p-3 text-sm">
                    <UserX className="h-5 w-5 text-amber-700" />
                    <span className="min-w-0 flex-1">
                        {L(`${digits(list.length)} জন নিয়মিত কাস্টমার আসা কমিয়েছেন — আগে তাঁরা মিলে মাসে প্রায় ${taka(lost)}-এর ওষুধ নিতেন`, `${list.length} regulars coming less — about ${taka(lost)} a month before`)}
                    </span>
                </Card>
            )}
            {!list.length ? (
                <EmptyState icon={UserX} title={L('এখন কেউ আসা কমাননি', 'No regular is coming less')} text={L('নিয়মিত কেউ স্বাভাবিকের চেয়ে দেরি করলে এখানে নিজে আসবে।', 'It fills by itself when a regular is late.')} />
            ) : (
                <div className="grid gap-2 md:grid-cols-2">
                    {list.map((r) => {
                        const c = r.c;
                        const hasPhone = dg(c.phone).length >= 11;
                        return (
                            <Card key={c.id} className="p-3">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-semibold">{c.name}</span>
                                            <Badge tone={r.status === 'stopped' ? 'red' : 'amber'}>{L(STATUS_BN[r.status], r.status)}</Badge>
                                        </div>
                                        <div className="text-xs text-muted">{c.phone ? digits(c.phone) : L('ফোন নেই', 'no phone')}</div>
                                    </div>
                                    <div className="shrink-0 text-right">
                                        <div className="font-semibold tabular-nums">{taka(r.monthSpend)}</div>
                                        <div className="text-[11px] text-muted">{L('মাসে কিনতেন', 'a month')}</div>
                                    </div>
                                </div>
                                <p className="mt-2 text-sm">
                                    {r.status === 'slower'
                                        ? L(`আগে মাসে ~${digits(r.before)} বার আসতেন, এখন ~${digits(r.now)} বার`, `Was ~${r.before}/month, now ~${r.now}`)
                                        : L(`আগে প্রতি ~${digits(r.gap)} দিনে আসতেন · শেষ এসেছেন ${digits(r.daysSince)} দিন আগে`, `Came every ~${r.gap} days · last ${r.daysSince} days ago`)}
                                </p>
                                {r.meds.length > 0 && <p className="text-xs text-muted">{L(`নিয়মিত নিতেন: ${r.meds.join(', ')}`, `Usually: ${r.meds.join(', ')}`)}</p>}
                                {c.due > 0 && <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">{L(`বাকি ${taka(c.due)} আছে — অনেক সময় বাকির লজ্জায় আসেন না; ফোনে আগে খোঁজ নিন, বাকির কথা পরে।`, `Has a due of ${taka(c.due)} — ask how they are first.`)}</p>}
                                {r.mark?.status === 'called' && <p className="mt-1 text-xs text-muted">{L('আগে একবার ফোন করা হয়েছিল', 'Called once before')}</p>}
                                <div className="mt-2 grid grid-cols-3 gap-2">
                                    {hasPhone ? (
                                        <a href={`tel:${dg(c.phone)}`} onClick={() => cw_mark(c.id, 'called')} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-brand-700 text-sm font-medium text-white">
                                            <Phone className="h-4 w-4" /> {L('ফোন', 'Call')}
                                        </a>
                                    ) : (
                                        <span className="inline-flex min-h-11 items-center justify-center rounded-xl text-xs text-muted ring-1 ring-line">{L('ফোন নেই', 'No phone')}</span>
                                    )}
                                    <FormPopover
                                        title={L('SMS প্রিভিউ', 'SMS preview')}
                                        width={320}
                                        saveText={L('পাঠান', 'Send')}
                                        saveDisabled={!hasPhone}
                                        trigger={({ ref, props }) => (
                                            <button ref={ref} {...props} type="button" disabled={!hasPhone} className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl text-sm font-medium text-brand-800 ring-1 ring-line disabled:opacity-40">
                                                <MessageSquare className="h-4 w-4" /> SMS
                                            </button>
                                        )}
                                        onSave={() => {
                                            sales_sendSms({ to: c.name, phone: c.phone, kind: 'winback', text: smsText(c, shop) });
                                            cw_mark(c.id, 'called', 'SMS');
                                        }}
                                    >
                                        <p className="rounded-xl bg-slate-50 p-3 text-sm">{smsText(c, shop)}</p>
                                        <p className="mt-1 text-xs text-muted">{L('SMS-এ টাকা লাগে — ফোন করাই ভালো, না ধরলে SMS।', 'SMS costs credit — a call is better.')}</p>
                                    </FormPopover>
                                    <ActionMenu
                                        title={L('কী হলো?', 'What happened?')}
                                        trigger={({ ref, props }) => (
                                            <button ref={ref} {...props} type="button" className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl text-sm text-ink ring-1 ring-line">
                                                {L('কী হলো?', 'Outcome')} <ChevronDown className="h-4 w-4" />
                                            </button>
                                        )}
                                        items={['other_shop', 'moved', 'no_need', 'later'].map((k) => ({ key: k, label: L(MARK_BN[k], k), onSelect: () => cw_mark(c.id, k) }))}
                                    />
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}
            {marked.length > 0 && (
                <details className="rounded-xl bg-slate-50 p-3 text-sm">
                    <summary className="cursor-pointer text-muted">{L(`সরিয়ে রাখা ${digits(marked.length)} জন`, `${marked.length} set aside`)}</summary>
                    <ul className="mt-2 divide-y divide-line">
                        {marked.map((r) => (
                            <li key={r.c.id} className="flex min-h-11 items-center gap-2">
                                <span className="min-w-0 flex-1 truncate">{r.c.name}</span>
                                <span className={cx('text-xs text-muted')}>{L(MARK_BN[cw_marks[r.c.id].status] || '', '')}</span>
                                <LinkButton onClick={() => cw_unmark(r.c.id)} className="text-xs">
                                    <Undo2 className="h-3.5 w-3.5" /> {L('ফেরত আনুন', 'Undo')}
                                </LinkButton>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}
