import { createContext, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import { UPDATE_SUMMARY_CHECK_EVENT, updateSummaryService } from "@backend/services/updateSummaryService";

const EMPTY_SUMMARY = {
    total: 0,
    counts: { core: 0, modules: 0, addons: 0, themes: 0 },
    checked: false,
    unavailable: false,
};
const UpdateSummaryContext = createContext(EMPTY_SUMMARY);

export function UpdateSummaryProvider({ children }) {
    const { user, loading } = useAuth();
    const { pathname, search } = useLocation();
    const can = useCan();
    const canViewCore = can("settings");
    const canViewPackages = can("module-manager");
    const scope = `${canViewCore}:${canViewPackages}`;
    const enabled = !loading && Boolean(user?.id) && (canViewCore || canViewPackages);
    const [result, setResult] = useState(null);
    const userId = user?.id;
    const page = pathname === "/admin/modules-addons"
        ? "packages"
        : pathname === "/admin/settings" && new URLSearchParams(search).get("tab") === "system-update"
            ? "updates" : "";

    useEffect(() => {
        if (!enabled) return undefined;

        let active = true;

        const refresh = async (event) => {
            try {
                const summary = await updateSummaryService.get({
                    cacheKey: `${userId}:${scope}`,
                    force: event?.type === "backend:sidebar-refresh" || Boolean(event?.detail?.force),
                });
                if (active) setResult({ userId, scope, summary: { ...summary, checked: true, unavailable: false } });
            } catch {
                // A temporary authority outage must not interrupt dashboard navigation.
                if (active) {
                    setResult((current) => ({
                        userId,
                        scope,
                        summary: {
                            ...(current?.userId === userId && current.scope === scope ? current.summary : EMPTY_SUMMARY),
                            unavailable: true,
                        },
                    }));
                }
            }
        };

        refresh();
        const refreshEvents = ["backend:sidebar-refresh", UPDATE_SUMMARY_CHECK_EVENT];
        refreshEvents.forEach((event) => window.addEventListener(event, refresh));

        return () => {
            active = false;
            refreshEvents.forEach((event) => window.removeEventListener(event, refresh));
        };
    }, [enabled, userId, scope, page]);

    const summary = enabled && result?.userId === userId && result.scope === scope ? result.summary : EMPTY_SUMMARY;
    return <UpdateSummaryContext.Provider value={summary}>{children}</UpdateSummaryContext.Provider>;
}

export const useUpdateSummary = () => useContext(UpdateSummaryContext);
