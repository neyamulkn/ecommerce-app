import { useEffect, useState } from "react";

import api from "@backend/api/axios";
import ConfirmModal from "@backend/components/modal/ConfirmModal";
import { toastNotify } from "@backend/utils/toast";

import ActivateThemeDialog from "./ActivateThemeDialog";
import ThemeCard, { ThemeActions, themeCover } from "./ThemeCard";
import ThemeDetailsDialog from "./ThemeDetailsDialog";
import UninstallThemeDialog from "./UninstallThemeDialog";

const slugOf = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

export default function ThemeGallery({ themes, activeTheme, loading, canManage, onActivated, activateRequest = "", onActivateRequestHandled }) {
    const [pendingActivate, setPendingActivate] = useState(null);
    const [detailsTheme, setDetailsTheme] = useState(null);

    // A theme just installed from the store opens its activate dialog once it shows up in the list.
    useEffect(() => {
        if (!activateRequest) return;
        const theme = themes.find((item) => slugOf(item.value) === slugOf(activateRequest));
        if (!theme) return;
        if (theme.usable && theme.value !== activeTheme) setPendingActivate(theme);
        onActivateRequestHandled?.();
    }, [activateRequest, themes, activeTheme, onActivateRequestHandled]);
    const [pendingDeactivate, setPendingDeactivate] = useState(null);
    const [pendingUninstall, setPendingUninstall] = useState(null);
    const [busy, setBusy] = useState(false);

    // One place for the request/toast/refresh sequence every action shares.
    const run = async (request, fallbackError, close) => {
        setBusy(true);
        try {
            const response = await request();
            toastNotify.success(response.data?.message || "Done.");
            close(null);
            await onActivated?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || fallbackError);
        } finally {
            setBusy(false);
        }
    };

    const handlePreview = async (theme) => {
        // Open the tab first so the browser does not block it as a popup.
        const tab = window.open("", "_blank");
        try {
            const response = await api.get("/theme-manager/preview-url", { params: { theme: theme.value } });
            const url = response.data?.data?.url;
            if (!tab || !url) throw new Error("Preview unavailable");
            tab.location.href = url;
        } catch (error) {
            tab?.close();
            toastNotify.error(error.response?.data?.message || "Could not open the preview.");
        }
    };

    const handleActivate = ({ includeDemo }) =>
        run(
            () => api.post("/theme-manager/activate", { theme: pendingActivate.value, include_demo: includeDemo }),
            "Failed to activate the theme.",
            setPendingActivate
        );

    const handleDeactivate = () =>
        run(() => api.post("/theme-manager/deactivate"), "Failed to deactivate the theme.", setPendingDeactivate);

    const handleUninstall = ({ deleteData }) =>
        run(
            () => api.post(`/theme-manager/${pendingUninstall.value}/uninstall`, { delete_data: deleteData }),
            "Failed to uninstall the theme.",
            setPendingUninstall
        );

    return (
        <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {themes.map((theme) => (
                    <ThemeCard
                        key={theme.value}
                        theme={theme}
                        isActive={theme.value === activeTheme}
                        disabled={loading || busy}
                        canManage={canManage}
                        onActivate={setPendingActivate}
                        onDeactivate={setPendingDeactivate}
                        onPreview={handlePreview}
                        onUninstall={setPendingUninstall}
                        onDetails={setDetailsTheme}
                    />
                ))}
            </div>

            <ThemeDetailsDialog
                theme={detailsTheme && {
                    name: detailsTheme.label,
                    description: detailsTheme.description,
                    meta: [detailsTheme.version && `v${detailsTheme.version}`, detailsTheme.author].filter(Boolean).join(" · "),
                    screenshots: detailsTheme.screenshots?.length
                        ? detailsTheme.screenshots
                        : themeCover(detailsTheme) ? [{ label: "Home", image: themeCover(detailsTheme), thumb: themeCover(detailsTheme) }] : [],
                }}
                onOpenChange={(open) => !open && setDetailsTheme(null)}
                actions={detailsTheme ? (
                    <ThemeActions
                        theme={detailsTheme}
                        isActive={detailsTheme.value === activeTheme}
                        disabled={loading || busy}
                        canManage={canManage}
                        onActivate={(theme) => { setDetailsTheme(null); setPendingActivate(theme); }}
                        onDeactivate={(theme) => { setDetailsTheme(null); setPendingDeactivate(theme); }}
                        onPreview={handlePreview}
                        onUninstall={(theme) => { setDetailsTheme(null); setPendingUninstall(theme); }}
                    />
                ) : null}
            />

            <ActivateThemeDialog
                theme={pendingActivate}
                loading={busy}
                onOpenChange={(open) => !open && setPendingActivate(null)}
                onConfirm={handleActivate}
            />

            <ConfirmModal
                isOpen={!!pendingDeactivate}
                title={`Deactivate "${pendingDeactivate?.label}"?`}
                message="Your website goes back to the default theme. Nothing is deleted, and you can activate this theme again any time."
                confirmLabel="Deactivate"
                onConfirm={handleDeactivate}
                onCancel={() => !busy && setPendingDeactivate(null)}
            />

            <UninstallThemeDialog
                theme={pendingUninstall}
                loading={busy}
                onOpenChange={(open) => !open && setPendingUninstall(null)}
                onConfirm={handleUninstall}
            />
        </>
    );
}
