// Composed overlay helpers — use these instead of re-building patterns per page (see UI_PATTERNS.md).
// FormPopover · FilterPopover · DatePopover · DetailDrawer · FormDrawer · ActionMenu · ReviewModal · PinModal / PinForm · useUndoToast

import { useId, useState } from 'react';
import { CalendarDays, ChevronDown, Filter, MoreHorizontal, ShieldCheck } from 'lucide-react';
import { useStore } from '../../mock/store';
import { MANAGER_PIN } from '../../mock/slices/pharmacySales';
import { cx, getFormatLang, lx } from '../../lib/format';
import { Badge, Button, Input } from '../kit';
import { Popover, Menu } from './Popover';
import { Drawer, Modal, closeIfClean } from './Panels';
import { confirmAsk } from './Confirm';

const CHIP = 'min-h-11 rounded-full px-3 text-sm ring-1 transition';
const CHIP_ON = 'bg-brand-700 text-white ring-brand-700';
const CHIP_OFF = 'bg-white text-slate-700 ring-line hover:bg-slate-50';
const call = (x, arg) => (typeof x === 'function' ? x(arg) : x);

/* =============================== FormPopover =============================== */

/**
 * 1–3 field edit next to its trigger. Enter (outside a textarea) = save. onSave(close) → return false to stay open.
 * Pass every Popover prop through (trigger | anchor, open / onOpenChange, placement, returnFocus …).
 */
export function FormPopover({ children, onSave, saveText = lx('সেভ করুন', 'Save'), cancelText = lx('বাতিল', 'Cancel'), saveDisabled = false, saveTone = 'primary', footerNote, width = 300, ...pop }) {
    return (
        <Popover
            width={width}
            {...pop}
            footer={({ close }) => {
                const save = async () => {
                    if (saveDisabled) return;
                    const r = await onSave?.(close);
                    if (r !== false) close();
                };
                return (
                    <div className="space-y-1.5">
                        {footerNote}
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" className="h-11 flex-1" onClick={close}>
                                {cancelText}
                            </Button>
                            <Button type="button" variant={saveTone} size="sm" className="h-11 flex-[1.6]" disabled={saveDisabled} onClick={save} data-popover-save>
                                {saveText}
                            </Button>
                        </div>
                    </div>
                );
            }}
        >
            {(api) => (
                <div
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') {
                            e.preventDefault();
                            e.currentTarget.closest('[data-overlay-panel]')?.querySelector('[data-popover-save]')?.click();
                        }
                    }}
                >
                    {call(children, api)}
                </div>
            )}
        </Popover>
    );
}

/* =============================== FilterPopover =============================== */

/**
 * groups: [{ key, label, type: 'chips' (many) | 'radio' (one) | 'checks' (many, list), options: [{ value, label, count }] }]
 * value: { [key]: array (chips/checks) | value (radio) } · onChange(next) on "প্রয়োগ" / "সব মুছুন".
 * Trigger shows the active count. Custom trigger: trigger={({ ref, props, open, count }) => …}.
 */
