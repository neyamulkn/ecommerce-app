// Agent F — small shared pieces for P&L, Finance, Reports, Assistant, Planner.

import { useState } from 'react';
import { ChevronDown, Info, TrendingDown, TrendingUp } from 'lucide-react';
import { useStore } from '../../mock/store';
import { accountFor } from '../../mock/slices/pharmacyStock';
import { Input, Select, Modal, Button, ChipTabs, confirmAsk } from '../../ui/kit';
import { taka, cx, digits, fmtNum } from '../../lib/format';
import { PRESETS, rangeFor, prevRange, rangeLabel, dkey, today0, addDays } from './F_engine';

export const tk = (n) => {
    const v = Math.round(n || 0);
    return v < 0 ? `−${taka(-v)}` : taka(v);
};

/** Period chips (+ custom dates) and optional outlet picker. Returns nothing; parent owns state. */
export function PeriodBar({ preset, onPreset, custom, onCustom, outlet, onOutlet, presets = PRESETS, className }) {
    const { L, stk_outlets = [] } = useStore();
    const r = rangeFor(preset, custom);
    return (
        <div className={cx('mb-4 space-y-2', className)}>
            <ChipTabs
                aria-label={L('সময়কাল', 'Period')}
                value={preset}
                onChange={onPreset}
                max={4}
                items={presets.map((p) => ({ value: p.value, label: L(p.bn, p.en) }))}
            />
            <div className="flex flex-wrap items-center gap-2">
                {preset === 'custom' ? (
                    <>
                        <Input type="date" className="w-auto flex-1 sm:flex-none" value={custom?.from || r.from} max={dkey(today0())} onChange={(e) => onCustom({ ...custom, from: e.target.value, to: custom?.to || r.to })} />
                        <span className="text-muted">—</span>
                        <Input type="date" className="w-auto flex-1 sm:flex-none" value={custom?.to || r.to} max={dkey(today0())} onChange={(e) => onCustom({ ...custom, to: e.target.value, from: custom?.from || r.from })} />
                    </>
                ) : (
                    <span className="text-sm text-muted">{digits(rangeLabel(r))}</span>
                )}
                {onOutlet && stk_outlets.filter((o) => o.type !== 'warehouse').length > 1 && (
                    <Select className="ml-auto w-auto min-w-40" value={outlet} onChange={(e) => onOutlet(e.target.value)} aria-label={L('আউটলেট', 'Outlet')}>
                        <option value="all">{L('সব আউটলেট', 'All outlets')}</option>
                        {stk_outlets
                            .filter((o) => o.type !== 'warehouse')
                            .map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.name}
                                </option>
                            ))}
                    </Select>
                )}
            </div>
        </div>
    );
}

/** Hook: preset + custom range + previous range. */
export function usePeriod(initial = 'today') {
    const [preset, setPreset] = useState(initial);
    const [custom, setCustom] = useState({ from: dkey(addDays(today0(), -6)), to: dkey(today0()) });
    const range = rangeFor(preset, custom);
    const prev = prevRange(preset, range);
    return { preset, setPreset, custom, setCustom, range, prev };
}

/** ▲ 12% / ▼ 8% chip. goodUp=false for costs. */
export function Delta({ cur, prev, goodUp = true, className }) {
    if (!prev && !cur) return null;
    const d = cur - prev;
    const p = prev ? (d / Math.abs(prev)) * 100 : null;
    if (Math.abs(d) < 1) return <Same className={className} />;
    const good = goodUp ? d > 0 : d < 0;
    const Icon = d > 0 ? TrendingUp : TrendingDown;
    return (
        <span className={cx('inline-flex items-center gap-0.5 text-xs font-medium tabular-nums', good ? 'text-emerald-700' : 'text-rose-700', className)}>
            <Icon className="h-3.5 w-3.5" />
            {/* a tiny base gives "৭,২৬৫%" — nobody reads that; show the taka difference instead */}
            {p == null || Math.abs(p) > 300 ? tk(Math.abs(d)) : `${fmtNum(Math.abs(p), { decimals: 0 })}%`}
        </span>
    );
}

function Same({ className }) {
    const { L } = useStore();
    return <span className={cx('text-xs text-muted', className)}>{L('সমান', 'Same')}</span>;
}

/** One-line plain-Bangla explanation behind a small (i). 44px tap target. */
export function Explain({ text }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={(e) => (e.preventDefault(), e.stopPropagation(), setOpen((v) => !v))} aria-expanded={open} className="-my-2 inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100" aria-label="ব্যাখ্যা">
                <Info className="h-4 w-4" />
            </button>
            {open && <span className="block w-full basis-full pt-0.5 text-xs font-normal text-muted">{text}</span>}
        </>
    );
}

