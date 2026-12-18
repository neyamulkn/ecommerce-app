import { useCallback, useEffect, useState } from "react";

import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";

/** Published products for a homepage section; loadMore() appends the next page. Stays "loading" until enabled. */
export default function useProductFeed(params, { enabled = true } = {}) {
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");
    const key = JSON.stringify(params);

    useEffect(() => {
        if (!enabled) return undefined;
        const controller = new AbortController();
        setLoading(true);
        setError("");
        ecommerceStorefrontService.list(JSON.parse(key), { signal: controller.signal })
            .then((response) => {
                setItems(response.data?.data || []);
                setMeta(response.data?.meta || null);
            })
            .catch((requestError) => {
                if (requestError?.code === "ERR_CANCELED") return;
                setItems([]);
                setError(requestError.response?.data?.message || "Products could not be loaded.");
            })
            .finally(() => !controller.signal.aborted && setLoading(false));

        return () => controller.abort();
    }, [key, enabled]);

    const hasMore = Boolean(meta && meta.current_page < meta.last_page);
    const loadMore = useCallback(() => {
        if (!hasMore || loadingMore) return;
        setLoadingMore(true);
        ecommerceStorefrontService.list({ ...JSON.parse(key), page: meta.current_page + 1 })
            .then((response) => {
                setItems((current) => [...current, ...(response.data?.data || [])]);
                setMeta(response.data?.meta || null);
            })
            .catch(() => {})
            .finally(() => setLoadingMore(false));
    }, [hasMore, key, loadingMore, meta]);

    return { items, meta, loading, loadingMore, error, hasMore, loadMore };
}
