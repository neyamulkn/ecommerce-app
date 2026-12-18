// Barcode / Label — pick medicines, copies and label size; preview and print.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Printer, Search, Tag } from 'lucide-react';
import { useStore } from '../../mock/store';
import { shopOf } from '../../lib/shop';
import { Card, CheckRow, EmptyState, PageHeader, QtyStepper, Segmented, Select } from '../../ui/kit';
import { taka, unitBase, unitName, fmtNum, cx } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { PrintStyle } from './Pos';

const SIZES = {
    '38x25': { w: 144, h: 95, label: ['৩৮×২৫ মিমি', '38×25 mm'] },
    '50x25': { w: 189, h: 95, label: ['৫০×২৫ মিমি', '50×25 mm'] },
    '30x20': { w: 113, h: 76, label: ['৩০×২০ মিমি', '30×20 mm'] },
};

/** Deterministic fake barcode bars (CSS only). */
function Bars({ code, height }) {
    const bars = useMemo(() => {
        let h = 7;
        return Array.from({ length: 34 }, (_, i) => {
            h = (h * 31 + code.charCodeAt(i % code.length)) % 9973;
            return { w: (h % 3) + 1, gap: ((h >> 2) % 2) + 1 };
        });
    }, [code]);
    return (
        <div className="flex items-stretch justify-center overflow-hidden" style={{ height }}>
            {bars.map((b, i) => (
                <div key={i} className="bg-black" style={{ width: b.w, marginRight: b.gap }} />
            ))}
        </div>
    );
}

