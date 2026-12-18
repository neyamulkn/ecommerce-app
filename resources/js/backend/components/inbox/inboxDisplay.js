export const INBOX_THREAD_DISPLAY_DEFAULTS = Object.freeze({
    attachmentPreviews: true,
    attachments: true,
    author: true,
    avatar: true,
    dayDividers: true,
    deliveryStatus: true,
    edited: true,
    emptyState: true,
    internalLabel: true,
    messageActions: true,
    timestamp: true,
});

export const INBOX_COMPOSER_DISPLAY_DEFAULTS = Object.freeze({
    attachmentCounter: true,
    characterCount: true,
    clearAttachments: true,
    dragDrop: true,
    internalNotice: true,
    shortcutHint: true,
    tabs: true,
});

export const INBOX_CONVERSATION_DISPLAY_DEFAULTS = Object.freeze({
    composer: true,
    header: true,
    loadPrevious: true,
    sourceSelector: true,
});

export const INBOX_QUEUE_DISPLAY_DEFAULTS = Object.freeze({
    header: true,
    search: true,
    sourceFilter: true,
    statusTabs: true,
});

export const INBOX_DETAILS_DISPLAY_DEFAULTS = Object.freeze({
    access: true,
    assignees: true,
    contact: true,
    created: true,
    customer: true,
    priority: true,
    title: true,
});

export const INBOX_THREAD_TEXT_ONLY = Object.freeze({
    attachmentPreviews: false,
    attachments: false,
    avatar: false,
    deliveryStatus: false,
    messageActions: false,
});
