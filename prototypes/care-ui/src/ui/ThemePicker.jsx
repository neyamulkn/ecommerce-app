// Theme setting control: Light / Dark / Phone setting. Used in the help sheet, the "More" sheet,
// patient & community settings, and (compact) in the landing page top bar.
import { Sun, Moon, Smartphone } from 'lucide-react';
import { useTheme, THEME_OPTIONS } from './theme';
import { cx } from '../lib/format';

const ICON = { light: Sun, dark: Moon, system: Smartphone };

export default function ThemePicker({ lang = 'bn', className = '' }) {
    const [mode, setMode] = useTheme();
    return (
        <div className={cx('rounded-xl border border-line p-3', className)}>
            <div className="mb-2">
                <span className="block font-medium">{lang === 'en' ? 'Theme' : 'থিম (রং)'}</span>
                <span className="text-xs text-muted">{lang === 'en' ? 'Dark is easier on the eyes at night' : 'রাতে ডার্ক চোখের জন্য আরামদায়ক'}</span>
            </div>
            <div role="radiogroup" className="grid grid-cols-3 gap-1.5">
                {THEME_OPTIONS.map((o) => {
                    const Icon = ICON[o.value];
                    const on = mode === o.value;
                    return (
                        <button
                            key={o.value}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => setMode(o.value)}
                            className={cx('flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium', on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line text-slate-600')}
                        >
                            <Icon className="h-4 w-4" /> {lang === 'en' ? o.en : o.bn}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/** One-tap cycle button for tight headers (landing page). */
export function ThemeCycle({ lang = 'bn' }) {
    const [mode, setMode] = useTheme();
    const order = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(mode) + 1) % order.length];
    const Icon = ICON[mode];
    const label = THEME_OPTIONS.find((o) => o.value === mode);
    return (
        <button type="button" onClick={() => setMode(next)} aria-label={lang === 'en' ? `Theme: ${label.en}` : `থিম: ${label.bn}`} title={lang === 'en' ? label.en : label.bn} className="grid h-11 w-11 place-items-center rounded-xl text-slate-600 hover:bg-slate-100">
            <Icon className="h-5 w-5" />
        </button>
    );
}
