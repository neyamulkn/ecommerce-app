// সরকারি খাতা → VAT (owner 2026-11-24: moved from the old সব রিপোর্ট — VAT is a government return, it belongs with the
// DGDA registers). Sales from the SAME engine as লাভ-লোকসান (computePnl), month by month like the return (মূসক-৬.৩).

import { useMemo, useRef, useState } from 'react';
import { useStore } from '../../mock/store';
import { Card, ChoiceMenu, Stat } from '../../ui/kit';
import { PrintButton, ymOf, monthName } from '../../ui/ReportPrint';
import { shopOf } from '../../lib/shop';
import { computePnl, dkey } from './F_engine';
import { taka, digits } from '../../lib/format';

/** first / last day of this month (k = 0), last month (k = -1) … */
const monthRange = (k) => {
    const [y, m] = ymOf(k).split('-').map(Number);
    return { from: dkey(new Date(y, m - 1, 1)), to: dkey(new Date(y, m, 0)) };
};

export default function VatReport() {
    const s = useStore();
    const { stk_settings, L } = s;
    const [k, setK] = useState('0');
    const printRef = useRef(null);
    const range = monthRange(Number(k));
    const sales = useMemo(() => {
        const pnl = computePnl(s, range);
        return Math.round(Object.values(pnl.byDay || {}).reduce((a, d) => a + (d.net || 0), 0));
    }, [s, range.from, range.to]); // eslint-disable-line react-hooks/exhaustive-deps
    const vatPct = stk_settings?.tax?.vatPct ?? 5;
    const inclusive = stk_settings?.tax?.inclusive ?? true;
    const vat = inclusive ? (sales * vatPct) / (100 + vatPct) : (sales * vatPct) / 100;
    const period = `${Number(k) === 0 ? 'এই মাস' : 'গত মাস'} (${monthName(Number(k))})`;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <ChoiceMenu
                    label={L('মাস', 'Month')}
                    value={k}
                    onChange={setK}
                    options={[
                        { value: '0', label: `এই মাস (${monthName(0)})` },
                        { value: '-1', label: `গত মাস (${monthName(-1)})` },
                        { value: '-2', label: monthName(-2) },
                    ]}
                />
                <PrintButton className="ml-auto" title="VAT হিসাব" period={k === '-2' ? monthName(-2) : period} target={printRef} shop={shopOf(s)?.name} />
            </div>
            <div ref={printRef} className="space-y-4">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    <Stat label={L('করযোগ্য বিক্রি', 'Taxable sales')} value={taka(sales)} />
                    <Stat label={`VAT ${digits(vatPct)}% (${inclusive ? 'দামের ভেতরে' : 'দামের বাইরে'})`} value={taka(Math.round(vat))} tone="brand" />
                    <Stat label={L('VAT বাদে বিক্রি', 'Net of VAT')} value={taka(Math.round(inclusive ? sales - vat : sales))} />
                </div>
                <Card className="p-3 text-xs text-muted">
                    মাসিক রিটার্ন (মূসক-৬.৩)-এর জন্য এই মাসের সংখ্যা প্রিন্ট করে রাখুন। VAT-এর হার বদলাতে: সেটিং → কর / VAT। বিক্রির সংখ্যা লাভ-লোকসানের মতোই।
                </Card>
            </div>
        </div>
    );
}
