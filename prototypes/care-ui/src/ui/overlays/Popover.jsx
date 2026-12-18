// Popover (1–3 fields, context stays visible) and Menu (pick one / actions) — positioned with @floating-ui/react
// (offset · flip · shift · arrow · size · autoUpdate). Phone (<640px): a small bottom sheet (≤ 50vh) with title + close.
//
//   <Popover title="ছাড়" trigger={({ ref, props }) => <button ref={ref} {...props}>ছাড়</button>}>…</Popover>
//   <Popover open={o} onOpenChange={setO} anchor={btnRef} placement="top">…</Popover>   // opened from code (F6)

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFloating, autoUpdate, offset, flip, shift, arrow, size, useClick, useDismiss, useRole, useInteractions } from '@floating-ui/react';
import { Check, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cx } from '../../lib/format';
import { useFocusCycle, useIsMobile, useLayer, trapTab } from './core';
import { BottomSheet } from './Panels';

const ARROW_BORDER = {
    top: { borderTopWidth: 1, borderLeftWidth: 1 }, // popover below trigger → arrow on its top edge
    bottom: { borderBottomWidth: 1, borderRightWidth: 1 },
    left: { borderLeftWidth: 1, borderBottomWidth: 1 },
    right: { borderTopWidth: 1, borderRightWidth: 1 },
};

/** Clicks inside a confirm dialog, toast or the tour never count as "outside". */
// [data-nested-layer] = a popover opened from inside another one (e.g. the range calendar in a filter panel)
const outsideOk = (e) => !e.target?.closest?.('[role=alertdialog],[role=status],[data-tour-ui],[data-nested-layer]');

/** Shared floating plumbing for Popover & Menu. */
function useFloatingLayer({ open: openProp, onOpenChange, defaultOpen = false, anchor, placement, kind, width, gap = 10, hasTrigger }) {
    const [uOpen, setUOpen] = useState(defaultOpen);
    const controlled = openProp !== undefined;
    const open = controlled ? !!openProp : uOpen;
    const setOpen = (v) => {
        if (!controlled) setUOpen(v);
        onOpenChange?.(v);
    };
    const mobile = useIsMobile();
    const arrowRef = useRef(null);
    const fl = useFloating({
        open: open && !mobile,
        onOpenChange: setOpen,
        placement,
        whileElementsMounted: autoUpdate,
        middleware: [
            offset(gap),
            flip({ padding: 8, fallbackAxisSideDirection: 'end' }),
            // crossAxis: a side-placed popover (right-start) that fits on neither side is pushed back INTO the screen
            // instead of hanging off the edge (POS at ~720px: popup right edge 802 on a 720 screen, 2026-11-21)
            shift({ padding: 8, crossAxis: true }),
            size({
                padding: 8,
                apply({ availableHeight, elements }) {
                    elements.floating.style.maxHeight = `${Math.max(140, Math.min(availableHeight, 560))}px`;
                },
            }),
            arrow({ element: arrowRef, padding: 14 }),
        ],
    });
    const { refs, context } = fl;
    // code-opened popovers point at an element / ref
    useLayoutEffect(() => {
        if (!anchor) return;
        const el = anchor?.current !== undefined ? anchor.current : anchor;
        if (el) refs.setReference(el);
    });
    const click = useClick(context, { enabled: !!hasTrigger });
    const dismiss = useDismiss(context, { escapeKey: false, outsidePress: outsideOk, enabled: !mobile });
    const role = useRole(context, { role: kind === 'menu' ? 'menu' : 'dialog' });
    const ix = useInteractions([click, dismiss, role]);
    useLayer(open, kind, { escape: () => setOpen(false), close: () => setOpen(false) });
    return { ...fl, ix, open, setOpen, mobile, arrowRef, width };
}

