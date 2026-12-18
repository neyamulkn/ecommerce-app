import { useEffect, useState } from "react";

import { supportTicketService } from "../services/supportTicketService";

export default function useSupportTicketAttachmentUrl(ticketId, attachment, enabled = true) {
    const [state, setState] = useState({ error: false, loading: false, url: "" });
    const attachmentId = attachment?.id;
    const privateAttachment = Boolean(attachment?.is_private);

    useEffect(() => {
        if (!enabled || !ticketId || !attachmentId) {
            setState({ error: false, loading: false, url: privateAttachment ? "" : (attachment?.url || "") });
            return undefined;
        }

        if (!privateAttachment) {
            setState({ error: false, loading: false, url: attachment?.url || "" });
            return undefined;
        }

        let active = true;
        let objectUrl = "";
        setState({ error: false, loading: true, url: "" });

        supportTicketService.downloadAttachment(ticketId, attachmentId)
            .then((response) => {
                if (!active) return;
                objectUrl = URL.createObjectURL(response.data);
                setState({ error: false, loading: false, url: objectUrl });
            })
            .catch(() => {
                if (active) setState({ error: true, loading: false, url: "" });
            });

        return () => {
            active = false;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [attachment?.url, attachmentId, enabled, privateAttachment, ticketId]);

    return state;
}
