import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";

import api from "@backend/api/axios";

export default function usePagination2({endpoint, paginateType, perPage, manual = true, minCharSearch = {} }){
    const [searchParams, setSearchParams] = useSearchParams();
    const [data, setData] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [page, setPage] = useState(() => {
        const p = Number(searchParams.get("page"));
        return Number.isNaN(p) || p < 1 ? 1 : p;
    });
    const [filters, setFilters] = useState(() => {
        const obj = {};
        for (const [key, value] of searchParams.entries()) {
            try {
            obj[key] = value.startsWith('{') || value.startsWith('[')
                ? JSON.parse(value)
                : value;
            } catch {
                if (key !== "page") obj[key] = value;
            }
        }
        return obj;
    });

    console.log(filters);

    const initialized = useRef(false);

    useEffect(() => {
        initialized.current = true;
    }, []);


    const fetchData = async (reset = false) => {
        if (loading) return;
        if (reset) {
            setPage(1);
            setHasMore(true);
        }
        setLoading(true);

        try {
            const res = await api.get(endpoint, {
                params: {
                    ...filters,
                    paginateType,
                    per_page: perPage,
                    page: reset ? 1 : page
                }
            });

            const resData = res.data.data || [];
            const resMeta = res.data.meta || null;

            setMeta(resMeta);

            if (["infiniteScroll", "loadMoreButton"].includes(paginateType)) {
                setData(prev => (reset ? resData : [...prev, ...resData]));
                // detect end
                if (resMeta?.current_page && resMeta?.last_page && resMeta.current_page >= resMeta.last_page) {
                    setHasMore(false);
                }
            } else {
                setData(resData);
            }

            // Update URL
            setSearchParams(() => {
                const params = {};
                // Add filters ONLY if valid
                Object.entries(filters).forEach(([key, value]) => {
                    if (value == null || value === '') return;
                    params[key] = typeof value === 'object' ? JSON.stringify(value) : value;
                });

                // Add pagination ONLY if set
                if (!["infiniteScroll", "loadMoreButton"].includes(paginateType) && (page > 1 || Number(searchParams.get("page")) )) {
                    params.page = page;
                }

                return params;
            });

        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (paginateType != "infiniteScroll") {
            fetchData(false);
        }

        if (paginateType === "infiniteScroll" && page > 1) {
            fetchData();
        }
        console.log('page', page)
    }, [page]);

    // Auto fetch with live search
    useEffect(() => {
        if (!initialized.current) return;

        console.log('filter', filters)

        // Auto search
        if (!manual){
            const keys = Object.keys(filters);
            const allowFetch = keys.every(key => {
                const min = minCharSearch[key] || 0;
                if (typeof filters[key] === "string") {
                    return filters[key].length >= min || filters[key].length === 0;
                }
                return true;
            });
            if (allowFetch) fetchData(true);
        }
    }, [filters]);

    const loadMore = () => {
        setPage(p => p + 1);
    };

    const resetData = useCallback(() => {
        setPage(1);
        setData([]);
        setMeta({});
        setHasMore(true);
    }, []);

    return {
        data,
        loading,
        meta,
        page,
        setPage,
        filters,
        setFilters,
        hasMore,
        loadMore,
        onSearch: () => {resetData(); fetchData(true);}
    };
}