export function FilterPopover({ groups = [], value = {}, onChange, label = getFormatLang() === 'en' ? 'Filter' : 'ফিল্টার', trigger, title = getFormatLang() === 'en' ? 'Filter' : 'ফিল্টার', placement = 'bottom-end', width = 320, ...pop }) {
    const [draft, setDraft] = useState(value);
    const count = countActive(value);
    const toggle = (g, v) =>
        setDraft((d) => {
            if (g.type === 'radio') return { ...d, [g.key]: d[g.key] === v ? undefined : v };
            const cur = Array.isArray(d[g.key]) ? d[g.key] : [];
            return { ...d, [g.key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
        });
    const on = (g, v) => (g.type === 'radio' ? draft[g.key] === v : (draft[g.key] || []).includes?.(v));
    return (
        <Popover
            title={title}
            width={width}
            placement={placement}
            onOpenChange={(o) => o && setDraft(value)}
            trigger={
                trigger
                    ? (t) => trigger({ ...t, count })
                    : ({ ref, props, open }) => (
                          <button ref={ref} {...props} type="button" className={cx('flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ring-1', count ? 'bg-brand-50 text-brand-800 ring-brand-200' : 'bg-white ring-line hover:bg-slate-50', open && 'ring-2 ring-brand-500')}>
                              <Filter className="h-4 w-4" /> {label}
                              {count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-700 px-1 text-[11px] font-bold text-white">{count}</span>}
                          </button>
                      )
            }
            footer={({ close }) => (
                <div className="flex gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-11 flex-1"
                        onClick={() => {
                            setDraft({});
                            onChange?.({});
                            close();
                        }}
                    >
                        {lx('সব মুছুন', 'Clear all')}
                    </Button>
                    <Button
                        size="sm"
                        className="h-11 flex-[1.6]"
                        onClick={() => {
                            onChange?.(draft);
                            close();
                        }}
                    >
                        {lx('প্রয়োগ করুন', 'Apply')}
                    </Button>
                </div>
            )}
            {...pop}
        >
            <div className="space-y-3">
                {groups.map((g) => (
                    <fieldset key={g.key}>
                        <legend className="mb-1.5 text-[12px] font-semibold text-slate-600">{g.label}</legend>
                        {g.type === 'checks' ? (
                            <div className="space-y-0.5">
                                {g.options.map((o) => (
                                    <label key={o.value} className="flex min-h-11 items-center gap-2.5 rounded-lg px-1 text-sm hover:bg-slate-50">
                                        <input type="checkbox" className="h-5 w-5" checked={!!on(g, o.value)} onChange={() => toggle(g, o.value)} />
                                        <span className="min-w-0 flex-1">{o.label}</span>
                                        {o.count != null && <span className="text-xs text-muted">{o.count}</span>}
                                    </label>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-wrap gap-1.5" role={g.type === 'radio' ? 'radiogroup' : 'group'}>
                                {g.options.map((o) => (
                                    <button key={o.value} type="button" role={g.type === 'radio' ? 'radio' : undefined} aria-checked={g.type === 'radio' ? !!on(g, o.value) : undefined} aria-pressed={g.type !== 'radio' ? !!on(g, o.value) : undefined} onClick={() => toggle(g, o.value)} className={cx(CHIP, on(g, o.value) ? CHIP_ON : CHIP_OFF)}>
                                        {o.label}
                                        {o.count != null && <span className="ml-1 opacity-70">{o.count}</span>}
                                    </button>
                                ))}
                            </div>
                        )}
                    </fieldset>
                ))}
            </div>
        </Popover>
    );
}

export function countActive(value = {}) {
    return Object.values(value).reduce((a, v) => a + (Array.isArray(v) ? v.length : v != null && v !== '' ? 1 : 0), 0);
}

/* =============================== DatePopover =============================== */

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const DATE_PRESETS = [
    { value: 'today', get label() { return lx('আজ', 'Today'); } },
    { value: 'yesterday', get label() { return lx('গতকাল', 'Yesterday'); } },
    { value: 'week', get label() { return lx('এই সপ্তাহ', 'This week'); } },
    { value: 'month', get label() { return lx('এই মাস', 'This month'); } },
    { value: 'custom', get label() { return lx('কাস্টম', 'Custom'); } },
];

/** { from, to } (yyyy-mm-dd, inclusive) for a preset. Week starts Saturday (Bangladesh). */
export function dateRangeOf(preset, now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (preset === 'yesterday') {
        d.setDate(d.getDate() - 1);
        return { from: iso(d), to: iso(d) };
    }
    if (preset === 'week') {
        const s = new Date(d);
        s.setDate(d.getDate() - ((d.getDay() + 1) % 7));
        return { from: iso(s), to: iso(d) };
    }
    if (preset === 'month') return { from: iso(new Date(d.getFullYear(), d.getMonth(), 1)), to: iso(d) };
    return { from: iso(d), to: iso(d) };
}

export function dateLabel(value) {
    if (!value) return lx('তারিখ', 'Date');
    if (value.preset && value.preset !== 'custom') return DATE_PRESETS.find((p) => p.value === value.preset)?.label || lx('তারিখ', 'Date');
    return value.from && value.to ? (value.from === value.to ? value.from : `${value.from} – ${value.to}`) : lx('কাস্টম', 'Custom');
}

/**
 * value: { preset: 'today'|'yesterday'|'week'|'month'|'custom', from, to } · onChange(next) — presets apply at once,
 * custom applies on "প্রয়োগ". single: pick one date (no range). presets: override the list.
 */
export function DatePopover({ value, onChange, presets = DATE_PRESETS, single = false, trigger, title = lx('তারিখ', 'Date'), placement = 'bottom-start', ...pop }) {
    const [custom, setCustom] = useState(() => ({ from: value?.from || iso(new Date()), to: value?.to || iso(new Date()) }));
    return (
        <Popover
            title={title}
            width={300}
            placement={placement}
            trigger={
                trigger ||
                (({ ref, props, open }) => (
                    <button ref={ref} {...props} type="button" className={cx('flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-medium ring-1 ring-line hover:bg-slate-50', open && 'ring-2 ring-brand-500')}>
                        <CalendarDays className="h-4 w-4 text-slate-500" /> {dateLabel(value)} <ChevronDown className="h-4 w-4 text-slate-400" />
                    </button>
                ))
            }
            {...pop}
        >
            {({ close }) => (
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5" role="radiogroup">
                        {presets.map((p) => (
                            <button
                                key={p.value}
                                type="button"
                                role="radio"
                                aria-checked={value?.preset === p.value}
                                onClick={() => {
                                    if (p.value === 'custom') return onChange?.({ preset: 'custom', ...custom });
                                    onChange?.({ preset: p.value, ...dateRangeOf(p.value) });
                                    close();
                                }}
                                className={cx(CHIP, value?.preset === p.value ? CHIP_ON : CHIP_OFF)}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                    {value?.preset === 'custom' && (
                        <div className="space-y-2">
                            <div className={cx('grid gap-2', !single && 'grid-cols-2')}>
                                <label className="block text-[12px] text-slate-600">
                                    {single ? lx('তারিখ', 'Date') : lx('থেকে', 'From')}
                                    <Input type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value, ...(single ? { to: e.target.value } : {}) }))} />
                                </label>
                                {!single && (
                                    <label className="block text-[12px] text-slate-600">
                                        {lx('পর্যন্ত', 'To')}
                                        <Input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
                                    </label>
                                )}
                            </div>
                            <Button
                                size="sm"
                                className="h-11 w-full"
                                disabled={!custom.from || !custom.to || custom.to < custom.from}
                                onClick={() => {
                                    onChange?.({ preset: 'custom', ...custom });
                                    close();
                                }}
                            >
                                {lx('প্রয়োগ করুন', 'Apply')}
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </Popover>
    );
}

/* =============================== DetailDrawer =============================== */

/**
 * Customer / order / Rx / PO detail beside the page.
 * badges: node | [{ tone, label }] · sections: [{ key, title, action, content }] · children (extra body)
 * · actions: node | [{ label, icon, onClick, variant, danger, confirm }] (sticky footer; danger asks confirmAsk).
 */
export function DetailDrawer({ title, subtitle, badges, sections = [], children, actions, hero, ...drawer }) {
    const footer = Array.isArray(actions) ? <ActionRow actions={actions} /> : actions;
    return (
        <Drawer title={title} subtitle={subtitle} footer={footer} {...drawer}>
            <div className="space-y-4">
                {(badges || hero) && (
                    <div className="space-y-2">
                        {hero}
                        {badges && (
                            <div className="flex flex-wrap gap-1.5">
                                {Array.isArray(badges)
                                    ? badges.filter(Boolean).map((b, i) => (
                                          <Badge key={i} tone={b.tone}>
                                              {b.label}
                                          </Badge>
                                      ))
                                    : badges}
                            </div>
                        )}
                    </div>
                )}
                {sections.filter(Boolean).map((s, i) => (
                    <section key={s.key || i} className="space-y-2">
                        {(s.title || s.action) && (
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-[13px] font-semibold text-slate-700">{s.title}</h3>
                                {s.action}
                            </div>
                        )}
                        <div>{s.content}</div>
                    </section>
                ))}
                {children}
            </div>
        </Drawer>
    );
}

/** Buttons in a sticky footer; danger + confirm → confirmAsk first. */
export function ActionRow({ actions = [] }) {
    const run = async (a) => {
        if (a.danger && a.confirm !== false) {
            const c = a.confirm && typeof a.confirm === 'object' ? a.confirm : {};
            const ok = await confirmAsk({ title: c.title || `${a.label}?`, body: c.body, confirmText: c.confirmText || lx('হ্যাঁ, করুন', 'Yes, do it'), tone: 'danger' });
            if (!ok) return;
        }
        a.onClick?.();
    };
    return (
        <div className="flex gap-2">
            {actions.filter(Boolean).map((a, i) => {
                const Icon = a.icon;
                return (
                    <Button key={a.key || i} variant={a.variant || (a.danger ? 'outline' : i === actions.length - 1 ? 'primary' : 'outline')} className={cx('flex-1', a.danger && 'text-rose-600')} disabled={a.disabled} onClick={() => run(a)}>
                        {Icon && <Icon className="h-4 w-4" />} {a.label}
                    </Button>
                );
            })}
        </div>
    );
}

/* =============================== FormDrawer =============================== */

/**
 * Short form in a drawer: sticky বাতিল / সেভ, Enter submits, closing with `dirty` asks "বাদ দেবেন?".
 * onSave() → return false to keep it open.
 */
export function FormDrawer({ open, onClose, title, subtitle, children, onSave, saveText = lx('সেভ করুন', 'Save'), cancelText = lx('বাতিল', 'Cancel'), dirty = false, saveDisabled = false, wide, ...drawer }) {
    const formId = useId();
    return (
        <Drawer
            open={open}
            onClose={onClose}
            title={title}
            subtitle={subtitle}
            wide={wide}
            dirty={dirty}
            footer={
                <div className="flex gap-2">
                    <Button type="button" variant="outline" className="flex-1" onClick={() => closeIfClean(dirty, onClose)}>
                        {cancelText}
                    </Button>
                    <Button type="submit" form={formId} className="flex-[2]" disabled={saveDisabled}>
                        {saveText}
                    </Button>
                </div>
            }
            {...drawer}
        >
            <form
                id={formId}
                className="space-y-3"
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (saveDisabled) return;
                    const r = await onSave?.();
                    if (r !== false) onClose?.();
                }}
            >
                {children}
            </form>
        </Drawer>
    );
}

/* =============================== ActionMenu =============================== */

/**
 * ⋯ menu from an items array. items: [{ label, icon, onSelect, hint, to, disabled, danger, confirm }]
 * danger items ask confirmAsk({ title: confirm.title || "<label>?", body, confirmText }) before onSelect (confirm:false skips).
 */
export function ActionMenu({ items = [], label = lx('আরও', 'More'), trigger, title, placement = 'bottom-end', buttonClassName, ...menu }) {
    const wrapped = items.filter(Boolean).map((it) =>
        it.danger && it.confirm !== false && it.onSelect
            ? {
                  ...it,
                  onSelect: async () => {
                      const c = it.confirm && typeof it.confirm === 'object' ? it.confirm : {};
                      const ok = await confirmAsk({ title: c.title || `${it.label}?`, body: c.body, confirmText: c.confirmText || lx('হ্যাঁ, করুন', 'Yes, do it'), tone: 'danger' });
                      if (ok) it.onSelect();
                  },
              }
            : it,
    );
    return (
        <Menu
            items={wrapped}
            title={title || label}
            placement={placement}
            trigger={
                trigger ||
                (({ ref, props }) => (
                    <button ref={ref} {...props} type="button" aria-label={label} className={cx('grid h-11 w-11 place-items-center rounded-xl text-slate-600 hover:bg-slate-100', buttonClassName)}>
                        <MoreHorizontal className="h-5 w-5" />
                    </button>
                ))
            }
            {...menu}
        />
    );
}

/* =============================== ReviewModal =============================== */

/**
 * Wide review (AI Rx scan, invoice scan): left = preview (photo / document, sticky), right = lines to check.
 * preview null → content uses the full width (e.g. capture / reading steps of the same flow).
 */
export function ReviewModal({ preview, previewNote, children, ...modal }) {
    return (
        <Modal wide {...modal}>
            {preview ? (
                <div className="grid gap-4 md:grid-cols-[260px_1fr]">
                    <div className="md:sticky md:top-0 md:self-start">
                        {preview}
                        {previewNote && <div className="mt-2 text-[11px] text-muted">{previewNote}</div>}
                    </div>
                    <div className="min-w-0 space-y-3">{children}</div>
                </div>
            ) : (
                children
            )}
        </Modal>
    );
}

/* =============================== PinModal / PinForm =============================== */

const QUICK_REASONS = ['নিয়মিত কাস্টমার', 'ডাক্তার/স্টাফ রেফারেন্স', 'মেয়াদ কাছাকাছি স্টক', 'প্রতিযোগী দোকানের দাম'];

/**
 * Manager approval body (use inside another overlay as a step, or via PinModal).
 * reasons: why approval is needed (list) · onApprove(reason, pin) · onCancel · verify(pin) → bool (demo: MANAGER_PIN)
 * · quickReasons · needReason (true).
 */
export function PinForm({ reasons = [], onApprove, onCancel, verify, quickReasons = QUICK_REASONS, needReason = true, approveText }) {
    const { L } = useStore();
    const [pin, setPin] = useState('');
    const [reason, setReason] = useState('');
    const [err, setErr] = useState('');
    const ok = !!pin && (!needReason || !!reason.trim());
    const check = verify || ((p) => p === MANAGER_PIN);
    const submit = () => {
        if (!ok) return;
        if (check(pin)) onApprove?.(reason.trim(), pin);
        else setErr(L('PIN ভুল — আবার চেষ্টা করুন', 'Wrong PIN'));
    };
    return (
        <div className="space-y-4">
            {reasons.length > 0 && (
                <div className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold">
                        <ShieldCheck className="h-4 w-4" /> {L('Manager অনুমোদন লাগবে', 'Manager approval needed')}
                    </div>
                    <ul className="list-disc pl-5">
                        {reasons.map((r) => (
                            <li key={r}>{r}</li>
                        ))}
                    </ul>
                </div>
            )}
            <label className="block">
                <span className="mb-1 block text-[13px] font-medium text-slate-700">Manager PIN</span>
                <Input
                    autoFocus
                    data-autofocus
                    inputMode="numeric"
                    type="password"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => (setPin(e.target.value), setErr(''))}
                    onKeyDown={(e) => e.key === 'Enter' && submit()}
                    className="h-14 text-center text-2xl tracking-[0.5em]"
                    aria-invalid={!!err}
                />
                <span className="mt-1 block text-xs text-muted">{L('ডেমো PIN: 1234 · আসল অ্যাপে Manager-এর ফোনে OTP/অনুমোদনও হবে', 'Demo PIN 1234')}</span>
            </label>
            {needReason && (
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কারণ', 'Reason')}</div>
                    <div className="mb-2 flex flex-wrap gap-2">
                        {quickReasons.map((q) => (
                            <button key={q} type="button" onClick={() => setReason(q)} className={cx(CHIP, reason === q ? CHIP_ON : CHIP_OFF)}>
                                {q}
                            </button>
                        ))}
                    </div>
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder={L('কারণ লিখুন', 'Type a reason')} />
                </div>
            )}
            {err && (
                <p className="text-sm text-rose-600" role="alert">
                    {err}
                </p>
            )}
            <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={onCancel}>
                    {L('বাতিল', 'Cancel')}
                </Button>
                <Button className="flex-[2]" disabled={!ok} onClick={submit}>
                    <ShieldCheck className="h-4 w-4" /> {approveText || L('অনুমোদন দিন', 'Approve')}
                </Button>
            </div>
        </div>
    );
}

/** Manager PIN approval as its own Modal. Props: open, onClose, onApprove(reason, pin), reasons, title, + PinForm props. */
export function PinModal({ open, onClose, title = lx('Manager অনুমোদন', 'Manager approval'), returnFocus, ...form }) {
    return (
        <Modal open={open} onClose={onClose} title={title} returnFocus={returnFocus}>
            {open && <PinForm onCancel={onClose} {...form} />}
        </Modal>
    );
}

/* =============================== useUndoToast =============================== */

/**
 * const undoToast = useUndoToast();
 * undoToast('Napa বাদ দেওয়া হলো', () => restore(), { label: 'ফিরিয়ে নিন', duration: 5000, tone: 'success' });
 */
export function useUndoToast() {
    const { notify } = useStore();
    return (message, undo, { label = lx('ফিরিয়ে নিন', 'Undo'), duration = 5000, tone = 'success' } = {}) => notify(message, tone, { action: { label, onClick: undo }, duration });
}
