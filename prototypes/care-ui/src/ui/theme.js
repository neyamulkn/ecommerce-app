// Light / Dark / System theme for the whole prototype.
// The prototype uses Tailwind's light classes everywhere (bg-white, text-slate-700, bg-amber-50 …),
// so instead of editing every file, dark mode re-maps those colors in ONE generated stylesheet:
//   · light tints (…-50/100/200) become dark tints of the same hue (cards, chips, banners)
//   · dark text shades (…-600…900) become light shades (readable on dark)
//   · white surfaces become dark surfaces; buttons (bg-brand-700 + text-white) stay as they are.
// In the real build this becomes proper design tokens; the setting UI stays the same.
import { useEffect, useState } from 'react';

const KEY = 'care-ui-theme'; // 'light' | 'dark' | 'system'
const EVENT = 'care-theme-change';

// Dark = near-neutral charcoal like the big apps (Material #121212 / iOS #1C1C1E): never pure black (harsh, OLED smear),
// only a whisper of green so it stays ours. The brand green lives on buttons, bars and marks — not on the whole page.
const D = { canvas: '#121413', surface: '#1a1d1c', surface2: '#212524', line: '#2f3432', ink: '#e9ecea', muted: '#a0a7a3' };

// Hue anchor (≈ the -500 shade) per Tailwind palette + our brand.
const HUES = {
    brand: '#1f8f72', red: '#ef4444', orange: '#f97316', amber: '#f59e0b', yellow: '#eab308', lime: '#84cc16', green: '#22c55e',
    emerald: '#10b981', teal: '#14b8a6', cyan: '#06b6d4', sky: '#0ea5e9', blue: '#3b82f6', indigo: '#6366f1', violet: '#8b5cf6',
    purple: '#a855f7', fuchsia: '#d946ef', pink: '#ec4899', rose: '#f43f5e', marigold: '#f08a0b',
};
const GRAYS = ['slate', 'gray', 'zinc', 'neutral', 'stone'];

const mix = (c, pct, base) => `color-mix(in oklab, ${c} ${pct}%, ${base})`;

