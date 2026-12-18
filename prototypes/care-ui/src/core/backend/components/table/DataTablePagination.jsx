// STAND-IN for core `resources/js/backend/components/table/DataTablePagination.jsx` (→ pagination/ui/Pagination.jsx) —
// SAME props: type = 'simple' | 'paginate' | 'loadMoreButton' | 'infiniteScroll', meta (Laravel paginate: current_page,
// last_page, per_page, total, from, to), page, setPage, loading, hasMore, loadMore, showTotal, showPerPage, perPage,
// onPerPageChange, perPageOptions = [15, 25, 50, 100, 500], totalLabel, perPageLabel, className.
// Local lists get `meta` from lib/useLocalTable.js; the Laravel build passes the API's meta and deletes this file.
// Bangla text here; core's is English (core gap: t()).

import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cx, digits } from '../../../../lib/format';

const n = (v) => digits(String(v));

function pagesAround(cur, last) {
    const set = new Set([1, last, cur - 1, cur, cur + 1].filter((p) => p >= 1 && p <= last));
    const out = [];
    let prev = 0;
    for (const p of [...set].sort((a, b) => a - b)) {
        if (p - prev > 1) out.push('…' + p);
        out.push(p);
        prev = p;
    }
    return out;
}

export default function DataTablePagination({
    type = 'simple',
    meta = {},
    page = 1,
    setPage,
    loading = false,
    hasMore,
    loadMore,
    showTotal,
    showPerPage,
    perPage = 15,
    onPerPageChange,
    perPageOptions = [15, 25, 50, 100, 500],
    totalLabel = 'মোট',
    perPageLabel = 'প্রতি পাতায়',
    className,
}) {
    const m = meta ?? {};
    const cur = Number(m.current_page || page || 1);
    const total = m.total == null ? null : Number(m.total);
    const last = Number(m.last_page || 0);
    const size = Number(perPage || m.per_page || 0);
    const more = typeof hasMore === 'boolean' ? hasMore : Boolean(m.has_more || (last && cur < last));
    // per-page picker only when there is more than one page's worth at the smallest size (no noise on short lists)
    const canSize = (showPerPage ?? Boolean(onPerPageChange)) && (total == null || total > Math.min(...perPageOptions.map(Number)));
    const showNav = total != null && size > 0 ? total > size : last > 1 || more;
    const sentinel = useRef(null);

    // infiniteScroll: load the next page when the bottom comes into view
    useEffect(() => {
        if (type !== 'infiniteScroll' || !more || loading || !sentinel.current) return;
        const io = new IntersectionObserver(([e]) => e.isIntersecting && (loadMore ? loadMore() : setPage?.(cur + 1)));
        io.observe(sentinel.current);
        return () => io.disconnect();
    }, [type, more, loading, cur]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!showNav && !(canSize && total > 0)) return null;

    const from = m.from ?? (total && size ? (cur - 1) * size + 1 : null);
    const to = m.to ?? (total != null && size ? Math.min(cur * size, total) : null);
    const sizes = [...new Set([...perPageOptions.map(Number), size].filter((x) => x > 0))].sort((a, b) => a - b);

    const summary = (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            {(showTotal ?? total != null) && total != null && (
                <span>{type === 'loadMoreButton' || type === 'infiniteScroll' ? `${n(Math.min(to ?? total, total))} / ${n(total)} দেখাচ্ছে` : from && to ? `${n(from)}–${n(to)} · ${totalLabel} ${n(total)}` : `${totalLabel} ${n(total)}`}</span>
            )}
            {canSize && (
                <label className="flex items-center gap-1.5">
                    <span>{perPageLabel}</span>
                    <select value={size || ''} disabled={loading} onChange={(e) => onPerPageChange?.(Number(e.target.value))} className="h-9 rounded-lg border border-line bg-white px-2 text-sm">
                        {sizes.map((o) => (
                            <option key={o} value={o}>
                                {n(o)}
                            </option>
                        ))}
                    </select>
                </label>
            )}
        </div>
    );

    if (type === 'loadMoreButton' || type === 'infiniteScroll')
        return (
            <div className={cx('flex flex-col items-stretch gap-2 pt-3 sm:flex-row sm:items-center sm:justify-between', className)}>
                {summary}
                {showNav && more && (type === 'infiniteScroll' ? <div ref={sentinel} className="h-8 text-center text-xs text-muted">{loading ? 'আনছে…' : ''}</div> : (
                    <button type="button" disabled={loading} onClick={() => (loadMore ? loadMore() : setPage?.(cur + 1))} className="flex min-h-11 items-center justify-center rounded-xl border border-dashed border-line px-4 text-sm font-medium text-brand-700 hover:bg-slate-50 disabled:opacity-50">
                        {loading ? 'আনছে…' : total != null && to != null ? `আরও দেখুন (বাকি ${n(Math.max(0, total - to))})` : 'আরও দেখুন'}
                    </button>
                ))}
            </div>
        );

    const btn = 'grid h-10 min-w-10 place-items-center rounded-lg px-2 text-sm ring-1 ring-line hover:bg-slate-50 disabled:opacity-40';
    return (
        <div className={cx('flex flex-col gap-3 pt-3 sm:flex-row sm:items-center sm:justify-between', className)}>
            {summary}
            {showNav && (
                <nav className="flex items-center gap-1" aria-label="পাতা">
                    <button type="button" className={btn} disabled={loading || cur <= 1} onClick={() => setPage?.(cur - 1)} aria-label="আগের পাতা">
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    {last
                        ? pagesAround(cur, last).map((p) =>
                              typeof p === 'string' ? (
                                  <span key={p} className="px-1 text-muted">…</span>
                              ) : (
                                  <button key={p} type="button" aria-current={p === cur ? 'page' : undefined} disabled={loading} onClick={() => setPage?.(p)} className={cx(btn, p === cur && 'bg-brand-700 text-white ring-brand-700 hover:bg-brand-700')}>
                                      {n(p)}
                                  </button>
                              ),
                          )
                        : <span className="px-2 text-sm">{n(cur)}</span>}
                    <button type="button" className={btn} disabled={loading || !more} onClick={() => setPage?.(cur + 1)} aria-label="পরের পাতা">
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </nav>
            )}
        </div>
    );
}
