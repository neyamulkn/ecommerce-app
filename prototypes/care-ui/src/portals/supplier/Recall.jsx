// ব্যাচ রিকল — company / DGDA withdraws a batch: see at once which shops got it (from dispatch records), warn all
// in one tap, track who has returned it. Shops on the app: their batch stops selling by itself.
import { useState } from 'react';
import { ShieldAlert, CheckCircle2, Smartphone } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Field, FormDrawer, Input } from '../../ui/kit';
import { fmtQty, fmtDate, fmtNum, cx } from '../../lib/format';
import { recallReach } from '../../mock/slices/supplierOps';
import { OUR_OUTLET } from '../../mock/supplierSync';

// the Bangla reason is saved on the recall and goes in the shops' SMS; en = button label only
const REASONS = ['কোম্পানির নির্দেশ', 'DGDA নির্দেশ', 'মান খারাপ (রং/গন্ধ বদল)', 'ভুল লেবেল'];
const REASON_EN = { 'কোম্পানির নির্দেশ': 'Company order', 'DGDA নির্দেশ': 'DGDA order', 'মান খারাপ (রং/গন্ধ বদল)': 'Bad quality (colour/smell changed)', 'ভুল লেবেল': 'Wrong label' };

export function RecallDrawer({ open, onClose, medicineId: mid0, batch: batch0 }) {
    const s = useStore();
    const { L } = s;
    const [reason, setReason] = useState(REASONS[0]);
    const [pick, setPick] = useState('');
    if (!open) return null;
    // Opened from the header (no batch yet): every batch we ever held or sent — the company letter only gives a number.
    const known = [
        ...(s.sup_stock || []).map((b) => `${b.medicineId}|${b.batch}`),
        ...(s.purchaseOrders || []).filter((p) => p.supplierId === 1).flatMap((p) => p.lines.filter((l) => l.batch).map((l) => `${l.medicineId}|${l.batch}`)),
    ].filter((v, i, a) => a.indexOf(v) === i);
    const [pm, pb] = (pick || '').split('|');
    const medicineId = mid0 ?? (pm ? Number(pm) : undefined);
    const batch = batch0 ?? pb;
    if (!batch) {
        return (
            <FormDrawer open onClose={onClose} title={L('ব্যাচ রিকল', 'Batch recall')} saveText={L('পরের ধাপ', 'Next')} saveDisabled onSave={() => {}}>
                <Field label={L('কোন ব্যাচ (কোম্পানির চিঠির নম্বর)', 'Which batch (number in company letter)')}>
                    <select value={pick} onChange={(e) => setPick(e.target.value)} className="h-11 w-full rounded-xl border border-line bg-white px-3">
                        <option value="">{L('— ব্যাচ বাছুন —', '— Choose batch —')}</option>
                        {known.map((k) => {
                            const [m, b] = k.split('|');
                            return <option key={k} value={k}>{s.medicineById(Number(m))?.brand} · {b}</option>;
                        })}
                    </select>
                </Field>
            </FormDrawer>
        );
    }
    const m = s.medicineById(medicineId);
    const reach = recallReach(s, medicineId, batch);
    const godown = (s.sup_stock || []).filter((b) => b.medicineId === medicineId && b.batch === batch).reduce((a, b) => a + b.qty, 0);
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={L(`রিকল — ${m?.brand} · ব্যাচ ${batch}`, `Recall — ${m?.brand} · batch ${batch}`)}
            saveText={<><ShieldAlert className="h-4 w-4" /> {L(`${fmtNum(reach.length)}টা দোকানে খবর দিন`, `Tell ${fmtNum(reach.length)} shops`)}</>}
            onSave={() => { s.sup_recall({ medicineId, batch, reason }); onClose(); }}
        >
            <div className="space-y-3 text-sm">
                <Field label={L('কেন', 'Why')}>
                    <div className="flex flex-wrap gap-1.5">
                        {REASONS.map((r) => (
                            <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={cx('min-h-11 rounded-full px-3 text-xs ring-1', reason === r ? 'bg-ink text-white ring-ink' : 'ring-line')}>{L(r, REASON_EN[r])}</button>
                        ))}
                    </div>
                </Field>
                <div className="rounded-xl bg-rose-50 p-3 text-rose-900 ring-1 ring-rose-200">
                    {L('গুদামে এই ব্যাচ', 'In godown:')} {godown ? fmtQty(godown, m.pack) : L('নেই', 'none')} {L('— আর পাঠানো হবে না। পাঠানোর রেকর্ড অনুযায়ী যেসব দোকানে গেছে:', '— will not be sent again. Shops it went to, by dispatch records:')}
                </div>
                {!reach.length && <p className="text-muted">{L('এই ব্যাচ কোনো দোকানে পাঠানো হয়নি।', 'This batch was not sent to any shop.')}</p>}
                <ul className="divide-y divide-line rounded-xl border border-line">
                    {reach.map((r) => (
                        <li key={r.outletId} className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="flex items-center gap-1.5">{r.name} {r.outletId === OUR_OUTLET && <Smartphone className="h-3.5 w-3.5 text-emerald-600" aria-label={L('অ্যাপে আছে', 'On the app')} />}</span>
                            <b>{fmtQty(r.base, m.pack)}</b>
                        </li>
                    ))}
                </ul>
                <p className="text-xs text-muted">{L('অ্যাপে থাকা দোকানে বিক্রি নিজে থেকে বন্ধ হবে আর "ফেরত দিন" আসবে; বাকিদের SMS যাবে।', 'App shops stop selling it by themselves and get "Return it"; others get an SMS.')}</p>
            </div>
        </FormDrawer>
    );
}

/** Open recalls with each shop's status (supplier). */
export function RecallList() {
    const s = useStore();
    const { L } = s;
    const list = (s.sup_recalls || []).filter((r) => r.outlets.some((o) => o.status !== 'returned'));
    if (!list.length) return null;
    return (
        <Card className="mb-4 border-rose-200 bg-rose-50/60 p-4">
            <div className="mb-2 flex items-center gap-2 font-semibold text-rose-900"><ShieldAlert className="h-5 w-5" /> {L('চলমান রিকল', 'Active recalls')}</div>
            {list.map((r) => {
                const m = s.medicineById(r.medicineId);
                const back = r.outlets.filter((o) => o.status === 'returned').length;
                return (
                    <div key={r.id} className="mb-2 rounded-xl bg-white p-3 text-sm ring-1 ring-rose-100">
                        <div className="flex flex-wrap justify-between gap-2">
                            <b>{m?.brand} · {L('ব্যাচ', 'batch')} {r.batch}</b>
                            <span className="text-xs text-muted">{r.reason} · {fmtDate(r.at)} · {L('ফেরত', 'returned')} {fmtNum(back)}/{fmtNum(r.outlets.length)}</span>
                        </div>
                        <ul className="mt-1 space-y-1">
                            {r.outlets.map((o) => (
                                <li key={o.outletId} className="flex items-center justify-between gap-2">
                                    <span>{o.name} · {fmtQty(o.base, m.pack)}</span>
                                    {o.status === 'returned' ? (
                                        <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> {L('ফেরত এসেছে', 'Returned')}</Badge>
                                    ) : o.outletId === OUR_OUTLET ? (
                                        <Badge tone="amber">{L('দোকান অ্যাপে ফেরত দেবে', 'Shop returns via app')}</Badge>
                                    ) : (
                                        <Button variant="outline" onClick={() => s.sup_recallReturned(r.id, o.outletId)}>{L('ফেরত পেয়েছি', 'Got it back')}</Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                );
            })}
        </Card>
    );
}
