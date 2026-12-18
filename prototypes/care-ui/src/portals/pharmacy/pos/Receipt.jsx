// Thermal receipt (58 / 80 mm) + print helper — shared with Sales (reprint) and Labels. Re-exported from Pos.jsx.

import { useMemo, useState } from 'react';
import { Printer, MessageSquare, Plus } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { shopOf } from '../../../lib/shop';
import { SMS_TEMPLATES, fillTemplate, isOffline } from '../../../mock/slices/pharmacySales';
import { Button, Field, Input, Segmented } from '../../../ui/kit';
import { taka, fmtQty, humanStock, bnNum, fmtDate as shortDate, fmtTime as timeOf, cx } from '../../../lib/format';

const METHOD_BN = { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Card: 'কার্ড', Split: 'ভাগে', Due: 'বাকি' };
import { digits } from '../P1_counter';
import { billQrText } from '../returns/billId';

/**
 * Prints only the element with id `target`.
 * paper '58' | '80' (thermal roll): page = roll width with no margins, content 48 / 72 mm (the printable width of those rolls).
 * position: absolute (not fixed) so a long receipt flows down the roll instead of being cut after one page.
 */
export function PrintStyle({ target, paper }) {
    const roll = paper === '58' || paper === '80';
    const page = roll ? `@page { size: ${paper}mm auto; margin: 0; }` : '';
    const size = roll ? `width: ${paper === '58' ? '48mm' : '72mm'} !important; margin: 0 ${paper === '58' ? '5mm' : '4mm'} !important; padding: 2mm 0 4mm !important;` : '';
    return (
        <style>{`@media print {
  ${page}
  html, body { background: #fff !important; }
  body * { visibility: hidden !important; }
  #${target}, #${target} * { visibility: visible !important; color: #000 !important; }
  #${target} { position: absolute; left: 0; top: 0; box-shadow: none !important; ${size} }
}`}</style>
    );
}

