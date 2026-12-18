// "পরামর্শ সেবা ফি" — the pharmacy's own consult service fee (CARE_BRIEF_2 §B).
// Setting lives in pc_careSettings (Pharmacy Settings → কেয়ার ডেস্ক, and Care Desk ⚙). Shown to the patient before confirm,
// its own receipt line, waivable per case with a reason (logged). Finance counts it as "সেবা ফি" — never medicine sales, never the doctor's fee.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HandCoins } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { careFeeIncome } from '../../../mock/slices/pharmacyCare';
import { Button, Card, Field, FormPopover, Input, Segmented } from '../../../ui/kit';
import { cx, taka } from '../../../lib/format';

export const CARE_FEE_LABEL = 'পরামর্শ সেবা ফি';
export const WAIVE_REASONS = ['দরিদ্র / সামর্থ্য নেই', 'নিয়মিত কাস্টমার', 'শিশু / বয়স্ক', 'জরুরি রোগী', 'আগের কেসের ফলো-আপ'];

/** Fee amount for this moment: trigger 'doctor' (online doctor booked) or 'case' (any care case). 0 = not charged. */
export function careFeeFor(settings = {}, trigger = 'case') {
    const amt = Number(settings.serviceFee) || 0;
    if (!settings.serviceFeeOn || amt <= 0) return 0;
    return settings.serviceFeeWhen === 'every' || trigger === 'doctor' ? amt : 0;
}

/** POS service line for the fee (empty when off or waived for this case). */
export const careFeeService = (settings, trigger, c) => {
    const amt = careFeeFor(settings, trigger);
    return amt && !c?.careFee?.waived ? [{ label: CARE_FEE_LABEL, amount: amt, kind: 'care_fee' }] : [];
};

/** Controlled setting fields (used by the Care Desk FormPopover and the Settings page). */
export function ServiceFeeFields({ value = {}, onChange }) {
    const set = (k) => (v) => onChange({ ...value, [k]: v });
    return (
        <div className="space-y-3">
            <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
                <span>কেয়ার কেসে পরামর্শ সেবা ফি নিন</span>
                <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={!!value.serviceFeeOn} onChange={(e) => set('serviceFeeOn')(e.target.checked)} />
            </label>
            <Field label="ফি (৳)">
                <Input inputMode="numeric" value={String(value.serviceFee ?? 0)} disabled={!value.serviceFeeOn} onChange={(e) => set('serviceFee')(Number(e.target.value.replace(/\D/g, '')) || 0)} />
            </Field>
            <div className={cx(!value.serviceFeeOn && 'pointer-events-none opacity-50')}>
                <div className="mb-1 text-[13px] font-medium text-slate-700">কখন নেবেন</div>
                <Segmented
                    value={value.serviceFeeWhen || 'doctor'}
                    onChange={set('serviceFeeWhen')}
                    options={[
                        { value: 'doctor', label: 'অনলাইন ডাক্তার বুক করলে' },
                        { value: 'every', label: 'প্রতিটা কেয়ার কেসে' },
                    ]}
                />
            </div>
            <p className="rounded-lg bg-emerald-50 p-2 text-[11px] text-emerald-900">চালু করবেন কিনা আপনার সিদ্ধান্ত; প্ল্যাটফর্ম এখান থেকে কিছু নেয় না।</p>
            <p className="text-[11px] text-muted">রোগীকে নিশ্চিত করার আগে দেখানো হয়, রসিদে আলাদা লাইন। দরকারে কেস-প্রতি কারণসহ মওকুফ। শুরুতে বন্ধ থাকে।</p>
        </div>
    );
}

/** POS: the ✕ on a "পরামর্শ সেবা ফি" line = waive with a reason (FormPopover anchored to the line). */
export function WaiveFeeButton({ amount, onWaive }) {
    const [why, setWhy] = useState('');
    return (
        <FormPopover
            title={`${CARE_FEE_LABEL} ${taka(amount)} মওকুফ`}
            placement="bottom-end"
            saveText="মওকুফ করুন"
            saveDisabled={!why.trim()}
            onOpenChange={(o) => o && setWhy('')}
            onSave={() => onWaive(why.trim())}
            trigger={({ ref, props }) => (
                <button ref={ref} {...props} type="button" className="grid h-9 min-w-9 shrink-0 place-items-center rounded-lg px-2 text-xs font-medium text-violet-800 hover:bg-white" aria-label="সেবা ফি মওকুফ">
                    মওকুফ
                </button>
            )}
        >
            <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                    {WAIVE_REASONS.map((r) => (
                        <button key={r} type="button" onClick={() => setWhy(r)} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', why === r ? 'bg-violet-700 text-white ring-violet-700' : 'bg-white ring-line')}>
                            {r}
                        </button>
                    ))}
                </div>
                <Input autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder="কারণ লিখুন" aria-label="মওকুফের কারণ" />
                <p className="text-[11px] text-muted">কারণ কেসের টাইমলাইনে লেখা থাকবে।</p>
            </div>
        </FormPopover>
    );
}