function FloatingPanel({ f, title, titleId, children, footer, className, panelRef, onKeyDown, role, labelled, ...rest }) {
    const { refs, floatingStyles, placement: actual, middlewareData, ix, arrowRef } = f;
    const side = actual.split('-')[0];
    const staticSide = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }[side];
    const a = middlewareData.arrow || {};
    return createPortal(
        <div
            ref={(el) => {
                refs.setFloating(el);
                panelRef.current = el;
            }}
            data-overlay-panel
            style={{ ...floatingStyles, width: f.width ? `min(${f.width}px, calc(100vw - 16px))` : undefined }}
            className={cx('z-[52] flex max-w-[min(320px,calc(100vw-16px))] flex-col rounded-2xl border border-line bg-white shadow-xl outline-none', !f.width && 'w-max min-w-[200px]', className)}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            aria-labelledby={labelled && title ? titleId : undefined}
            {...ix.getFloatingProps(rest)}
            role={role}
        >
            <div
                ref={arrowRef}
                aria-hidden="true"
                className="pointer-events-none absolute h-3 w-3 rotate-45 border-solid border-line bg-white"
                style={{ left: a.x != null ? `${a.x}px` : '', top: a.y != null ? `${a.y}px` : '', [staticSide]: '-6.5px', borderTopWidth: 0, borderRightWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0, ...ARROW_BORDER[staticSide] }}
            />
            <div className="anim-pop relative flex min-h-0 flex-1 flex-col">
                {title && (
                    <div id={titleId} className="shrink-0 px-3 pt-2.5 text-[13px] font-semibold text-slate-700">
                        {title}
                    </div>
                )}
                <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
                {footer && <div className="shrink-0 border-t border-line px-3 py-2">{footer}</div>}
            </div>
        </div>,
        document.body,
    );
}

const call = (x, arg) => (typeof x === 'function' ? x(arg) : x);

/* =============================== Popover =============================== */

/**
 * Props: trigger(({ ref, props, open }) => node) | anchor (ref / element, for code-opened) · open / onOpenChange (controlled)
 * · defaultOpen · title · children (node | ({ close }) => node) · footer (node | fn) · placement ('bottom-start')
 * · width (px, max 320) · returnFocus (true | false | ref) · initialFocus (ref) · className · mobileSheet (true).
 */
export function Popover({
    trigger,
    anchor,
    open,
    onOpenChange,
    defaultOpen,
    title,
    children,
    footer,
    placement = 'bottom-start',
    width,
    returnFocus = true,
    initialFocus,
    className,
    mobileSheet = true,
    sheetMaxH = '50vh',
    ...rest
}) {
    const f = useFloatingLayer({ open, onOpenChange, defaultOpen, anchor, placement, kind: 'popover', width, hasTrigger: !!trigger });
    const titleId = useId();
    const panelRef = useRef(null);
    const close = () => f.setOpen(false);
    useFocusCycle(f.open, panelRef, { returnFocus, initialFocus });
    const api = { close, open: f.open };
    const trig = trigger?.({ ref: f.refs.setReference, props: f.ix.getReferenceProps(), open: f.open });
    let body = null;
    if (f.open) {
        if (f.mobile && mobileSheet)
            body = (
                <BottomSheet open onClose={close} title={title} labelId={titleId} panelRef={panelRef} footer={call(footer, api)} maxH={sheetMaxH}>
                    <div className="pt-1">{call(children, api)}</div>
                </BottomSheet>
            );
        else
            body = (
                <FloatingPanel f={f} title={title} titleId={titleId} footer={call(footer, api)} className={className} panelRef={panelRef} onKeyDown={(e) => trapTab(e, panelRef.current)} role="dialog" labelled {...rest}>
                    {call(children, api)}
                </FloatingPanel>
            );
    }
    return (
        <>
            {trig}
            {body}
        </>
    );
}

/* =============================== Menu =============================== */

/**
 * items: [{ key, label, icon, hint, onSelect, danger, disabled, checked, to, divider }]
 * ↑/↓ / Home / End move, Enter / Space pick, Esc close. Same trigger / anchor / open props as Popover.
 */