/** Statement row; children (details) expand on tap. */
export function StatRow({ label, value, sign, prev, hint, strong, tone, goodUp = true, children, sub }) {
    const [open, setOpen] = useState(false);
    const can = !!children;
    return (
        <div className={cx('border-b border-line last:border-0', strong && 'bg-slate-50/70')}>
            <div role={can ? 'button' : undefined} onClick={() => can && setOpen((v) => !v)} className={cx('flex min-h-12 flex-wrap items-center gap-x-2 px-3 py-2', can && 'cursor-pointer')}>
                <span className="w-4 shrink-0 text-center text-slate-400">{sign}</span>
                <span className={cx('min-w-0 flex-1 text-[15px]', strong && 'font-semibold')}>
                    {label}
                    {sub && <span className="ml-1 text-xs text-muted">{sub}</span>}
                </span>
                {hint && <Explain text={hint} />}
                <span className="flex shrink-0 flex-col items-end">
                    <span className={cx('tabular-nums', strong ? 'text-lg font-semibold' : 'font-medium', tone === 'green' && 'text-emerald-700', tone === 'red' && 'text-rose-700')}>{tk(value)}</span>
                    {prev != null && (
                        <span className="flex items-center gap-1 text-[11px] text-muted">
                            আগে {tk(prev)} <Delta cur={value} prev={prev} goodUp={goodUp} />
                        </span>
                    )}
                </span>
                {can && <ChevronDown className={cx('h-4 w-4 shrink-0 text-slate-400 transition', open && 'rotate-180')} />}
            </div>
            {can && open && <div className="px-3 pb-3 pl-9">{children}</div>}
        </div>
    );
}

/** Horizontal bars, mobile friendly. rows: [{ label, value, sub? }] */
export function Bars({ rows, fmt = tk, tone = 'bg-brand-600', empty = 'ডেটা নেই' }) {
    const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
    return (
        <ul className="space-y-2.5">
            {rows.map((r) => (
                <li key={r.label} className="text-sm">
                    <div className="mb-0.5 flex justify-between gap-2">
                        <span className="min-w-0 truncate">{r.label}</span>
                        <span className="shrink-0 tabular-nums font-medium">{fmt(r.value)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div className={cx('h-full rounded-full', r.value < 0 ? 'bg-rose-400' : tone)} style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} />
                    </div>
                    {r.sub && <div className="mt-0.5 text-xs text-muted">{r.sub}</div>}
                </li>
            ))}
            {!rows.length && <li className="py-4 text-center text-sm text-muted">{empty}</li>}
        </ul>
    );
}

/** Tiny SVG sparkline. */
export function Spark({ values, w = 84, h = 26, tone = '#0f766e' }) {
    if (!values?.length) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * (w - 2) + 1},${h - 2 - ((v - min) / span) * (h - 4)}`).join(' ');
    const up = values[values.length - 1] >= values[0];
    return (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden>
            <polyline points={pts} fill="none" stroke={up ? tone : '#e11d48'} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
    );
}

/** Big chip-style picker (≥44px). options: [{ value, label }] */
export function ChipPick({ options, value, onChange, className }) {
    return (
        <div className={cx('flex flex-wrap gap-2', className)}>
            {options.map((o) => (
                <button key={o.value} type="button" onClick={() => onChange(o.value)} className={cx('min-h-11 rounded-xl px-3.5 text-sm font-medium ring-1 transition', value === o.value ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

/** "কোথা থেকে / কোথায়" — the shop's own money accounts that are turned on (Settings → টাকার অ্যাকাউন্ট). */
export function AccountPick({ value, onChange, exclude, className }) {
    const { stk_accounts = [] } = useStore();
    const list = [...stk_accounts].filter((a) => a.active !== false && a.id !== exclude).sort((a, b) => (a.id === 'cash' ? -1 : b.id === 'cash' ? 1 : 0));
    // an old payment word ("Cash", "Bank") or an account not in this list → highlight the account it lands in
    const sel = list.some((a) => a.id === value) ? value : accountFor(value, list);
    return <ChipPick className={className} value={sel} onChange={onChange} options={list.map((a) => ({ value: a.id, label: a.name }))} />;
}
/** id → the shop's own account name. */
export function useAccName() {
    const { stk_accounts = [] } = useStore();
    return (id) => stk_accounts.find((a) => a.id === id)?.name || { cash: 'ক্যাশ', bank: 'ব্যাংক', bkash: 'বিকাশ', nagad: 'নগদ', rocket: 'রকেট' }[id] || id;
}

/** Promise<boolean> "Are you sure?" (confirmAsk) — same words as <Confirm>. Prefer this in new code. */
export const askSure = ({ title, text, okLabel = 'হ্যাঁ, করুন', danger = true }) => confirmAsk({ title, body: text, confirmText: okLabel, cancelText: 'না', tone: danger ? 'danger' : 'default' });

/**
 * @deprecated controlled "Are you sure?" kept for Planner (other owner). It is a small Modal (no outside-click close).
 * New code: `if (await askSure({...})) …` / confirmAsk.
 */
export function Confirm({ open, title, text, okLabel = 'হ্যাঁ, করুন', danger = true, onOk, onClose }) {
    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            mobile="sheet"
            footer={
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="lg" onClick={onClose}>
                        না
                    </Button>
                    <Button
                        variant={danger ? 'danger' : 'primary'}
                        size="lg"
                        onClick={() => {
                            onOk();
                            onClose();
                        }}
                    >
                        {okLabel}
                    </Button>
                </div>
            }
        >
            <p className="text-[15px] text-slate-700">{text}</p>
        </Modal>
    );
}

/** Amount input that returns a number. */
export function MoneyInput({ value, onChange, placeholder = '0', autoFocus }) {
    return (
        <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-slate-400">৳</span>
            <Input inputMode="decimal" autoFocus={autoFocus} className="h-13 pl-8 text-xl font-semibold tabular-nums" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} />
        </div>
    );
}