export default function Labels() {
    const st = useStore();
    const { medicines, notify, L, lang } = st;
    const shopName = shopOf(st).name;
    const [params] = useSearchParams();
    const initial = (params.get('ids') || '').split(',').map(Number).filter(Boolean);
    const [sel, setSel] = useState(() => Object.fromEntries(initial.map((id) => [id, { copies: 4, unit: null }])));
    const [size, setSize] = useState('38x25');
    const [q, setQ] = useState('');
    const [showRack, setShowRack] = useState(true);

    const list = searchMeds(medicines, q);
    const chosen = medicines.filter((m) => sel[m.id]);
    const labels = chosen.flatMap((m) => {
        const unit = sel[m.id].unit || (m.sell.includes('Strip') ? 'Strip' : m.sell[0]);
        const code = m.barcode || `89411${String(m.id).padStart(3, '0')}${String(Math.round(m.mrp * 100)).padStart(5, '0').slice(-5)}`;
        return Array.from({ length: sel[m.id].copies }, (_, i) => ({ key: `${m.id}-${i}`, m, unit, price: unitBase(m, unit) * m.mrp, code }));
    });
    const sz = SIZES[size];

    const toggle = (id) =>
        setSel((s) => {
            const n = { ...s };
            if (n[id]) delete n[id];
            else n[id] = { copies: 4, unit: null };
            return n;
        });

    return (
        <div>
            <PageHeader
                title="দামের লেবেল ও বারকোড"
                en="Labels"
                subtitle={L('দাম ও তাক নম্বর সহ লেবেল প্রিন্ট — থার্মাল লেবেল প্রিন্টার বা A4 শিট', 'Price & rack labels')}
                primary={{
                    label: L(`প্রিন্ট (${fmtNum(labels.length)})`, `Print (${labels.length})`),
                    icon: Printer,
                    disabled: !labels.length,
                    onClick: () => (window.print(), notify(L(`${fmtNum(labels.length)}টি লেবেল প্রিন্টে পাঠানো হয়েছে`, `${labels.length} labels sent to printer`))),
                }}
            />
            <PrintStyle target="labels-print" />

            <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
                <div className="space-y-3">
                    <Card className="space-y-3 p-4">
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('লেবেলের মাপ', 'Label size')}</div>
                            <Segmented className="[&>button]:h-11" value={size} onChange={setSize} options={Object.entries(SIZES).map(([v, s]) => ({ value: v, label: L(...s.label) }))} />
                        </div>
                        <CheckRow className="-mx-3" checked={showRack} onChange={setShowRack} label={L('তাক নম্বর দেখান', 'Show rack number')} />
                    </Card>
                    <Card className="p-4">
                        <div className="mb-2 flex h-11 items-center gap-2 rounded-xl border border-line px-3">
                            <Search className="h-4 w-4 text-slate-400" />
                            <input className="h-full w-full bg-transparent outline-none" placeholder={L('ওষুধ খুঁজুন', 'Search medicine')} aria-label={L('ওষুধ খুঁজুন', 'Search medicine')} value={q} onChange={(e) => setQ(e.target.value)} />
                        </div>
                        {!list.length && <EmptyState compact tone="slate" icon={Search} title={L('এই নামে ওষুধ পাওয়া যায়নি', 'No medicine found')} text={L('বানান বদলে বা জেনেরিক নাম দিয়ে খুঁজুন।', 'Try another spelling or the generic name.')} />}
                        <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
                            {list.map((m) => (
                                <li key={m.id} className="py-1">
                                    <CheckRow
                                        className="-mx-1 px-1"
                                        checked={!!sel[m.id]}
                                        onChange={() => toggle(m.id)}
                                        label={<span className="block truncate font-medium">{m.brand}</span>}
                                        right={<span className="text-xs text-muted">{m.rack}</span>}
                                    />
                                    {sel[m.id] && (
                                        <div className="mb-1 mt-1 flex items-center gap-2 pl-8">
                                            <div className="w-32" aria-label={L('কয়টি কপি', 'Copies')}>
                                                <QtyStepper value={sel[m.id].copies} onChange={(v) => setSel({ ...sel, [m.id]: { ...sel[m.id], copies: Math.max(1, Math.min(200, v)) } })} />
                                            </div>
                                            <Select
                                                className="h-12 flex-1 text-sm"
                                                aria-label={L('কোন এককের দাম', 'Price per unit')}
                                                value={sel[m.id].unit || (m.sell.includes('Strip') ? 'Strip' : m.sell[0])}
                                                onChange={(e) => setSel({ ...sel, [m.id]: { ...sel[m.id], unit: e.target.value } })}
                                            >
                                                {m.sell.map((u) => (
                                                    <option key={u} value={u}>
                                                        {L('দাম', 'Price')} / {unitName(u, lang)}
                                                    </option>
                                                ))}
                                            </Select>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </Card>
                </div>

                <Card className="p-4">
                    <div className="mb-3 text-sm text-muted">{L(`দেখতে কেমন হবে — ${fmtNum(labels.length)}টি লেবেল`, `Preview — ${labels.length} labels`)}</div>
                    {!labels.length ? (
                        <EmptyState icon={Tag} title={L('ওষুধ বাছুন', 'Pick medicines')} text={L('লিস্ট থেকে ওষুধে টিক দিন, তারপর কয়টি কপি লাগবে দিন।', 'Tick medicines and set copies.')} />
                    ) : (
                        <div id="labels-print" className="flex flex-wrap gap-2 bg-white">
                            {labels.map((l) => (
                                <div key={l.key} className="flex flex-col justify-between overflow-hidden rounded border border-dashed border-slate-400 bg-white p-1.5 text-black" style={{ width: sz.w, height: sz.h }}>
                                    <div className="flex items-start justify-between gap-1">
                                        <div className={cx('truncate font-bold leading-tight', size === '30x20' ? 'text-[9px]' : 'text-[11px]')}>{l.m.brand}</div>
                                        {showRack && <div className="shrink-0 text-[8px]">{l.m.rack}</div>}
                                    </div>
                                    <div className="text-[8px] leading-tight">
                                        {shopName} · MRP/{unitName(l.unit, lang)}
                                    </div>
                                    <div className={cx('font-bold tabular-nums leading-none', size === '30x20' ? 'text-xs' : 'text-sm')}>{taka(l.price)}</div>
                                    <Bars code={l.code} height={size === '30x20' ? 16 : 22} />
                                    <div className="text-center font-mono text-[7px] leading-none tracking-wider">{l.code}</div>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
}
