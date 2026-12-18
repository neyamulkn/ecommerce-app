export const DEFAULT_INBOX_APPEARANCE = Object.freeze({
    colors: {
        accent: "#2563eb",
        panel: "#ffffff",
        border: "#e2e8f0",
        incoming_background: "#ffffff",
        incoming_text: "#0f172a",
        outgoing_background: "#2563eb",
        outgoing_text: "#ffffff",
        internal_background: "#fffbeb",
        internal_text: "#78350f",
    },
    density: "comfortable",
    bubble_radius: "large",
    display: {
        avatar: true,
        author: true,
        timestamp: true,
        attachments: true,
        attachment_previews: true,
        day_dividers: true,
        delivery_status: true,
        edited: true,
        internal_label: true,
        message_actions: true,
    },
});

export function normalizeInboxAppearance(value = {}) {
    const colors = { ...DEFAULT_INBOX_APPEARANCE.colors, ...(value.colors || {}) };
    const display = { ...DEFAULT_INBOX_APPEARANCE.display, ...(value.display || {}) };

    return {
        raw: { ...DEFAULT_INBOX_APPEARANCE, ...value, colors, display },
        composer: {
            accent: colors.accent,
            background: colors.panel,
        },
        display: {
            attachmentPreviews: display.attachment_previews,
            attachments: display.attachments,
            author: display.author,
            avatar: display.avatar,
            dayDividers: display.day_dividers,
            deliveryStatus: display.delivery_status,
            edited: display.edited,
            internalLabel: display.internal_label,
            messageActions: display.message_actions,
            timestamp: display.timestamp,
        },
        thread: {
            incomingBg: colors.incoming_background,
            incomingText: colors.incoming_text,
            outgoingBg: colors.outgoing_background,
            outgoingText: colors.outgoing_text,
            internalBg: colors.internal_background,
            internalText: colors.internal_text,
            bubbleRadius: ({ small: "0.5rem", medium: "0.75rem", large: "1rem" })[value.bubble_radius] || "1rem",
            density: value.density || DEFAULT_INBOX_APPEARANCE.density,
        },
    };
}
