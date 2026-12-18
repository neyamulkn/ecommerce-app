// POS look: layout (card / table / list) + colour. Same sale process in every layout — only the screen changes.
// Shop default: Settings → বিক্রির কাউন্টার (stk_settings.pos.layout / theme / lookLock).
// Counter's own choice: POS ⋯ menu (sales_posPrefs.layout / theme) — used unless the owner locked the look.
// Phone always uses the card layout (a table does not fit).

import { LayoutGrid, Table2, List, Check } from 'lucide-react';
import { cx } from '../../../lib/format';

export const POS_LAYOUTS = [
    { v: 'card', icon: LayoutGrid, bn: 'কার্ড', en: 'Cards', dBn: 'ছবিসহ কার্ড — নতুন স্টাফ, টাচ স্ক্রিন', dEn: 'Picture cards — new staff, touch' },
    { v: 'table', icon: Table2, bn: 'টেবিল', en: 'Table', dBn: 'কার্ট টেবিলে, ওষুধের তথ্য — বড় মনিটর', dEn: 'Cart as a table, medicine info — big screen' },
    { v: 'list', icon: List, bn: 'দ্রুত লিস্ট', en: 'Quick list', dBn: 'এক লাইনে এক ওষুধ, ছোট ছবি — স্ক্যানার, ধীর PC', dEn: 'One line per medicine, small picture — scanner, slow PC' },
];

/** What the Pay button does. Shop default: Settings → POS (pos.payAction); a counter's own pick (▲ menu) wins. */
export const PAY_ACTIONS = [
    { v: 'show', bn: 'সেভ + রসিদ স্ক্রিনে', en: 'Save + show receipt', hBn: 'রসিদ দেখায় — দরকারে প্রিন্ট / SMS', hEn: 'Shows the receipt — print / SMS if needed', print: false, sms: false, quiet: false },
    { v: 'quick', bn: 'শুধু সেভ — পরের কাস্টমার', en: 'Save only — next customer', hBn: 'প্রিন্টার নেই এমন দোকান, ভিড়ের সময়', hEn: 'No printer, busy hours', print: false, sms: false, quiet: true },
    { v: 'print', bn: 'সেভ + প্রিন্ট', en: 'Save + print', hBn: 'প্রিন্টার আছে', hEn: 'Has a printer', print: true, sms: false, quiet: false },
    { v: 'sms', bn: 'সেভ + SMS রসিদ', en: 'Save + SMS receipt', hBn: 'কাস্টমারের মোবাইল লাগবে', hEn: 'Needs a mobile number', print: false, sms: true, quiet: false },
    { v: 'print_sms', bn: 'সেভ + প্রিন্ট ও SMS', en: 'Save + print & SMS', hBn: 'দুটোই', hEn: 'Both', print: true, sms: true, quiet: false },
];
export const payActionOf = (store) => store.sales_posPrefs?.payAction || store.stk_settings?.pos?.payAction || 'show';

// Brand scale 50…900 per colour. Green = the app's own (no override).
const SCALES = {
    blue: ['#eff6ff', '#dbeafe', '#bfdbfe', '#93c5fd', '#60a5fa', '#3b82f6', '#2563eb', '#1d4ed8', '#1e40af', '#1e3a8a'],
    violet: ['#f5f3ff', '#ede9fe', '#ddd6fe', '#c4b5fd', '#a78bfa', '#8b5cf6', '#7c3aed', '#6d28d9', '#5b21b6', '#4c1d95'],
    orange: ['#fff7ed', '#ffedd5', '#fed7aa', '#fdba74', '#fb923c', '#f97316', '#ea580c', '#c2410c', '#9a3412', '#7c2d12'],
    slate: ['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8', '#64748b', '#475569', '#334155', '#1e293b', '#0f172a'],
};
export const POS_THEMES = [
    { v: 'green', bn: 'সবুজ', en: 'Green', dot: '#0e644f' },
    { v: 'blue', bn: 'নীল', en: 'Blue', dot: SCALES.blue[7] },
    { v: 'violet', bn: 'বেগুনি', en: 'Violet', dot: SCALES.violet[7] },
    { v: 'orange', bn: 'কমলা', en: 'Orange', dot: SCALES.orange[7] },
    { v: 'slate', bn: 'ধূসর', en: 'Grey', dot: SCALES.slate[7] },
];

// One stylesheet, injected once: `.pos-theme-x` re-points the brand tokens; dark mode gets dark tints like ui/theme.js.
let injected = false;
export function ensurePosThemes() {
    if (injected || typeof document === 'undefined') return;
    injected = true;
    const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
    const surface = '#1a1d1c';
    const mix = (c, p, b) => `color-mix(in oklab, ${c} ${p}%, ${b})`;
    const css = Object.entries(SCALES)
        .map(([k, sc]) => {
            const light = steps.map((s, i) => `--color-brand-${s}:${sc[i]}`).join(';');
            const c = sc[5];
            const dark = `--color-brand-50:${mix(c, 13, surface)};--color-brand-100:${mix(c, 20, surface)};--color-brand-200:${mix(c, 32, surface)}`;
            return `.pos-theme-${k}{${light}}html.dark .pos-theme-${k}{${dark}}html.dark .pos-theme-${k} .text-brand-600,html.dark .pos-theme-${k} .text-brand-500{color:${mix(c, 80, '#fff')}}html.dark .pos-theme-${k} .text-brand-700,html.dark .pos-theme-${k} .text-brand-800,html.dark .pos-theme-${k} .text-brand-900{color:${mix(c, 55, '#fff')}}`;
        })
        .join('\n');
    const el = document.createElement('style');
    el.id = 'pos-themes';
    el.textContent = css;
    document.head.appendChild(el);
}

