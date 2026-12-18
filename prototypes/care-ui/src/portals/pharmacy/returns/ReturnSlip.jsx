// ফেরতের স্লিপ — the thermal slip for a customer return / exchange (58 / 80 mm, same paper look as the sale receipt).
// Printed from: the "স্লিপ প্রিন্ট" button on the toast right after saving, and the return's own drawer (ফেরতের লিস্ট).
// Why a slip: the customer keeps proof of the money / credit, the shop keeps a signed paper for cash that left the drawer.

import { useState } from 'react';
import { Printer } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { shopOf } from '../../../lib/shop';
import { RETURN_REASONS } from '../../../mock/slices/pharmacySales';
import { Button, Modal, Segmented } from '../../../ui/kit';
import { taka, fmtQty, fmtDate, fmtTime, cx } from '../../../lib/format';
import { PrintStyle } from '../pos/Receipt';

/** returnId → modal with the slip preview, paper size and Print. Renders nothing when returnId is empty. */
export default function ReturnSlipModal({ returnId, onClose }) {
    const st = useStore();
    const { sales_returns = [], medicineById, customers, L } = st;
    const shop = shopOf(st);
    const [w, setW] = useState('80');
    const r = sales_returns.find((x) => x.id === returnId);
    if (!r) return null;

    const cust = r.customerId ? customers.find((c) => c.id === r.customerId)?.name : null;
    const reason = RETURN_REASONS.find((x) => x.value === r.reason);
    const Row = ({ k, v, b }) => (
        <div className={cx('flex justify-between gap-2', b && 'font-bold')}>
            <span>{k}</span>
            <span className="text-right tabular-nums">{v}</span>
        </div>
    );
    const line = <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />;
    // where the money went — the same words as the return drawer's footer
    const moneyRows = [
        r.dueCut > 0 && <Row key="cut" k={L('বিলের বাকি থেকে কাটা', 'Off the bill’s due')} v={taka(r.dueCut)} />,
        r.back > 0 && (
            <Row
                key="back"
                b
                k={r.refund === 'exchange' ? L('নতুন বিলে জমা', 'Credit on the new bill') : r.refund === 'due' ? L('বাকি থেকে বাদ', 'Off the due') : L('ক্যাশ ফেরত দেওয়া হলো', 'Cash given back')}
                v={taka(r.back)}
            />
        ),
    ].filter(Boolean);

    return (
        <Modal open onClose={onClose} mobile="sheet" closeOnOutside title={`${L('ফেরতের স্লিপ', 'Return slip')} — ${r.id}`} footer={
            <Button size="lg" className="w-full" onClick={() => window.print()}>
                <Printer className="h-5 w-5" /> {L('প্রিন্ট', 'Print')}
            </Button>
        }>
            <div className="space-y-4">
                <PrintStyle target="return-slip-print" paper={w} />
                <Segmented
                    className="[&>button]:h-11"
                    value={w}
                    onChange={setW}
                    options={[
                        { value: '58', label: '58 mm' },
                        { value: '80', label: '80 mm' },
                    ]}
                />
                <div className="flex justify-center rounded-2xl bg-slate-100 p-3">
                    {/* paper stays white in dark mode too */}
                    <div id="return-slip-print" style={{ background: '#fff', color: '#000' }} className={cx('px-3 py-4 font-mono text-[11px] leading-snug shadow-md', w === '58' ? 'w-[220px]' : 'w-[300px]')}>
                        <div className="text-center">
                            <div className="text-sm font-bold">{shop.name}</div>
                            {shop.outlet && <div>{shop.outlet}</div>}
                            {shop.line && <div>{shop.line}</div>}
                        </div>
                        {line}
                        <div className="text-center text-xs font-bold">{r.refund === 'exchange' ? L('ফেরত — বদল', 'RETURN — EXCHANGE') : L('ফেরতের স্লিপ', 'RETURN SLIP')}</div>
                        {line}
                        <Row k={L('ফেরত নং', 'Return no.')} v={r.id} />
                        <Row k={L('তারিখ', 'Date')} v={`${fmtDate(r.at)} ${fmtTime(r.at)}`} />
                        <Row k={L('মূল বিল', 'Original bill')} v={r.noReceipt ? L('রসিদ ছাড়া', 'No receipt') : r.invoiceId} />
                        <Row k={L('কাস্টমার', 'Customer')} v={cust || L('সাধারণ কাস্টমার', 'Walk-in')} />
                        <Row k={L('নিয়েছেন', 'Taken by')} v={r.by || '—'} />
                        {line}
                        {r.lines.map((l, i) => {
                            const m = medicineById(l.medicineId);
                            return (
                                <div key={i} className="mb-1">
                                    <div className="truncate">{m?.brand || '—'}</div>
                                    <Row k={`  ${m ? fmtQty(l.baseQty, m.pack) : fmtQty(l.baseQty)}`} v={l.amount != null ? taka(l.amount) : ''} />
                                </div>
                            );
                        })}
                        {line}
                        <Row k={L('কারণ', 'Reason')} v={reason ? L(reason.bn, reason.en) : r.reason} />
                        <Row k={L('ওষুধ', 'Stock')} v={r.condition === 'good' ? L('স্টকে ফিরেছে', 'Back in stock') : L('বিক্রি বন্ধ', 'Quarantined')} />
                        {line}
                        <Row k={L('মোট ফেরত', 'Total returned')} v={taka(r.amount)} b />
                        {moneyRows}
                        {r.note && <div className="mt-1">{L('নোট', 'Note')}: {r.note}</div>}
                        {/* cash left the drawer → a signed paper for the day-close check */}
                        {r.refund === 'cash' && r.back > 0 && (
                            <div className="mt-6 grid grid-cols-2 gap-3 text-center">
                                <div className="border-t pt-1" style={{ borderColor: '#000' }}>
                                    {L('কাস্টমারের সই', 'Customer')}
                                </div>
                                <div className="border-t pt-1" style={{ borderColor: '#000' }}>
                                    {L('দোকানের সই', 'Shop')}
                                </div>
                            </div>
                        )}
                        {line}
                        <div className="text-center text-[10px]">{r.refund === 'exchange' ? L('জমার টাকা নতুন বিলে কাটা হয়েছে।', 'The credit was used on the new bill.') : L('এই স্লিপ রেখে দিন — ফেরতের প্রমাণ।', 'Keep this slip as proof of the return.')}</div>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
