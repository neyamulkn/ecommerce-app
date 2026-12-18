// Small building blocks shared by the Admin, Supplier and Partner portals (Agent F).

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../../mock/store';
import { ChevronRight, SearchX } from 'lucide-react';
import { Button, Card, EmptyState, Field, FormDrawer, Input, Modal, Select, StatusBadge as KitStatusBadge } from '../../ui/kit';
import CoreTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import RowActions from '../../ui/RowActions';
import useLocalTable from '../../lib/useLocalTable';
import { cx, digits } from '../../lib/format';

/** Tab kept in ?tab= so menu items and dashboard cards can deep-link. */
export function useTab(def) {
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') || def;
    return [tab, (t) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', t); return n; }, { replace: true })];
}

/**
 * Table on md+, cards below md. Same header style everywhere; clickable rows get a trailing chevron (row action).
 * columns: [{ key, label, render?(row), className?, hideMobile? }]; mobile?(row) overrides the card body.
 * empty: string (title) or { icon, title, text, actionLabel, onAction, to } for the standard EmptyState.
 */
// pageSize: rows per page (desktop page numbers / phone "আরও দেখুন"); 0 = all. Same props as before, but it is now a thin
// adapter over core's DataTable + DataTablePagination (docs/cross/tables-filters.md) — every Admin / Supplier / Partner list
// gets the one table and the one pagination without touching each page.
//
// Optional "list page" props (owner 2026-11-23, same as core /admin/crm/leads — docs/cross/tables-filters.md):
//   title            → the core card header (DataTableFilters variant="dropdown"): title left, search + filters right,
//                      table attached under it
//   search           → placeholder string, or { placeholder, text(row) } (what is searched; default = the columns' plain values)
//   filters          → [{ name, label, placeholder, options:[{value,label}], toolbar?: true (stays in the bar), test(row, value) }]
//   toolbarActions   → extra buttons in the bar (CSV, প্রিন্ট …)
//   actions(row)     → the "কাজ" column: { onView, viewLabel?, viewIcon?, items:[…] } for ui/RowActions (দেখুন + ⋮), or null
export function DataTable({ columns, rows, onRow, mobile, empty = 'কিছু নেই', rowKey = (r) => r.id, rowLabel = 'খুলুন', pageSize = 12, title, search, filters = [], toolbarActions, actions }) {
    const header = !!(title || search || filters.length);
    const F0 = Object.fromEntries([['search', ''], ...filters.map((x) => [x.name, x.initial ?? ''])]);
    const [fv, setFv] = useState(F0);
    const textOf = typeof search === 'object' && search?.text ? search.text : (r) => columns.map((c) => (['string', 'number'].includes(typeof r[c.key]) ? r[c.key] : '')).join(' ');
    const q = String(fv.search || '').trim().toLowerCase();
    const shown = header ? rows.filter((r) => (!q || String(textOf(r)).toLowerCase().includes(q)) && filters.every((x) => fv[x.name] === '' || fv[x.name] == null || (x.test ? x.test(r, fv[x.name]) : String(r[x.name]) === String(fv[x.name])))) : rows;
    const tbl = useLocalTable(shown, { perPage: pageSize || Math.max(1, shown.length), resetOn: [shown.length, shown[0] && rowKey(shown[0]), JSON.stringify(fv)] });
    if (!rows.length) {
        const e = typeof empty === 'string' ? { title: empty } : empty;
        return (
            <Card>
                <EmptyState compact tone="slate" icon={e.icon || SearchX} title={e.title} text={e.text} actionLabel={e.actionLabel} onAction={e.onAction} to={e.to} action={e.action} />
            </Card>
        );
    }
    const cell = (c, r) => (c.render ? c.render(r) : r[c.key]);
    const keyOpen = (r) => (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onRow(r);
        }
    };
    const cols = [
        ...columns.map((c) => ({ key: c.key, label: c.label, className: cx('whitespace-nowrap', c.className) })),
        ...(actions ? [{ key: '__act', label: 'কাজ', className: 'text-right' }] : onRow ? [{ key: '__open', label: <span className="sr-only">{rowLabel}</span>, width: '40px' }] : []),
    ];
    const bar = header && (
        <DataTableFilters
            variant="dropdown"
            title={title}
            className="mb-3"
            manual={false}
            debounceMs={200}
            filters={fv}
            setFilters={setFv}
            onReset={() => setFv(F0)}
            toolbarActions={toolbarActions}
            fields={[
                ...(search ? [{ name: 'search', type: 'search', label: 'খুঁজুন', placeholder: typeof search === 'string' ? search : search.placeholder || 'খুঁজুন' }] : []),
                ...filters.map((x) => ({ name: x.name, type: 'select', label: x.label, placeholder: x.placeholder || 'সব', options: x.options, showInToolbar: !!x.toolbar })),
            ]}
        />
    );
    return (
        <>
        {bar}
        <CoreTable
            columns={cols}
            data={tbl.data}
            rowKey={rowKey}
            tableClassName="w-full"
            renderRow={(r) => (
                <DataTableRow
                    key={rowKey(r)}
                    onClick={onRow ? () => onRow(r) : undefined}
                    onKeyDown={onRow ? keyOpen(r) : undefined}
                    tabIndex={onRow ? 0 : undefined}
                    className={cx(onRow && 'group cursor-pointer focus-visible:bg-slate-50 focus-visible:outline-none')}
                >
                    {columns.map((c) => (
                        <DataTableCell key={c.key} className={cx('h-12', c.className)}>{cell(c, r)}</DataTableCell>
                    ))}
                    {actions && (
                        <DataTableCell className="text-right">
                            {actions(r) ? <RowActions {...actions(r)} /> : null}
                        </DataTableCell>
                    )}
                    {onRow && !actions && (
                        <DataTableCell className="w-10 text-right">
                            <ChevronRight className="inline h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-600" aria-hidden="true" />
                        </DataTableCell>
                    )}
                </DataTableRow>
            )}
            mobileCard={(r) => (
                <Card
                    className={cx('p-3.5', onRow && 'relative cursor-pointer pr-9 active:bg-slate-50')}
                    onClick={onRow ? () => onRow(r) : undefined}
                    onKeyDown={onRow ? keyOpen(r) : undefined}
                    tabIndex={onRow ? 0 : undefined}
                    role={onRow ? 'button' : undefined}
                >
                    {mobile ? (
                        mobile(r)
                    ) : (
                        <div className="space-y-1">
                            <div className="font-medium">{cell(columns[0], r)}</div>
                            {columns.slice(1).filter((c) => !c.hideMobile).map((c) => (
                                <div key={c.key} className="flex items-center justify-between gap-3 text-sm">
                                    <span className="text-muted">{c.label}</span>
                                    <span className="text-right">{cell(c, r)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    {onRow && <ChevronRight className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />}
                </Card>
            )}
            footer={pageSize ? <DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[pageSize, 25, 50, 100].filter((v, i, a) => a.indexOf(v) === i)} loadMore={tbl.loadMore} /> : null}
            notFoundMessage={header ? 'এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।' : undefined}
        />
        </>
    );
}

export function Toggle({ on, onChange, label }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={label}
            onClick={(e) => {
                e.stopPropagation();
                onChange(!on);
            }}
            className="grid h-11 w-14 shrink-0 place-items-center"
        >
            <span className={cx('relative h-6 w-11 rounded-full transition', on ? 'bg-brand-600' : 'bg-slate-300')}>
                <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} />
            </span>
        </button>
    );
}

export const KV = ({ k, v }) => (
    <div className="flex justify-between gap-3 py-1 text-sm">
        <dt className="text-muted">{k}</dt>
        <dd className="text-right tabular-nums">{v}</dd>
    </div>
);

/** Page-specific status map ({ key: { label, tone } }); unknown keys fall back to the kit's Bangla STATUS_LABELS. */
export function StatusBadge({ map = {}, value }) {
    const m = map[value];
    return m ? <KitStatusBadge status={value} label={m.label} tone={m.tone} /> : <KitStatusBadge status={value} />;
}

/** Horizontal bars. data: [{ label, value, hint? }] */
export function Bars({ data, format = (v) => v, tone = 'bg-brand-600' }) {
    const max = Math.max(1, ...data.map((x) => x.value));
    return (
        <div className="space-y-2.5">
            {data.map((x) => (
                <div key={x.label}>
                    <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span className="truncate">{x.label}</span>
                        <span className="tabular-nums text-muted">{format(x.value)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div className={cx('h-full rounded-full', tone)} style={{ width: `${(x.value / max) * 100}%` }} />
                    </div>
                </div>
            ))}
        </div>
    );
}

/** Vertical mini column chart. data: [{ label, value }] */
export function Columns({ data, format = (v) => v, height = 120 }) {
    const max = Math.max(1, ...data.map((x) => x.value));
    return (
        <div className="flex items-end gap-2" style={{ height: height + 36 }}>
            {data.map((x) => (
                <div key={x.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] tabular-nums text-muted">{format(x.value)}</span>
                    <div className="w-full rounded-t-lg bg-brand-600/85" style={{ height: Math.max(4, (x.value / max) * height) }} />
                    <span className="truncate text-[11px] text-muted">{x.label}</span>
                </div>
            ))}
        </div>
    );
}

/** Ask for a reason (reject, dispute…) — a big decision, so a Modal (no outside-click close; typed text asks before closing). */
export function ReasonSheet({ open, onClose, title, presets = [], onSubmit, cta = 'নিশ্চিত করুন', danger = true }) {
    const [text, setText] = useState('');
    const close = () => {
        setText('');
        onClose();
    };
    return (
        <Modal
            open={open}
            onClose={close}
            title={title}
            dirty={!!text.trim()}
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={close}>
                        বাতিল
                    </Button>
                    <Button
                        className="flex-[2]"
                        variant={danger ? 'danger' : 'primary'}
                        disabled={!text.trim()}
                        onClick={() => {
                            onSubmit(text.trim());
                            setText('');
                        }}
                    >
                        {cta}
                    </Button>
                </div>
            }
        >
            <div className="space-y-3">
                {presets.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        {presets.map((p) => (
                            <button key={p} type="button" aria-pressed={text === p} onClick={() => setText(p)} className={cx('min-h-11 rounded-full px-4 py-2 text-sm ring-1', text === p ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                {p}
                            </button>
                        ))}
                    </div>
                )}
                <Field label="কারণ">
                    <textarea className="min-h-24 w-full rounded-xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" value={text} onChange={(e) => setText(e.target.value)} placeholder="কারণ লিখুন — ব্যবহারকারী এটা দেখবে" />
                </Field>
            </div>
        </Modal>
    );
}

/**
 * Generic add/edit form in a FormDrawer (sticky বাতিল / সেভ, Enter submits, unsaved text asks before closing).
 * fields: [{ key, label, type?: 'text'|'number'|'select'|'textarea'|'tel', options?, placeholder?, hint?, required? }]
 */
export function FormSheet({ open, onClose, title, fields, initial = {}, onSave, cta = 'সেভ করুন' }) {
    const [vals, setVals] = useState(initial);
    const [lastOpen, setLastOpen] = useState(false);
    if (open && !lastOpen) {
        setLastOpen(true);
        setVals(initial);
    } else if (!open && lastOpen) setLastOpen(false);
    const ok = fields.every((f) => !f.required || String(vals[f.key] ?? '').trim());
    const set = (k, v) => setVals((x) => ({ ...x, [k]: v }));
    const dirty = fields.some((f) => String(vals[f.key] ?? '') !== String(initial[f.key] ?? ''));
    return (
        <FormDrawer
            open={open}
            onClose={onClose}
            title={title}
            saveText={cta}
            saveDisabled={!ok}
            dirty={dirty}
            onSave={() => {
                const out = { ...vals };
                fields.forEach((f) => f.type === 'number' && out[f.key] !== undefined && (out[f.key] = parseFloat(out[f.key]) || 0));
                onSave(out);
                return false; // the caller closes it (setX(null)) — avoids a second onClose
            }}
        >
            <div className="space-y-3">
                {fields.map((f) => (
                    <Field key={f.key} label={f.label + (f.required ? ' *' : '')} hint={f.hint}>
                        {f.type === 'select' ? (
                            <Select value={vals[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                                <option value="">— বাছুন —</option>
                                {f.options.map((o) => {
                                    const v = typeof o === 'string' ? o : o.value;
                                    return <option key={v} value={v}>{typeof o === 'string' ? o : o.label}</option>;
                                })}
                            </Select>
                        ) : f.type === 'textarea' ? (
                            <textarea className="min-h-20 w-full rounded-xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" value={vals[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
                        ) : (
                            <Input
                                value={vals[f.key] ?? ''}
                                placeholder={f.placeholder}
                                inputMode={f.type === 'number' ? 'decimal' : f.type === 'tel' ? 'tel' : undefined}
                                onChange={(e) => set(f.key, e.target.value)}
                            />
                        )}
                    </Field>
                ))}
            </div>
        </FormDrawer>
    );
}

/** Decorative QR-like block (deterministic from text). Real app renders a real QR. */
export function FakeQr({ text, size = 168 }) {
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const n = 21;
    const cells = [];
    for (let i = 0; i < n * n; i++) {
        h = (h * 1103515245 + 12345) >>> 0;
        const x = i % n, y = Math.floor(i / n);
        const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
        const on = finder ? (x % 6 === 0 || y % 6 === 0 || (x % 7 >= 2 && x % 7 <= 4 && y % 7 >= 2 && y % 7 <= 4) || (x > 13 && (x - 14) % 6 === 0) || (y > 13 && (y - 14) % 6 === 0)) : (h >> 16) & 1;
        cells.push(on);
    }
    return (
        <div className="inline-grid rounded-xl bg-white p-2 ring-1 ring-line" style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, width: size, height: size }}>
            {cells.map((on, i) => (
                <span key={i} className={on ? 'bg-ink' : ''} />
            ))}
        </div>
    );
}

export function useCopy() {
    const { notify } = useStore();
    return (text, msg = 'কপি হয়েছে') => {
        try {
            navigator.clipboard?.writeText(text);
        } catch {
            /* ignore */
        }
        notify(msg);
    };
}

/** Pipeline steps with the current one highlighted; onPick(step) moves it. */
export function Pipeline({ steps, value, onPick }) {
    const idx = steps.findIndex((s) => s.value === value);
    return (
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5">
            {steps.map((s, i) => (
                <button
                    key={s.value}
                    type="button"
                    aria-current={i === idx ? 'step' : undefined}
                    onClick={() => onPick?.(s.value)}
                    className={cx(
                        'flex h-11 shrink-0 items-center rounded-full px-3.5 text-sm font-medium ring-1 transition',
                        i < idx && 'bg-brand-50 text-brand-800 ring-brand-200',
                        i === idx && 'bg-brand-700 text-white ring-brand-700',
                        i > idx && 'bg-white text-slate-500 ring-line',
                    )}
                >
                    {digits(String(i + 1))}. {s.label}
                </button>
            ))}
        </div>
    );
}

export const SearchBox = ({ value, onChange, placeholder = 'খুঁজুন…' }) => (
    <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="mb-3" />
);

export const Note = ({ children, tone = 'sky' }) => {
    const t = { sky: 'bg-sky-50 text-sky-900 ring-sky-200', amber: 'bg-amber-50 text-amber-900 ring-amber-200', green: 'bg-emerald-50 text-emerald-900 ring-emerald-200', slate: 'bg-slate-50 text-slate-700 ring-line' };
    return <div className={cx('rounded-2xl p-3 text-sm ring-1', t[tone])}>{children}</div>;
};
