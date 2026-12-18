import { useCallback, useEffect, useState } from "react";

import { inboxService } from "@backend/services/inboxService";

export default function useInboxComposer({
    itemId,
    onError,
    onSent,
    onSuccess,
    service = inboxService,
    sourceId,
} = {}) {
    const [message, setMessage] = useState("");
    const [files, setFiles] = useState([]);
    const [internal, setInternal] = useState(false);
    const [sending, setSending] = useState(false);

    const reset = useCallback(() => {
        setMessage("");
        setFiles([]);
        setInternal(false);
    }, []);

    useEffect(() => { reset(); }, [itemId, sourceId, reset]);

    const submit = useCallback(async (event) => {
        event?.preventDefault?.();
        const cleanMessage = message.trim();
        if (!itemId || !sourceId || (!cleanMessage && files.length === 0) || cleanMessage.length === 1) return;

        setSending(true);
        try {
            const { data } = await service.reply(itemId, {
                source_id: Number(sourceId),
                body: cleanMessage,
                visibility: internal ? "internal" : "public",
            }, files);
            onSent?.(data?.data);
            onSuccess?.(internal ? "Internal note added." : (data?.message || "Reply queued."));
            reset();
        } catch (error) {
            onError?.(error, "Reply could not be sent.");
        } finally {
            setSending(false);
        }
    }, [files, internal, itemId, message, onError, onSent, onSuccess, reset, service, sourceId]);

    return {
        files,
        internal,
        message,
        reset,
        sending,
        setFiles,
        setInternal,
        setMessage,
        submit,
    };
}
