import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";

import api from "@backend/api/axios";

export default function usePagination({endpoint, paginateType, perPage, manual = true, minCharSearch = {} }){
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
        if (key === "page") continue;
        try {
            obj[key] = value.startsWith("{") || value.startsWith("[")
            ? JSON.parse(value)
            : value;
        } catch {
            obj[key] = value;
        }
        }
        return obj;
    });

    const initialized = useRef(false);
    useEffect(() => {
        initialized.current = true;
    }, []);

    const fetchData = useCallback(async ({ reset = false } = {}) => {
        if (loading) return;
        // if (reset) {
        //     setPage(1);
        //     setHasMore(true);
        // }

        const fetchPage = reset ? 1 : page;
        setLoading(true);

        try {
            const res = await api.get(endpoint, {
                params: {
                    ...filters,
                    paginateType:paginateType,
                    per_page: filters.per_page ?? perPage,
                    page: fetchPage
                }
            });

            const resData = res.data.data || [];

            console.log("Fetched data:", resData);
            const resMeta = res.data.meta || null;

            setMeta(resMeta);

            if (["infiniteScroll", "loadMoreButton"].includes(paginateType)) {
                setData(prev => (reset ? resData : [...prev, ...resData]));
                if (resMeta?.current_page && resMeta?.last_page && resMeta.current_page >= resMeta.last_page) {
                    setHasMore(false);
                }
            } else {
                setData(resData);
            }

            // Update URL
            const params = {};
            Object.entries(filters).forEach(([k, v]) => {
            if (v === "" || v == null) return;
                params[k] = typeof v === "object" ? JSON.stringify(v) : v;
            });

            if (!["infiniteScroll", "loadMoreButton"].includes(paginateType)) {
                if (fetchPage > 1) params.page = fetchPage;
            }
            setSearchParams(params);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [endpoint, filters, page, perPage, paginateType, loading]);

    useEffect(() => {
        if (!initialized.current) return;
        fetchData();
    }, [page]);

    // Auto fetch with live search
    useEffect(() => {
        if (!initialized.current || manual) return;

        const canSearch = Object.entries(filters).every(([key, val]) => {
            const min = minCharSearch[key] || 0;
            return typeof val !== "string" || val.length >= min || val.length === 0;
        });

        if (canSearch) {
            setPage(1);
            fetchData({ reset: true });
        }
    }, [filters]);

    const loadMore = () => {
        if (!hasMore || loading) return;
        setPage(p => p + 1);
    };

    const onSearch = () => {
        setPage(1);
        setData([]);
        fetchData({ reset: true });
    };

    return { data, loading, meta, page, setPage, filters, setFilters, manual, paginateType, perPage, hasMore, loadMore,  onSearch };
}
