// Prototype-only data helper for core's DataTable + DataTablePagination: pages a LOCAL list and returns what a Laravel
// paginate response gives (`meta`: current_page, last_page, per_page, total, from, to), so a page written with it moves
// to the real API by swapping this hook for the API call — the JSX (DataTable / DataTablePagination props) stays.
//
//   const t = useLocalTable(rows, { perPage: 25, resetOn: [filters] });
//   <DataTable data={t.data} … />
//   <DataTablePagination type={t.type} meta={t.meta} page={t.page} setPage={t.setPage}
//       perPage={t.perPage} onPerPageChange={t.setPerPage} loadMore={t.loadMore} />
//
// Phones (<768px) get type 'loadMoreButton' (rows add up, "আরও দেখুন"); wider screens 'paginate' (page numbers + per page).
// Rule: docs/cross/tables-filters.md.

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

const MQ = '(max-width: 767.98px)';
const sub = (cb) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const mq = window.matchMedia(MQ);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
};
const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(MQ).matches;
/** true below 768px (where DataTable shows `mobileCard`). */
export const useIsNarrow = () => useSyncExternalStore(sub, get, () => false);

export default function useLocalTable(rows = [], { perPage: initial = 25, resetOn = [] } = {}) {
    const narrow = useIsNarrow();
    const [page, setPage] = useState(1);
    const [perPage, setPerPageRaw] = useState(initial);
    const key = JSON.stringify(resetOn);
    useEffect(() => setPage(1), [key, narrow]);
    const total = rows.length;
    const last = Math.max(1, Math.ceil(total / perPage));
    const cur = Math.min(page, last);
    const data = useMemo(() => (narrow ? rows.slice(0, cur * perPage) : rows.slice((cur - 1) * perPage, cur * perPage)), [rows, cur, perPage, narrow]);
    const meta = {
        current_page: cur,
        last_page: last,
        per_page: perPage,
        total,
        from: total ? (narrow ? 1 : (cur - 1) * perPage + 1) : 0,
        to: Math.min(cur * perPage, total),
    };
    return {
        data,
        meta,
        page: cur,
        setPage,
        perPage,
        setPerPage: (n) => (setPerPageRaw(Number(n) || initial), setPage(1)),
        loadMore: () => setPage((p) => p + 1),
        hasMore: cur < last,
        type: narrow ? 'loadMoreButton' : 'paginate',
        narrow,
    };
}
