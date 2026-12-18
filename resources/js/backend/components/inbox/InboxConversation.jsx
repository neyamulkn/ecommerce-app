import { useCallback, useEffect } from "react";

import { useAuth } from "@backend/contexts/AuthContext";
import useInboxAppearance from "@backend/hooks/inbox/useInboxAppearance";
import useInboxComposer from "@backend/hooks/inbox/useInboxComposer";
import useInboxConversation from "@backend/hooks/inbox/useInboxConversation";
import { inboxService } from "@backend/services/inboxService";
import { toastNotify } from "@backend/utils/toast";

import InboxConversationPanel from "./InboxConversationPanel";

export default function InboxConversation({
    appearance: appearanceOverride,
    className = "flex h-full min-h-0 flex-col",
    classNames,
    composerProps,
    contextTabs,
    currentUserId,
    display,
    headerActions,
    itemId,
    onBack,
    onError,
    onItemChange,
    onMessageSent,
    onRead,
    onSuccess,
    renderComposer,
    renderContextTab,
    renderHeader,
    renderThread,
    service = inboxService,
    threadProps,
}) {
    const { user } = useAuth();
    const appearance = useInboxAppearance({ enabled: !appearanceOverride, service });
    const handleError = useCallback((error, fallback) => {
        if (onError) onError(error, fallback);
        else toastNotify.error(error?.response?.data?.message || fallback);
    }, [onError]);

    const conversation = useInboxConversation({ itemId, onError: handleError, onRead, service });
    const { appendMessage } = conversation;
    const handleSent = useCallback((message) => {
        appendMessage(message);
        onMessageSent?.(message);
    }, [appendMessage, onMessageSent]);
    const handleSuccess = useCallback((message) => {
        if (onSuccess) onSuccess(message);
        else toastNotify.success(message);
    }, [onSuccess]);
    const composer = useInboxComposer({
        itemId,
        onError: handleError,
        onSent: handleSent,
        onSuccess: handleSuccess,
        service,
        sourceId: conversation.replySourceId,
    });

    useEffect(() => { onItemChange?.(conversation.item); }, [conversation.item, onItemChange]);

    return (
        <InboxConversationPanel
            appearance={appearanceOverride || appearance}
            className={className}
            classNames={classNames}
            composer={composer}
            composerProps={composerProps}
            contextTabs={contextTabs}
            conversation={conversation}
            currentUserId={currentUserId ?? user?.id}
            display={display}
            headerActions={headerActions}
            onBack={onBack}
            onItemChange={onItemChange}
            renderComposer={renderComposer}
            renderContextTab={renderContextTab}
            renderHeader={renderHeader}
            renderThread={renderThread}
            threadProps={threadProps}
        />
    );
}
