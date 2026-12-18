// Shared overlay plumbing: one layer stack for Esc / no-stacking, body scroll lock, phone detection, focus helpers.
// Every Popover / Menu / Drawer / Modal / Confirm registers here while open.

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';

/* ---------------- phone (<640px) ---------------- */

const MQ = '(max-width: 639.98px)';
const mqSub = (cb) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const mq = window.matchMedia(MQ);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
};
const mqGet = () => typeof window !== 'undefined' && !!window.matchMedia?.(MQ).matches;

/** true below 640px — overlays switch to bottom / full sheets. */
export function useIsMobile() {
    return useSyncExternalStore(mqSub, mqGet, () => false);
}

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------------- layer stack ---------------- */
// kind: 'popover' | 'menu' | 'drawer' | 'modal' | 'confirm'
// - Esc goes to the top layer only.
// - A new drawer/modal closes open popovers/menus and hides older drawers/modals (no stacking: the newest replaces them).

let layers = [];
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const PANEL = new Set(['drawer', 'modal']);

function onKeyCapture(e) {
    if (e.key !== 'Escape' || !layers.length) return;
    const top = layers[layers.length - 1];
    if (!top.ref.current?.escape) return;
    e.stopPropagation();
    e.preventDefault();
    top.ref.current.escape();
}
if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyCapture, true);

function push(layer) {
    layer.at = Date.now();
    if (PANEL.has(layer.kind)) {
        // close popovers / menus that were already open (not ones opened in this same tick, e.g. F6 opening the
        // phone cart sheet and the discount popover inside it together)
        layers.filter((l) => (l.kind === 'popover' || l.kind === 'menu') && layer.at - l.at > 60).forEach((l) => l.ref.current?.close?.());
    }
    layers = [...layers.filter((l) => l.id !== layer.id), layer];
    emit();
}
function pop(id) {
    layers = layers.filter((l) => l.id !== id);
    emit();
}

/** Is this panel hidden because a newer drawer/modal is open on top of it? */
function hiddenBy(id) {
    const i = layers.findIndex((l) => l.id === id);
    if (i < 0) return false;
    return layers.slice(i + 1).some((l) => PANEL.has(l.kind));
}

/**
 * Register an open overlay. handlers = { escape?: () => void, close?: () => void } (read fresh each time).
 * Returns { id, hidden } — hidden = a newer drawer/modal replaced this one for now.
 */
export function useLayer(open, kind, handlers) {
    const id = useId();
    const ref = useRef(handlers);
    ref.current = handlers;
    useEffect(() => {
        if (!open) return undefined;
        push({ id, kind, ref });
        return () => pop(id);
    }, [open, id, kind]);
    const hidden = useSyncExternalStore(
        (cb) => (subs.add(cb), () => subs.delete(cb)),
        () => hiddenBy(id),
        () => false,
    );
    return { id, hidden: open && hidden };
}

/* ---------------- body scroll lock (counted) ---------------- */

let locks = 0;
export function useScrollLock(on) {
    useEffect(() => {
        if (!on) return undefined;
        locks += 1;
        document.body.style.overflow = 'hidden';
        return () => {
            locks -= 1;
            if (locks <= 0) {
                locks = 0;
                document.body.style.overflow = '';
            }
        };
    }, [on]);
}

/* ---------------- focus ---------------- */

const FOCUSABLE = 'input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';

export function focusables(root) {
    if (!root) return [];
    return [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
}

/** First form field, else [data-autofocus], else the first focusable that is not the close button. */
export function focusFirst(root) {
    if (!root) return;
    // Phones: don't pop the keyboard unless a field asks for it (autoFocus / data-autofocus).
    const phone = mqGet();
    const pick =
        root.querySelector('[data-autofocus]') ||
        root.querySelector('[autofocus]') ||
        (phone ? root : null) ||
        focusables(root).find((el) => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) ||
        focusables(root).find((el) => !el.hasAttribute('data-overlay-close')) ||
        root;
    pick?.focus?.({ preventScroll: true });
    if (pick?.tagName === 'INPUT' && pick.select && /^(text|tel|number|search|)$/.test(pick.type || '')) pick.select();
}

/** Keep Tab / Shift+Tab inside root (soft trap — focus may still move to another overlay like a popover). */
export function trapTab(e, root) {
    if (e.key !== 'Tab' || !root) return;
    const els = focusables(root);
    if (!els.length) return;
    const first = els[0];
    const last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
    }
}

/**
 * On open: remember the focused element, focus the first field. On close: return focus.
 * returnFocus: true (back to the opener) | false | a ref / element / () => element (e.g. the POS search box).
 */
export function useFocusCycle(open, panelRef, { returnFocus = true, initialFocus } = {}) {
    const opener = useRef(null);
    const rf = useRef(returnFocus);
    rf.current = returnFocus;
    useEffect(() => {
        if (!open) return undefined;
        opener.current = document.activeElement;
        const t = setTimeout(() => {
            const init = typeof initialFocus === 'function' ? initialFocus() : initialFocus?.current || initialFocus;
            if (init?.focus) init.focus({ preventScroll: true });
            else if (!panelRef.current?.contains(document.activeElement)) focusFirst(panelRef.current);
        }, 40);
        return () => {
            clearTimeout(t);
            const r = rf.current;
            if (r === false) return;
            const target = r === true ? opener.current : typeof r === 'function' ? r() : r?.current || r;
            // let the next overlay (if any) take focus first
            setTimeout(() => {
                if ([...document.querySelectorAll('[data-overlay-panel]')].some((p) => p.contains(document.activeElement))) return;
                target?.focus?.({ preventScroll: true });
            }, 0);
        };
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Phone back button closes the overlay (opt-in). Pushes one history entry while open (keeps router state). */
const backActive = new Set();
export function useBackClose(open, onClose, enabled) {
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    const tag = `ov${useId()}`;
    useEffect(() => {
        if (!open || !enabled) return undefined;
        backActive.add(tag);
        try {
            if (window.history.state?.__overlay !== tag) window.history.pushState({ ...(window.history.state || {}), __overlay: tag }, '');
        } catch {
            return undefined;
        }
        let popped = false;
        const onPop = () => {
            if (window.history.state?.__overlay === tag) return; // came back to our entry (a newer overlay closed)
            popped = true;
            closeRef.current?.();
        };
        window.addEventListener('popstate', onPop);
        return () => {
            window.removeEventListener('popstate', onPop);
            backActive.delete(tag);
            // deferred so a StrictMode re-run (same tag) can keep the entry
            setTimeout(() => {
                if (!popped && !backActive.has(tag) && window.history.state?.__overlay === tag) window.history.back();
            }, 0);
        };
    }, [open, enabled, tag]);
}

/** Small "is it mounted yet" helper so portals render after hydration-free first paint. */
export function useMounted() {
    const [m, setM] = useState(false);
    useEffect(() => setM(true), []);
    return m;
}
