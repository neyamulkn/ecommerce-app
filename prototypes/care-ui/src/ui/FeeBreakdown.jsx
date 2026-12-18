// Booking confirm breakdown — the same block on every booking screen (patient ConsultBook, pharmacy Care Desk,
// provider / doctor referral): ডাক্তারের ফি + ফি + (ফার্মেসির সেবা ফি) = মোট.
// Any ৳0 says why in one short line: "প্ল্যানে অন্তর্ভুক্ত" / "লঞ্চ অফার" / "এই মাসের ফ্রি বুকিং" / "আপনার কোনো ফি নেই".

import { Link } from 'react-router-dom';
import { cx, lx, taka } from '../lib/format';

/** Breakdown line for the booking's platform fee (appt.bookingFee shape from bookingFeeFor). */
export function bookingFeeLine(bf, { payerNote } = {}) {
    if (!bf) return null;
    return {
        key: 'booking',
        label: bf.label,
        amount: bf.amount,
        waivedText: bf.amount ? null : bf.note,
        launch: bf.reason === 'launch',
        hint: bf.amount ? payerNote : null,
        upsell: bf.upsell,
    };
}

/**
 * lines: [{ key, label, amount, hint, waivedText, launch, upsell: { text, to } }] (null entries are skipped).
 * total defaults to the sum. onUpsell runs before the upsell link navigates (e.g. close the modal).
 */
export default function FeeBreakdown({ lines, total, totalLabel, note, onUpsell, className, ...rest }) {
    const rows = lines.filter(Boolean);
    const sum = total ?? rows.reduce((a, l) => a + (Number(l.amount) || 0), 0);
    return (
        <div {...rest} className={cx('rounded-xl border border-line bg-white text-sm', className)}>
            <div className="divide-y divide-line">
                {rows.map((l) => (
                    <div key={l.key || l.label} className="px-3 py-2">
                        <div className="flex items-start justify-between gap-2">
                            <span>
                                {l.label}
                                {l.launch && <span className="ml-1 rounded bg-emerald-100 px-1 text-[10px] font-medium text-emerald-900">{lx('লঞ্চ অফার', 'Launch offer')}</span>}
                            </span>
                            <b className={cx('shrink-0 tabular-nums', l.waivedText && 'text-emerald-700')}>{taka(l.amount)}</b>
                        </div>
                        {l.waivedText && <div className="text-xs text-emerald-700">{l.waivedText}</div>}
                        {l.hint && <div className="text-xs text-muted">{l.hint}</div>}
                        {l.upsell && (
                            <Link to={l.upsell.to} onClick={onUpsell} className="text-xs font-medium text-brand-700 underline">
                                {l.upsell.text}
                            </Link>
                        )}
                    </div>
                ))}
            </div>
            <div className="flex items-center justify-between rounded-b-xl bg-slate-50 px-3 py-2.5">
                <span className="font-semibold">{totalLabel || lx('মোট', 'Total')}</span>
                <b className="text-base tabular-nums">{taka(sum)}</b>
            </div>
            {note && <p className="px-3 pb-2.5 pt-1 text-[11px] text-muted">{note}</p>}
        </div>
    );
}
