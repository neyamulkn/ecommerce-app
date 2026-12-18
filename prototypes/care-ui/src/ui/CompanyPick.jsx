// Pick one or more medicine companies from ADMIN'S ONE LIST (adm_manufacturers) — the same list "ওষুধ যোগ" uses.
// Owner 2026-11-25: common things (company, generic, unit…) come from Admin so every place uses the same name — then a
// pharmacy can find "who supplies Square", and a supplier can find "shops where Square sells".
// Built on the shared helper @backend/components/input/MultiSelectDropdown (core's input, same look): here with
// allowCreate ON — a near name offers "আগে থেকে আছে: Opsonin — এটা নিন" first; a really new one works at once, shows
// "নতুন" on its chip and goes to Admin (add for all, or merge). Other pages use the same helper with allowCreate off.
//   <CompanyPick value={['Beximco']} onChange={setList} suggest={['Square']} />
// After saving, call noteNewCompanies(st, list) so Admin sees names that are not on the list yet.

import { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { useStore } from '../mock/store';
import MultiSelectDropdown from '@backend/components/input/MultiSelectDropdown';
import { likelyCompany, onCompanyList, companyKey } from '../lib/companyName';
import { shopOf } from '../lib/shop';

/** names not on Admin's list → Admin's review list (once each) */
export function noteNewCompanies(st, list = []) {
    const mf = st.adm_manufacturers || [];
    list.filter((c) => c && !onCompanyList(c, mf)).forEach((c) => st.adm_noteCompanyName?.(c, shopOf(st)?.name || ''));
}

export default function CompanyPick({ value = [], onChange, suggest = [], disabled, placeholder }) {
    const st = useStore();
    const { L } = st;
    placeholder = placeholder ?? L('কোম্পানি বাছুন', 'Pick company');
    const mf = st.adm_manufacturers || [];
    // the shop's own medicines' companies first (what it really buys), then the rest of Admin's list
    const listOptions = useMemo(() => {
        const used = {};
        (st.medicines || []).forEach((m) => m.company && (used[companyKey(m.company)] = (used[companyKey(m.company)] || 0) + 1));
        return [...mf]
            .sort((a, b) => (used[companyKey(b.short)] || 0) - (used[companyKey(a.short)] || 0) || a.short.localeCompare(b.short))
            .map((m) => ({ value: m.short, label: m.short, sub: m.name !== m.short ? m.name : undefined }));
    }, [mf, st.medicines]);
    // names already chosen that are not on the list (typed new) still show as chips
    const options = [...listOptions, ...value.filter((v) => !listOptions.some((o) => o.value === v)).map((v) => ({ value: v, label: v, isNew: true }))];
    const has = (c) => value.some((x) => companyKey(x) === companyKey(c));
    const add = (c) => c && !has(c) && onChange([...value, c.trim()]);
    const tips = suggest.filter((c) => c && !has(c));
    return (
        <div className="space-y-2">
            <MultiSelectDropdown
                aria-label={L('কোম্পানি', 'Company')}
                value={value}
                options={options}
                onChange={onChange}
                disabled={disabled}
                placeholder={placeholder}
                searchPlaceholder={L('কোম্পানি খুঁজুন — Square, Beximco…', 'Search company — Square, Beximco…')}
                emptyText={L('এই নামে কোম্পানি নেই', 'No company by that name')}
                allowCreate
                onCreate={add}
                findSimilar={(t) => {
                    const m = likelyCompany(t, mf);
                    return m ? { value: m.short, label: m.short } : null;
                }}
                createLabel={(t) => L(`“${t}” — নতুন কোম্পানি যোগ করুন`, `“${t}” — add new company`)}
                chipNote={(o) => (o.isNew ? L('নতুন', 'New') : '')}
            />
            {!disabled && tips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-muted">{L('আগে কিনেছেন:', 'Bought before:')}</span>
                    {tips.map((c) => (
                        <button key={c} type="button" onClick={() => add(c)} className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 ring-1 ring-line hover:bg-slate-50">
                            <Plus className="h-3 w-3" /> {c}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
