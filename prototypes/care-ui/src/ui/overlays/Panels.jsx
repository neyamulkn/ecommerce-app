// Modal (centred; phone = full-screen sheet) · Drawer (side panel; phone = full-height sheet with "← ফিরুন")
// · Sheet (old API, thin alias of Modal) · BottomSheet (small phone sheet used by Popover / Menu on <640px).
// See UI_PATTERNS.md for when to use which.

import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowLeft } from 'lucide-react';
import { cx, lx } from '../../lib/format';
import { useBackClose, useFocusCycle, useIsMobile, useLayer, useScrollLock, trapTab } from './core';
import { confirmAsk } from './Confirm';

const portal = (node) => (typeof document === 'undefined' ? node : createPortal(node, document.body));

/** Closing with unsaved text asks "বাদ দেবেন?" first. */
export async function closeIfClean(dirty, onClose, dirtyText) {
    if (dirty) {
        const ok = await confirmAsk({
            title: lx('বাদ দেবেন?', 'Discard?'),
            body: dirtyText || lx('লেখা তথ্য এখনো সেভ হয়নি — বন্ধ করলে মুছে যাবে।', 'What you typed is not saved yet — closing will lose it.'),
            confirmText: lx('হ্যাঁ, বাদ দিন', 'Yes, discard'),
            cancelText: lx('না, থাকুন', 'No, stay'),
            tone: 'danger',
        });
        if (!ok) return false;
    }
    onClose?.();
    return true;
}

function CloseBtn({ onClick, label = lx('বন্ধ করুন', 'Close') }) {
    return (
        <button type="button" data-overlay-close onClick={onClick} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100" aria-label={label}>
            <X className="h-5 w-5" />
        </button>
    );
}

/* =============================== Modal =============================== */

/**
 * Big decision / multi-part review / must finish first. Does NOT close on outside click (unless closeOnOutside).
 * Esc closes — if `dirty`, asks "বাদ দেবেন?" first. Phone: full-screen sheet, footer sticky.
 */
