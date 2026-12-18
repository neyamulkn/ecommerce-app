import { PanelRightOpen } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import InboxConversationPanel from "@backend/components/inbox/InboxConversationPanel";
import InboxQueuePanel from "@backend/components/inbox/InboxQueuePanel";
import InboxSidePanel from "@backend/components/inbox/InboxSidePanel";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@backend/components/ui/sheet";
import { useAuth } from "@backend/contexts/AuthContext";
import useInboxAppearance from "@backend/hooks/inbox/useInboxAppearance";
import useInboxComposer from "@backend/hooks/inbox/useInboxComposer";
import useInboxConversation from "@backend/hooks/inbox/useInboxConversation";
import useInboxQueue from "@backend/hooks/inbox/useInboxQueue";
import { toastNotify } from "@backend/utils/toast";

export default function InboxWorkspace({
    className = "",
    conversationProps = {},
    detailsProps = {},
    lockedSource = "",
    queueProps = {},
    renderComposer,
    renderDetails,
    renderHeader,
    renderQueueItem,
    renderThread,
    sidePanelExtensions = [],
}) {
    const { user } = useAuth();
    const appearance = useInboxAppearance();
    const [searchParams, setSearchParams] = useSearchParams();
    const selectedSource = lockedSource || searchParams.get("source") || "";
    const selectedId = Number(searchParams.get("item")) || null;
    const [search, setSearch] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [status, setStatus] = useState("");
    const [detailsCollapsed, setDetailsCollapsed] = useState(false);
    const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);

    useEffect(() => { setMobileDetailsOpen(false); }, [selectedId]);

    const handleError = useCallback((error, fallback) => {
        toastNotify.error(error?.response?.data?.message || fallback);
    }, []);

    const queue = useInboxQueue({
        onError: handleError,
        search: appliedSearch,
        source: selectedSource,
        status,
    });

    const conversation = useInboxConversation({
        itemId: selectedId,
        onError: handleError,
        onRead: queue.markReadLocally,
    });

    const { appendMessage } = conversation;
    const { load: reloadQueue } = queue;
    const handleSent = useCallback((message) => {
        appendMessage(message);
        reloadQueue();
    }, [appendMessage, reloadQueue]);

    const handleSuccess = useCallback((message) => toastNotify.success(message), []);
    const composer = useInboxComposer({
        itemId: selectedId,
        onError: handleError,
        onSent: handleSent,
        onSuccess: handleSuccess,
        sourceId: conversation.replySourceId,
    });

    const setQuery = useCallback((changes) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(changes).forEach(([key, value]) => value ? next.set(key, String(value)) : next.delete(key));
        setSearchParams(next, { replace: true });
    }, [searchParams, setSearchParams]);

    const sourceRecord = useMemo(
        () => queue.sources.find((source) => source.key === selectedSource),
        [queue.sources, selectedSource],
    );

    const { setItem } = conversation;
    const { replaceItem } = queue;
    const handleItemChange = useCallback((updated) => {
        if (!updated) return;
        setItem(updated);
        replaceItem(updated);
    }, [replaceItem, setItem]);

    const detailsRenderer = renderDetails
        ? ({ item, onItemChange, source }) => renderDetails({ conversation, item, onItemChange, source })
        : undefined;
    const detailsButton = selectedId ? <button type="button" title="Open conversation details" onClick={() => setMobileDetailsOpen(true)} className="grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 xl:hidden"><PanelRightOpen size={15} /></button> : null;

    return (
        <div className={`grid min-h-[680px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-cDarkView lg:h-[calc(100vh-110px)] lg:grid-cols-[300px_minmax(0,1fr)] ${detailsCollapsed ? "xl:grid-cols-[310px_minmax(420px,1fr)_52px]" : "xl:grid-cols-[310px_minmax(420px,1fr)_310px]"} ${className}`}>
            <InboxQueuePanel
                {...queueProps}
                className={selectedId ? "hidden lg:flex" : "flex"}
                items={queue.items}
                loading={queue.loading}
                lockedSource={Boolean(lockedSource)}
                meta={queue.meta}
                onLoadMore={queue.loadMore}
                onSearch={() => setAppliedSearch(search.trim())}
                onSearchChange={setSearch}
                onSelect={(item) => setQuery({ item: item.id })}
                onSourceChange={(source) => setQuery({ source, item: "" })}
                onStatusChange={setStatus}
                renderItem={renderQueueItem}
                search={search}
                selectedId={selectedId}
                selectedSource={selectedSource}
                sources={queue.sources}
                status={status}
                title={sourceRecord?.label || "Inbox"}
            />

            <InboxConversationPanel
                appearance={appearance}
                {...conversationProps}
                className={`${selectedId ? "flex" : "hidden lg:flex"}`}
                composer={composer}
                conversation={conversation}
                currentUserId={user?.id}
                headerActions={detailsButton}
                onBack={() => setQuery({ item: "" })}
                onItemChange={handleItemChange}
                renderComposer={renderComposer}
                renderHeader={renderHeader}
                renderThread={renderThread}
            />

            <InboxSidePanel
                className="hidden xl:flex"
                collapsed={detailsCollapsed}
                detailsProps={detailsProps}
                extensions={sidePanelExtensions}
                item={conversation.item}
                onCollapsedChange={setDetailsCollapsed}
                onItemChange={handleItemChange}
                renderDetails={detailsRenderer}
                source={conversation.activeSource}
            />

            <Sheet open={mobileDetailsOpen} onOpenChange={setMobileDetailsOpen}>
                <SheetContent className="w-[min(390px,92vw)] gap-0 p-0 xl:hidden" side="right">
                    <SheetHeader className="sr-only"><SheetTitle>Conversation details</SheetTitle></SheetHeader>
                    <InboxSidePanel
                        className="h-full border-l-0"
                        detailsProps={detailsProps}
                        extensions={sidePanelExtensions}
                        item={conversation.item}
                        onItemChange={handleItemChange}
                        renderDetails={detailsRenderer}
                        source={conversation.activeSource}
                    />
                </SheetContent>
            </Sheet>
        </div>
    );
}
