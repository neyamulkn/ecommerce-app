// Small mobile-first UI kit. Every control has a ≥44px touch target.
// "Page kit" pieces (PageHeader, StatusBadge, ChipTabs, EmptyState, LinkButton, CheckRow, InfoButton, StickyBar)
// are documented at the bottom of OVERLAYS_API.md.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, HelpCircle, Inbox } from 'lucide-react';
import { cx, digits } from '../lib/format';
import { useStore } from '../mock/store';
import { Popover, Menu as OverlayMenu } from './overlays/Popover';
import { GLOSSARY as G } from '../lib/glossary';

/** Current app language without crashing outside the store provider. */
const useLang = () => useStore()?.lang || 'bn';

const LINK_CLS =
    'inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 transition hover:bg-brand-50 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';

// type defaults to "button" so a Button inside a FormDrawer/form never submits by accident; pass type="submit" explicitly.
// variant="link" = text-style action ("সব দেখুন →") that still has a 44px tap height.
export function Button({ variant = 'primary', size = 'md', className, children, type = 'button', ...props }) {
    const styles = {
        primary: 'bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 shadow-sm',
        soft: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
        outline: 'border border-line bg-white text-ink hover:bg-slate-50',
        ghost: 'text-slate-600 hover:bg-slate-100',
        danger: 'bg-rose-600 text-white hover:bg-rose-700',
        amber: 'bg-amber-500 text-white hover:bg-amber-600',
        link: LINK_CLS,
    };
    const sizes = {
        // 44px touch target on phones; compact 36px on desktop (mouse).
        sm: 'h-11 sm:h-9 px-3 text-sm rounded-lg',
        md: 'h-11 px-4 text-[15px] rounded-xl',
        lg: 'h-13 px-5 text-base rounded-xl',
        icon: 'h-11 w-11 rounded-xl',
    };
    return (
        <button
            type={type}
            className={cx(
                'press inline-flex items-center justify-center gap-2 font-medium select-none disabled:opacity-40 disabled:pointer-events-none',
                styles[variant],
                variant === 'link' ? 'gap-1' : sizes[size],
                className,
            )}
            {...props}
        >
            {children}
        </button>
    );
}

export function Card({ className, children, ...props }) {
    return (
        <div className={cx('rounded-2xl border border-line bg-white shadow-card', className)} {...props}>
            {children}
        </div>
    );
}

export function Badge({ tone = 'slate', children, className }) {
    const tones = {
        slate: 'bg-slate-100 text-slate-700',
        green: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
        amber: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
        red: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
        blue: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
        brand: 'bg-brand-50 text-brand-800 ring-1 ring-brand-200',
        violet: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
    };
    return (
        <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>
            {children}
        </span>
    );
}

/* ---------- Status labels (Bangla first) ---------- */

