// STAND-IN for core `resources/js/backend/components/table/DataTable.jsx` — SAME props and exports
// (default DataTable, DataTableRow, DataTableCell): columns [{ key?, label, width?, minWidth?, className?, headerClassName? }
// | 'Label'], data, loading, skeletonRows, notFoundMessage, rowKey, renderRow, renderBody, children, className,
// tableClassName, tableStyle, headerClassName, bodyClassName, selection, footer.
// + `mobileCard(item, index)` (prototype addition, proposed for core): below 768px the rows show as cards instead of a
//   sideways-scrolling table — our app-like rule. Core ignores the prop, so pages stay core-compatible.
// The Laravel build deletes this file.

import { createContext, useContext, useMemo, useRef } from 'react';
import { cx } from '../../../../lib/format';

const SelCell = createContext(null);
const norm = (c, i) => (typeof c === 'string' ? { key: `${c}-${i}`, label: c } : { key: c.key || (typeof c.label === 'string' ? c.label : '') || i, label: c.label || c.name || '', width: c.width, minWidth: c.minWidth, className: c.className, headerClassName: c.headerClassName });
const px = (s) => (typeof s === 'number' ? s : typeof s === 'string' && s.endsWith('px') ? Number(s.slice(0, -2)) || 0 : 0);

export function DataTableRow({ children, className, ...props }) {
    const sel = useContext(SelCell);
    return (
        <tr className={cx('border-b border-line last:border-b-0 hover:bg-slate-50/70', className)} {...props}>
            <SelCell.Provider value={null}>
                {sel}
                {children}
            </SelCell.Provider>
        </tr>
    );
}

export function DataTableCell({ className, truncate = false, ...props }) {
    return <td className={cx('px-3 py-2.5 align-middle text-sm', truncate && 'max-w-0 truncate', className)} {...props} />;
}

/**
 * One phone card. With `selection` it selects the WhatsApp way (owner 2026-11-25 "phone a valo lagse na" — no checkbox
 * column on phones): press and hold a card → ticked; once anything is ticked, a tap ticks / unticks instead of opening.
 * `mobileCard(item, index, sel)` gets sel = { selected, selecting, toggle } so a page can turn its avatar into a ✓ and
 * let a tap on the avatar tick it (the visible way in). A ticked card always gets the brand ring.
 */
function MobileItem({ item, index, mobileCard, selection, selecting }) {
    if (!selection) return <div>{mobileCard(item, index)}</div>;
    const id = selection.getId ? selection.getId(item) : item?.id;
    const off = selection.disabled || selection.isRowDisabled?.(item);
    const on = selection.isSelected(id);
    return (
        <SelectableCard selected={on} selecting={selecting} disabled={off} onToggle={() => selection.toggleOne(id, !on)} box={false}>
            {(sel) => mobileCard(item, index, sel)}
        </SelectableCard>
    );
}

/**
 * The same hold-to-select card for card lists that are not a DataTable (refills, packets, short list, supplier orders…).
 * children = (sel) => card; sel = { selected, selecting, toggle } (pass it to <SelectAvatar> if the card has a picture).
 * box (default true): on PC (md+) a small round tick sits left of the card — a mouse user has no long-press habit.
 * Phones get no box: press and hold, or tap the picture. While `selecting`, a tap anywhere on the card ticks it.
 */
export function SelectableCard({ selected: on, selecting, disabled: off, onToggle, box = true, className, children }) {
    const timer = useRef(null);
    const start = useRef(null);
    const fired = useRef(false);
    const toggle = () => !off && onToggle();
    const stop = () => clearTimeout(timer.current);
    const card = typeof children === 'function' ? children({ selected: on, selecting, toggle }) : children;
    return (
        <div
            className={cx('select-none rounded-2xl transition', on && 'ring-2 ring-brand-500', box && 'md:flex md:items-center md:gap-2 md:ring-0', className)}
            aria-selected={on}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
                fired.current = false;
                start.current = [e.clientX, e.clientY];
                stop();
                timer.current = setTimeout(() => {
                    fired.current = true;
                    if (!on) toggle();
                    navigator.vibrate?.(15);
                }, 450);
            }}
            onPointerMove={(e) => start.current && Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) > 10 && stop()}
            onPointerUp={stop}
            onPointerCancel={stop}
            onClickCapture={(e) => {
                // the long press already ticked it, or we are selecting → this tap ticks instead of opening
                if (fired.current || selecting) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!fired.current) toggle();
                    fired.current = false;
                }
            }}
        >
            {box && !off && (
                <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label="বাছুন"
                    onClick={(e) => {
                        e.stopPropagation();
                        if (!selecting) toggle(); // while selecting the card's own capture already toggles
                    }}
                    className={cx('hidden h-6 w-6 shrink-0 place-items-center rounded-full ring-2 transition md:grid', on ? 'bg-brand-600 text-white ring-brand-600' : 'text-transparent ring-slate-300 hover:ring-brand-500')}
                >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
                </button>
            )}
            {box ? <div className={cx('min-w-0 md:flex-1 md:rounded-2xl', on && 'md:ring-2 md:ring-brand-500')}>{card}</div> : card}
        </div>
    );
}

