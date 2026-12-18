// "এলাকা বাছুন" — ONE box for every place on the site (owner 2026-11-25; design docs/cross/locations.md).
// Two roads in the same panel (Daraz-style steps + search, owner's idea):
//   • steps: বিভাগ → জেলা → উপজেলা → গ্রাম / বাজার (unions are skipped — their villages show under the upazila with the
//     union's name small; most people don't know their union). Breadcrumb on top goes back.
//   • search on top, any level, any language / spelling. Picking a village fills district + upazila by itself (every place
//     knows what it is inside); picking an upazila jumps straight into its village list. Results inside the current step first.
// Ideas from core's components/input/LocationSelect.jsx (server search 25 at a time · the chosen place always shown · value = id).
//   <LocationPick value={id} onChange={(id, row) => …} />                        one place — upazila or smaller by default
//   <LocationPick multiple value={[ids]} onChange={(ids) => …} />                service areas — tick any level ("পুরো মিঠাপুকুর")
//   types         — levels that can be chosen (others only open the next step)
//   allowCreate   — village / bazar not on the list: inside an upazila it is added right there; elsewhere "কোন এলাকার
//                   ভেতরে?" first. Works at once, goes to Admin (adm_suggestArea). Off by default (like MultiSelectDropdown).
// The house / road / block / landmark line is a separate text box next to this one (not a list).
// Real build: GET /locations/children?parent= (one step) · GET /locations/search?q=&types=&limit=25.

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, MapPin, Plus, Search, X } from 'lucide-react';
import { useStore } from '../mock/store';
import { flatLocations, nameOf, pathText, searchLocations, TYPE_BN } from '../lib/locations';
import { normalize } from '../lib/search';
import { cx } from '../lib/format';

const SHORT_EN = { division: 'Division', district: 'District', upazila: 'Upazila', union: 'Union', area: 'Village / bazar' };
const SHORT = (t, lang) => (lang === 'en' ? SHORT_EN[t] || t : TYPE_BN[t]?.split(' / ')[0] || '');
const ADD_INSIDE = ['upazila', 'union']; // a new village / bazar can be added straight into these steps

