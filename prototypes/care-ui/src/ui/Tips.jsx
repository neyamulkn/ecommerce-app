// One tooltip for the whole site — no per-button code needed.
//   Computer: rest the mouse on a button / link for a moment → a small dark label shows what it does.
//   Phone / tablet: press and hold (~½ s) → the same label shows; that long press does NOT run the button.
// Text comes from: data-tip  →  title  →  aria-label (only when the button shows no words, e.g. an icon).
// A button that already says it in words gets no tip unless it has data-tip / title with extra info.
// The native browser tooltip is turned off (title moves to data-title) so there are never two.

import { useEffect, useRef, useState } from 'react';

const CLICKABLE = 'button, a[href], [role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="option"], summary, [data-tip]';
const HOVER_MS = 450;
const HOLD_MS = 480;

const textOf = (el) => (el.innerText || '').replace(/\s+/g, ' ').trim();

function tipFor(el) {
    if (!el || el.closest('[data-no-tip]')) return null;
    if (el.title) {
        el.dataset.title = el.title; // stop the browser's own tooltip
        if (!el.getAttribute('aria-label') && !textOf(el)) el.setAttribute('aria-label', el.title);
        el.removeAttribute('title');
    }
    const own = el.dataset.tip || el.dataset.title;
    const shown = textOf(el);
    if (own && own.trim() && own.trim() !== shown) return own.trim();
    const label = el.getAttribute('aria-label');
    if (label && !shown) return label; // icon-only button
    return null;
}

function place(el, box) {
    const r = el.getBoundingClientRect();
    const w = box?.offsetWidth || 160;
    const h = box?.offsetHeight || 30;
    const gap = 8;
    let top = r.top - h - gap;
    if (top < 8) top = r.bottom + gap; // no room above → below
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    return { top, left };
}

export function Tips() {
    const [tip, setTip] = useState(null); // { text, el }
    const [pos, setPos] = useState({ top: -999, left: -999 });
    const boxRef = useRef(null);
    const t = useRef({ timer: null, hold: null, start: null, swallow: false, hideTimer: null });

    useEffect(() => {
        const s = t.current;
        const hide = () => {
            clearTimeout(s.timer);
            clearTimeout(s.hold);
            clearTimeout(s.hideTimer);
            setTip(null);
        };
        const show = (el) => {
            const text = tipFor(el);
            if (text && document.contains(el)) setTip({ text, el });
        };

        const over = (e) => {
            if (e.pointerType !== 'mouse') return;
            const el = e.target.closest?.(CLICKABLE);
            if (!el) return;
            clearTimeout(s.timer);
            tipFor(el); // removes the native title at once
            s.timer = setTimeout(() => show(el), HOVER_MS);
        };
        const out = (e) => {
            if (e.pointerType !== 'mouse') return;
            const el = e.target.closest?.(CLICKABLE);
            if (el && el.contains(e.relatedTarget)) return;
            clearTimeout(s.timer);
            setTip(null);
        };
        const down = (e) => {
            if (e.pointerType === 'mouse') return hide();
            const el = e.target.closest?.(CLICKABLE);
            if (!el) return;
            s.start = { x: e.clientX, y: e.clientY };
            clearTimeout(s.hold);
            s.hold = setTimeout(() => {
                const text = tipFor(el);
                if (!text) return;
                s.swallow = true; // this press was "what is this?", not "do it"
                setTip({ text, el });
                navigator.vibrate?.(10);
            }, HOLD_MS);
        };
        const move = (e) => {
            if (!s.start || e.pointerType === 'mouse') return;
            if (Math.abs(e.clientX - s.start.x) > 10 || Math.abs(e.clientY - s.start.y) > 10) clearTimeout(s.hold);
        };
        const up = (e) => {
            if (e.pointerType === 'mouse') return;
            clearTimeout(s.hold);
            s.start = null;
            clearTimeout(s.hideTimer);
            s.hideTimer = setTimeout(() => setTip(null), 1800);
        };
        const click = (e) => {
            if (!s.swallow) return;
            s.swallow = false;
            e.preventDefault();
            e.stopPropagation();
        };
        const menu = (e) => {
            if (s.swallow || e.target.closest?.('button, [role="button"]')) e.preventDefault(); // no phone copy menu on long-press
        };

        document.addEventListener('pointerover', over, true);
        document.addEventListener('pointerout', out, true);
        document.addEventListener('pointerdown', down, true);
        document.addEventListener('pointermove', move, true);
        document.addEventListener('pointerup', up, true);
        document.addEventListener('pointercancel', up, true);
        document.addEventListener('click', click, true);
        document.addEventListener('contextmenu', menu, true);
        window.addEventListener('scroll', hide, true);
        window.addEventListener('keydown', hide, true);
        window.addEventListener('hashchange', hide);
        return () => {
            document.removeEventListener('pointerover', over, true);
            document.removeEventListener('pointerout', out, true);
            document.removeEventListener('pointerdown', down, true);
            document.removeEventListener('pointermove', move, true);
            document.removeEventListener('pointerup', up, true);
            document.removeEventListener('pointercancel', up, true);
            document.removeEventListener('click', click, true);
            document.removeEventListener('contextmenu', menu, true);
            window.removeEventListener('scroll', hide, true);
            window.removeEventListener('keydown', hide, true);
            window.removeEventListener('hashchange', hide);
            hide();
        };
    }, []);

    // measure after render, then place above (or below) the button, kept on screen
    useEffect(() => {
        if (tip) setPos(place(tip.el, boxRef.current));
    }, [tip]);

    if (!tip) return null;
    return (
        <div ref={boxRef} role="tooltip" className="nk-tip" style={{ top: pos.top, left: pos.left }}>
            {tip.text}
        </div>
    );
}
