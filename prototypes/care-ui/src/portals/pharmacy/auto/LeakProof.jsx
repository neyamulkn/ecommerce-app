// "প্রমাণ দেখুন" — the rows behind one নজরে রাখুন alert (leakWatch.js): when, what, how much, which bill.
// One drawer for the home card, the staff profile and বিক্রির হিসাব → কর্মী. Facts only — the owner decides.

import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Drawer, Button, LinkButton } from '../../../ui/kit';
import { taka, fmtDate, timeOf, digits, cx } from '../../../lib/format';

export default function LeakProof({ alert, onClose }) {
    const { L, sales = [], aw_seeAlert } = useStore();
    if (!alert) return null;
    const rows = alert.rows || [];
    const known = new Set(sales.map((x) => x.id));
    return (
        <Drawer
            open
            onClose={onClose}
            title={alert.title}
            subtitle={L('গত ৩০ দিন · শুধু তথ্য, অভিযোগ নয়', 'Last 30 days · facts, not accusations')}
            footer={
                <>
                    <Button variant="outline" onClick={() => (aw_seeAlert(alert.key), onClose())}>
                        <Eye className="h-4 w-4" /> {L('দেখেছি', 'Seen')}
                    </Button>
                    <LinkButton to={alert.link} arrow onClick={onClose}>
                        {L('ঠিক করার জায়গা', 'Where to fix')}
                    </LinkButton>
                </>
            }
        >
            <div className="space-y-3">
                <p className={cx('rounded-xl p-3 text-sm ring-1', alert.tone === 'red' ? 'bg-rose-50/60 ring-rose-200' : 'bg-amber-50/60 ring-amber-200')}>{digits(alert.text)}</p>
                <div className="text-sm font-semibold">{L(`কী কী হয়েছে (${digits(rows.length)})`, `What happened (${rows.length})`)}</div>
                <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                    {rows.map((r) => (
                        <li key={r.id} className="flex min-h-14 items-center gap-3 px-3 py-2 text-sm">
                            <span className="w-16 shrink-0 text-xs text-muted">
                                {fmtDate(r.at)}
                                <span className="block">{timeOf(r.at)}</span>
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate">{r.what}</span>
                                <span className="block truncate text-xs text-muted">
                                    {[r.who, r.note && digits(String(r.note))].filter(Boolean).join(' · ')}
                                    {r.invoiceId && (
                                        <>
                                            {' · '}
                                            {known.has(r.invoiceId) ? (
                                                <Link to={`/pharmacy/sales?q=${encodeURIComponent(r.invoiceId)}`} onClick={onClose} className="text-brand-700 underline">
                                                    {r.invoiceId}
                                                </Link>
                                            ) : (
                                                r.invoiceId
                                            )}
                                        </>
                                    )}
                                </span>
                            </span>
                            {r.amount > 0 && <span className="shrink-0 font-semibold tabular-nums">{taka(Math.round(r.amount))}</span>}
                        </li>
                    ))}
                </ul>
                <p className="text-xs text-muted">{L('একজনকে ধরার আগে বিল আর CCTV / খাতা মিলিয়ে দেখুন, তাঁর কথাও শুনুন। নিয়ম বদলাতে: সেটিং → অটোমেশন।', 'Check the bills first and hear the person out.')}</p>
            </div>
        </Drawer>
    );
}
