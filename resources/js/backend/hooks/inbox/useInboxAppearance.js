import { useEffect, useState } from "react";

import { DEFAULT_INBOX_APPEARANCE, normalizeInboxAppearance } from "@backend/components/inbox/inboxAppearance";
import { inboxService } from "@backend/services/inboxService";

let appearanceCache = new WeakMap();
let pendingRequests = new WeakMap();

export function clearInboxAppearanceCache(service) {
    if (service) {
        appearanceCache.delete(service);
        pendingRequests.delete(service);
        return;
    }

    appearanceCache = new WeakMap();
    pendingRequests = new WeakMap();
}

export default function useInboxAppearance({ enabled = true, service = inboxService } = {}) {
    const [appearance, setAppearance] = useState(() => normalizeInboxAppearance(appearanceCache.get(service) || DEFAULT_INBOX_APPEARANCE));

    useEffect(() => {
        if (!enabled || typeof service?.appearance !== "function") return undefined;
        let active = true;
        const cached = appearanceCache.get(service);

        if (cached) {
            setAppearance(normalizeInboxAppearance(cached));
            return undefined;
        }

        let pending = pendingRequests.get(service);
        if (!pending) {
            pending = service.appearance()
                .then(({ data }) => {
                    const value = data?.data || DEFAULT_INBOX_APPEARANCE;
                    appearanceCache.set(service, value);
                    return value;
                })
                .finally(() => pendingRequests.delete(service));
            pendingRequests.set(service, pending);
        }

        pending
            .then((value) => active && setAppearance(normalizeInboxAppearance(value)))
            .catch(() => {});

        return () => { active = false; };
    }, [enabled, service]);

    return appearance;
}