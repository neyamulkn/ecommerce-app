// The inner tab bar of a settings section — same look as the core site's SettingsTabs
// (resources/js/backend/pages/settings/components/SettingsTabs.jsx): one full-width card, equal tabs with an icon and a
// name, the open one underlined. Nest freely: a section → these tabs → SubTabs for the small parts inside a tab.
//   items: [{ value, label, icon?, count? }]

import { cx, fmtNum } from '../lib/format';

export default function SettingsTabs({ items = [], value, onChange, className, 'aria-label': ariaLabel }) {
    return (
        <div role="tablist" aria-label={ariaLabel} className={cx('no-scrollbar flex overflow-x-auto rounded-2xl border border-line bg-white shadow-sm', className)}>
            {items.map((t) => {
                const on = t.value === value;
                const I = t.icon;
                return (
                    <button
                        key={t.value}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => onChange(t.value)}
                        className={cx('flex min-h-12 min-w-[8.5rem] flex-1 items-center justify-center gap-2 border-b-2 px-3 text-sm font-medium transition', on ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-500 hover:text-ink')}
                    >
                        {I && <I className="h-4 w-4 shrink-0" />}
                        <span className="whitespace-nowrap">{t.label}</span>
                        {t.count ? <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-800">{typeof t.count === 'number' ? fmtNum(t.count) : t.count}</span> : null}
                    </button>
                );
            })}
        </div>
    );
}
