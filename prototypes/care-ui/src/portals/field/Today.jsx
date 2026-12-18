// আজকের হিসাব — every memo, collection and SMS of the field book, newest first (what the owner can also ask for).
import { useStore } from '../../mock/store';
import { Badge, Card, EmptyState, PageHeader } from '../../ui/kit';
import { taka, fmtTime, fmtDate, fmtQty, isToday } from '../../lib/format';

const COL = { ok: ['green', 'নেওয়া'], pending: ['amber', 'দোকানের "ঠিক আছে" বাকি'], confirmed: ['green', 'দোকান নিশ্চিত করেছে'], disputed: ['red', 'দোকান বলেছে মেলেনি'] };

/** "পরে দেব" order: hand it over with one tap — for an app shop only after it said "ঠিক আছে". */
function Deliver({ m }) {
    const st = useStore();
    if (m.status !== 'ordered') return null;
    const po = m.poId && st.purchaseOrders.find((p) => p.id === m.poId);
    if (po?.status === 'proposed') return <Badge tone="amber" className="mt-1">দোকানের "ঠিক আছে"-র অপেক্ষায়</Badge>;
    if (po?.status === 'cancelled') return <Badge tone="red" className="mt-1">দোকান বাতিল করেছে</Badge>;
    return (
        <button type="button" onClick={() => st.field_deliverMemo(m.id)} className="mt-1.5 min-h-11 rounded-xl bg-brand-700 px-3 text-sm font-medium text-white">
            মাল দিলাম{po ? ' (দোকান নিশ্চিত করেছে)' : ''}
        </button>
    );
}

export default function Today() {
    const st = useStore();
    const shop = (id) => st.field_shops.find((s) => s.id === id)?.name || '—';
    const rows = [
        ...st.field_memos.map((m) => ({ id: m.id, at: m.at, kind: 'memo', m })),
        ...st.field_collections.map((c) => ({ id: c.id, at: c.at, kind: 'col', c })),
        ...st.field_handovers.map((h) => ({ id: h.id, at: h.at, kind: 'give', h })),
        ...st.field_sms.map((x) => ({ id: x.id, at: x.at, kind: 'sms', x })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    return (
        <div className="mx-auto max-w-3xl">
            <PageHeader title="আমার হিসাব" en="My records" subtitle="মেমো, তোলা টাকা, মালিককে দেওয়া আর পাঠানো SMS — খাতা লাগে না" />
            {!rows.length && <EmptyState title="এখনো কিছু নেই" />}
            <ul className="space-y-2">
                {rows.map((r) => (
                    <li key={r.id}>
                        <Card className="p-3 text-sm">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    {r.kind === 'memo' && <><b>{r.m.status === 'ordered' ? 'অর্ডার' : 'মেমো'} · {shop(r.m.shopId)}</b><div className="text-xs text-muted">{r.m.lines.map((l) => `${st.medicineById(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ')}{r.m.poId ? ' · দোকানের অ্যাপে গেছে' : ''}</div><Deliver m={r.m} /></>}
                                    {r.kind === 'col' && <><b>টাকা তোলা · {shop(r.c.shopId)}</b> <Badge tone={COL[r.c.status]?.[0]}>{COL[r.c.status]?.[1]}</Badge><div className="text-xs text-muted">{r.c.method === 'Cash' ? 'নগদ' : r.c.method}</div></>}
                                    {r.kind === 'give' && <b>মালিককে দিলাম</b>}
                                    {r.kind === 'sms' && <><b>SMS → {r.x.to}</b><div className="text-xs text-muted">{r.x.text}</div></>}
                                </div>
                                <div className="shrink-0 text-right">
                                    {r.kind === 'memo' && <div className="font-semibold tabular-nums">{taka(r.m.total)}</div>}
                                    {r.kind === 'col' && <div className="font-semibold tabular-nums text-emerald-700">{taka(r.c.amount)}</div>}
                                    {r.kind === 'give' && <div className="font-semibold tabular-nums">{taka(r.h.amount)}</div>}
                                    <div className="text-[11px] text-muted">{isToday(r.at) ? fmtTime(r.at) : fmtDate(r.at)}</div>
                                </div>
                            </div>
                        </Card>
                    </li>
                ))}
            </ul>
        </div>
    );
}