/** The look in use: counter choice unless the owner locked it, else the shop default. */
export function posLookOf(store, wide) {
    const shop = store.stk_settings?.pos || {};
    const mine = store.sales_posPrefs || {};
    const locked = !!shop.lookLock;
    const layout = (!locked && mine.layout) || shop.layout || 'card';
    const theme = (!locked && mine.theme) || shop.theme || 'green';
    // category chips: the counter's own switch, else the shop's (Settings → বিক্রির কাউন্টার); "same look everywhere" = the shop's
    const cats = (!locked && mine.cats != null ? mine.cats : shop.cats) !== false;
    // picture: 'none' | 'side' (small, left — default) | 'top' (big, card only). Old counter switch images:false = 'none'.
    const mineImg = mine.imgMode || (mine.images === false ? 'none' : null);
    const img = (!locked && mineImg) || shop.imgMode || 'side';
    return { layout: wide ? layout : 'card', chosenLayout: layout, theme, locked, cats, img };
}

/** Layout cards + colour dots. Used in Settings → POS (shop default) and the POS ⋯ menu (this counter). */
export function LookPicker({ layout, theme, onLayout, onTheme, L, disabled }) {
    return (
        <div className={cx('space-y-3', disabled && 'pointer-events-none opacity-50')}>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={L('পাতার ধরন', 'Layout')}>
                {POS_LAYOUTS.map((x) => (
                    <button
                        key={x.v}
                        type="button"
                        role="radio"
                        aria-checked={layout === x.v}
                        onClick={() => onLayout(x.v)}
                        className={cx('flex min-h-24 flex-col items-start gap-1 rounded-xl p-2.5 text-left ring-1', layout === x.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}
                    >
                        <LayoutThumb v={x.v} />
                        <span className="flex items-center gap-1 text-sm font-semibold">
                            <x.icon className="h-3.5 w-3.5" /> {L(x.bn, x.en)}
                        </span>
                        <span className="text-[11px] leading-snug text-muted">{L(x.dBn, x.dEn)}</span>
                    </button>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={L('রঙ', 'Colour')}>
                <span className="text-xs text-muted">{L('রঙ', 'Colour')}:</span>
                {POS_THEMES.map((t) => (
                    <button
                        key={t.v}
                        type="button"
                        role="radio"
                        aria-checked={theme === t.v}
                        onClick={() => onTheme(t.v)}
                        title={L(t.bn, t.en)}
                        className={cx('flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-xs ring-1', theme === t.v ? 'font-semibold ring-2 ring-ink' : 'ring-line hover:bg-slate-50')}
                    >
                        <span className="grid h-5 w-5 place-items-center rounded-full text-white" style={{ background: t.dot }}>
                            {theme === t.v && <Check className="h-3 w-3" />}
                        </span>
                        {L(t.bn, t.en)}
                    </button>
                ))}
            </div>
        </div>
    );
}

/** Tiny drawing of each layout so nobody picks blind. */
function LayoutThumb({ v }) {
    const box = 'rounded-[2px] bg-slate-300';
    return (
        <div className="mb-0.5 flex h-9 w-full gap-1 rounded-md bg-slate-100 p-1" aria-hidden>
            <div className="flex flex-1 flex-col gap-0.5">
                {v === 'table' && <div className="h-1 w-full rounded-[2px] bg-brand-300" />}
                {v === 'list' ? (
                    [0, 1, 2, 3].map((i) => <div key={i} className={cx(box, 'h-1 w-full')} />)
                ) : (
                    <div className="grid flex-1 grid-cols-3 gap-0.5">
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                            <div key={i} className={box} />
                        ))}
                    </div>
                )}
            </div>
            <div className="flex w-1/3 flex-col gap-0.5">
                {v === 'table' ? [0, 1, 2].map((i) => <div key={i} className="h-1 w-full rounded-[1px] bg-slate-400" />) : <div className="h-3 w-full rounded-[2px] bg-slate-300" />}
                <div className="mt-auto h-2 w-full rounded-[2px] bg-brand-500" />
            </div>
        </div>
    );
}

/** The three picture choices (POS ⋯ menu and Settings → বিক্রির কাউন্টার). */
export const IMG_MODES = [
    { value: 'none', bn: 'নেই', en: 'None' },
    { value: 'side', bn: 'পাশে ছোট', en: 'Small, left' },
    { value: 'top', bn: 'ওপরে বড়', en: 'Big, on top' },
];
