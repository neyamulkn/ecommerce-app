import { useCallback, useEffect, useState } from "react";

import { inboxService } from "@backend/services/inboxService";

export default function useInboxQueue({
    onError,
    perPage = 30,
    search = "",
    service = inboxService,
    source = "",
    status = "",
} = {}) {
    const [sources, setSources] = useState([]);
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        service.sources()
            .then(({ data }) => { if (active) setSources(data?.data || []); })
            .catch((error) => onError?.(error, "Inbox sources could not be loaded."));
        return () => { active = false; };
    }, [onError, service]);

    const load = useCallback(async ({ append = false, cursor = null } = {}) => {
        setLoading(true);
        try {
            const { data } = await service.list({
                source: source || undefined,
                status: status || undefined,
                search: search || undefined,
                cursor: cursor || undefined,
                per_page: perPage,
            });
            const payload = data?.data || {};
            setItems((current) => append ? [...current, ...(payload.items || [])] : (payload.items || []));
            setMeta(payload.meta || {});
            return payload;
        } catch (error) {
            onError?.(error, "Inbox could not be loaded.");
            return null;
        } finally {
            setLoading(false);
        }
    }, [onError, perPage, search, service, source, status]);

    useEffect(() => { load(); }, [load]);

    const loadMore = useCallback(() => {
        if (!meta.next_cursor || loading) return Promise.resolve(null);
        return load({ append: true, cursor: meta.next_cursor });
    }, [load, loading, meta.next_cursor]);

    const replaceItem = useCallback((updated) => {
        if (!updated?.id) return;
        setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
    }, []);

    const markReadLocally = useCallback((itemId) => {
        setItems((current) => current.map((item) => item.id === itemId ? { ...item, unread_count: 0 } : item));
    }, []);

    return {
        items,
        load,
        loading,
        loadMore,
        markReadLocally,
        meta,
        replaceItem,
        setItems,
        sources,
    };
}