/** Finance "সেবা ফি" income card — separate from medicine sales and from the doctor's fee. */
export function CareFeeIncomeCard({ className }) {
    const st = useStore();
    const m0 = new Date();
    m0.setDate(1);
    m0.setHours(0, 0, 0, 0);
    const month = careFeeIncome(st, m0.toISOString());
    const all = careFeeIncome(st);
    const s = st.pc_careSettings || {};
    if (!s.serviceFeeOn && !all.total) return null; // off and never earned — nothing to show (progressive-detail.md)
    return (
        <Card data-tour="fin-care-fee" className={cx('p-4', className)}>
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <div className="flex items-center gap-1.5 font-semibold">
                        <HandCoins className="h-4 w-4 text-violet-700" /> আয় — সেবা ফি ({CARE_FEE_LABEL})
                    </div>
                    <div className="text-xs text-muted">ওষুধ বিক্রি ও ডাক্তারের ফি থেকে আলাদা · এখন: {s.serviceFeeOn ? `চালু ৳${s.serviceFee} · ${s.serviceFeeWhen === 'every' ? 'প্রতিটা কেসে' : 'অনলাইন ডাক্তার বুক করলে'}` : 'বন্ধ'}</div>
                </div>
                <div className="text-right">
                    <div className="text-xl font-semibold tabular-nums">{taka(month.total)}</div>
                    <div className="text-[11px] text-muted">এই মাস · {month.count}টি কেস</div>
                </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                <span>মোট {taka(all.total)}</span>
                <span>মওকুফ {all.waived}টি ({taka(all.waivedAmount)})</span>
                <Link to="/pharmacy/settings?sec=care" className="font-medium text-brand-700 underline">
                    সেটিং
                </Link>
            </div>
        </Card>
    );
}

export const FEE_NOTE = '⚠ ব্যবসার নিয়ম এখনো চূড়ান্ত নয়। এটা ফার্মেসির নিজের সেবার ফি — ওষুধের উপর কমিশন নয়, ডাক্তারের ফি-র অংশও নয়।';

/**
 * Inline row shown before confirm (booking step / OTC panel): fee + "মওকুফ" with a reason. Inline — no extra overlay
 * (it sits inside a Modal / Drawer already).
 */
export function CareFeeLine({ amount, waived, reason, onWaive, className }) {
    const [open, setOpen] = useState(false);
    const [why, setWhy] = useState('');
    if (!amount) return null;
    if (waived)
        return (
            <div className={cx('flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm', className)}>
                <span>
                    {CARE_FEE_LABEL} <s className="text-muted">{taka(amount)}</s> — মওকুফ
                </span>
                <span className="text-xs text-muted">{reason}</span>
            </div>
        );
    return (
        <div data-tour="care-fee" className={cx('rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm', className)}>
            <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                    <HandCoins className="h-4 w-4 text-violet-700" /> {CARE_FEE_LABEL} <span className="text-xs text-muted">(ফার্মেসির, রসিদে আলাদা)</span>
                </span>
                <b className="tabular-nums">{taka(amount)}</b>
            </div>
            {onWaive && !open && (
                <button type="button" className="mt-1 min-h-9 text-xs font-medium text-violet-800 underline" onClick={() => setOpen(true)}>
                    এই কেসে মওকুফ করুন
                </button>
            )}
            {onWaive && open && (
                <div className="mt-2 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                        {WAIVE_REASONS.map((r) => (
                            <button key={r} type="button" onClick={() => setWhy(r)} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', why === r ? 'bg-violet-700 text-white ring-violet-700' : 'bg-white ring-line')}>
                                {r}
                            </button>
                        ))}
                    </div>
                    <Input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="কারণ লিখুন" aria-label="মওকুফের কারণ" />
                    <div className="grid grid-cols-2 gap-2">
                        <Button size="sm" variant="outline" onClick={() => setOpen(false)}>
                            না
                        </Button>
                        <Button size="sm" disabled={!why.trim()} onClick={() => (onWaive(why.trim()), setOpen(false))}>
                            মওকুফ — কারণসহ
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