/** Round avatar for a phone card that becomes a ✓ when ticked; a tap on it ticks (pages pass sel from mobileCard). */
export function SelectAvatar({ sel, className, children }) {
    if (!sel) return <div className={className}>{children}</div>;
    return (
        <span
            role="checkbox"
            aria-checked={sel.selected}
            aria-label="বাছুন"
            tabIndex={0}
            onClick={(e) => {
                e.stopPropagation();
                if (!sel.selecting) sel.toggle(); // while selecting, the card's own tap already toggles
            }}
            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), sel.toggle())}
            className={cx(className, 'cursor-pointer transition', sel.selected && '!bg-brand-600 !text-white')}
        >
            {sel.selected ? <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg> : children}
        </span>
    );
}

export default function DataTable({
    columns = [],
    data = [],
    loading = false,
    skeletonRows = 5,
    notFoundMessage = 'কিছু পাওয়া যায়নি।',
    rowKey,
    renderRow,
    renderBody,
    children,
    className,
    tableClassName = 'min-w-full table-fixed',
    tableStyle,
    headerClassName,
    bodyClassName,
    selection,
    footer,
    mobileCard,
}) {
    const cols = useMemo(() => {
        const list = columns.map(norm);
        if (!selection) return list;
        return [{ key: '__sel', label: <input type="checkbox" className="h-4 w-4 cursor-pointer accent-brand-600" aria-label={selection.selectAllLabel || 'এই পেজের সব'} checked={!!selection.isPageSelected} ref={(el) => el && (el.indeterminate = !!selection.isPagePartiallySelected)} onChange={(e) => selection.togglePage(e.target.checked)} />, width: '44px' }, ...list];
    }, [columns, selection]);
    const items = Array.isArray(data) ? data : [];
    // phone: "selecting" = something is ticked → a tap on a card ticks it instead of opening it (WhatsApp-style)
    const selecting = !!selection && (selection.isPageSelected || selection.isPagePartiallySelected || !!selection.anySelected);
    const has = items.length > 0;
    const minWidth = cols.reduce((a, c) => a + Math.max(px(c.width), px(c.minWidth)), 0) || undefined;

    const withSel = (row, item, i) => {
        if (!selection || !row) return row;
        const id = selection.getId ? selection.getId(item) : item?.id;
        const cell = (
            <DataTableCell className="w-11 text-center" onClick={(e) => e.stopPropagation()}>
                <input type="checkbox" className="h-4 w-4 cursor-pointer accent-brand-600" aria-label={`বাছুন ${selection.entityName || ''}`} checked={selection.isSelected(id)} disabled={selection.disabled || selection.isRowDisabled?.(item)} onChange={(e) => selection.toggleOne(id, e.target.checked)} />
            </DataTableCell>
        );
        return (
            <SelCell.Provider key={row.key ?? id ?? i} value={cell}>
                {row}
            </SelCell.Provider>
        );
    };

    let body;
    if (loading && !has)
        body = [...Array(skeletonRows)].map((_, r) => (
            <tr key={`sk-${r}`} className="border-b border-line">
                {cols.map((c) => (
                    <td key={c.key} className="px-3 py-3">
                        <div className="h-4 animate-pulse rounded bg-slate-100" />
                    </td>
                ))}
            </tr>
        ));
    else if (has && renderRow) body = items.map((it, i) => withSel(renderRow(it, i), it, i));
    else if (renderBody) body = renderBody({ data: items, columns: cols, colSpan: cols.length || 1 });
    else if (children) body = children;
    else if (has)
        body = items.map((it, i) =>
            withSel(
                <DataTableRow key={rowKey ? rowKey(it, i) : it?.id || i}>
                    {cols.filter((c) => c.key !== '__sel').map((c) => (
                        <DataTableCell key={c.key}>{it?.[c.key] ?? '-'}</DataTableCell>
                    ))}
                </DataTableRow>,
                it,
                i,
            ),
        );
    else
        body = (
            <tr>
                <td colSpan={cols.length || 1} className="py-10 text-center text-sm text-muted">
                    {notFoundMessage}
                </td>
            </tr>
        );

    const table = (
        <div className={cx('data-table-shell overflow-hidden rounded-2xl bg-white ring-1 ring-line', mobileCard && 'hidden md:block', className)} aria-busy={loading}>
            {/* only the table scrolls sideways — the footer (pagination) stays put */}
            <div className="overflow-x-auto">
            <table className={tableClassName} style={{ minWidth, ...tableStyle }}>
                <colgroup>
                    {cols.map((c) => (
                        <col key={c.key} style={{ width: c.width || c.minWidth, minWidth: c.minWidth }} />
                    ))}
                </colgroup>
                <thead className={cx('bg-slate-50 text-left text-xs font-semibold text-muted', headerClassName)}>
                    <tr className="border-b border-line">
                        {cols.map((c) => (
                            <th key={c.key} className={cx('px-3 py-2.5 font-semibold', c.className, c.headerClassName)}>
                                {c.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className={bodyClassName}>{body}</tbody>
            </table>
            </div>
            {footer && <div className="border-t border-line px-3 pb-3">{footer}</div>}
        </div>
    );
    if (!mobileCard) return table;
    return (
        <>
            {table}
            <div className="space-y-2 md:hidden" aria-busy={loading}>
                {loading && !has
                    ? [...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100" />)
                    : has
                      ? items.map((it, i) => <MobileItem key={rowKey ? rowKey(it, i) : it?.id ?? i} item={it} index={i} mobileCard={mobileCard} selection={selection} selecting={selecting} />)
                      : <div className="rounded-2xl bg-white py-10 text-center text-sm text-muted ring-1 ring-line">{notFoundMessage}</div>}
                {footer}
            </div>
        </>
    );
}
