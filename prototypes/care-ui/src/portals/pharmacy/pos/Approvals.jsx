// POS approvals: Manager PIN override (discount over cap / below cost / price) and the per-line discount / price editor
// (shown in a Popover anchored to the line's "% ছাড় / দাম" button or its "−৫%" chip).

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Button, Input, Segmented, PinForm } from '../../../ui/kit';
import { taka, unitBase, cx } from '../../../lib/format';
import { bnNum } from './logic';

const ON = 'bg-brand-700 text-white ring-brand-700';

/** Kept for older imports — the shared PinForm (src/ui/overlays). */
export function OverrideForm({ reasons, onApprove, onClose }) {
    return <PinForm reasons={reasons} onApprove={onApprove} onCancel={onClose} />;
}

/**
 * Line discount: tabs "% ছাড়" / "৳ ছাড়" / "দাম বদল". Chips above the item's safe max are disabled; typing above the
 * cap (item safe max or the role cap, whichever is lower) shows "অনুমোদন লাগবে" at once (PIN asked at Pay).
 * Price override (≤ MRP, reason audited); without permission → onNeedPin(patch, reasons) (Manager PIN Modal).
 */
export function LineEdit({ line, canPrice, cap = Infinity, onApply, onNeedPin, onClose }) {
    const { L, lang } = useStore();
    const mrpUnit = unitBase(line.med, line.unit) * line.med.mrp;
    const lineGross = mrpUnit * line.qty;
    const safe = line.med.maxDisc;
    const limit = Math.min(safe, cap);
    const [mode, setMode] = useState(line.price != null ? 'price' : 'pct');
    const [disc, setDisc] = useState(line.discPct ? String(line.discPct) : '');
    const [amt, setAmt] = useState(line.discPct ? String(Math.round((lineGross * line.discPct) / 100)) : '');
    const [price, setPrice] = useState(line.price != null ? String(line.price) : '');
    const [reason, setReason] = useState('');
    const p = parseFloat(price);
    const priceOk = !isNaN(p) && p > 0 && p <= mrpUnit;
    const changedPrice = mode === 'price' && priceOk && Math.abs(p - mrpUnit) > 0.001;
    const pctNow = mode === 'pct' ? parseFloat(disc) || 0 : mode === 'amt' ? (lineGross ? ((parseFloat(amt) || 0) / lineGross) * 100 : 0) : 0;
    const over = pctNow > limit + 0.001;
    const tooMuch = mode === 'amt' && (parseFloat(amt) || 0) > lineGross;

    const apply = () => {
        if (mode !== 'price') {
            if (tooMuch) return;
            return onApply({ discPct: Math.round(Math.max(0, Math.min(100, pctNow)) * 100) / 100, price: undefined });
        }
        if (!priceOk) return;
        if (!changedPrice) return onApply({ discPct: 0, price: undefined });
        if (!reason.trim()) return;
        if (canPrice) return onApply({ discPct: 0, price: p }, reason.trim(), false);
        onNeedPin?.({ discPct: 0, price: p }, [L(`${line.med.brand}: দাম ${taka(mrpUnit)} → ${taka(p)} / ${line.unit}`, `${line.med.brand}: price ${taka(mrpUnit)} → ${taka(p)} / ${line.unit}`), L('আপনার রোলে দাম বদলের অনুমতি নেই', 'Your role has no price override permission')], reason.trim());
    };
    const enter = (e) => e.key === 'Enter' && (e.preventDefault(), apply());
    const chips = [3, 5, 10, 15, safe].filter((v, i, a) => v > 0 && a.indexOf(v) === i).sort((a, b) => a - b);

    return (
        <div className="space-y-3" onKeyDown={enter}>
            <div className="text-xs text-muted">
                <b className="text-ink">{line.med.brand}</b> · {bnNum(line.qty, lang)} {line.unit} · MRP {taka(mrpUnit)}/{line.unit}
                <br />
                {L('নিরাপদ সর্বোচ্চ', 'safe max')} {bnNum(safe, lang)}%{cap !== Infinity && cap < safe && ` · ${L('আপনার সীমা', 'your cap')} ${bnNum(cap, lang)}%`}
            </div>
            <Segmented
                value={mode}
                onChange={setMode}
                options={[
                    { value: 'pct', label: L('% ছাড়', '% off') },
                    { value: 'amt', label: L('৳ ছাড়', '৳ off') },
                    { value: 'price', label: L('দাম বদল', 'Price') },
                ]}
            />
            {mode === 'pct' && (
                <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => setDisc('0')} className={cx('h-11 min-w-11 flex-1 rounded-lg px-2 text-sm ring-1', !parseFloat(disc || 0) ? ON : 'ring-line')}>
                            0%
                        </button>
                        {chips.map((d) => (
                            <button
                                key={d}
                                type="button"
                                disabled={d > safe}
                                title={d > safe ? L('নিরাপদ সর্বোচ্চের বেশি', 'Above safe max') : undefined}
                                onClick={() => setDisc(String(d))}
                                className={cx('h-11 min-w-11 flex-1 rounded-lg px-2 text-sm ring-1 disabled:opacity-35', parseFloat(disc || 0) === d ? ON : 'ring-line', d > cap && d <= safe && 'text-amber-700')}
                            >
                                {bnNum(d, lang)}%
                            </button>
                        ))}
                    </div>
                    <Input autoFocus inputMode="decimal" value={disc} onChange={(e) => setDisc(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" className={cx('text-right', over && 'border-rose-400 focus:border-rose-500 focus:ring-rose-100')} aria-label={L('ছাড় %', 'Discount %')} aria-invalid={over} />
                </div>
            )}
            {mode === 'amt' && (
                <div className="space-y-1">
                    <Input autoFocus inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} placeholder="৳ 0" className={cx('text-right', (over || tooMuch) && 'border-rose-400 focus:border-rose-500 focus:ring-rose-100')} aria-label={L('ছাড় টাকা (পুরো লাইনে)', 'Discount amount (whole line)')} aria-invalid={over || tooMuch} />
                    <p className="text-xs text-muted">
                        {L('পুরো লাইনে', 'Whole line')} {taka(lineGross)} {pctNow > 0 && `· = ${pctNow.toFixed(1)}%`}
                    </p>
                </div>
            )}
            {mode === 'price' && (
                <div className="space-y-2">
                    <label className="block">
                        <span className="mb-1 block text-[12px] font-medium text-slate-700">{L(`নতুন দাম / ${line.unit} (MRP-এর বেশি নয়)`, `New price / ${line.unit} (≤ MRP)`)}</span>
                        <Input autoFocus inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={String(mrpUnit)} className="text-right" />
                        {price && !priceOk && <span className="mt-1 block text-xs text-rose-600">{L('গায়ের দামের (MRP) বেশিতে বিক্রি নিষেধ', 'Cannot sell above MRP')}</span>}
                    </label>
                    <label className="block">
                        <span className="mb-1 block text-[12px] font-medium text-slate-700">{L('কারণ (অডিটে যাবে)', 'Reason (audited)')}</span>
                        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L('যেমন: পুরোনো MRP-র স্টক', 'e.g. old MRP stock')} />
                    </label>
                    {!canPrice && (
                        <p className="flex items-center gap-1.5 text-xs text-amber-700">
                            <ShieldCheck className="h-3.5 w-3.5" /> {L('ম্যানেজারের PIN লাগবে', 'Manager PIN required')}
                        </p>
                    )}
                </div>
            )}
            <div aria-live="polite">
                {mode !== 'price' && over && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                        <ShieldCheck className="h-3.5 w-3.5" /> {L('অনুমোদন লাগবে', 'Approval needed')} — {L(`সীমা ${bnNum(limit, lang)}%, টাকা নেওয়ার সময় ম্যানেজারের PIN`, `cap ${limit}%, Manager PIN at Pay`)}
                    </p>
                )}
                {tooMuch && <p className="text-xs font-semibold text-rose-600">{L('লাইনের দামের বেশি ছাড় হয় না', 'More than the line total')}</p>}
            </div>
            <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" className="h-11 flex-1" onClick={onClose}>
                    {L('বাতিল', 'Cancel')}
                </Button>
                <Button type="button" size="sm" className="h-11 flex-[1.6]" disabled={tooMuch || (mode === 'price' && (!priceOk || (changedPrice && !reason.trim())))} onClick={apply}>
                    {L('প্রয়োগ করুন', 'Apply')} ⏎
                </Button>
            </div>
        </div>
    );
}