/** key → { bn, en, tone }. Wording follows src/lib/glossary.js (GLOSSARY.md). Keys are lower-case; StatusBadge also accepts "Paid", "out-for-delivery", "In Stock" … */
export const STATUS_LABELS = {
    done: { bn: G.done.bn, en: 'Done', tone: 'green' },
    completed: { bn: G.done.bn, en: 'Completed', tone: 'green' },
    success: { bn: 'সফল', en: 'Success', tone: 'green' },
    active: { bn: 'চালু', en: 'Active', tone: 'green' },
    inactive: { bn: 'বন্ধ', en: 'Inactive', tone: 'slate' },
    trial: { bn: 'ট্রায়াল', en: 'Trial', tone: 'violet' },
    paid: { bn: G.paid.bn, en: 'Paid', tone: 'green' },
    partial: { bn: G.partial.bn, en: 'Partial', tone: 'amber' },
    unpaid: { bn: G.due.bn, en: 'Unpaid', tone: 'amber' },
    due: { bn: G.due.bn, en: 'Due', tone: 'amber' },
    overdue: { bn: 'দেরি হয়েছে', en: 'Overdue', tone: 'red' },
    urgent: { bn: 'জরুরি', en: 'Urgent', tone: 'red' },
    pending: { bn: 'অপেক্ষায়', en: 'Pending', tone: 'amber' },
    waiting: { bn: 'অপেক্ষায়', en: 'Waiting', tone: 'amber' },
    new: { bn: 'নতুন', en: 'New', tone: 'brand' },
    scheduled: { bn: 'সময় ঠিক', en: 'Scheduled', tone: 'blue' },
    quote: { bn: 'দাম পাঠানো', en: 'Quote', tone: 'violet' },
    accepted: { bn: 'নেওয়া হয়েছে', en: 'Accepted', tone: 'blue' },
    preparing: { bn: 'তৈরি হচ্ছে', en: 'Preparing', tone: 'blue' },
    ready: { bn: 'রেডি', en: 'Ready', tone: 'brand' },
    out: { bn: 'পথে', en: 'Out for delivery', tone: 'blue' },
    out_for_delivery: { bn: 'পথে', en: 'Out for delivery', tone: 'blue' },
    dispatched: { bn: 'পাঠানো হয়েছে', en: 'Dispatched', tone: 'blue' },
    received: { bn: 'পাওয়া গেছে', en: 'Received', tone: 'green' },
    delivered: { bn: 'পৌঁছেছে', en: 'Delivered', tone: 'green' },
    cancelled: { bn: 'বাতিল', en: 'Cancelled', tone: 'slate' },
    canceled: { bn: 'বাতিল', en: 'Cancelled', tone: 'slate' },
    void: { bn: 'বাতিল (Void)', en: 'Void', tone: 'slate' },
    draft: { bn: 'খসড়া', en: 'Draft', tone: 'slate' },
    submitted: { bn: 'জমা দেওয়া', en: 'Submitted', tone: 'blue' },
    issued: { bn: 'দেওয়া হয়েছে', en: 'Issued', tone: 'green' },
    approved: { bn: 'অনুমোদিত', en: 'Approved', tone: 'green' },
    verified: { bn: 'যাচাই করা', en: 'Verified', tone: 'green' },
    rejected: { bn: 'বাতিল করা', en: 'Rejected', tone: 'red' },
    failed: { bn: G.failed.bn, en: 'Failed', tone: 'red' },
    suspended: { bn: 'সাময়িক বন্ধ', en: 'Suspended', tone: 'red' },
    blocked: { bn: 'ব্লক', en: 'Blocked', tone: 'red' },
    locked: { bn: 'লক', en: 'Locked', tone: 'amber' },
    open: { bn: 'খোলা', en: 'Open', tone: 'blue' },
    closed: { bn: 'বন্ধ', en: 'Closed', tone: 'slate' },
    resolved: { bn: 'সমাধান হয়েছে', en: 'Resolved', tone: 'green' },
    refunded: { bn: G.refund.bn, en: 'Refunded', tone: 'violet' },
    returned: { bn: G.return.bn, en: 'Returned', tone: 'violet' },
    expired: { bn: G.expired.bn, en: 'Expired', tone: 'red' },
    expiring: { bn: G.expiring.bn, en: 'Expiring', tone: 'amber' },
    low: { bn: G.lowStock.bn, en: 'Low stock', tone: 'amber' },
    in_stock: { bn: 'স্টকে আছে', en: 'In stock', tone: 'green' },
    out_of_stock: { bn: G.outOfStock.bn, en: 'Out of stock', tone: 'red' },
    quarantine: { bn: G.quarantine.bn, en: 'Quarantine', tone: 'amber' },
    quarantined: { bn: G.quarantine.bn, en: 'Quarantined', tone: 'amber' },
    released: { bn: G.release.bn, en: 'Released', tone: 'green' },
    refund: { bn: G.refund.bn, en: 'Refund', tone: 'violet' },
    connected: { bn: 'যুক্ত', en: 'Connected', tone: 'green' },
    confirmed: { bn: 'কনফার্ম', en: 'Confirmed', tone: 'green' },
    booked: { bn: 'বুক হয়েছে', en: 'Booked', tone: 'blue' },
    in_progress: { bn: 'চলছে', en: 'In progress', tone: 'blue' },
    no_show: { bn: 'আসেননি', en: 'No show', tone: 'slate' },
    payment_pending: { bn: 'টাকা বাকি', en: 'Payment pending', tone: 'amber' },
};

