import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { inboxService } from "@backend/services/inboxService";

export default function useInboxConversation({
    itemId,
    onError,
    onRead,
    perPage = 30,
    service = inboxService,
} = {}) {
    const [item, setItem] = useState(null);
    const [messages, setMessages] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(false);
    const [replySourceId, setReplySourceId] = useState("");
    const conversationRef = useRef(null);
    const activeItemRef = useRef(null);
    const loadingPreviousRef = useRef(false);

    const scrollToLatest = useCallback((behavior = "auto") => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const container = conversationRef.current;
            if (container) container.scrollTo({ top: container.scrollHeight, behavior });
        }));
    }, []);

    const load = useCallback(async () => {
        if (!itemId) {
            activeItemRef.current = null;
            setItem(null);
            setMessages([]);
            setMeta({});
            setReplySourceId("");
            setLoading(false);
            return null;
        }

        activeItemRef.current = String(itemId);
        setLoading(true);
        try {
            const [itemResponse, messageResponse] = await Promise.all([
                service.show(itemId),
                service.messages(itemId, { per_page: perPage }),
            ]);
            if (activeItemRef.current !== String(itemId)) return null;

            const nextItem = itemResponse.data?.data || null;
            setItem(nextItem);
            setMessages(messageResponse.data?.data?.items || []);
            setMeta(messageResponse.data?.data?.meta || {});
            const replyable = nextItem?.sources?.find((source) => source.can_reply);
            setReplySourceId(replyable ? String(replyable.id) : "");
            scrollToLatest();

            if (nextItem?.unread_count) {
                service.markRead(itemId).catch(() => {});
                onRead?.(Number(itemId));
            }
            return nextItem;
        } catch (error) {
            if (activeItemRef.current === String(itemId)) onError?.(error, "Conversation could not be loaded.");
            return null;
        } finally {
            if (activeItemRef.current === String(itemId)) setLoading(false);
        }
    }, [itemId, onError, onRead, perPage, scrollToLatest, service]);

    useEffect(() => { load(); }, [load]);

    const loadPrevious = useCallback(async () => {
        if (!itemId || !meta.next_cursor || loadingPreviousRef.current) return;
        loadingPreviousRef.current = true;
        const container = conversationRef.current;
        const previousHeight = container?.scrollHeight || 0;
        try {
            const { data } = await service.messages(itemId, { cursor: meta.next_cursor, per_page: perPage });
            if (activeItemRef.current !== String(itemId)) return;
            setMessages((current) => [...(data.data?.items || []), ...current]);
            setMeta(data.data?.meta || {});
            requestAnimationFrame(() => requestAnimationFrame(() => {
                const currentContainer = conversationRef.current;
                if (currentContainer) currentContainer.scrollTop = currentContainer.scrollHeight - previousHeight;
            }));
        } catch (error) {
            onError?.(error, "Earlier messages could not be loaded.");
        } finally {
            loadingPreviousRef.current = false;
        }
    }, [itemId, meta.next_cursor, onError, perPage, service]);

    const handleScroll = useCallback((event) => {
        if (event.currentTarget.scrollTop <= 80) loadPrevious();
    }, [loadPrevious]);

    const appendMessage = useCallback((message) => {
        if (!message) return;
        setMessages((current) => [...current, message]);
        scrollToLatest("smooth");
    }, [scrollToLatest]);

    const updateMessage = useCallback(async (messageId, body, files = [], removeAttachmentIds = []) => {
        if (!itemId) return null;
        try {
            const { data } = await service.updateMessage(itemId, messageId, { body }, files, removeAttachmentIds);
            const updated = data?.data || null;
            if (updated) setMessages((current) => current.map((message) => String(message.id) === String(messageId) ? updated : message));
            return updated;
        } catch (error) {
            onError?.(error, "Message could not be updated.");
            throw error;
        }
    }, [itemId, onError, service]);

    const deleteMessage = useCallback(async (messageId) => {
        if (!itemId) return false;
        try {
            await service.deleteMessage(itemId, messageId);
            setMessages((current) => current.filter((message) => String(message.id) !== String(messageId)));
            return true;
        } catch (error) {
            onError?.(error, "Message could not be deleted.");
            throw error;
        }
    }, [itemId, onError, service]);

    const activeSource = useMemo(
        () => item?.sources?.find((source) => String(source.id) === String(replySourceId)) || item?.sources?.[0] || null,
        [item, replySourceId],
    );

    const resolveAttachment = useCallback(async (attachment) => {
        if (!attachment?.url) return "";
        const response = await service.attachment(attachment.url);
        return response.data;
    }, [service]);

    return {
        activeSource,
        appendMessage,
        conversationRef,
        deleteMessage,
        handleScroll,
        hasPrevious: Boolean(meta.next_cursor),
        item,
        load,
        loading,
        loadPrevious,
        messages,
        meta,
        replySourceId,
        resolveAttachment,
        setItem,
        setReplySourceId,
        updateMessage,
    };
}