export function Menu({ trigger, anchor, open, onOpenChange, defaultOpen, title, items = [], placement = 'bottom-end', width = 240, returnFocus = true, footer, onSelect: onAny, className, ...rest }) {
    const f = useFloatingLayer({ open, onOpenChange, defaultOpen, anchor, placement, kind: 'menu', width, hasTrigger: !!trigger, gap: 8 });
    const titleId = useId();
    const panelRef = useRef(null);
    const close = () => f.setOpen(false);
    useFocusCycle(f.open, panelRef, { returnFocus, initialFocus: () => panelRef.current?.querySelector('[role^=menuitem]:not([disabled])') });

    const onKey = (e) => {
        const els = [...(panelRef.current?.querySelectorAll('[role^=menuitem]:not([disabled])') || [])];
        if (!els.length) return;
        const i = els.indexOf(document.activeElement);
        let n = null;
        if (e.key === 'ArrowDown') n = (i + 1) % els.length;
        else if (e.key === 'ArrowUp') n = (i - 1 + els.length) % els.length;
        else if (e.key === 'Home') n = 0;
        else if (e.key === 'End') n = els.length - 1;
        else if (e.key === 'Tab') return close();
        if (n != null) {
            e.preventDefault();
            els[n].focus();
        }
    };
    const pick = (it) => {
        close();
        it.onSelect?.();
        onAny?.(it);
    };

    const list = (
        <div className="-mx-1 space-y-0.5" role="none">
            {items.map((it, idx) => {
                if (it.divider) return <div key={it.key || `d${idx}`} role="separator" className="my-1 border-t border-line" />;
                const Icon = it.icon;
                const cls = cx(
                    'flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-sm outline-none transition focus-visible:bg-slate-100 disabled:opacity-40',
                    it.danger ? 'text-rose-600 hover:bg-rose-50 focus-visible:bg-rose-50' : 'hover:bg-slate-50',
                );
                const inner = (
                    <>
                        {Icon && <Icon className={cx('h-4 w-4 shrink-0', it.danger ? 'text-rose-500' : 'text-slate-500')} />}
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{it.label}</span>
                            {it.hint && <span className="block truncate text-[11px] font-normal text-muted">{it.hint}</span>}
                        </span>
                        {it.checked && <Check className="h-4 w-4 shrink-0 text-brand-700" />}
                        {it.to && <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                        {it.kbd && <kbd className="rounded border border-line px-1 text-[10px] text-slate-500">{it.kbd}</kbd>}
                    </>
                );
                const role = it.checked !== undefined ? 'menuitemradio' : 'menuitem';
                return it.to ? (
                    <Link key={it.key || it.to} to={it.to} role={role} className={cls} onClick={() => pick({ ...it, onSelect: undefined })}>
                        {inner}
                    </Link>
                ) : (
                    <button key={it.key || idx} type="button" role={role} aria-checked={it.checked !== undefined ? !!it.checked : undefined} disabled={it.disabled} className={cls} onClick={() => pick(it)}>
                        {inner}
                    </button>
                );
            })}
        </div>
    );

    const trig = trigger?.({ ref: f.refs.setReference, props: f.ix.getReferenceProps(), open: f.open });
    let body = null;
    if (f.open) {
        body = f.mobile ? (
            <BottomSheet open onClose={close} title={title || ''} labelId={titleId} panelRef={panelRef} role="menu" footer={footer}>
                <div onKeyDown={onKey}>{list}</div>
            </BottomSheet>
        ) : (
            <FloatingPanel f={f} title={title} titleId={titleId} footer={footer} className={cx('p-0', className)} panelRef={panelRef} onKeyDown={onKey} role="menu" labelled {...rest}>
                {list}
            </FloatingPanel>
        );
    }
    return (
        <>
            {trig}
            {body}
        </>
    );
}