function FakeQr({ seed }) {
    const cells = useMemo(() => {
        let h = 0;
        for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        return Array.from({ length: 121 }, (_, i) => {
            const r = Math.floor(i / 11);
            const c = i % 11;
            const corner = (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
            if (corner) return !(r === 1 && (c === 1 || c === 9)) && !(r === 9 && c === 1);
            h = (h * 1103515245 + 12345) >>> 0;
            return h % 3 === 0;
        });
    }, [seed]);
    return (
        <div className="grid h-20 w-20 grid-cols-[repeat(11,1fr)] gap-0 border-4" style={{ background: '#fff', borderColor: '#fff' }}>
            {cells.map((on, i) => (
                <div key={i} style={{ background: on ? '#000' : '#fff' }} />
            ))}
        </div>
    );
}

/** Build receipt data from a stored sale (used by Sales history reprint). */
export function receiptFromSale(sale, lines, customers) {
    const cust = customers.find((c) => c.id === sale.customerId);
    const gross = sale.gross ?? lines.reduce((a, l) => a + l.baseQty * l.med.mrp, 0);
    return {
        id: sale.id,
        at: sale.at,
        customer: cust?.id ? cust.name : 'Walk-in',
        phone: cust?.phone || '',
        cashier: sale.cashier,
        rxId: sale.rxId,
        lines: lines.map((l) => ({ name: l.med.brand, detail: l.unit && l.qty ? fmtQty(l.qty, l.unit) : humanStock(l.baseQty, l.med.pack), amount: l.amount })),
        services: sale.services || [],
        gross,
        discount: sale.discount ?? Math.max(0, gross - (sale.total - (sale.services || []).reduce((a, v) => a + (v.amount || 0), 0))),
        credit: sale.credit || 0,
        roundOff: sale.roundOff || 0,
        ...(sale.vat ? { vat: sale.vat, vatPct: sale.vatPct, vatInclusive: sale.vatInclusive } : {}),
        total: sale.total,
        paid: sale.paid,
        change: sale.change || 0,
        method: sale.method,
        split: sale.split,
        pendingSync: sale.pendingSync,
        reprint: true,
    };
}

/** actionsInFooter: the caller shows Print + New sale in its fixed footer, so only SMS stays here. */
export function Receipt({ data, onNew, actionsInFooter = false }) {
    const st = useStore();
    const shop = shopOf(st); // this shop's own name, licence, phone (Settings → profile)
    const { notify, sales_sendSms, sales_smsLog = [], sales_offQueue = [], L } = st;
    const offline = isOffline(st);
    const queued = sales_offQueue.some((q) => q.kind === 'sms' && q.ref === data.id);
    const [w, setW] = useState('80');
    const [phone, setPhone] = useState(data.phone || '');
    const due = Math.max(0, data.total - data.paid);
    // exchange credit bigger than the new bill: that part of the change comes out of the credit, not out of notes the
    // customer handed over — so it is NOT added to "পেয়েছি" (before: "পেয়েছি ক্যাশ ৳৩৫" on a bill the customer paid ৳০ for)
    const creditBack = Math.max(0, (data.credit || 0) - (data.total || 0));
    const cashChange = Math.max(0, (data.change || 0) - creditBack);
    const smsText = fillTemplate(SMS_TEMPLATES.receipt, { invoice: data.id, total: taka(data.total), paid: taka(data.paid), due: due > 0 ? `, বাকি ${taka(due)}` : '' });
    const sent = sales_smsLog.some((m) => m.kind === 'receipt' && m.ref === data.id);
    const Row = ({ k, v, b }) => (
        <div className={cx('flex justify-between gap-2', b && 'font-bold')}>
            <span>{k}</span>
            <span className="tabular-nums">{v}</span>
        </div>
    );
    return (
        <div data-tour="pos-receipt" className="space-y-4">
            <PrintStyle target="receipt-print" paper={w} />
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
                {/* paper stays white in dark mode too (inline colours are not re-mapped) */}
                <div id="receipt-print" style={{ background: '#fff', color: '#000' }} className={cx('px-3 py-4 font-mono text-[11px] leading-snug shadow-md', w === '58' ? 'w-[220px]' : 'w-[300px]')}>
                    <div className="text-center">
                        <div className="text-sm font-bold">{shop.name}</div>
                        {shop.outlet && <div>{shop.outlet}</div>}
                        {shop.line && <div>{shop.line}</div>}
                    </div>
                    <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />
                    <Row k={L('বিল নং', 'Invoice')} v={data.id} />
                    <Row k={L('তারিখ', 'Date')} v={`${shortDate(data.at)} ${timeOf(data.at)}`} />
                    <Row k={L('ক্যাশিয়ার', 'Cashier')} v={data.cashier || '—'} />
                    <Row k={L('কাস্টমার', 'Customer')} v={data.customer === 'Walk-in' ? L('সাধারণ কাস্টমার', 'Walk-in') : data.customer} />
                    {data.rxId && <Row k={L('প্রেসক্রিপশন', 'Rx')} v={data.rxId} />}
                    {data.reprint && <div className="text-center font-bold">** {L('কপি', 'REPRINT')} **</div>}
                    {data.pendingSync && <div className="text-center">[{L('অফলাইন — সার্ভারে পাঠানো বাকি', 'Offline — sync pending')}]</div>}
                    <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />
                    {data.lines.map((l, i) => (
                        <div key={i} className="mb-1">
                            <div className="truncate">{l.name}</div>
                            <Row k={`  ${l.detail}`} v={taka(l.amount)} />
                        </div>
                    ))}
                    {data.lines.length > 0 && (
                        <>
                            <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />
                            <Row k={L('ওষুধ — গায়ের দামে', 'Medicine — MRP')} v={taka(data.gross)} />
                            {data.discount > 0.009 && <Row k={L('ছাড়', 'Discount')} v={`-${taka(data.discount)}`} />}
                            {data.vat > 0 && <Row k={data.vatInclusive ? L(`ভ্যাট ${bnNum(data.vatPct)}% (দামের মধ্যে)`, `VAT ${data.vatPct}% (included)`) : L(`ভ্যাট ${bnNum(data.vatPct)}%`, `VAT ${data.vatPct}%`)} v={data.vatInclusive ? taka(data.vat) : `+${taka(data.vat)}`} />}
                            {Math.abs(data.roundOff || 0) > 0.004 && <Row k={L('রাউন্ডিং', 'Rounding')} v={`${data.roundOff > 0 ? '+' : '-'}${taka(Math.abs(data.roundOff))}`} />}
                        </>
                    )}
                    {(data.services || []).some((v) => v.kind !== 'visit_fee') && (
                        <>
                            <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />
                            <div className="font-bold">{L('ফার্মেসির সেবা', 'Pharmacy service')}</div>
                            {data.services.filter((v) => v.kind !== 'visit_fee').map((v, i) => <Row key={i} k={`  ${v.label}`} v={taka(v.amount)} />)}
                        </>
                    )}
                    {(data.services || []).some((v) => v.kind === 'visit_fee') && (
                        <>
                            <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />
                            <div className="font-bold">{L('ডাক্তারের ফি (ডাক্তারকে যাবে)', "Doctor's fee (paid to the doctor)")}</div>
                            {data.services.filter((v) => v.kind === 'visit_fee').map((v, i) => <Row key={i} k={`  ${v.label.replace(/^ডাক্তার ভিজিট ফি — /, '')}`} v={taka(v.amount)} />)}
                        </>
                    )}
                    <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />
                    {data.credit > 0 && <Row k={L('বদলের জমা', 'Exchange credit')} v={`-${taka(data.credit)}`} />}
                    <Row k={L('মোট', 'Total')} v={taka(Math.max(0, data.total - (data.credit || 0)))} b />
                    {data.split?.length ? (
                        // the Cash part shows the notes handed over (share + change), like a single cash sale
                        data.split.map((p) => <Row key={p.method} k={`${L('পেয়েছি', 'Paid')} ${L(METHOD_BN[p.method] || p.method, p.method)}`} v={taka(p.amount + (p.method === 'Cash' ? cashChange : 0))} />)
                    ) : (
                        <Row k={`${L('পেয়েছি', 'Paid')} ${data.method === 'Due' ? '' : L(METHOD_BN[data.method] || data.method, data.method)}`} v={taka(Math.max(0, data.paid - (data.credit || 0)) + (data.method === 'Cash' ? cashChange : 0))} />
                        // the money actually handed over (৳১০০), then "ফেরত ৳২৮" — paid ৳৭২ + change ৳২৮ never added up
                    )}
                    {data.change > 0 && <Row k={creditBack > 0.009 ? L('বদলের জমা থেকে ফেরত', 'Back from exchange credit') : L('ফেরত', 'Change')} v={taka(data.change)} />}
                    {due > 0 && <Row k={data.dueTotal > due + 0.009 ? L('এই বিলের বাকি', 'Due on this bill') : L('বাকি', 'Due')} v={taka(due)} b />}
                    {data.dueTotal > due + 0.009 && <Row k={L('আপনার মোট বাকি এখন', 'Your total due now')} v={taka(data.dueTotal)} b />}
                    <div className="my-2 border-t border-dashed" style={{ borderColor: '#000' }} />
                    <div className="flex flex-col items-center gap-1">
                        {/* holds the bill link (same as the SMS) — at the counter a scanner reading it opens this bill's return */}
                        <FakeQr seed={billQrText(data.id)} />
                        <div className="text-center text-[10px]">{L('স্ক্যান করে রসিদ যাচাই · ফেরতে এই QR দেখান', 'Scan to verify · show this QR to return')}</div>
                    </div>
                    <div className="mt-2 text-center text-[10px]">{L('ধন্যবাদ! রসিদসহ ৭ দিনের মধ্যে ফেরত (ফ্রিজের ওষুধ বাদে)', 'Thank you! Returns within 7 days with receipt (fridge items excluded)')}</div>
                </div>
            </div>
            <Field
                label={L('SMS রসিদ — মোবাইল', 'SMS receipt — mobile')}
                hint={sent ? L('এই রসিদ SMS-এ পাঠানো হয়েছে', 'Receipt SMS sent') : queued ? L('লাইনে আছে — নেট এলে পাঠানো হবে', 'Queued — sends when online') : offline ? L('নেট নেই — চাপলে লাইনে থাকবে, নেট এলে পাঠানো হবে', 'Offline — will be queued and sent when online') : smsText}
            >
                <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
            </Field>
            <div className={cx('grid gap-2', actionsInFooter ? 'grid-cols-1' : 'grid-cols-3')}>
                {!actionsInFooter && (
                    <Button variant="outline" onClick={() => window.print()}>
                        <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                    </Button>
                )}
                <Button
                    variant={sent ? 'ghost' : 'outline'}
                    onClick={() =>
                        digits(phone).length >= 11
                            ? sales_sendSms({ to: data.customer, phone, kind: 'receipt', text: smsText, ref: data.id })
                            : notify(L('সঠিক মোবাইল নম্বর দিন', 'Enter a valid mobile number'), 'error')
                    }
                >
                    <MessageSquare className="h-4 w-4" /> {queued ? L('লাইনে', 'Queued') : offline ? L('নেট এলে', 'Later') : 'SMS'}
                </Button>
                {!actionsInFooter && (
                    <Button onClick={onNew}>
                        <Plus className="h-4 w-4" /> {data.reprint ? L('বন্ধ', 'Close') : L('নতুন বিক্রি', 'New sale')}
                    </Button>
                )}
            </div>
        </div>
    );
}