export function Modal({
    open,
    onClose,
    title,
    subtitle,
    children,
    footer,
    wide,
    dirty = false,
    dirtyText,
    closeOnOutside = false,
    mobile = 'full', // 'full' | 'sheet' (old Sheet look: bottom sheet up to 92vh)
    returnFocus = true,
    initialFocus,
    headerExtra,
    hideClose = false,
    bodyClassName,
    className,
    labelledBy,
    ...rest
}) {
    const titleId = useId();
    const panelRef = useRef(null);
    const requestClose = () => closeIfClean(dirty, onClose, dirtyText);
    const { hidden } = useLayer(open, 'modal', { escape: requestClose });
    useScrollLock(open);
    useFocusCycle(open, panelRef, { returnFocus, initialFocus });
    if (!open) return null;
    const full = mobile === 'full';
    return portal(
        <div
            data-overlay-panel
            data-overlay-hidden={hidden || undefined}
            className={cx('fixed inset-0 z-50 flex justify-center sm:items-center sm:p-6', full ? 'items-stretch' : 'items-end', hidden && 'hidden')}
        >
            <div className="anim-fade absolute inset-0 bg-slate-900/45" aria-hidden="true" onClick={closeOnOutside ? requestClose : undefined} />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy || (title ? titleId : undefined)}
                tabIndex={-1}
                onKeyDown={(e) => trapTab(e, panelRef.current)}
                className={cx(
                    'anim-sheet relative flex w-full flex-col bg-white shadow-2xl outline-none sm:h-auto sm:max-h-[90vh] sm:rounded-2xl',
                    full ? 'h-dvh' : 'max-h-[92vh] rounded-t-3xl',
                    wide ? 'sm:max-w-[820px]' : 'sm:max-w-[560px]',
                    className,
                )}
                {...rest}
            >
                {!full && <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-slate-200 sm:hidden" />}
                {(title || !hideClose) && (
                    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-2.5">
                        <div className="min-w-0">
                            {title && (
                                <h2 id={titleId} className="text-base font-semibold">
                                    {title}
                                </h2>
                            )}
                            {subtitle && <div className="truncate text-xs text-muted">{subtitle}</div>}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                            {headerExtra}
                            {!hideClose && <CloseBtn onClick={requestClose} />}
                        </div>
                    </div>
                )}
                <div className={cx('min-h-0 flex-1 overflow-y-auto px-4 py-4', bodyClassName)}>{children}</div>
                {footer && <div className="shrink-0 border-t border-line bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{footer}</div>}
            </div>
        </div>,
    );
}

/* =============================== Sheet (compat) =============================== */

/**
 * Old kit API kept for the 200+ call sites: same props (open, onClose, title, children, footer, wide).
 * Same behaviour as before: backdrop click closes, phone = bottom sheet. New code: use Modal / Drawer / Popover.
 */
export function Sheet({ open, onClose, title, children, footer, wide, ...rest }) {
    return (
        <Modal open={open} onClose={onClose} title={title} footer={footer} wide={wide} closeOnOutside mobile="sheet" {...rest}>
            {children}
        </Modal>
    );
}

/* =============================== Drawer =============================== */

/**
 * Larger detail / list / short form while the page stays usable. side="right" (default) | "left".
 * 420px (wide → 560px). Light dim; Esc / outside click close. Phone: full-height sheet with "← ফিরুন".
 * history: phone back button closes it.
 */
export function Drawer({
    open,
    onClose,
    title,
    subtitle,
    children,
    footer,
    wide,
    side = 'right',
    dirty = false,
    dirtyText,
    closeOnOutside = true,
    history = true,
    returnFocus = true,
    initialFocus,
    headerExtra,
    bodyClassName,
    className,
    ...rest
}) {
    const titleId = useId();
    const panelRef = useRef(null);
    const mobile = useIsMobile();
    const requestClose = () => closeIfClean(dirty, onClose, dirtyText);
    const { hidden } = useLayer(open, 'drawer', { escape: requestClose });
    useScrollLock(open);
    useFocusCycle(open, panelRef, { returnFocus, initialFocus });
    useBackClose(open, onClose, history && mobile);
    if (!open) return null;
    const left = side === 'left';
    return portal(
        <div data-overlay-panel data-overlay-hidden={hidden || undefined} className={cx('fixed inset-0 z-50', hidden && 'hidden')}>
            <div className="anim-fade absolute inset-0 bg-slate-900/25" aria-hidden="true" onClick={closeOnOutside ? requestClose : undefined} />
            <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                tabIndex={-1}
                onKeyDown={(e) => trapTab(e, panelRef.current)}
                className={cx(
                    'absolute inset-y-0 flex w-full flex-col bg-white shadow-2xl outline-none',
                    left ? 'left-0 anim-drawer-l sm:border-r' : 'right-0 anim-drawer-r sm:border-l',
                    'border-line',
                    wide ? 'sm:w-[560px]' : 'sm:w-[420px]',
                    'sm:max-w-[calc(100vw-48px)]',
                    className,
                )}
                {...rest}
            >
                <div className="flex shrink-0 items-center gap-2 border-b border-line px-2 py-2 sm:px-4">
                    {mobile && (
                        <button type="button" data-overlay-close onClick={requestClose} className="flex h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                            <ArrowLeft className="h-5 w-5" /> {lx('ফিরুন', 'Back')}
                        </button>
                    )}
                    <div className="min-w-0 flex-1">
                        {title && (
                            <h2 id={titleId} className="truncate text-base font-semibold">
                                {title}
                            </h2>
                        )}
                        {subtitle && <div className="truncate text-xs text-muted">{subtitle}</div>}
                    </div>
                    {headerExtra}
                    {!mobile && <CloseBtn onClick={requestClose} />}
                </div>
                <div className={cx('min-h-0 flex-1 overflow-y-auto px-4 py-4', bodyClassName)}>{children}</div>
                {footer && <div className="shrink-0 border-t border-line bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{footer}</div>}
            </div>
        </div>,
    );
}

/* =============================== BottomSheet (phone) =============================== */

/** Small phone sheet (≤ 50vh by default) — what Popover / Menu become below 640px. Outside tap / Esc close. */
export function BottomSheet({ open, onClose, title, children, footer, maxH = '50vh', panelRef, labelId, role = 'dialog', className }) {
    useScrollLock(open);
    if (!open) return null;
    return portal(
        <div data-overlay-panel className="fixed inset-0 z-[52] flex items-end">
            <div className="anim-fade absolute inset-0 bg-slate-900/35" aria-hidden="true" onClick={onClose} />
            <div
                ref={panelRef}
                role={role}
                aria-modal="true"
                aria-labelledby={title ? labelId : undefined}
                tabIndex={-1}
                onKeyDown={(e) => trapTab(e, panelRef?.current)}
                style={{ maxHeight: maxH }}
                className={cx('anim-sheet relative flex w-full flex-col rounded-t-3xl bg-white shadow-2xl outline-none', className)}
            >
                <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-slate-200" />
                <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-1 pt-1">
                    <h2 id={labelId} className="min-w-0 truncate text-[15px] font-semibold">
                        {title}
                    </h2>
                    <CloseBtn onClick={onClose} />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">{children}</div>
                {footer && <div className="shrink-0 border-t border-line px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{footer}</div>}
            </div>
        </div>,
    );
}
