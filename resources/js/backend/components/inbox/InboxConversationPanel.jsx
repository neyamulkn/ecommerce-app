import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";

import InboxConversationHeader from "./InboxConversationHeader";
import InboxConversationThread from "./InboxConversationThread";
import InboxEmptyState from "./InboxEmptyState";
import { sourceLabel } from "./inboxFormatters";
import InboxLoadingState from "./InboxLoadingState";
import InboxMessageActionDialog from "./InboxMessageActionDialog";
import InboxReplyComposer from "./InboxReplyComposer";

const defaultContextTabs = [
    { id: "conversation", label: "Conversation" },
];

export default function InboxConversationPanel({
    appearance,
    className,
    classNames = {},
    composer,
    composerProps = {},
    contextTabs = [],
    conversation,
    currentUserId,
    display,
    header,
    headerActions,
    onBack,
    onItemChange,
    readOnlyText = "You have read-only access. Assignment or reply permission is required to respond.",
    renderComposer,
    renderContextTab,
    renderHeader,
    renderThread,
    threadProps = {},
}) {
    const { activeSource, item, loading, messages, replySourceId } = conversation;
    const tabs = useMemo(() => [...defaultContextTabs, ...contextTabs.filter((tab) => tab?.id && tab?.label)], [contextTabs]);
    const [activeTab, setActiveTab] = useState("conversation");
    const view = {
        composer: true,
        contextTabs: true,
        header: true,
        loadPrevious: true,
        sourceSelector: true,
        ...(display || {}),
    };
    const [messageAction, setMessageAction] = useState(null);
    const [actionBusy, setActionBusy] = useState(false);
    const handleMessageAction = threadProps.onMessageAction || ((message, action) => {
        if (action === "edit" || action === "delete") setMessageAction({ action, message });
    });

    useEffect(() => { setActiveTab("conversation"); }, [item?.id]);

    const closeMessageAction = () => !actionBusy && setMessageAction(null);
    const updateMessage = async ({ body, files, removeAttachmentIds }) => {
        setActionBusy(true);
        try {
            await conversation.updateMessage(messageAction.message.id, body, files, removeAttachmentIds);
            setMessageAction(null);
        } catch {
            // The conversation hook reports the API error.
        } finally {
            setActionBusy(false);
        }
    };
    const deleteMessage = async () => {
        setActionBusy(true);
        try {
            await conversation.deleteMessage(messageAction.message.id);
            setMessageAction(null);
        } catch {
            // The conversation hook reports the API error.
        } finally {
            setActionBusy(false);
        }
    };

    if (!item && !loading) return <main className={cn("min-h-0 min-w-0 flex-col", className)}><InboxEmptyState label="Select an item to open the conversation." /></main>;

    const activeContext = tabs.find((tab) => tab.id === activeTab) || tabs[0];
    const messageActionSource = item?.sources?.find(
        (source) => String(source.id) === String(messageAction?.message?.source?.id),
    ) || activeSource;

    return (
        <main className={cn("min-h-0 min-w-0 flex-col", className)}>
            {loading ? <InboxLoadingState label="Loading conversation..." /> : item ? <>
                {view.header ? (header || (renderHeader
                    ? renderHeader({ activeSource, headerActions, item, onBack })
                    : <InboxConversationHeader actions={headerActions} activeSource={activeSource} item={item} onBack={onBack} />)) : null}
                {view.contextTabs && contextTabs.length > 0 ? <nav className={cn("flex shrink-0 overflow-x-auto border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-cDarkView", classNames.contextTabs)}>{tabs.map((tab) => <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={cn("relative shrink-0 px-3 py-3 text-xs font-semibold", activeTab === tab.id ? "text-cPrimary700" : "text-slate-500 hover:text-slate-800")}>{tab.label}{tab.badge ? <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px]">{tab.badge}</span> : null}{activeTab === tab.id ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-cPrimary600" /> : null}</button>)}</nav> : null}

                {activeTab === "conversation" ? <>
                    <div ref={conversation.conversationRef} onScroll={conversation.handleScroll} className={cn("flex-1 overflow-y-auto bg-slate-50/50 p-4 sm:p-5 dark:bg-slate-950/20", classNames.threadContainer)}>
                        {view.loadPrevious && conversation.hasPrevious ? <Button variant="outline" size="sm" className="mx-auto mb-4 flex" onClick={conversation.loadPrevious}>Load earlier messages</Button> : null}
                        {renderThread
                            ? renderThread({ conversation, currentUserId })
                            : <InboxConversationThread {...threadProps} appearance={threadProps.appearance || appearance?.thread} display={{ ...appearance?.display, ...threadProps.display }} currentUserId={currentUserId} messages={messages} onMessageAction={handleMessageAction} resolveAttachment={conversation.resolveAttachment} />}
                    </div>
                    {view.composer ? (replySourceId ? <div className={cn("shrink-0 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-cDarkView", classNames.composerContainer)}>
                        {view.sourceSelector && item.sources?.length > 1 ? <div className="px-4 pt-3"><select value={replySourceId} onChange={(event) => conversation.setReplySourceId(event.target.value)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-cDarkBody">{item.sources.filter((source) => source.can_reply).map((source) => <option key={source.id} value={source.id}>{sourceLabel(source.channel || source.provider)}</option>)}</select></div> : null}
                        {renderComposer
                            ? renderComposer({ activeSource, composer, conversation })
                            : <InboxReplyComposer
                                {...composerProps}
                                appearance={composerProps.appearance || appearance?.composer}
                                capabilities={{
                                    attachments: Boolean(activeSource?.supports_attachments),
                                    internalNotes: Boolean(activeSource?.supports_internal),
                                    maxLength: 10000,
                                    ...(composerProps.capabilities || {}),
                                }}
                                files={composer.files}
                                internal={composer.internal}
                                limits={activeSource?.attachment_rules}
                                message={composer.message}
                                onFilesChange={composer.setFiles}
                                onInternalChange={composer.setInternal}
                                onMessageChange={composer.setMessage}
                                onSubmit={composer.submit}
                                sending={composer.sending}
                            />}
                    </div> : <div className="border-t border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800">{readOnlyText}</div>) : null}
                </> : <div className="min-h-0 flex-1 overflow-y-auto">{renderContextTab ? renderContextTab({ activeTab, conversation, item, tab: activeContext }) : activeContext.render?.({ conversation, item })}</div>}
            </> : null}
            <InboxMessageActionDialog
                action={messageAction?.action}
                busy={actionBusy}
                limits={messageActionSource?.attachment_rules}
                message={messageAction?.message}
                onClose={closeMessageAction}
                onDelete={deleteMessage}
                onUpdate={updateMessage}
                supportsAttachments={Boolean(messageActionSource?.supports_attachments)}
            />
        </main>
    );
}