export default function LocationPick({ value, onChange, multiple = false, types, allowCreate = false, placeholder, by = '', search, 'aria-label': ariaLabel, className }) {
    const st = useStore();
    const { L } = st;
    placeholder = placeholder || L('খুঁজুন — মিরপুর ১০, মিঠাপুকুর…', 'Search — Mirpur 10, Mithapukur…');
    ariaLabel = ariaLabel || L('এলাকা', 'Area');
    const tree = st.adm_locations || [];
    const lang = st.lang === 'en' ? 'en' : 'bn';
    const flat = flatLocations(tree);
    const byId = new Map(flat.map((r) => [r.id, r]));
    const can = (type) => (types || (multiple ? ['district', 'upazila', 'union', 'area'] : ['upazila', 'union', 'area'])).includes(type);

    const [open, setOpen] = useState(false);
    const [q, setQ] = useState('');
    const [at, setAt] = useState(null); // the step we are in (a location id; null = all divisions)
    const [hi, setHi] = useState(0);
    const [adding, setAdding] = useState(null); // { name } → choosing where it is (outside an upazila)
    const box = useRef(null);
    const input = useRef(null);
    const ids = multiple ? value || [] : value ? [value] : [];
    const chosen = ids.map((id) => byId.get(id)).filter(Boolean); // the chosen place always shows (core: selected_id)
    const here = at ? byId.get(at) : null;

    useEffect(() => {
        if (!open) return undefined;
        const off = (e) => !box.current?.contains(e.target) && close();
        document.addEventListener('mousedown', off);
        document.addEventListener('touchstart', off);
        return () => {
            document.removeEventListener('mousedown', off);
            document.removeEventListener('touchstart', off);
        };
    }, [open]);
    useEffect(() => setHi(0), [q, at, adding]);

    const openPanel = () => {
        // a chosen single place opens at its own step (to change the village, not start from the division again)
        const r = !multiple && chosen[0];
        setAt(r ? (r.type === 'area' ? r.trail[r.trail.length - 2]?.id : r.id) || null : null);
        setOpen(true);
    };
    const close = () => (setOpen(false), setAdding(null), setQ(''));
    const go = (id) => (setAt(id), setQ(''), setAdding(null), input.current?.focus());

    // what the step shows: under an upazila every village / bazar inside (unions folded in, their name small)
    const stepRows = () => {
        if (!here) return tree.filter((n) => n.review !== 'merged').map((n) => byId.get(n.id));
        const kids = (here.node.children || []).filter((n) => n.review !== 'merged');
        if (here.type !== 'upazila') return kids.map((n) => byId.get(n.id));
        return kids.flatMap((n) => (n.type === 'union' ? (n.children || []).filter((c) => c.review !== 'merged').map((c) => byId.get(c.id)) : [byId.get(n.id)]));
    };
    const found = () => {
        const rows = search ? search(q) : searchLocations(tree, q, { limit: 25 });
        return here ? [...rows].sort((a, b) => Number(!a.trail.some((n) => n.id === at)) - Number(!b.trail.some((n) => n.id === at))) : rows;
    };
    const rows = (adding ? searchLocations(tree, q, { types: ADD_INSIDE, limit: 25 }) : q.trim() ? found() : stepRows()).filter(Boolean);
    const exact = q.trim() && rows.some((r) => [r.node.name, ...(r.node.names || []).map((x) => x.name)].some((n) => normalize(n) === normalize(q)));
    const addHere = here && ADD_INSIDE.includes(here.type);
    const canAdd = allowCreate && !adding && q.trim().length >= 2 && !exact;

    const toggle = (row) => {
        const next = ids.includes(row.id) ? ids.filter((x) => x !== row.id) : [...ids, row.id];
        onChange(next, next.map((id) => byId.get(id)));
    };
    const choose = (row) => (multiple ? toggle(row) : (onChange(row.id, row), close()));
    // a row: a village is chosen; a bigger place opens its next step (the step above is filled by itself)
    const tap = (row) => (adding ? createUnder(row) : row.type === 'area' ? choose(row) : go(row.id));
    const create = (parentId) => {
        const id = st.adm_suggestArea({ name: (adding?.name || q).trim(), parentId, by });
        setAdding(null);
        setQ('');
        if (!id) return;
        if (multiple) onChange([...ids, id]);
        else (onChange(id, null), close());
    };
    const createUnder = (parent) => create(parent.id);
    const startAdd = () => (addHere ? create(at) : (setAdding({ name: q.trim() }), setQ('')));

    // one list for the keyboard: [whole place] + rows + [add]
    const whole = here && !q.trim() && !adding && can(here.type) ? here : null;
    const items = [...(whole ? [{ k: 'whole', row: whole }] : []), ...rows.map((row) => ({ k: row.id, row })), ...(canAdd ? [{ k: 'add' }] : [])];
    const onKey = (e) => {
        if (e.key === 'ArrowDown') (e.preventDefault(), setHi((h) => Math.min(items.length - 1, h + 1)));
        else if (e.key === 'ArrowUp') (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
        else if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            const it = items[hi];
            if (!it) return;
            if (it.k === 'add') startAdd();
            else if (it.k === 'whole') choose(it.row);
            else tap(it.row);
        } else if (e.key === 'Escape') (e.stopPropagation(), adding ? setAdding(null) : close());
        else if (e.key === 'Backspace' && !q && here) go(here.trail[here.trail.length - 2]?.id || null);
    };

    return (
        <div ref={box} className={cx('relative', className)}>
            {/* the box: chosen place(s) — the full path, in the person's language */}
            <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
                onClick={(e) => (e.preventDefault(), open ? close() : openPanel())}
                className={cx('flex min-h-12 w-full items-center gap-2 rounded-xl border bg-white px-3 py-2 text-left text-[15px]', open ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-line')}
            >
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                <span className={cx('flex min-w-0 flex-1 flex-wrap gap-1.5', !chosen.length && 'text-slate-400')}>
                    {!chosen.length
                        ? multiple
                            ? L('এলাকা বাছুন — একাধিক', 'Choose areas — any number')
                            : L('বিভাগ, জেলা, উপজেলা, গ্রাম / বাজার', 'Division, district, upazila, village / bazar')
                        : multiple
                          ? chosen.map((r) => (
                                <span key={r.id} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-100 py-0.5 pl-2 pr-0.5 text-sm">
                                    <span className="truncate">{nameOf(r.node, lang)}</span>
                                    <span className="text-[11px] text-muted">{r.type === 'area' ? SHORT(r.type, lang) : L(`পুরো ${SHORT(r.type)}`, `Whole ${SHORT(r.type, lang)}`)}</span>
                                    <span role="button" tabIndex={0} aria-label={L(`${nameOf(r.node, lang)} বাদ`, `Remove ${nameOf(r.node, lang)}`)} onClick={(e) => (e.stopPropagation(), toggle(r))} className="grid h-6 w-6 place-items-center rounded-md text-slate-400 hover:bg-slate-200">
                                        <X className="h-3.5 w-3.5" />
                                    </span>
                                </span>
                            ))
                          : (
                                <span className="truncate">
                                    {pathText(chosen[0], lang)}
                                    {chosen[0].node.review === 'pending' && <span className="ml-1 text-[11px] text-muted"> {L('(নতুন — Admin দেখবেন)', '(new — Admin will check)')}</span>}
                                </span>
                            )}
                </span>
                <ChevronDown className={cx('h-4 w-4 shrink-0 text-slate-400 transition', open && 'rotate-180')} />
            </button>

            {open && (
                <div className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-xl border border-line bg-white shadow-xl">
                    <div className="space-y-1.5 p-2">
                        <label className="flex h-11 items-center gap-2 rounded-lg border border-brand-500 px-3">
                            <Search className="h-4 w-4 text-slate-400" />
                            <input ref={input} autoFocus role="combobox" aria-expanded="true" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder={adding ? L('কোন উপজেলা / ইউনিয়নের ভেতরে — যেমন মিঠাপুকুর', 'Inside which upazila / union — e.g. Mithapukur') : addHere && allowCreate ? L('খুঁজুন, বা লিস্টে না থাকলে নাম লিখুন', 'Search, or type the name if not listed') : placeholder} className="no-ring h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
                            {q && <button type="button" aria-label={L('মুছুন', 'Clear')} onClick={() => (setQ(''), input.current?.focus())} className="text-slate-400"><X className="h-4 w-4" /></button>}
                        </label>
                        {adding ? (
                            <div className="flex items-center justify-between gap-2 rounded-lg bg-brand-50 px-2.5 py-1.5 text-sm text-brand-900">
                                <span>{L(`“${adding.name}” কোন উপজেলা / ইউনিয়নের ভেতরে?`, `“${adding.name}” is inside which upazila / union?`)}</span>
                                <button type="button" onClick={() => setAdding(null)} className="text-xs underline">{L('বাতিল', 'Cancel')}</button>
                            </div>
                        ) : (
                            // the steps so far — tap to go back
                            <nav aria-label={L('ধাপ', 'Steps')} className="flex flex-wrap items-center gap-0.5 px-1 text-sm">
                                <button type="button" onClick={() => go(null)} className={cx('rounded-md px-1.5 py-1', here ? 'text-brand-700 hover:bg-brand-50' : 'font-medium text-slate-700')}>{L('সব বিভাগ', 'All divisions')}</button>
                                {(here?.trail || []).map((n, i, all) => (
                                    <span key={n.id} className="inline-flex items-center gap-0.5">
                                        <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                                        <button type="button" onClick={() => go(n.id)} className={cx('rounded-md px-1.5 py-1', i < all.length - 1 ? 'text-brand-700 hover:bg-brand-50' : 'font-medium text-slate-700')}>{nameOf(n, lang)}</button>
                                    </span>
                                ))}
                            </nav>
                        )}
                    </div>
                    <ul role="listbox" aria-multiselectable={multiple || undefined} className="max-h-72 overflow-y-auto border-t border-line pb-1">
                        {items.map((it, i) => {
                            if (it.k === 'add')
                                return (
                                    <li key="add">
                                        <button type="button" onMouseEnter={() => setHi(i)} onClick={startAdd} className={cx('flex min-h-11 w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-sm font-medium text-brand-700', hi === i && 'bg-brand-50')}>
                                            <Plus className="h-4 w-4 shrink-0" /> {L(`${rows.length ? 'ওপরের কোনোটা না — ' : ''}“${q.trim()}” নতুন গ্রাম / বাজার${addHere ? ` — ${nameOf(here.node, lang)}-এ` : ''} যোগ করুন`, `${rows.length ? 'None of these — ' : ''}Add “${q.trim()}” as a new village / bazar${addHere ? ` in ${nameOf(here.node, lang)}` : ''}`)}
                                        </button>
                                    </li>
                                );
                            const r = it.row;
                            const on = ids.includes(r.id);
                            const isWhole = it.k === 'whole';
                            const opens = !isWhole && !adding && r.type !== 'area';
                            const union = here?.type === 'upazila' && !q.trim() && r.trail[r.trail.length - 2]?.type === 'union' ? r.trail[r.trail.length - 2] : null;
                            return (
                                <li key={it.k} role="option" aria-selected={on} className={cx('flex items-center', i === hi ? 'bg-slate-100' : on && 'bg-slate-50')} onMouseEnter={() => setHi(i)}>
                                    <button type="button" onClick={() => (isWhole ? choose(r) : tap(r))} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left">
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[15px]">
                                                {isWhole ? <b className="font-medium">{L('পুরো', 'All of')} {nameOf(r.node, lang)}</b> : nameOf(r.node, lang)}
                                                {!isWhole && (q.trim() || adding) && <span className="text-xs text-muted"> · {SHORT(r.type, lang)}</span>}
                                                {union && <span className="text-xs text-muted"> · {nameOf(union, lang)}</span>}
                                                {r.node.review === 'pending' && <span className="ml-1 text-[11px] text-amber-700">{L('নতুন', 'New')}</span>}
                                            </span>
                                            {/* search shows where it is — choosing it fills these by itself */}
                                            {(q.trim() || adding) && <span className="block truncate text-xs text-muted">{pathText(r, lang)}</span>}
                                            {isWhole && <span className="block text-xs text-muted">{multiple ? L('ভেতরের সব এলাকা ধরা হবে', 'Every area inside is included') : L('গ্রাম / বাজার না জানলে এখানেই থামুন', "Don't know the village / bazar? Stop here")}</span>}
                                        </span>
                                        {!multiple && on && <Check className="h-4 w-4 shrink-0 text-brand-700" />}
                                        {opens && <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />}
                                    </button>
                                    {/* many places: tick any level right in the list; the row itself opens the next step */}
                                    {multiple && !adding && can(r.type) && !isWhole && opens && (
                                        <button type="button" aria-label={L(`পুরো ${nameOf(r.node, lang)} ${on ? 'বাদ' : 'বাছুন'}`, `${on ? 'Remove' : 'Choose'} all of ${nameOf(r.node, lang)}`)} aria-pressed={on} onClick={() => toggle(r)} className="grid h-11 w-11 shrink-0 place-items-center">
                                            <span className={cx('grid h-5 w-5 place-items-center rounded-md border', on ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300')}>{on && <Check className="h-3.5 w-3.5" />}</span>
                                        </button>
                                    )}
                                    {multiple && (isWhole || !opens) && <span className={cx('mr-3 grid h-5 w-5 shrink-0 place-items-center rounded-md border', on ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300')}>{on && <Check className="h-3.5 w-3.5" />}</span>}
                                </li>
                            );
                        })}
                        {!items.length && <li className="px-3 py-3 text-sm text-muted">{adding ? L('এই নামে উপজেলা / ইউনিয়ন নেই', 'No upazila / union by this name') : q.trim() ? L('এই নামে এলাকা নেই', 'No area by this name') : L('এখানে এখনো কোনো গ্রাম / বাজার নেই', 'No village / bazar here yet')}</li>}
                        {allowCreate && addHere && !q.trim() && !adding && (
                            <li>
                                <button type="button" onClick={() => input.current?.focus()} className="flex min-h-11 w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-sm text-brand-700">
                                    <Plus className="h-4 w-4 shrink-0" /> {L('লিস্টে নেই? ওপরে গ্রাম / বাজারের নাম লিখুন', 'Not listed? Type the village / bazar name above')}
                                </button>
                            </li>
                        )}
                    </ul>
                </div>
            )}
        </div>
    );
}