// "paper-light": a part of the page that stays light in dark mode — the prescription pad is paper (owner 2026-11-18:
// the pad must feel like the doctor's printed pad; print is white anyway). Inside it every dark rule is skipped and the
// light colour values come back. How: the dark values are set on <body>, so on <html> the light ones still live and
// are copied once as --L-… (a custom property inherits its computed value); .paper-light puts them back.
const PAPER = '.paper-light';
function buildCss() {
    const vars = [
        `--color-canvas:${D.canvas}`, `--color-ink:${D.ink}`, `--color-muted:${D.muted}`, `--color-line:${D.line}`,
    ];
    const rules = [];
    for (const [name, c] of Object.entries(HUES)) {
        vars.push(`--color-${name}-50:${mix(c, 13, D.surface)}`, `--color-${name}-100:${mix(c, 20, D.surface)}`, `--color-${name}-200:${mix(c, 32, D.surface)}`);
        rules.push(`.text-${name}-600,.text-${name}-500{color:${mix(c, 80, '#fff')}}`);
        rules.push(`.text-${name}-700,.text-${name}-800,.text-${name}-900,.text-${name}-950{color:${mix(c, 55, '#fff')}}`);
    }
    for (const g of GRAYS) {
        vars.push(`--color-${g}-50:${D.surface2}`, `--color-${g}-100:#272b2a`, `--color-${g}-200:${D.line}`, `--color-${g}-300:#3e4442`);
        rules.push(`.text-${g}-900,.text-${g}-800{color:${D.ink}}`, `.text-${g}-700,.text-${g}-600{color:#c9cfcc}`, `.text-${g}-500{color:${D.muted}}`, `.text-${g}-400{color:#8a928e}`);
    }
    rules.push(
        `.bg-white{background-color:${D.surface}}`,
        `[class*="bg-white/"]{background-color:color-mix(in oklab, ${D.surface} 88%, transparent)}`,
        `[class*="hover:bg-white"]:hover{background-color:${D.surface2}}`,
        `.text-black{color:${D.ink}}`,
        `img{opacity:.92}`,
        // shadows are invisible on dark — use a hairline instead; "paper" header gets a dark tint
        `.shadow-card{box-shadow:0 0 0 1px ${D.line}}`,
        `.rx-paper{background-color:${mix(HUES.brand, 14, D.surface)};background-image:repeating-linear-gradient(0deg,transparent 0 27px,rgb(255 255 255 / .04) 27px 28px)}`,
        // Selected chips/tabs use "bg-ink text-white" (+ ring-ink). --color-ink turns light in dark mode, which made them
        // white-on-near-white. In dark they become a strong brand-tinted surface with light text and a brand ring.
        `.bg-ink{background-color:${mix(HUES.brand, 42, D.surface)};color:#fff}`,
        `.bg-ink.ring-ink,.bg-ink .ring-ink{--tw-ring-color:${mix(HUES.brand, 75, '#fff')}}`,
        // "ring-white" draws a cut-out around raised buttons/avatars — keep it the surface colour, not a white halo.
        `.ring-white{--tw-ring-color:${D.surface}}`,
        `.hover\\:bg-ink:hover{background-color:${mix(HUES.brand, 42, D.surface)}}`,
    );
    // Prefix only the selector part ("a,b{…}" → "html.dark a,html.dark b{…}"), never the declarations.
    const scope = (r) => {
        const i = r.indexOf('{');
        return r.slice(0, i).split(',').map((s) => `html.dark ${s.trim()}:not(${PAPER},${PAPER} *)`).join(',') + r.slice(i);
    };
    const names = vars.map((v) => v.slice(0, v.indexOf(':')));
    const keep = names.map((k) => `--L${k.slice(1)}:var(${k})`).join(';');
    const back = names.map((k) => `${k}:var(--L${k.slice(1)})`).join(';');
    return `@media screen{html.dark{color-scheme:dark;${keep}}html.dark body{${vars.join(';')}}${rules.map(scope).join('')}html.dark ${PAPER}{color-scheme:light;${back};color:var(--color-ink)}}`;
}

let styleEl = null;
function ensureStyle() {
    if (styleEl || typeof document === 'undefined') return;
    styleEl = document.createElement('style');
    styleEl.id = 'care-dark-theme';
    styleEl.textContent = buildCss();
    document.head.appendChild(styleEl);
}

export function getTheme() {
    try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; }
}

const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const isDark = (mode) => mode === 'dark' || (mode === 'system' && !!media?.matches);

export function applyTheme(mode = getTheme()) {
    ensureStyle();
    const dark = isDark(mode);
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? D.canvas : '#0e644f');
}

export function setTheme(mode) {
    try { localStorage.setItem(KEY, mode); } catch { /* private mode: still applies for this visit */ }
    applyTheme(mode);
    window.dispatchEvent(new CustomEvent(EVENT, { detail: mode }));
}

/** Call once at startup: applies the saved choice and follows the phone setting when on "system". */
export function initTheme() {
    applyTheme();
    media?.addEventListener?.('change', () => getTheme() === 'system' && applyTheme('system'));
}

export const THEME_OPTIONS = [
    { value: 'light', bn: 'লাইট', en: 'Light' },
    { value: 'dark', bn: 'ডার্ক', en: 'Dark' },
    { value: 'system', bn: 'ফোনের মতো', en: 'System' },
];

/** React hook: [mode, setMode] kept in sync across every open screen. */
export function useTheme() {
    const [mode, setMode] = useState(getTheme);
    useEffect(() => {
        const on = (e) => setMode(e.detail);
        window.addEventListener(EVENT, on);
        return () => window.removeEventListener(EVENT, on);
    }, []);
    return [mode, setTheme];
}
