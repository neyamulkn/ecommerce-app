import { useEffect, useMemo, useRef, useState } from "react";

import { toastNotify } from "@backend/utils/toast";
import { taskManagementMetaScopes, taskManagementService } from "../services/taskManagementService";
import {
    defaultFilters,
    ENTITY,
    pageOptions,
} from "../utils/taskPageHelpers";

export default function useTaskList(viewMode = "list") {
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [scopeCounts, setScopeCounts] = useState({});
    const [lookupMeta, setLookupMeta] = useState({});
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters());
    const [loading, setLoading] = useState(true);
    const didLoadRef = useRef(false);
    const options = useMemo(() => pageOptions(lookupMeta), [lookupMeta]);

    const load = (currentPage = page, currentFilters = filters) => {
        setLoading(true);
        Promise.all([
            taskManagementService.list(ENTITY, { ...currentFilters, view_mode: viewMode, page: currentPage }),
            taskManagementService.meta(taskManagementMetaScopes.tasks),
        ])
            .then(([records, metaResponse]) => {
                const payload = records.data?.data;
                setRows(payload?.items || []);
                setMeta(payload?.meta || {});
                setScopeCounts(payload?.scope_counts || {});
                setLookupMeta(metaResponse.data?.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load tasks"))
            .finally(() => setLoading(false));
    };

    useEffect(() => {
        if (didLoadRef.current) {
            if (page !== 1) {
                setPage(1);
            }

            load(1, filters);
            return;
        }

        didLoadRef.current = true;
        load(1, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [viewMode]);

    useEffect(() => {
        if (page !== 1) load(page);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    const submitSearch = (nextFilters = filters) => page === 1 ? load(1, nextFilters) : setPage(1);

    const changePerPage = (perPage) => {
        const nextFilters = { ...filters, per_page: Number(perPage) };
        setFilters(nextFilters);
        page === 1 ? load(1, nextFilters) : setPage(1);
    };

    return {
        changePerPage,
        filters,
        load,
        loading,
        lookupMeta,
        meta,
        options,
        page,
        rows,
        scopeCounts,
        setFilters,
        setPage,
        setRows,
        submitSearch,
    };
}
