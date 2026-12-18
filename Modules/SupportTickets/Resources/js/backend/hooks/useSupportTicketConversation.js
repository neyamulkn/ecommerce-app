import { useCallback, useRef, useState } from "react";

import { supportTicketService } from "../services/supportTicketService";

const PAGE_SIZE = 30;

function responsePage(response) {
    const payload = response.data?.data;

    if (Array.isArray(payload)) {
        return {
            items: payload,
            meta: { current_page: 1, last_page: 1, total: payload.length },
        };
    }

    return {
        items: payload?.items || [],
        meta: payload?.meta || {},
    };
}

export default function useSupportTicketConversation() {
    const [replies, setReplies] = useState([]);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [hasPrevious, setHasPrevious] = useState(false);
    const [loadingPrevious, setLoadingPrevious] = useState(false);
    const conversationRef = useRef(null);
    const activeTicketRef = useRef(null);
    const loadingPreviousRef = useRef(false);

    const scrollToBottom = useCallback((behavior = "auto") => {
        requestAnimationFrame(() => {
            const container = conversationRef.current;
            if (container) container.scrollTo({ top: container.scrollHeight, behavior });
        });
    }, []);

    const loadReplies = useCallback(async (ticketId) => {
        activeTicketRef.current = String(ticketId);
        loadingPreviousRef.current = false;
        setLoadingPrevious(false);
        setReplies([]);
        setPage(1);
        setTotal(0);
        setHasPrevious(false);

        const response = await supportTicketService.replies(ticketId, { page: 1, per_page: PAGE_SIZE });
        if (activeTicketRef.current !== String(ticketId)) return [];

        const { items, meta } = responsePage(response);
        const currentPage = Number(meta.current_page || 1);
        const lastPage = Number(meta.last_page || 1);
        setReplies(items);
        setPage(currentPage);
        setTotal(Number(meta.total ?? items.length));
        setHasPrevious(currentPage < lastPage);
        scrollToBottom();

        return items;
    }, [scrollToBottom]);

    const loadPrevious = useCallback(async () => {
        const ticketId = activeTicketRef.current;
        if (!ticketId || !hasPrevious || loadingPreviousRef.current) return;

        const container = conversationRef.current;
        const previousHeight = container?.scrollHeight || 0;
        const nextPage = page + 1;
        loadingPreviousRef.current = true;
        setLoadingPrevious(true);

        try {
            const response = await supportTicketService.replies(ticketId, { page: nextPage, per_page: PAGE_SIZE });
            if (activeTicketRef.current !== ticketId) return;

            const { items, meta } = responsePage(response);
            const currentPage = Number(meta.current_page || nextPage);
            const lastPage = Number(meta.last_page || currentPage);
            setReplies((current) => [...items, ...current]);
            setPage(currentPage);
            setTotal(Number(meta.total ?? (items.length + total)));
            setHasPrevious(currentPage < lastPage);

            requestAnimationFrame(() => requestAnimationFrame(() => {
                const currentContainer = conversationRef.current;
                if (currentContainer) currentContainer.scrollTop = currentContainer.scrollHeight - previousHeight;
            }));
        } finally {
            loadingPreviousRef.current = false;
            setLoadingPrevious(false);
        }
    }, [hasPrevious, page, total]);

    const handleConversationScroll = useCallback((event) => {
        if (event.currentTarget.scrollTop <= 80) loadPrevious();
    }, [loadPrevious]);

    const appendReply = useCallback((reply) => {
        if (!reply) return;
        setReplies((current) => [...current, reply]);
        setTotal((current) => current + 1);
        scrollToBottom("smooth");
    }, [scrollToBottom]);

    const replaceReply = useCallback((updatedReply) => {
        setReplies((current) => current.map((reply) => reply.id === updatedReply.id
            ? { ...reply, ...updatedReply, staff_seen_by: updatedReply.staff_seen_by || reply.staff_seen_by || [] }
            : reply));
    }, []);

    const removeReply = useCallback((replyId) => {
        setReplies((current) => current.filter((reply) => reply.id !== replyId));
        setTotal((current) => Math.max(0, current - 1));
    }, []);

    const resetReplies = useCallback(() => {
        activeTicketRef.current = null;
        setReplies([]);
        setPage(1);
        setTotal(0);
        setHasPrevious(false);
        setLoadingPrevious(false);
    }, []);

    return {
        appendReply,
        conversationRef,
        handleConversationScroll,
        hasPrevious,
        loadPrevious,
        loadReplies,
        loadingPrevious,
        removeReply,
        replaceReply,
        replies,
        resetReplies,
        setReplies,
        total,
    };
}