const statusKey = (s) => String(s ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');

/** "paid" → "পেইড" (bn) / "Paid" (en); unknown keys come back as given. */
export const statusLabel = (status, lang = 'bn') => {
    const m = STATUS_LABELS[statusKey(status)];
    return m ? (lang === 'en' ? m.en : m.bn) : String(status ?? '');
};

/** <StatusBadge status="paid" /> → green "পেইড". Override with label / tone; `map` adds page-specific keys. */
export function StatusBadge({ status, label, tone, map, className }) {
    const lang = useLang();
    const key = statusKey(status);
    const m = map?.[key] || map?.[status] || STATUS_LABELS[key];
    const text = label ?? (m ? (lang === 'en' ? m.en || m.bn : m.bn) : String(status ?? ''));
    return (
        <Badge tone={tone || m?.tone || 'slate'} className={className}>
            {text}
        </Badge>
    );
}

/**
 * Page title, Bangla first. Old props (title, subtitle, actions) work unchanged.
 *   title    Bangla title (shown first)             en       optional English word (small, hidden when lang = 'en' → shown as title)
 *   subtitle one short line                         actions  secondary buttons (outline / ghost / link)
 *   primary  the ONE primary action: node, or { label, icon, onClick, to, disabled }
 */
export function PageHeader({ title, en, subtitle, actions, primary, className, children }) {
    const lang = useLang();
    const main = lang === 'en' && en ? en : title;
    const second = lang !== 'en' && en && en !== title ? en : null;
    let primaryNode = primary;
    if (primary && typeof primary === 'object' && !Array.isArray(primary) && 'label' in primary) {
        const { label, icon: Icon, onClick, to, disabled } = primary;
        const inner = (
            <>
                {Icon && <Icon className="h-4 w-4" />}
                {label}
            </>
        );
        primaryNode = to ? (
            <Link to={to} className="press inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[15px] font-medium text-white shadow-sm hover:bg-brand-800">
                {inner}
            </Link>
        ) : (
            <Button onClick={onClick} disabled={disabled}>
                {inner}
            </Button>
        );
    }
    return (
        <div className={cx('mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2', className)}>
            <div className="min-w-[12rem] flex-1">
                <h1 className="text-[1.45rem] leading-snug text-ink sm:text-[1.75rem]">
                    {main}
                    {second && <span className="ml-2 align-middle font-sans text-xs font-normal tracking-normal text-muted">{second}</span>}
                </h1>
                {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
                {children}
            </div>
            {(actions || primaryNode) && (
                <div className="flex flex-wrap items-center gap-2">
                    {actions}
                    {primaryNode}
                </div>
            )}
        </div>
    );
}

export function Stat({ label, value, hint, tone = 'default', icon: Icon, className }) {
    const tones = {
        default: 'text-ink',
        green: 'text-emerald-700',
        amber: 'text-amber-700',
        red: 'text-rose-700',
        brand: 'text-brand-700',
    };
    return (
        <Card className={cx('p-3.5 sm:p-4', className)}>
            <div className="flex items-center justify-between gap-2 text-[13px] text-muted">
                <span className="truncate">{label}</span>
                {Icon && <Icon className="h-4 w-4 shrink-0 text-slate-400" />}
            </div>
            <div className={cx('mt-1 text-xl font-semibold tabular-nums sm:text-2xl', tones[tone])}>{value}</div>
            {hint && <div className="mt-0.5 truncate text-xs text-muted">{hint}</div>}
        </Card>
    );
}

/*
 * Overlays (Popover, Menu, Drawer, Modal, confirmAsk, helpers) live in ./overlays — see UI_PATTERNS.md.
 * `Sheet` (old API: open, onClose, title, children, footer, wide) is a compatibility alias of Modal.
 */
export * from './overlays';

/**
 * `error` (text) shows a red line under the box and nudges it once (index.css .nudge) — say what to fix, never blame:
 * "নম্বরটা ১১ অঙ্কের হবে". Each new error text (or a new `errorKey`) nudges again.
 */
export function Field({ label, hint, error, errorKey, children, className }) {
    // the box is never re-mounted (focus and typing stay); the class is restarted in place
    const boxRef = useRef(null);
    useEffect(() => {
        const el = boxRef.current;
        if (!el || !error) return;
        el.classList.remove('nudge');
        void el.offsetWidth; // restart the animation
        el.classList.add('nudge');
    }, [error, errorKey]);
    return (
        <label className={cx('block', className)}>
            <span className="mb-1 block text-[13px] font-medium text-slate-700">{label}</span>
            <span ref={boxRef} className="block">
                {children}
            </span>
            {error ? <span className="mt-1 block text-xs font-medium text-rose-700">{error}</span> : hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
        </label>
    );
}

const inputCls =
    'h-11 w-full rounded-xl border border-line bg-white px-3 text-[15px] outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100';

export const Input = ({ className, ...p }) => <input className={cx(inputCls, className)} {...p} />;

export const Select = ({ className, children, ...p }) => (
    <select className={cx(inputCls, 'appearance-none bg-[length:16px] pr-8', className)} {...p}>
        {children}
    </select>
);

/** Pill tabs that scroll sideways on phones. */
export function Tabs({ tabs, value, onChange }) {
    return (
        <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {tabs.map((t) => (
                <button
                    key={t.value}
                    onClick={() => onChange(t.value)}
                    className={cx(
                        'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition',
                        value === t.value ? 'bg-ink text-white' : 'bg-white text-slate-600 ring-1 ring-line hover:bg-slate-50',
                    )}
                >
                    {t.label}
                    {t.count != null && (
                        <span className={cx('rounded-full px-1.5 text-xs', value === t.value ? 'bg-white/20' : 'bg-slate-100')}>
                            {digits(t.count)}
                        </span>
                    )}
                </button>
            ))}
        </div>
    );
}

const chipCls = (on) =>
    cx(
        'flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 transition whitespace-nowrap',
        on ? 'bg-ink text-white ring-ink' : 'bg-white text-slate-600 ring-line hover:bg-slate-50',
    );

/**
 * Filter / section chips: one row, scrolls sideways with a fade edge, extra items go into an "আরও" menu.
 *   items   [{ value, label, count?, icon? }]  (alias: tabs)       value / onChange(value)
 *   max     visible chips before "আরও" (default 4; Infinity = never)  wrap  wrap to new lines instead of scrolling
 *   moreLabel  text of the overflow chip (default "আরও" / "More")    bleed  edge-to-edge on phones (default true)
 */
export function ChipTabs({ items, tabs, value, onChange, max = 4, moreLabel, wrap = false, bleed = true, className, 'aria-label': ariaLabel }) {
    const lang = useLang();
    const list = items || tabs || [];
    const rowRef = useRef(null);
    const [edge, setEdge] = useState({ l: false, r: false });
    const overflow = list.length > max;
    const shown = overflow ? list.slice(0, max) : list;
    const rest = overflow ? list.slice(max) : [];
    const restActive = rest.find((i) => i.value === value);

    const measure = useCallback(() => {
        const el = rowRef.current;
        if (!el || wrap) return;
        const l = el.scrollLeft > 2;
        const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
        setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
    }, [wrap]);
    useEffect(() => {
        measure();
        const el = rowRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [measure, list.length]);

    const fade = edge.l || edge.r ? `linear-gradient(to right, ${edge.l ? 'transparent 0, #000 28px' : '#000 0'}, ${edge.r ? '#000 calc(100% - 28px), transparent 100%' : '#000 100%'})` : undefined;
    const chip = (t) => (
        <button key={t.value} type="button" aria-pressed={value === t.value} onClick={() => onChange?.(t.value)} className={chipCls(value === t.value)}>
            {t.icon && <t.icon className="h-4 w-4" />}
            {t.label}
            {t.count != null && <span className={cx('rounded-full px-1.5 text-xs tabular-nums', value === t.value ? 'bg-white/20' : 'bg-slate-100')}>{digits(t.count)}</span>}
        </button>
    );
    return (
        <div
            ref={rowRef}
            role="group"
            aria-label={ariaLabel}
            onScroll={measure}
            style={fade ? { maskImage: fade, WebkitMaskImage: fade } : undefined}
            className={cx('mb-3 flex gap-2 py-0.5', wrap ? 'flex-wrap' : 'no-scrollbar overflow-x-auto', !wrap && bleed && '-mx-4 px-4 sm:mx-0 sm:px-0', className)}
        >
            {shown.map(chip)}
            {rest.length > 0 && (
                <OverlayMenu
                    title={moreLabel || (lang === 'en' ? 'More' : 'আরও')}
                    items={rest.map((t) => ({ key: String(t.value), label: t.label, icon: t.icon, hint: t.count != null ? digits(t.count) : undefined, checked: value === t.value, onSelect: () => onChange?.(t.value) }))}
                    trigger={({ ref, props, open }) => (
                        <button ref={ref} type="button" {...props} aria-expanded={open} className={chipCls(!!restActive)}>
                            {restActive ? restActive.label : moreLabel || (lang === 'en' ? 'More' : 'আরও')}
                            {!restActive && <span className="rounded-full bg-slate-100 px-1.5 text-xs">+{digits(rest.length, lang)}</span>}
                            <ChevronDown className="h-4 w-4" />
                        </button>
                    )}
                />
            )}
        </div>
    );
}

export function Segmented({ options, value, onChange, className }) {
    return (
        <div className={cx('grid gap-1 rounded-xl bg-slate-100 p-1', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
            {options.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    onClick={() => onChange(o.value)}
                    className={cx(
                        'h-11 sm:h-9 rounded-lg text-sm font-medium transition',
                        value === o.value ? 'bg-white text-ink shadow-sm' : 'text-slate-500',
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

export function QtyStepper({ value, onChange, min = 1, size = 'md' }) {
    const sm = size === 'sm'; // sm = 40px for short popups (out-of-stock form)
    return (
        <div className={cx('flex items-center overflow-hidden rounded-xl border border-line bg-white', sm ? 'h-10' : 'h-12')}>
            <button type="button" className={cx('h-full text-slate-600 active:bg-slate-100', sm ? 'w-10 text-xl' : 'w-12 text-2xl')} onClick={() => onChange(Math.max(min, value - 1))}>
                −
            </button>
            <input
                inputMode="numeric"
                className={cx('h-full w-full min-w-0 text-center font-semibold tabular-nums outline-none', sm ? 'text-base' : 'text-lg')}
                value={value}
                onChange={(e) => onChange(Math.max(0, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)))}
            />
            <button type="button" className={cx('h-full text-slate-600 active:bg-slate-100', sm ? 'w-10 text-xl' : 'w-12 text-2xl')} onClick={() => onChange(value + 1)}>
                +
            </button>
        </div>
    );
}

/**
 * Small −/+ for list rows (order book, buy list): at 1 the − becomes a red ✕ that removes the row (onChange(0)),
 * so no separate delete button is needed.
 */
export function MiniStepper({ value, onChange, label }) {
    const en = useLang() === 'en';
    const btn = 'grid h-10 w-10 place-items-center text-xl text-slate-600 active:bg-slate-100';
    return (
        <div className="flex h-10 items-center overflow-hidden rounded-xl border border-line bg-white">
            <button type="button" className={btn} onClick={() => onChange(value - 1)} aria-label={value <= 1 ? (en ? 'Remove' : 'বাদ দিন') : en ? 'Less' : 'কম'}>
                {value <= 1 ? <span className="text-base font-semibold text-rose-600">✕</span> : '−'}
            </button>
            <input inputMode="numeric" className="h-full w-11 min-w-0 bg-transparent text-center font-semibold tabular-nums outline-none" value={value} onChange={(e) => onChange(parseInt(e.target.value.replace(/\D/g, '') || '0', 10) || 1)} aria-label={label || (en ? 'Quantity' : 'পরিমাণ')} />
            <button type="button" className={btn} onClick={() => onChange(value + 1)} aria-label={en ? 'More' : 'বেশি'}>
                +
            </button>
        </div>
    );
}

/**
 * The standard empty state: friendly icon + title + one line + ONE action.
 *   icon (Lucide, default Inbox) · title · text · tone ('brand'|'amber'|'slate') · compact (less padding)
 *   action  any node, OR actionLabel + onAction / to (renders a primary Button / Link)
 */
export function EmptyState({ icon: Icon = Inbox, title, text, action, actionLabel, onAction, to, tone = 'brand', compact, className }) {
    const tones = { brand: 'bg-brand-50 text-brand-700', amber: 'bg-amber-50 text-amber-700', slate: 'bg-slate-100 text-slate-500' };
    let act = action;
    if (!act && actionLabel) {
        act = to ? (
            <Link to={to} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[15px] font-medium text-white shadow-sm hover:bg-brand-800">
                {actionLabel}
            </Link>
        ) : (
            <Button onClick={onAction}>{actionLabel}</Button>
        );
    }
    return (
        <div className={cx('grid place-items-center px-6 text-center', compact ? 'py-6' : 'py-12', className)}>
            {Icon && (
                <span className={cx('grid place-items-center rounded-2xl', compact ? 'h-12 w-12' : 'h-14 w-14', tones[tone] || tones.brand)}>
                    <Icon className={compact ? 'h-6 w-6' : 'h-7 w-7'} />
                </span>
            )}
            {title && <div className="mt-3 text-[15px] font-semibold">{title}</div>}
            {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
            {act && <div className="mt-4">{act}</div>}
        </div>
    );
}

/** Old name — same props (icon, title, text, action); now renders the standard EmptyState. */
export function Empty({ icon, title, text, action, ...rest }) {
    return <EmptyState icon={icon || Inbox} title={title} text={text} action={action} tone="slate" {...rest} />;
}

/** Text-style link/action with a 44px tap height: <LinkButton to="/x" arrow>সব দেখুন</LinkButton>. */
export function LinkButton({ to, href, arrow, className, children, type = 'button', ...props }) {
    const inner = (
        <>
            {children}
            {arrow && <ChevronRight className="h-4 w-4 shrink-0" />}
        </>
    );
    const cls = cx(LINK_CLS, className);
    if (to)
        return (
            <Link to={to} className={cls} {...props}>
                {inner}
            </Link>
        );
    if (href)
        return (
            <a href={href} className={cls} {...props}>
                {inner}
            </a>
        );
    return (
        <button type={type} className={cx(cls, 'disabled:pointer-events-none disabled:opacity-40')} {...props}>
            {inner}
        </button>
    );
}

/**
 * Whole-row checkbox (or radio) with a 44px target: <CheckRow checked={on} onChange={setOn} label="প্রিন্ট" hint="২টি লেবেল" />.
 * onChange(checked, event). `right` = trailing node (price, badge). `radio` + `name` + `value` for radio groups.
 */
export function CheckRow({ checked, onChange, label, hint, right, disabled, radio, name, value, className, children }) {
    return (
        <label
            className={cx(
                'flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-slate-50',
                checked && 'bg-brand-50/60',
                disabled && 'pointer-events-none opacity-50',
                className,
            )}
        >
            <input
                type={radio ? 'radio' : 'checkbox'}
                className="h-5 w-5 shrink-0 accent-brand-700"
                checked={!!checked}
                disabled={disabled}
                name={name}
                value={value}
                onChange={(e) => onChange?.(e.target.checked, e)}
            />
            <span className="min-w-0 flex-1">
                <span className="block text-[15px]">{label ?? children}</span>
                {hint && <span className="block text-xs text-muted">{hint}</span>}
            </span>
            {right}
        </label>
    );
}

/** 44px "?" button that opens a small explanation popover: <InfoButton title="WAC কী?">গড় কেনা দাম…</InfoButton>. */
export function InfoButton({ title, label, children, placement = 'bottom-start', width = 300, className }) {
    const lang = useLang();
    return (
        <Popover
            title={title}
            placement={placement}
            width={width}
            trigger={({ ref, props, open }) => (
                <button
                    ref={ref}
                    type="button"
                    {...props}
                    aria-expanded={open}
                    aria-label={label || title || (lang === 'en' ? 'More info' : 'ব্যাখ্যা')}
                    className={cx('inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600', className)}
                >
                    <HelpCircle className="h-[18px] w-[18px]" />
                </button>
            )}
        >
            <div className="text-sm leading-relaxed text-slate-700">{children}</div>
        </Popover>
    );
}

/**
 * Bottom action bar on phones (sits above the bottom nav), normal block on desktop.
 * Declares data-sticky-bar, so AppShell flattens its raised centre button and other floating buttons hide.
 *   desktop: 'static' (default, inline at the end of the page) | 'sticky' (card stuck to the bottom of the content)
 */
export function StickyBar({ children, className, desktop = 'static', ...props }) {
    return (
        <>
            <div aria-hidden="true" className="h-16 lg:hidden" />
            <div
                data-sticky-bar=""
                className={cx(
                    'fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white/95 px-4 py-2 backdrop-blur',
                    desktop === 'sticky' ? 'lg:sticky lg:bottom-0 lg:mt-4 lg:rounded-2xl lg:border' : 'lg:static lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none',
                    className,
                )}
                {...props}
            >
                <div className="mx-auto flex max-w-[1400px] items-center gap-2">{children}</div>
            </div>
        </>
    );
}

export function SectionTitle({ children, action }) {
    return (
        <div className="mb-2 mt-1 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold">{children}</h3>
            {action}
        </div>
    );
}

/* ============================ Page-level helpers ============================ */

/**
 * PageActions — a page's shortcut buttons in ONE place (the PageHeader), never a row of their own.
 *   items   [{ label, icon, to | onClick, show? }]  → "কাজ ▾" menu (show === false hides one)
 *   primary optional main item shown as a button next to the menu (same shape)
 *   inline  how many items show as buttons on a wide screen before the menu (phone: always the menu)
 * Use:  <PageHeader … actions={<PageActions primary={…} items={…} />} />
 */
export function PageActions({ items = [], primary, inline = 0, label }) {
    const lang = useLang();
    const list = items.filter((x) => x && x.show !== false);
    const btn = (x, main) => {
        const cls = main
            ? 'press inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[15px] font-medium text-white shadow-sm hover:bg-brand-800'
            : 'inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-medium hover:bg-slate-50';
        const inner = (
            <>
                {x.icon && <x.icon className={cx('h-4 w-4', !main && 'text-brand-700')} />}
                {x.label}
            </>
        );
        return x.to ? (
            <Link key={x.label} to={x.to} className={cls}>
                {inner}
            </Link>
        ) : (
            <button key={x.label} type="button" onClick={x.onClick} className={cls}>
                {inner}
            </button>
        );
    };
    const wide = list.slice(0, inline);
    const menuItems = (rest) => rest.map((x) => ({ key: x.label, label: x.label, icon: x.icon, to: x.to, onSelect: x.onClick }));
    const title = label || (lang === 'en' ? 'Actions' : 'কাজ');
    const trigger = ({ ref, props, open }) => (
        <button ref={ref} type="button" {...props} aria-expanded={open} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-medium hover:bg-slate-50">
            {title}
            <ChevronDown className="h-4 w-4" />
        </button>
    );
    return (
        <div className="flex items-center gap-2">
            {/* wide screen: a few as buttons, the rest in the menu */}
            {wide.length > 0 && <div className="hidden items-center gap-2 lg:flex">{wide.map((x) => btn(x))}</div>}
            {list.length > wide.length && (
                <span className={cx(wide.length && 'hidden lg:inline-flex')}>
                    <OverlayMenu title={title} items={menuItems(list.slice(inline))} trigger={trigger} />
                </span>
            )}
            {/* phone: one menu with everything */}
            {wide.length > 0 && (
                <span className="lg:hidden">
                    <OverlayMenu title={title} items={menuItems(list)} trigger={trigger} />
                </span>
            )}
            {primary && btn(primary, true)}
        </div>
    );
}

/**
 * SubTabs — the SECOND level inside a tab (underlined text, not chips), so two chip rows never stack.
 * items [{ value, label, count? }]. Scrolls sideways on a phone.
 */
export function SubTabs({ items = [], value, onChange, className, 'aria-label': ariaLabel }) {
    return (
        <div role="tablist" aria-label={ariaLabel} className={cx('no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0', !/\bmb-/.test(className || '') && 'mb-3', className)}>
            {items.map((t) => {
                const on = value === t.value;
                return (
                    <button
                        key={t.value}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => onChange?.(t.value)}
                        className={cx('-mb-px flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition', on ? 'border-brand-700 text-brand-800' : 'border-transparent text-slate-500 hover:text-ink')}
                    >
                        {t.label}
                        {t.count != null && t.count !== '' && <span className={cx('rounded-full px-1.5 text-xs tabular-nums', on ? 'bg-brand-50 text-brand-800' : 'bg-slate-100')}>{digits(t.count)}</span>}
                    </button>
                );
            })}
        </div>
    );
}

// Paging: usePaged / ShowMore were removed 2026-11-23 — every list pages through core's DataTablePagination
// (`@backend/components/table/DataTablePagination`) with lib/useLocalTable.js. Rule: docs/cross/tables-filters.md.

/**
 * ChoiceMenu — one small "label: value ▾" button for a single-choice filter (period, status, outlet…).
 * Use it instead of another chip row when a screen already has tabs.
 *   options [{ value, label, count? }]   label  short name shown before the value (optional)
 */
export function ChoiceMenu({ options = [], value, onChange, label, className }) {
    const cur = options.find((o) => o.value === value) || options[0];
    const changed = cur && options[0] && cur.value !== options[0].value;
    return (
        <OverlayMenu
            title={label}
            placement="bottom-start"
            items={options.map((o) => ({ key: String(o.value), label: o.label, hint: o.count != null ? digits(o.count) : undefined, checked: o.value === value, onSelect: () => onChange?.(o.value) }))}
            trigger={({ ref, props, open }) => (
                <button
                    ref={ref}
                    type="button"
                    {...props}
                    aria-expanded={open}
                    className={cx('inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border px-3 text-sm', changed ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-slate-700 hover:bg-slate-50', className)}
                >
                    {label && <span className="text-muted">{label}:</span>}
                    <span className="font-medium">{cur?.label}</span>
                    <ChevronDown className="h-4 w-4" />
                </button>
            )}
        />
    );
}

/**
 * ScrollRow — a sideways row (chips, categories) with ‹ › buttons that show only when there is more on that side.
 * Mouse wheel also scrolls it (ui/HScroll.jsx, site-wide). Phones swipe.
 */
export function ScrollRow({ children, className, label }) {
    const en = useLang() === 'en';
    const ref = useRef(null);
    const [edge, setEdge] = useState({ l: false, r: false });
    const measure = useCallback(() => {
        const el = ref.current;
        if (!el) return;
        const l = el.scrollLeft > 2;
        const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
        setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
    }, []);
    useEffect(() => {
        measure();
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [measure]);
    const go = (dir) => ref.current?.scrollBy({ left: dir * Math.max(160, ref.current.clientWidth * 0.7), behavior: 'smooth' });
    const arrow = (dir) => (
        <button
            type="button"
            onClick={() => go(dir)}
            aria-label={dir < 0 ? (en ? 'Scroll back' : 'আগের দিকে') : en ? 'Scroll forward' : 'পরের দিকে'}
            className={cx(
                // hidden until the mouse is over the row (or a key focuses it); see-through; never on touch screens (they swipe)
                'absolute top-1/2 z-[1] grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/70 text-slate-600 opacity-0 backdrop-blur-sm transition-opacity hover:bg-white focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden',
                dir < 0 ? 'left-0' : 'right-0',
            )}
        >
            <ChevronRight className={cx('h-4 w-4', dir < 0 && 'rotate-180')} />
        </button>
    );
    const fade = edge.l || edge.r ? `linear-gradient(to right, ${edge.l ? 'transparent 0, #000 40px' : '#000 0'}, ${edge.r ? '#000 calc(100% - 40px), transparent 100%' : '#000 100%'})` : undefined;
    return (
        <div className={cx('group relative', className)}>
            <div ref={ref} onScroll={measure} role="group" aria-label={label} className="no-scrollbar flex gap-1.5 overflow-x-auto" style={fade ? { maskImage: fade, WebkitMaskImage: fade } : undefined}>
                {children}
            </div>
            {edge.l && arrow(-1)}
            {edge.r && arrow(1)}
        </div>
    );
}
