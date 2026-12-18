// How much motion this phone / this person gets (docs/cross/motion-and-guidance.md §2).
//   no-motion   — the person turned on "নড়াচড়া কম" (per device, like "বড় লেখা"), or the OS asks for reduced motion
//   lite-motion — a weak phone (≤2 GB RAM, data saver on, or a ≤4-core Android): useful feedback stays, ambient goes
// Classes live on <html>; index.css does the rest. Call applyMotion() once before the first render (main.jsx).

import { useEffect, useState } from 'react';

const KEY = 'care-ui-lessmotion';
const EVT = 'care-motion';

export function isWeakDevice() {
    if (typeof navigator === 'undefined') return false;
    const n = navigator;
    const android = /Android/i.test(n.userAgent || '');
    return (n.deviceMemory != null && n.deviceMemory <= 2) || !!n.connection?.saveData || (android && n.hardwareConcurrency != null && n.hardwareConcurrency <= 4);
}

export function lessMotionPref() {
    try {
        return localStorage.getItem(KEY) === '1';
    } catch {
        return false;
    }
}

export function applyMotion() {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    const less = lessMotionPref();
    html.classList.toggle('no-motion', less);
    html.classList.toggle('lite-motion', !less && isWeakDevice());
}

export function setLessMotion(on) {
    try {
        localStorage.setItem(KEY, on ? '1' : '0');
    } catch {
        /* private mode — this session only */
    }
    applyMotion();
    window.dispatchEvent(new Event(EVT));
}

/** True when motion should be skipped in JS too (CountUp, scroll animations): OS setting or the person's switch. */
export function motionOff() {
    if (typeof window === 'undefined') return true;
    return document.documentElement.classList.contains('no-motion') || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** [lessMotion, setLessMotion] for a settings switch; stays in sync across every open screen. */
export function useLessMotion() {
    const [v, setV] = useState(lessMotionPref);
    useEffect(() => {
        const f = () => setV(lessMotionPref());
        window.addEventListener(EVT, f);
        return () => window.removeEventListener(EVT, f);
    }, []);
    return [v, setLessMotion];
}
