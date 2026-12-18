import { RefreshCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import SecondaryButton from "@/backend/components/button/SecondaryButton";

import api from "@backend/api/axios";
import { toastNotify } from "@backend/utils/toast";

import StoreThemeCard, { priceLabel, StoreAction } from "./StoreThemeCard";
import ThemeDetailsDialog from "./ThemeDetailsDialog";

// A theme's local key ("StoreFront") and its store slug ("store-front") name the same theme.
const normalizeKey = (value) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, "");

// Compares dotted versions numerically: "1.10.0" is newer than "1.9.0".
const isNewer = (candidate, current) => {
    const a = String(candidate).replace(/^v/i, "").split(".").map(Number);
    const b = String(current).replace(/^v/i, "").split(".").map(Number);

    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
        const difference = (a[index] || 0) - (b[index] || 0);
        if (difference !== 0) return difference > 0;
    }

    return false;
};

function StoreSection({ title, items, installing, onInstall, onDetails, mode }) {
    if (items.length === 0) return null;

    return (
        <section className="space-y-3">
            <h3 className="text-sm font-semibold text-cPageTitle">{title}</h3>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                    <StoreThemeCard
                        key={item.slug}
                        item={item}
                        mode={mode}
                        installing={installing === item.slug}
                        disabled={Boolean(installing)}
                        onInstall={onInstall}
                        onDetails={onDetails}
                    />
                ))}
            </div>
        </section>
    );
}

export default function ThemeStore({ installedThemes, onInstalled }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [installing, setInstalling] = useState("");
    const [details, setDetails] = useState(null);

    const load = useCallback(async (force = false) => {
        setLoading(true);
        setError("");
        try {
            const response = await api.get("/theme-manager/central-catalog", { params: { force: force ? 1 : 0 } });
            setItems(response.data?.data?.items || []);
        } catch (requestError) {
            setError(requestError.response?.data?.message || "The theme store is not reachable right now.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const handleInstall = async (item, action) => {
        setInstalling(item.slug);
        try {
            const response = await api.post(`/theme-manager/${item.slug}/central-install`, {
                version: item.current_version,
                action,
            });
            toastNotify.success(response.data?.message || "Theme installed successfully.");
            // A new theme goes straight to the activate dialog; an update keeps the active theme as it is.
            await Promise.all([load(true), onInstalled?.(action === "install" ? item : null)]);
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || "Failed to install the theme.");
        } finally {
            setInstalling("");
        }
    };

    const installedByKey = new Map(installedThemes.map((theme) => [normalizeKey(theme.value), theme]));
    const available = items.filter((item) => !installedByKey.has(normalizeKey(item.slug)));
    // Only themes installed from the store can be updated from it; shipped themes update with the application.
    const updates = items.filter((item) => {
        const installed = installedByKey.get(normalizeKey(item.slug));

        return installed?.removable && item.can_install && isNewer(item.current_version, installed.version);
    });

    return (
        <div className="space-y-6">
            <div className="flex justify-end">
                <SecondaryButton
                    label="Refresh store"
                    leftSvgIcon={<RefreshCcw size={16} />}
                    onClick={() => load(true)}
                    isDisabled={loading || Boolean(installing)}
                />
            </div>

            {error ? <p className="text-sm text-cGray500">{error}</p> : null}

            <StoreSection
                title="Updates available"
                items={updates}
                mode="update"
                installing={installing}
                onInstall={(item) => handleInstall(item, "update")}
                onDetails={(item) => setDetails({ item, mode: "update" })}
            />
            <StoreSection
                title="Available themes"
                items={available}
                installing={installing}
                onInstall={(item) => handleInstall(item, "install")}
                onDetails={(item) => setDetails({ item, mode: "install" })}
            />

            <ThemeDetailsDialog
                theme={details && {
                    name: details.item.name,
                    description: details.item.description || details.item.summary,
                    meta: [`v${details.item.current_version}`, priceLabel(details.item)].filter(Boolean).join(" · "),
                    features: details.item.features,
                    screenshots: details.item.screenshots?.length
                        ? details.item.screenshots
                        : details.item.logo_url ? [{ label: "Preview", image: details.item.logo_url, thumb: details.item.logo_url }] : [],
                }}
                onOpenChange={(open) => !open && setDetails(null)}
                actions={details ? (
                    <StoreAction
                        item={details.item}
                        mode={details.mode}
                        installing={installing === details.item.slug}
                        disabled={Boolean(installing)}
                        onInstall={(item) => { setDetails(null); handleInstall(item, details.mode); }}
                    />
                ) : null}
            />

            {!error && !loading && available.length === 0 && updates.length === 0 ? (
                <p className="text-sm text-cGray500">No more themes are available in the store.</p>
            ) : null}
        </div>
    );
}
