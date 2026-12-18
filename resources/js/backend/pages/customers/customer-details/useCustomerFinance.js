import { useEffect, useState } from 'react';

import { customerService } from '@backend/services/customerService';

const emptyRows = [];
const emptyMeta = {};
const initialFilters = { search: '', status: '', type: '', date_from: '', date_to: '' };

export default function useCustomerFinance({ customerId, section, initialRows = emptyRows, initialMeta = emptyMeta, presetFilters = emptyMeta }) {
    const [rows, setRows] = useState(initialRows);
    const [meta, setMeta] = useState(initialMeta);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(20);
    const [filters, setFilters] = useState(() => ({ ...initialFilters, ...presetFilters }));
    const [appliedFilters, setAppliedFilters] = useState(() => ({ ...initialFilters, ...presetFilters }));
    const [loading, setLoading] = useState(!initialMeta.current_page || Object.values(presetFilters).some(Boolean));
    const [error, setError] = useState(null);

    useEffect(() => {
        setError(null);
        if (page === initialMeta.current_page && perPage === initialMeta.per_page && !Object.values(appliedFilters).some(Boolean)) {
            setRows(initialRows);
            setMeta(initialMeta);
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        customerService.finance(customerId, { section, page, per_page: perPage, ...appliedFilters }, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return;
                setRows(response.data || []);
                setMeta(response.meta || {});
            }).catch((requestError) => {
                if (!controller.signal.aborted) setError(requestError.response?.data?.message || 'Unable to load financial history.');
            }).finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [appliedFilters, customerId, initialMeta, initialRows, page, perPage, section]);

    return {
        rows, meta, page, setPage, perPage, filters, setFilters, loading, error,
        submitFilters: (next = filters) => { setPage(1); setAppliedFilters(next); },
        resetFilters: () => { setPage(1); setFilters(initialFilters); setAppliedFilters(initialFilters); },
        changePerPage: (value) => { setPage(1); setPerPage(Number(value)); },
    };
}
