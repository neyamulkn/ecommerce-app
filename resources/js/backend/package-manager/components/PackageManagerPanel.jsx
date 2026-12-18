import {
    AlertCircle,
    Archive,
    CheckCircle2,
    Download,
    Eye,
    KeyRound,
    LoaderCircle,
    Package,
    Plug,
    Power,
    RefreshCw,
    Rocket,
    Search,
    Settings,
    ShieldCheck,
    ShoppingCart,
    X,
} from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Skeleton } from "@backend/components/skeletons/skeleton";
import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import { Card, CardContent } from "@backend/components/ui/card";
import { Input } from "@backend/components/ui/input";
import {
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from "@backend/components/ui/sheet";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { requestUpdateSummaryCheck } from "@backend/services/updateSummaryService";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";
import { formatDate } from "@backend/utils/adminDateTimeFormat";

import { getPackageComponent } from "../registry";

const statusMeta = {
    enabled: {
        label: "Active",
        className: "border-emerald-200 bg-emerald-50 text-emerald-700",
        icon: CheckCircle2,
    },
    disabled: {
        label: "Inactive",
        className: "border-amber-200 bg-amber-50 text-amber-700",
        icon: Power,
    },
    uninstalled: {
        label: "Uninstalled",
        className: "border-slate-200 bg-slate-50 text-slate-700",
        icon: Archive,
    },
    available: {
        label: "Available",
        className: "border-sky-200 bg-sky-50 text-sky-700",
        icon: Download,
    },
    coming_soon: {
        label: "Coming Soon",
        className: "border-violet-200 bg-violet-50 text-violet-700",
        icon: Rocket,
    },
    license_expired: {
        label: "License Expired",
        className: "border-red-200 bg-red-50 text-red-700",
        icon: AlertCircle,
    },
    payment_rejected: {
        label: "Payment Rejected",
        className: "border-red-200 bg-red-50 text-red-700",
        icon: AlertCircle,
    },
    license_blocked: {
        label: "License Blocked",
        className: "border-red-200 bg-red-50 text-red-700",
        icon: AlertCircle,
    },
    missing: {
        label: "Missing files",
        className: "border-red-200 bg-red-50 text-red-700",
        icon: AlertCircle,
    },
};

const catalogFilterTabs = [
    { value: "all", label: "All" },
    { value: "my_packages", label: "My packages" },
    { value: "installed", label: "Installed" },
    { value: "available", label: "Available" },
    { value: "free", label: "Free" },
    { value: "paid", label: "Premium" },
    { value: "updates", label: "Updates" },
];

const packageTypeLabels = { module: "Modules", addon: "Add-ons" };

const actionButtonColors = {
    install: "bg-sky-600 text-white hover:bg-sky-700",
    update: "bg-indigo-600 text-white hover:bg-indigo-700",
    activate: "bg-emerald-600 text-white hover:bg-emerald-700",
    manage: "bg-slate-700 text-white hover:bg-slate-800",
    buy: "bg-blue-600 text-white hover:bg-blue-700",
    demo: "border-cyan-300 text-cyan-700 hover:bg-cyan-50 hover:text-cyan-800",
    deactivate: "border-amber-300 text-amber-700 hover:bg-amber-50 hover:text-amber-800",
    uninstall: "border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800",
};

function matchesFilter(item, filter) {
    if (filter === "all") return true;
    if (filter === "my_packages") return Boolean(item.purchased || item.has_license);
    if (filter === "installed") return Boolean(item.installed);
    if (filter === "available") {
        return !item.installed && (item.can_install ?? normalizeStatus(item) === "available");
    }
    if (filter === "free") return item.price_type !== "paid";
    if (filter === "paid") return item.price_type === "paid";
    if (filter === "updates") {
        return normalizeStatus(item) === "enabled" &&
            hasAuthorUpdate(item) &&
            Boolean(item.can_install);
    }
    if (filter === "coming_soon") {
        return item.coming_soon || normalizeStatus(item) === "coming_soon";
    }

    return normalizeStatus(item) === filter;
}

function normalizeStatus(item) {
    if (item?.missing_files) {
        return "missing";
    }

    if (
        item?.price_type === "paid" &&
        (item?.has_expired_license || item?.purchase_status === "expired")
    ) {
        return "license_expired";
    }

    if (item?.price_type === "paid" && item?.purchase_status === "rejected") {
        return "payment_rejected";
    }

    const hasKnownPurchase = Boolean(
        item?.installed ||
        item?.has_license ||
        item?.has_pending_purchase ||
        item?.entitlement ||
        item?.order_number ||
        item?.buyer_email
    );

    if (
        item?.price_type === "paid" &&
        hasKnownPurchase &&
        ["revoked", "invalid", "license_missing", "not_found"].includes(item?.purchase_status)
    ) {
        return "license_blocked";
    }

    return item?.status || "available";
}

function compareVersions(left, right) {
    const normalize = (value) =>
        String(value || "")
            .trim()
            .replace(/^v/i, "")
            .split(/[.-]/)
            .map((part) => Number.parseInt(part, 10) || 0);
    const leftParts = normalize(left);
    const rightParts = normalize(right);
    const length = Math.max(leftParts.length, rightParts.length);

    for (let index = 0; index < length; index += 1) {
        const leftValue = leftParts[index] || 0;
        const rightValue = rightParts[index] || 0;

        if (leftValue > rightValue) {
            return 1;
        }

        if (leftValue < rightValue) {
            return -1;
        }
    }

    return 0;
}

function isAuthorManaged(item) {
    return item?.source_type === "marketplace" || Boolean(item?.author_managed);
}

function hasInstallAction(item) {
    const status = normalizeStatus(item);

    return ["available", "uninstalled"].includes(status)
        && !item.coming_soon
        && !(isAuthorManaged(item) && !item.installed && item.price_type === "paid" && !item.has_license);
}

function hasNewRelease(item) {
    if (!isAuthorManaged(item)) {
        return false;
    }

    const availableVersion = item.available_version || item.version;
    const installedVersion =
        item.installed_version ||
        item.installed_package?.installed_version ||
        item.installed_package?.version;

    if (!availableVersion || !installedVersion) {
        return false;
    }

    return compareVersions(availableVersion, installedVersion) > 0;
}

function hasAuthorUpdate(item) {
    return Boolean(item?.installed) && hasNewRelease(item);
}

function hasOnlineCheckout(item) {
    return Boolean(item?.checkout_url) || /^(buy now|purchase)$/i.test(String(item?.purchase_label || "").trim());
}

function demoRequestUrl(item) {
    return item?.request_demo_url || item?.demo_url ||
        (/^(buy now|purchase)$/i.test(String(item?.purchase_label || "").trim()) ? null : item?.purchase_url);
}

function formatPackageDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? null
        : formatDate(date);
}

function isAppVersionCompatible(item) {
    const minimumVersion = isLocalReinstall(item) && Object.hasOwn(item, "local_minimum_app_version")
        ? item.local_minimum_app_version : item?.minimum_app_version;
    if (!minimumVersion || !item?.current_app_version) {
        return true;
    }

    return compareVersions(item.current_app_version, minimumVersion) >= 0;
}

function isLocalReinstall(item) {
    return normalizeStatus(item) === "uninstalled";
}

function mergeCatalogItem(item, catalogItem) {
    if (!catalogItem) {
        return item;
    }

    const availableVersion =
        catalogItem.available_version ||
        catalogItem.version ||
        item.available_version ||
        item.version;

    return {
        ...item,
        ...catalogItem,
        installed_package: item.installed_package || item,
        installed: item.installed ?? true,
        status: item.status || "enabled",
        source_type: "marketplace",
        author_managed: true,
        installed_version: item.installed_version || item.version,
        local_version: item.version,
        local_minimum_app_version: item.minimum_app_version,
        installed_at: item.installed_at || item.installed_package?.installed_at,
        last_updated_at: item.last_updated_at || item.installed_package?.last_updated_at,
        available_version: availableVersion,
        version: availableVersion,
        current_app_version: item.current_app_version || catalogItem.current_app_version,
        missing_files: item.missing_files || false,
    };
}

function priceLabel(item) {
    if (item?.price_type !== "paid") {
        return "Free";
    }

    const amount = item.sale_active ? item.active_price : item.price;

    if (!amount) {
        return "Paid";
    }

    const suffix =
        {
            monthly: "/mo",
            yearly: "/yr",
        }[item.billing_cycle] || "";

    return `${formatCurrency(amount, item.currency || null)}${suffix}`;
}

function packageLogoUrl(item) {
    const logo = item?.logo_url || item?.logo;

    if (!logo) {
        return null;
    }

    if (
        /^(https?:)?\/\//i.test(logo) ||
        String(logo).startsWith("/") ||
        /\.(png|jpe?g|webp|svg|gif)$/i.test(logo)
    ) {
        return logo;
    }

    return null;
}

function externalPurchaseUrl(item) {
    if (!item.purchase_url) {
        return null;
    }

    return new URL(item.purchase_url, window.location.origin).toString();
}

function internalCheckoutUrl(item, order) {
    const baseUrl = item.checkout_url;

    if (!baseUrl) {
        return null;
    }

    const url = new URL(baseUrl, window.location.origin);
    url.searchParams.set("product_slug", item.slug);
    url.searchParams.set("domain", window.location.hostname);
    url.searchParams.set("return_url", window.location.href);

    if (order) {
        url.searchParams.set("order_number", order.order_number);
        url.searchParams.set("buyer_email", order.buyer_email);
        url.searchParams.set("domain", order.domain || window.location.hostname);
    }

    return url.toString();
}

function pendingPurchaseLabel(item) {
    if (item.purchase_status === "expired" || item.has_expired_license) {
        return "License Expired";
    }

    if (item.purchase_status === "payment_review") {
        return "Payment Review";
    }

    if (item.purchase_status === "rejected") {
        return "Payment Rejected";
    }

    if (["revoked", "invalid", "license_missing", "not_found"].includes(item.purchase_status)) {
        return "License Blocked";
    }

    return "Payment Pending";
}

function rejectedReasonForItem(item) {
    if (normalizeStatus(item) !== "payment_rejected") {
        return "";
    }

    return (
        item.rejected_reason ||
        item.purchase_message ||
        item.entitlement?.rejected_reason ||
        item.entitlement?.message ||
        ""
    );
}

function filterCount(items, filter) {
    return items.filter((item) => matchesFilter(item, filter)).length;
}

function usePackageData(service, dataKey, enabled = true) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(enabled);

    const load = useCallback(
        async ({ silent = false, force = false } = {}) => {
            if (!silent) {
                setLoading(true);
            }

            try {
                const catalogEnabled = service.marketplaceEnabled !== false && service.marketplace;
                const [localResult, catalogResult] = await Promise.allSettled([
                    service.list(),
                    catalogEnabled ? service.marketplace(force) : Promise.resolve(null),
                ]);

                if (localResult.status === "rejected") {
                    throw localResult.reason;
                }

                const response = localResult.value;
                const installedItems = response.data?.data?.[dataKey] || [];
                const appVersion = response.data?.data?.current_app_version || "1.0.0";
                const installedBySlug = new Map(installedItems.map((item) => [item.slug, item]));
                const catalogItems =
                    catalogResult.status === "fulfilled"
                        ? catalogResult.value?.data?.data?.items || []
                        : [];
                const catalogSlugs = new Set(catalogItems.map((item) => item.slug));

                setItems([
                    ...catalogItems.map((item) => {
                        const catalogItem = { ...item, current_app_version: appVersion };
                        const installed = installedBySlug.get(item.slug);

                        return installed
                            ? mergeCatalogItem(
                                  { ...installed, current_app_version: appVersion },
                                  catalogItem
                              )
                            : catalogItem;
                    }),
                    ...installedItems
                        .filter((item) => !catalogSlugs.has(item.slug))
                        .map((item) => ({ ...item, current_app_version: appVersion })),
                ]);

                if (catalogResult.status === "rejected") {
                    toastNotify.info("Catalog is unavailable. Showing local packages only.");
                } else if (force && catalogResult.value?.data?.data?.cached) {
                    toastNotify.info(
                        "The central portal is unavailable. Showing the last synced catalog."
                    );
                }
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Failed to load manager data");
            } finally {
                if (!silent) {
                    setLoading(false);
                }
            }
        },
        [dataKey, service]
    );

    useEffect(() => {
        if (enabled) {
            load();
        }
    }, [enabled, load]);

    return { items, loading, reload: load };
}

function StatusBadge({ item }) {
    const status = normalizeStatus(item);
    const meta = statusMeta[status] || statusMeta.available;
    const Icon = meta.icon;
    const rejectedReason = rejectedReasonForItem(item);

    return (
        <Badge
            variant="outline"
            className={meta.className}
            title={rejectedReason ? `Reason: ${rejectedReason}` : meta.label}
        >
            <Icon className="size-3.5" />
            {meta.label}
        </Badge>
    );
}

function PackageManagerAlert({ alert, onClose }) {
    if (!alert) {
        return null;
    }

    const variantClassName =
        alert.variant === "danger"
            ? "border-red-200 bg-red-50 text-red-800"
            : "border-amber-200 bg-amber-50 text-amber-800";

    return (
        <div
            className={`flex items-start gap-3 rounded-md border px-4 py-3 text-sm ${variantClassName}`}
            role="alert"
        >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">
                <div className="font-semibold">{alert.title}</div>
                {alert.description ? (
                    <div className="mt-0.5 leading-relaxed">{alert.description}</div>
                ) : null}
            </div>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                title="Dismiss alert"
                className="-mr-2 -mt-1 size-7 shrink-0 hover:bg-black/5"
                onClick={onClose}
            >
                <X className="size-4" />
            </Button>
        </div>
    );
}

function ItemActions({
    item,
    type,
    busyKey,
    onAction,
    onPurchase,
    onManage,
    onLookupPurchase,
    onUseLicense,
    onSettings,
}) {
    const navigate = useNavigate();
    const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
    const status = normalizeStatus(item);
    const busy = busyKey?.startsWith(`${type}:${item.slug}:`);
    const authorManaged = isAuthorManaged(item);
    const comingSoon = item.coming_soon || status === "coming_soon";
    // The local manifest names it; a marketplace entry keeps the local copy as installed_package.
    const settingsPath = packageSettingsPath(item.installed_package?.settings_page || item.settings_page);
    // A package can show its settings screen in a drawer here instead of a separate page.
    const settingsDrawerPage = item.installed_package?.settings_drawer || item.settings_drawer;
    const SettingsDrawerPage = settingsDrawerPage ? getPackageComponent(settingsDrawerPage) : null;
    const needsMarketplaceLicense =
        authorManaged && !item.installed && item.price_type === "paid" && !item.has_license;
    const hasExpiredLicense =
        authorManaged &&
        item.price_type === "paid" &&
        (item.has_expired_license || status === "license_expired");
    const hasRejectedPayment =
        authorManaged && item.price_type === "paid" && status === "payment_rejected";
    const hasBlockedLicense =
        authorManaged && item.price_type === "paid" && status === "license_blocked";
    const hasPendingPurchase = needsMarketplaceLicense && item.has_pending_purchase;
    const canUpdate = !hasExpiredLicense && hasAuthorUpdate(item) && item.can_install !== false;
    const showUpdate = canUpdate;
    const busyAction = busy ? busyKey.split(":").pop() : null;
    const actionContent = (action, Icon, label, processingLabel) => {
        if (busyAction === action) {
            return (
                <>
                    <LoaderCircle className="animate-spin" />
                    {processingLabel}
                </>
            );
        }

        return (
            <>
                <Icon />
                {label}
            </>
        );
    };

    if (item.installed) {
        if (status === "disabled") {
            return (
                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        type="button"
                        size="sm"
                        className={actionButtonColors.activate}
                        title={`Activate ${item.name}`}
                        disabled={busy}
                        onClick={() => onAction(item, "enable")}
                    >
                        {actionContent("enable", Power, "Activate", "Activating...")}
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className={actionButtonColors.uninstall}
                        title={`Uninstall ${item.name}`}
                        disabled={busy}
                        onClick={() => onAction(item, "uninstall")}
                    >
                        {actionContent("uninstall", Archive, "Uninstall", "Uninstalling...")}
                    </Button>
                </div>
            );
        }

        if (status !== "enabled") {
            return null;
        }

        const updateReady = hasAuthorUpdate(item) && item.can_install !== false &&
            !item.has_expired_license && isAppVersionCompatible(item);
        return (
            <div className="flex flex-wrap justify-end gap-2">
                {SettingsDrawerPage || settingsPath ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title={`${item.name} settings`}
                        disabled={busy}
                        onClick={() =>
                            SettingsDrawerPage ? setSettingsDrawerOpen(true) : navigate(settingsPath)
                        }
                    >
                        <Settings />
                        Settings
                    </Button>
                ) : null}
                {SettingsDrawerPage ? (
                    <PackageSettingsDrawer
                        item={item}
                        Page={SettingsDrawerPage}
                        open={settingsDrawerOpen}
                        onClose={() => setSettingsDrawerOpen(false)}
                    />
                ) : null}
                <Button
                    type="button"
                    size="sm"
                    className={updateReady ? actionButtonColors.update : actionButtonColors.manage}
                    title={`${updateReady ? "Update" : "Manage"} ${item.name}`}
                    disabled={busy}
                    onClick={() => updateReady ? onAction(item, "update") : onManage(item)}
                >
                    {updateReady ? (
                        <>
                            <RefreshCw />
                            Update
                        </>
                    ) : "Manage"}
                </Button>
            </div>
        );
    }

    if (comingSoon) {
        return (
            <Button type="button" size="sm" variant="outline" title="Coming soon" disabled>
                <Rocket />
                Coming Soon
            </Button>
        );
    }

    if (hasPendingPurchase) {
        return (
            <div className="flex flex-wrap justify-end gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    title={pendingPurchaseLabel(item)}
                    disabled
                >
                    <ShieldCheck />
                    {pendingPurchaseLabel(item)}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    title="Check payment status"
                    onClick={() =>
                        onLookupPurchase(
                            item,
                            item.entitlement?.order_number || item.entitlement?.buyer_email || ""
                        )
                    }
                    disabled={!onLookupPurchase || busy}
                >
                    <RefreshCw />
                    Check Status
                </Button>
            </div>
        );
    }

    if (hasExpiredLicense) {
        return (
            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" size="sm" variant="outline" title="License expired" disabled>
                    <AlertCircle />
                    License Expired
                </Button>
                <Button
                    type="button"
                    size="sm"
                    title="Renew now"
                    onClick={() => onPurchase(item)}
                    disabled={!onPurchase || busy}
                >
                    <ShoppingCart />
                    Renew Now
                </Button>
                {onUseLicense ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Use license"
                        onClick={() => onUseLicense(item)}
                        disabled={busy}
                    >
                        <KeyRound />
                        Use License
                    </Button>
                ) : null}
            </div>
        );
    }

    if (hasRejectedPayment) {
        return (
            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" size="sm" variant="outline" title="Payment rejected" disabled>
                    <AlertCircle />
                    Payment Rejected
                </Button>
                <Button
                    type="button"
                    size="sm"
                    title="Buy again"
                    onClick={() => onPurchase(item)}
                    disabled={!onPurchase || busy}
                >
                    <ShoppingCart />
                    Buy Again
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    title="Check payment status"
                    onClick={() =>
                        onLookupPurchase(
                            item,
                            item.entitlement?.order_number || item.entitlement?.buyer_email || ""
                        )
                    }
                    disabled={!onLookupPurchase || busy}
                >
                    <RefreshCw />
                    Check Status
                </Button>
            </div>
        );
    }

    if (hasBlockedLicense) {
        return (
            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" size="sm" variant="outline" title="License blocked" disabled>
                    <AlertCircle />
                    License Blocked
                </Button>
                <Button
                    type="button"
                    size="sm"
                    title="Check license status"
                    onClick={() =>
                        onLookupPurchase(
                            item,
                            item.entitlement?.order_number || item.entitlement?.buyer_email || ""
                        )
                    }
                    disabled={!onLookupPurchase || busy}
                >
                    <RefreshCw />
                    Check Status
                </Button>
                {onUseLicense ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Use license"
                        onClick={() => onUseLicense(item)}
                        disabled={busy}
                    >
                        <KeyRound />
                        Use License
                    </Button>
                ) : null}
                {item.installed ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Uninstall"
                        disabled={busy}
                        onClick={() => onAction(item, "uninstall")}
                    >
                        {actionContent("uninstall", Archive, "Uninstall", "Uninstalling...")}
                    </Button>
                ) : null}
            </div>
        );
    }

    if (needsMarketplaceLicense) {
        const purchaseLabel = hasOnlineCheckout(item) ? "Buy Now" : "Request Demo";

        return (
            <div className="flex flex-wrap justify-end gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant={hasOnlineCheckout(item) ? "default" : "outline"}
                    className={hasOnlineCheckout(item) ? actionButtonColors.buy : actionButtonColors.demo}
                    title={purchaseLabel}
                    onClick={() => onPurchase(item, hasOnlineCheckout(item) ? "buy" : "demo")}
                    disabled={!onPurchase}
                >
                    <ShoppingCart />
                    {purchaseLabel}
                </Button>
                {onUseLicense ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Use license"
                        onClick={() => onUseLicense(item)}
                        disabled={busy}
                    >
                        <KeyRound />
                        Use License
                    </Button>
                ) : null}
            </div>
        );
    }

    if (hasInstallAction(item)) {
        return (
            <Button
                type="button"
                size="sm"
                className={actionButtonColors.install}
                title="Install"
                disabled={busy}
                onClick={() => onAction(item, "install")}
            >
                {actionContent("install", Download, "Install", "Installing...")}
            </Button>
        );
    }

    if (status === "disabled") {
        return (
            <div className="flex flex-wrap justify-end gap-2">
                {onSettings ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Settings"
                        disabled={busy}
                        onClick={() => onSettings(item)}
                    >
                        <Settings />
                        Settings
                    </Button>
                ) : null}
                <Button
                    type="button"
                    size="sm"
                    title="Activate"
                    disabled={busy}
                    onClick={() => onAction(item, "enable")}
                >
                    {actionContent("enable", Power, "Activate", "Activating...")}
                </Button>
                {showUpdate ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Update"
                        disabled={busy}
                        onClick={() => onAction(item, "update")}
                    >
                        {actionContent("update", RefreshCw, "Update", "Updating...")}
                    </Button>
                ) : null}
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    title="Uninstall"
                    disabled={busy}
                    onClick={() => onAction(item, "uninstall")}
                >
                    {actionContent("uninstall", Archive, "Uninstall", "Uninstalling...")}
                </Button>
            </div>
        );
    }

    if (status === "enabled") {
        return (
            <div className="flex flex-wrap justify-end gap-2">
                {onSettings ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Settings"
                        disabled={busy}
                        onClick={() => onSettings(item)}
                    >
                        <Settings />
                        Settings
                    </Button>
                ) : null}
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    title="Deactivate"
                    disabled={busy}
                    onClick={() => onAction(item, "disable")}
                >
                    {actionContent("disable", Power, "Deactivate", "Deactivating...")}
                </Button>
                {showUpdate ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Update"
                        disabled={busy}
                        onClick={() => onAction(item, "update")}
                    >
                        {actionContent("update", RefreshCw, "Update", "Updating...")}
                    </Button>
                ) : null}
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    title="Uninstall"
                    disabled={busy}
                    onClick={() => onAction(item, "uninstall")}
                >
                    {actionContent("uninstall", Archive, "Uninstall", "Uninstalling...")}
                </Button>
            </div>
        );
    }

    return null;
}

function ManagerItem({
    item,
    type,
    canManage,
    busyKey,
    onAction,
    onPurchase,
    onLookupPurchase,
    onUseLicense,
    onSettings,
    onViewDetails,
    onManage,
}) {
    const isAddon = type === "addon";
    const logoUrl = packageLogoUrl(item);
    const updateAvailable = hasNewRelease(item);
    const installedVersion = item.installed_version || item.installed_package?.version;
    const latestVersion = item.available_version || item.version;
    const isUninstalled = normalizeStatus(item) === "uninstalled";

    return (
        <Card className="h-full gap-0 rounded-lg py-0">
            <CardContent className="flex h-full flex-col gap-4 p-4">
                <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-3">
                        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-slate-50 text-slate-700">
                            {logoUrl ? (
                                <img
                                    src={logoUrl}
                                    alt={`${item.name} logo`}
                                    className="size-full object-cover"
                                />
                            ) : isAddon ? (
                                <Plug className="size-5" />
                            ) : (
                                <Package className="size-5" />
                            )}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="line-clamp-2 text-base font-semibold leading-snug text-foreground">
                                {item.name}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                                <StatusBadge item={item} />

                                <span className="text-xs font-medium text-foreground">
                                    {item.price_type === "paid" ? "Premium" : "Free"}
                                </span>
                                {item.price_type === "paid" && item.price ? (
                                    <span className="text-xs text-muted-foreground">
                                        ({priceLabel(item)})
                                    </span>
                                ) : null}
                                {updateAvailable ? (
                                    <Badge
                                        variant="outline"
                                        className="border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                                        title={`${isUninstalled ? "Previously installed" : "Installed"} v${installedVersion} → Latest v${latestVersion}`}
                                    >
                                        <RefreshCw className="size-3" aria-hidden="true" />
                                        {isUninstalled ? "New release" : "Update"} v{latestVersion}
                                    </Badge>
                                ) : (
                                    <>
                                        <span className="text-xs text-muted-foreground" aria-hidden="true">•</span>
                                        <span className="text-xs text-muted-foreground">
                                            v{latestVersion || "1.0.0"}
                                        </span>
                                    </>
                                )}

                                {item.minimum_app_version ? (
                                    <Badge
                                        variant="outline"
                                        className="border-indigo-200 bg-indigo-50 text-indigo-700"
                                        title={`Requires app version ${item.minimum_app_version} or newer`}
                                    >
                                        Requires app {item.minimum_app_version}+
                                    </Badge>
                                ) : null}
                                {item.has_pending_purchase && !item.has_license ? (
                                    <Badge
                                        variant="outline"
                                        className="border-amber-200 bg-amber-50 text-amber-700"
                                    >
                                        {pendingPurchaseLabel(item)}
                                    </Badge>
                                ) : null}
                                {item.has_expired_license && item.license_expires_at ? (
                                    <Badge
                                        variant="outline"
                                        className="border-red-200 bg-red-50 text-red-700"
                                    >
                                        Expired {formatDate(item.license_expires_at)}
                                    </Badge>
                                ) : null}
                            </div>
                        </div>
                    </div>
                    {item.summary ? (
                        <div className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">
                            {item.summary}
                        </div>
                    ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title={`View details for ${item.name}`}
                        onClick={() => onViewDetails(item)}
                    >
                        <Eye />
                        View Details
                    </Button>
                    {canManage ? (
                        <ItemActions
                            item={item}
                            type={type}
                            busyKey={busyKey}
                            onAction={onAction}
                            onPurchase={onPurchase}
                            onManage={onManage}
                            onLookupPurchase={onLookupPurchase}
                            onUseLicense={onUseLicense}
                            onSettings={
                                item.installed && serviceSupportsSettings(type, item)
                                    ? onSettings
                                    : null
                            }
                        />
                    ) : item.price_type === "paid" && !item.has_license ? (
                        <Button
                            type="button"
                            size="sm"
                            variant={hasOnlineCheckout(item) ? "default" : "outline"}
                            className={hasOnlineCheckout(item) ? actionButtonColors.buy : actionButtonColors.demo}
                            title={hasOnlineCheckout(item) ? "Buy Now" : "Request Demo"}
                            onClick={() => onPurchase(item, hasOnlineCheckout(item) ? "buy" : "demo")}
                        >
                            {hasOnlineCheckout(item) ? "Buy Now" : "Request Demo"}
                        </Button>
                    ) : null}
                </div>
            </CardContent>
        </Card>
    );
}

function PackageDetailsDrawer({ item, canManage, onClose, onAction, onPurchase, onManage }) {
    if (!item) {
        return null;
    }

    const isAddon = item.package_type === "addon";
    const latestVersion = item.available_version || item.version;
    const status = normalizeStatus(item);
    const canInstall = canManage && hasInstallAction(item);
    const canUpdate = canManage &&
        status === "enabled" &&
        hasAuthorUpdate(item) &&
        item.can_install !== false &&
        !item.has_expired_license;
    const nextAction = canInstall ? "install" : canUpdate ? "update" : null;
    const unlicensedPaid = item.price_type === "paid" &&
        !item.has_license &&
        !item.installed &&
        (!canManage || (
            isAuthorManaged(item) &&
            !item.coming_soon &&
            !item.has_pending_purchase &&
            ["available", "uninstalled"].includes(status)
        ));
    const updatedLabel = formatPackageDate(item.last_updated);
    const features = Array.isArray(item.features) ? item.features.filter(Boolean) : [];

    const handleAction = () => {
        onClose();
        onAction(item, nextAction);
    };

    const handleRequestDemo = () => {
        onClose();
        onPurchase(item, "demo");
    };

    const handleBuyNow = () => {
        onClose();
        onPurchase(item, "buy");
    };

    return (
        <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
            <SheetContent side="right" className="w-full gap-0 sm:max-w-lg">
                <SheetHeader className="border-b px-6 py-6 pr-12">
                    <SheetTitle className="text-xl">{item.name}</SheetTitle>
                    {item.summary ? (
                        <p className="text-sm leading-6 text-foreground">{item.summary}</p>
                    ) : null}
                    <SheetDescription className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide">
                        <StatusBadge item={item} />
                        <span>{isAddon ? "Add-on" : "Module"}</span>
                        {latestVersion ? <span aria-hidden="true">•</span> : null}
                        {latestVersion ? <span>v{latestVersion}</span> : null}
                        <div className="flex flex-wrap items-center gap-2">

                        <Badge variant="outline">{priceLabel(item)}</Badge>
                    </div>
                    </SheetDescription>
                </SheetHeader>
                <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 py-6">

                    <section>
                        <h3 className="border-b pb-2 text-sm font-semibold"> Features</h3>
                        {features.length ? (
                            <ul className="mt-3 space-y-2.5">
                                {features.map((feature, index) => (
                                    <li key={index} className="flex items-start gap-2.5 text-sm">
                                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                                        <span>{feature}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="mt-3 text-sm text-muted-foreground">No features listed yet.</p>
                        )}
                    </section>
                    <section>
                        <h3 className="text-sm font-semibold">Requirements</h3>
                        {item.minimum_app_version || (isAddon && item.module_slug) ? (
                            <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                                {item.minimum_app_version ? (
                                    <p>Core v{item.minimum_app_version} or newer</p>
                                ) : null}
                                {isAddon && item.module_slug ? (
                                    <p>Parent module: {item.module_slug}</p>
                                ) : null}
                                {!isAppVersionCompatible(item) ? (
                                    <p className="text-amber-700">Your current core version is too old for this release.</p>
                                ) : null}
                            </div>
                        ) : (
                            <p className="mt-2 text-sm text-muted-foreground">No additional requirements listed.</p>
                        )}
                    </section>
                    <div className="space-y-2 border-t pt-4 text-sm">
                        {latestVersion ? (
                            <p><span className="text-muted-foreground">Latest Version:</span> v{latestVersion}</p>
                        ) : null}
                        {updatedLabel ? (
                            <p><span className="text-muted-foreground">Last Updated:</span> {updatedLabel}</p>
                        ) : null}
                    </div>
                </div>
                <SheetFooter className="flex-row flex-wrap items-center justify-between border-t px-6 py-4">
                    <SheetClose asChild>
                        <Button type="button" variant="outline" title="Close package details">Cancel</Button>
                    </SheetClose>
                    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                    {nextAction ? (
                        <Button
                            type="button"
                            className={nextAction === "install" ? actionButtonColors.install : actionButtonColors.update}
                            title={`${nextAction === "install" ? "Install" : "Update"} ${item.name}`}
                            disabled={!isAppVersionCompatible(item)}
                            onClick={handleAction}
                        >
                            {nextAction === "install" ? <Download /> : <RefreshCw />}
                            {nextAction === "install" ? "Install" : "Update"}
                        </Button>
                    ) : null}
                    {unlicensedPaid && onPurchase && (!hasOnlineCheckout(item) || demoRequestUrl(item)) ? (
                        <Button type="button" variant="outline" className={actionButtonColors.demo} title={`Request demo for ${item.name}`} onClick={handleRequestDemo}>
                            Request Demo
                        </Button>
                    ) : null}
                    {unlicensedPaid && hasOnlineCheckout(item) && onPurchase ? (
                        <Button type="button" className={actionButtonColors.buy} title={`Buy ${item.name}`} onClick={handleBuyNow}>
                            Buy Now
                        </Button>
                    ) : null}
                    {canManage && item.installed && status === "disabled" ? (
                        <Button type="button" className={actionButtonColors.activate} title={`Activate ${item.name}`} onClick={() => { onClose(); onAction(item, "enable"); }}>
                            <Power /> Activate
                        </Button>
                    ) : null}
                    {canManage && item.installed && status === "enabled" ? (
                        <Button type="button" className={actionButtonColors.manage} title={`Manage ${item.name}`} onClick={() => { onClose(); onManage(item); }}>
                            Manage
                        </Button>
                    ) : null}
                    </div>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}

function PackageManagementDrawer({ item, busyKey, onClose, onAction, onViewDetails }) {
    if (!item) return null;

    const isAddon = item.package_type === "addon";
    const status = normalizeStatus(item);
    const latestVersion = item.available_version || item.version;
    const installedVersion = item.installed_version || item.installed_package?.version || item.version;
    const canUpdate = status === "enabled" && hasAuthorUpdate(item) && item.can_install !== false &&
        !item.has_expired_license && isAppVersionCompatible(item);
    const busy = busyKey?.startsWith(`${item.package_type || "module"}:${item.slug}:`);
    const action = (name) => {
        onClose();
        onAction(item, name);
    };

    return (
        <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
            <SheetContent side="right" className="w-full gap-0 sm:max-w-lg">
                <SheetHeader className="border-b px-6 py-6 pr-12">
                    <SheetTitle className="text-xl">{item.name}</SheetTitle>
                    <SheetDescription>
                        {isAddon ? "Add-on" : "Module"} · {item.price_type === "paid" ? "Premium" : "Free"}
                    </SheetDescription>
                </SheetHeader>
                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6 text-sm">
                    <div className="space-y-2 rounded-lg border bg-muted/30 p-4">
                        <StatusBadge item={item} />
                        <p>Installed Version: <span className="font-medium">v{installedVersion}</span></p>
                        <p>Latest Version: <span className="font-medium">v{latestVersion}</span></p>
                        <p>License: <span className="font-medium">{item.price_type !== "paid" ? "Free" : item.has_license ? "Licensed" : "Not licensed"}</span></p>
                        <p>Compatibility: <span className={isAppVersionCompatible(item) ? "text-emerald-700" : "text-amber-700"}>{isAppVersionCompatible(item) ? "Compatible" : "Core update required"}</span></p>
                    </div>
                    <section className="space-y-3 border-t pt-5">
                        <h3 className="font-semibold uppercase tracking-wide">Update</h3>
                        <p className="text-muted-foreground">
                            {canUpdate ? `New version v${latestVersion} is available.` : hasAuthorUpdate(item) ? "An update is available but cannot be installed yet." : "Up to date."}
                        </p>
                        {canUpdate ? (
                            <Button type="button" className={actionButtonColors.update} title={`Update ${item.name}`} disabled={busy} onClick={() => action("update")}>
                                <RefreshCw /> Update Now
                            </Button>
                        ) : null}
                    </section>
                    <section className="space-y-3 border-t pt-5">
                        <h3 className="font-semibold uppercase tracking-wide">{isAddon ? "Add-on" : "Module"} Status</h3>
                        <p className="text-muted-foreground">This {isAddon ? "add-on" : "module"} is currently {status === "enabled" ? "active" : "inactive"}.</p>
                        {["enabled", "disabled"].includes(status) ? (
                            <Button type="button" variant={status === "enabled" ? "outline" : "default"} className={status === "enabled" ? actionButtonColors.deactivate : actionButtonColors.activate} title={`${status === "enabled" ? "Deactivate" : "Activate"} ${item.name}`} disabled={busy} onClick={() => action(status === "enabled" ? "disable" : "enable")}>
                                <Power /> {status === "enabled" ? "Deactivate" : "Activate"}
                            </Button>
                        ) : null}
                    </section>
                    <section className="space-y-3 border-t pt-5">
                        <h3 className="font-semibold uppercase tracking-wide">Information</h3>
                        {formatPackageDate(item.installed_at) ? <p>Installed: {formatPackageDate(item.installed_at)}</p> : null}
                        {formatPackageDate(item.last_updated_at) ? <p>Last Updated: {formatPackageDate(item.last_updated_at)}</p> : null}
                        <Button type="button" variant="outline" title={`View details for ${item.name}`} onClick={() => { onClose(); onViewDetails(item); }}>
                            <Eye /> View Details
                        </Button>
                    </section>
                    <section className="space-y-3 border-t pt-5">
                        <h3 className="font-semibold text-destructive">Danger Zone</h3>
                        <Button type="button" variant="outline" className={actionButtonColors.uninstall} title={`Uninstall ${item.name}`} disabled={busy} onClick={() => action("uninstall")}>
                            <Archive /> Uninstall {isAddon ? "Add-on" : "Module"}
                        </Button>
                    </section>
                </div>
            </SheetContent>
        </Sheet>
    );
}

/**
 * A package's own settings screen in a right-hand drawer.
 *
 * The drawer is non-modal and sits one layer below the app's popups (z-40), so dialogs the package
 * opens from inside it (edit forms, confirmations) appear on top and can be used. It closes with the
 * close button, the backdrop, or Escape when focus is inside the drawer.
 */
function PackageSettingsDrawer({ item, Page, open, onClose }) {
    const contentRef = useRef(null);

    return (
        <Sheet open={open} onOpenChange={(next) => (next ? null : onClose())} modal={false}>
            {open ? (
                <div
                    aria-hidden="true"
                    className="fixed inset-0 z-40 bg-black/40 animate-in fade-in-0"
                    onClick={onClose}
                />
            ) : null}
            <SheetContent
                ref={contentRef}
                side="right"
                className="z-40 w-full gap-0 sm:max-w-4xl"
                onInteractOutside={(event) => event.preventDefault()}
                onEscapeKeyDown={(event) => {
                    // Escape inside one of the package's own dialogs closes only that dialog.
                    if (!contentRef.current?.contains(document.activeElement)) {
                        event.preventDefault();
                    }
                }}
            >
                <SheetHeader className="border-b px-6 py-5 pr-12">
                    <SheetTitle className="flex items-center gap-2 text-lg">
                        <Settings className="size-5" />
                        {item.name}
                    </SheetTitle>
                    <SheetDescription>Settings for this add-on.</SheetDescription>
                </SheetHeader>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                    <Suspense
                        fallback={
                            <div className="space-y-3">
                                <Skeleton className="h-10 w-full rounded-md" />
                                <Skeleton className="h-40 w-full rounded-md" />
                            </div>
                        }
                    >
                        {open ? <Page embedded /> : null}
                    </Suspense>
                </div>
            </SheetContent>
        </Sheet>
    );
}

function serviceSupportsSettings(type, item) {
    return type === "module" && item?.has_settings !== false;
}

function packageSettingsPath(path) {
    const cleaned = String(path || "")
        .trim()
        .replace(/^\/+/, "");

    if (!cleaned) {
        return null;
    }

    return cleaned.startsWith("admin/") ? `/${cleaned}` : `/admin/${cleaned}`;
}

function LicenseLookupModal({ item, onClose, onSubmit }) {
    const [lookupValue, setLookupValue] = useState("");
    const [saving, setSaving] = useState(false);

    if (!item) {
        return null;
    }

    const handleSubmit = async (event) => {
        event.preventDefault();

        const cleaned = lookupValue.trim();

        if (!cleaned) {
            toastNotify.warning("Enter a license key, order number, or buyer email.");
            return;
        }

        setSaving(true);

        try {
            const result = await onSubmit?.(item, cleaned);

            if (result?.can_install) {
                onClose();
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <Card className="w-full max-w-md rounded-lg">
                <CardContent className="space-y-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <div className="text-lg font-semibold text-foreground">Use License</div>
                            <div className="mt-1 text-sm text-muted-foreground">{item.name}</div>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            title="Close license lookup"
                            onClick={onClose}
                            disabled={saving}
                        >
                            Close
                        </Button>
                    </div>

                    <form className="space-y-3" onSubmit={handleSubmit}>
                        <label className="grid gap-1 text-sm font-medium text-foreground">
                            <span>License Key, Order Number, or Buyer Email</span>
                            <Input
                                value={lookupValue}
                                onChange={(event) => setLookupValue(event.target.value)}
                                placeholder="GFKEY-..., MP-..., or customer@example.com"
                                required
                            />
                        </label>

                        <div className="flex flex-wrap justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                title="Cancel license lookup"
                                onClick={onClose}
                                disabled={saving}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" title="Verify license" disabled={saving}>
                                <KeyRound />
                                Verify
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}

function CheckoutModal({ item, type, service, onClose, onOrderCreated }) {
    const [form, setForm] = useState({
        buyer_name: "",
        buyer_email: "",
        domain: window.location.hostname,
        payment_provider: "offline",
        offline_sender_name: "",
        offline_transaction_id: "",
        offline_payment_note: "",
    });
    const [saving, setSaving] = useState(false);

    if (!item) {
        return null;
    }

    const setValue = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (!service.purchase) {
            toastNotify.error("Marketplace checkout is not available");
            return;
        }

        setSaving(true);

        try {
            const response = await service.purchase({
                product_slug: item.slug,
                buyer_name: form.buyer_name.trim() || null,
                buyer_email: form.buyer_email.trim(),
                domain: form.domain.trim() || window.location.hostname,
                payment_provider: form.payment_provider,
                payment_method: form.payment_provider,
                return_url: window.location.href,
                offline_sender_name:
                    form.payment_provider === "offline"
                        ? form.offline_sender_name.trim()
                        : undefined,
                offline_transaction_id:
                    form.payment_provider === "offline"
                        ? form.offline_transaction_id.trim()
                        : undefined,
                offline_payment_note:
                    form.payment_provider === "offline"
                        ? form.offline_payment_note.trim()
                        : undefined,
                metadata: {
                    package_type: type,
                    source: "module_manager",
                },
            });
            const order = response.data?.data;

            toastNotify.success(response.data?.message || "Order created");
            await onOrderCreated?.();

            const paymentUrl =
                form.payment_provider === "offline"
                    ? null
                    : order?.checkout_url ||
                      (order ? internalCheckoutUrl(item, order) : item.checkout_url);

            if (paymentUrl) {
                window.location.assign(paymentUrl);
            } else if (form.payment_provider === "offline") {
                toastNotify.success("Offline payment submitted for author review");
            }

            onClose();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Checkout failed");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <Card className="w-full max-w-lg rounded-lg">
                <CardContent className="space-y-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <div className="text-lg font-semibold text-foreground">{item.name}</div>
                            <div className="mt-1 text-sm text-muted-foreground">
                                {priceLabel(item)}
                            </div>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            title="Close checkout"
                            onClick={onClose}
                        >
                            Close
                        </Button>
                    </div>

                    <form className="space-y-3" onSubmit={handleSubmit}>
                        <label className="grid gap-1 text-sm font-medium text-foreground">
                            <span>Name</span>
                            <Input
                                value={form.buyer_name}
                                onChange={(event) => setValue("buyer_name", event.target.value)}
                            />
                        </label>
                        <label className="grid gap-1 text-sm font-medium text-foreground">
                            <span>Email</span>
                            <Input
                                type="email"
                                value={form.buyer_email}
                                onChange={(event) => setValue("buyer_email", event.target.value)}
                                required
                            />
                        </label>
                        <label className="grid gap-1 text-sm font-medium text-foreground">
                            <span>Domain</span>
                            <Input
                                value={form.domain}
                                onChange={(event) => setValue("domain", event.target.value)}
                                required
                            />
                        </label>

                        <div className="flex flex-wrap gap-2">
                            {["offline", "stripe", "paypal"].map((provider) => (
                                <Button
                                    key={provider}
                                    type="button"
                                    variant={
                                        form.payment_provider === provider ? "default" : "outline"
                                    }
                                    title={`Pay with ${provider}`}
                                    onClick={() => setValue("payment_provider", provider)}
                                >
                                    {provider === "offline"
                                        ? "Offline"
                                        : provider === "stripe"
                                          ? "Stripe"
                                          : "PayPal"}
                                </Button>
                            ))}
                        </div>

                        {form.payment_provider === "offline" ? (
                            <div className="space-y-3 rounded-md border p-3">
                                <label className="grid gap-1 text-sm font-medium text-foreground">
                                    <span>Sender Name</span>
                                    <Input
                                        value={form.offline_sender_name}
                                        onChange={(event) =>
                                            setValue("offline_sender_name", event.target.value)
                                        }
                                        required
                                    />
                                </label>
                                <label className="grid gap-1 text-sm font-medium text-foreground">
                                    <span>Transaction ID</span>
                                    <Input
                                        value={form.offline_transaction_id}
                                        onChange={(event) =>
                                            setValue("offline_transaction_id", event.target.value)
                                        }
                                        required
                                    />
                                </label>
                                <label className="grid gap-1 text-sm font-medium text-foreground">
                                    <span>Payment Note</span>
                                    <Input
                                        value={form.offline_payment_note}
                                        onChange={(event) =>
                                            setValue("offline_payment_note", event.target.value)
                                        }
                                    />
                                </label>
                            </div>
                        ) : null}

                        <div className="flex flex-wrap justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                title="Cancel checkout"
                                onClick={onClose}
                                disabled={saving}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" title="Create order" disabled={saving}>
                                <ShoppingCart />
                                {form.payment_provider === "offline" ? "Submit Order" : "Pay Now"}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}

function ModuleSettingsModal({ item, service, onClose, onSaved }) {
    const [settings, setSettings] = useState({});
    const [defaults, setDefaults] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;

        if (!item || !service.settings) {
            return undefined;
        }

        setLoading(true);

        service
            .settings(item.slug)
            .then((response) => {
                if (!active) {
                    return;
                }

                setSettings(response.data?.data?.settings || {});
                setDefaults(response.data?.data?.defaults || {});
            })
            .catch((error) => {
                toastNotify.error(
                    error.response?.data?.message || "Failed to load module settings"
                );
                onClose();
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [item, onClose, service]);

    if (!item) {
        return null;
    }

    const setSettingValue = (path, value) => {
        setSettings((current) => setNestedValue(current, path, value));
    };

    const handleReset = () => {
        setSettings(defaults || {});
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (!service.updateSettings) {
            toastNotify.error("Module settings are not available");
            return;
        }

        setSaving(true);

        try {
            const response = await service.updateSettings(item.slug, settings);

            toastNotify.success(response.data?.message || "Module settings saved.");
            await onSaved?.();
            onClose();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save module settings");
        } finally {
            setSaving(false);
        }
    };

    const fields = settingFields(settings);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <Card className="w-full max-w-2xl rounded-lg">
                <CardContent className="space-y-5 p-5">
                    <div className="flex items-start justify-between gap-4 border-b pb-4">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 text-lg font-semibold text-foreground">
                                <Settings className="size-5" />
                                Module Settings
                            </div>
                            <div className="mt-1 text-sm text-muted-foreground">{item.name}</div>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            title="Close settings"
                            onClick={onClose}
                            disabled={saving}
                        >
                            Close
                        </Button>
                    </div>

                    {loading ? (
                        <div className="space-y-3">
                            <Skeleton className="h-12 w-full rounded-md" />
                            <Skeleton className="h-12 w-full rounded-md" />
                            <Skeleton className="h-12 w-full rounded-md" />
                        </div>
                    ) : (
                        <form className="space-y-5" onSubmit={handleSubmit}>
                            {fields.length === 0 ? (
                                <div className="rounded-md border bg-slate-50 px-4 py-6 text-center text-sm text-muted-foreground">
                                    No editable settings are defined for this module.
                                </div>
                            ) : (
                                <div className="grid gap-3">
                                    {fields.map((field) => (
                                        <SettingField
                                            key={field.path.join(".")}
                                            field={field}
                                            onChange={(value) => setSettingValue(field.path, value)}
                                        />
                                    ))}
                                </div>
                            )}

                            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                                <Button
                                    type="button"
                                    variant="outline"
                                    title="Reset defaults"
                                    onClick={handleReset}
                                    disabled={saving}
                                >
                                    Reset Defaults
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    title="Cancel settings"
                                    onClick={onClose}
                                    disabled={saving}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    title="Save settings"
                                    disabled={saving || fields.length === 0}
                                >
                                    {saving ? (
                                        <LoaderCircle className="animate-spin" />
                                    ) : (
                                        <Settings />
                                    )}
                                    Save Settings
                                </Button>
                            </div>
                        </form>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

function SettingField({ field, onChange }) {
    const label = settingLabel(field.path);

    if (typeof field.value === "boolean") {
        return (
            <label className="flex items-center justify-between gap-4 rounded-md border bg-white px-4 py-3 text-sm">
                <span className="font-medium text-foreground">{label}</span>
                <input
                    type="checkbox"
                    className="size-5 rounded border-slate-300"
                    checked={field.value}
                    onChange={(event) => onChange(event.target.checked)}
                />
            </label>
        );
    }

    if (typeof field.value === "number") {
        return (
            <label className="grid gap-1 text-sm font-medium text-foreground">
                <span>{label}</span>
                <Input
                    type="number"
                    value={field.value}
                    onChange={(event) => onChange(Number(event.target.value))}
                />
            </label>
        );
    }

    return (
        <label className="grid gap-1 text-sm font-medium text-foreground">
            <span>{label}</span>
            <Input value={field.value ?? ""} onChange={(event) => onChange(event.target.value)} />
        </label>
    );
}

function settingFields(settings, prefix = []) {
    return Object.entries(settings || {}).flatMap(([key, value]) => {
        const path = [...prefix, key];

        if (value && typeof value === "object" && !Array.isArray(value)) {
            return settingFields(value, path);
        }

        if (Array.isArray(value)) {
            return [{ path, value: value.join(", ") }];
        }

        return [{ path, value }];
    });
}

function setNestedValue(source, path, value) {
    const next = { ...(source || {}) };
    let cursor = next;

    path.forEach((segment, index) => {
        if (index === path.length - 1) {
            cursor[segment] = value;
            return;
        }

        cursor[segment] = { ...(cursor[segment] || {}) };
        cursor = cursor[segment];
    });

    return next;
}

function settingLabel(path) {
    return path
        .map((part) => String(part).replace(/[_-]+/g, " "))
        .join(" / ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function LoadingList() {
    return (
        <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((item) => (
                <div key={item} className="rounded-lg border bg-white p-4">
                    <div className="flex items-start gap-3">
                        <Skeleton className="size-11 shrink-0" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-4 w-40" />
                            <Skeleton className="h-3 w-28" />
                            <Skeleton className="h-3 w-32" />
                        </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                        <Skeleton className="h-6 w-20" />
                        <Skeleton className="h-6 w-16" />
                    </div>
                    <div className="mt-4 border-t pt-3">
                        <Skeleton className="ml-auto h-8 w-24" />
                    </div>
                </div>
            ))}
        </div>
    );
}

function EmptyState() {
    return (
        <div className="rounded-lg border border-dashed bg-white px-6 py-12 text-center dark:bg-cDarkView">
            <ShieldCheck className="mx-auto size-9 text-muted-foreground" />
            <div className="mt-3 text-sm font-semibold text-foreground">No items found</div>
            <div className="mt-1 text-sm text-muted-foreground">
                Try another filter or search term.
            </div>
        </div>
    );
}

function PackageActionModal({ dialog, busy, items, onClose, onConfirm, onDemoDataChange }) {
    if (!dialog) {
        return null;
    }

    const { item, action } = dialog;
    const updating = action === "update";
    const canAddDemoData = !updating && !item.installed_at && !isLocalReinstall(item);
    const packageType = item.package_type === "addon" ? "Add-on" : "Module";
    const reinstalling = !updating && isLocalReinstall(item);
    const latestVersion = (reinstalling ? item.local_version || item.installed_version : item.available_version || item.version) || "1.0.0";
    const installedVersion = item.installed_version || item.installed_package?.version;
    const releaseNotes = String(item.release_notes || "")
        .split(/\r\n|\r|\n/)
        .map((line) => line.trim().replace(/^(?:[-*•✓✔]|\d+[.)])\s*/, ""))
        .filter(Boolean);
    const compatible = isAppVersionCompatible(item);
    const installing = !updating && (busy || dialog.phase === "installing");
    const parentSlug = !updating && item.package_type === "addon" ? item.module_slug : null;
    const parentModule = parentSlug ? items.find((candidate) => candidate.package_type === "module" && candidate.slug === parentSlug) : null;
    const parentReady = !parentSlug || !items.some((candidate) => candidate.package_type === "module") || normalizeStatus(parentModule || {}) === "enabled";
    const sizeBytes = reinstalling ? 0 : Number(item.package_size_bytes);
    const downloadSize = Number.isFinite(sizeBytes) && sizeBytes > 0
        ? sizeBytes >= 1024 * 1024
            ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(sizeBytes / (1024 * 1024))} MB`
            : `${Math.ceil(sizeBytes / 1024)} KB`
        : null;

    if (installing) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
                <Card role="dialog" aria-modal="true" aria-label={`Installing ${item.name}`} className="w-full max-w-md rounded-2xl border-0 shadow-2xl">
                    <CardContent className="flex flex-col items-center px-7 py-10 text-center">
                                <div className="flex size-16 items-center justify-center rounded-full bg-sky-50 text-sky-600"><LoaderCircle className="size-8 animate-spin" /></div>
                                <h2 className="mt-5 text-xl font-semibold text-foreground">Installing {item.name}</h2>
                                <p className="mt-2 text-sm leading-6 text-muted-foreground">{reinstalling ? "Setting up your saved local package." : `Downloading and setting up your ${packageType.toLowerCase()}.`} This may take a few minutes.</p>
                                <p className="mt-5 rounded-lg bg-sky-50 px-4 py-2 text-xs font-medium text-sky-800">Please keep this window open until installation finishes.</p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    if (!updating) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
                <Card role="dialog" aria-modal="true" aria-label={`Install ${item.name}`} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border-0 shadow-2xl">
                    <CardContent className="space-y-4 p-6 sm:p-7">
                        <div className="flex items-start justify-between gap-3">
                            <div><h2 className="text-xl font-semibold text-foreground">Install {packageType.toLowerCase()}</h2><p className="mt-1 text-sm text-muted-foreground">Review what will be added to your site.</p></div>
                            <Button type="button" size="icon" variant="ghost" title="Close" onClick={onClose}><X className="size-4" /></Button>
                        </div>
                        <div className="flex items-center gap-3 rounded-xl border bg-slate-50/80 p-3 dark:bg-slate-900/30">
                            <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border bg-white text-sky-600">{item.logo_url ? <img src={item.logo_url} alt="" className="size-8 object-contain" /> : <Package className="size-5" />}</div>
                            <div className="min-w-0"><div className="truncate font-semibold text-foreground">{item.name}</div><div className="text-xs text-muted-foreground">{priceLabel(item)} {packageType} · v{latestVersion}</div></div>
                        </div>
                        <div className="rounded-xl border p-4">
                            <h3 className="text-sm font-semibold text-foreground">{compatible && parentReady ? "Ready to install" : "Before you install"}</h3>
                            <div className="mt-3 space-y-3 text-sm">
                                <p className={`flex items-start gap-2 ${compatible ? "text-foreground" : "text-amber-700"}`}>{compatible ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />} {compatible ? `Compatible with Core v${item.current_app_version || "1.0.0"}` : `Requires Core v${item.minimum_app_version} or newer`}</p>
                                {parentSlug ? <div className={`flex items-start justify-between gap-3 ${parentReady ? "text-foreground" : "text-amber-700"}`}><span className="flex items-start gap-2"><span className="mt-0.5 size-4 shrink-0" />Requires {item.parent_module_name || parentModule?.name || parentSlug}</span><span className="flex shrink-0 items-center gap-1 text-xs">{parentModule ? (parentReady ? <><CheckCircle2 className="size-3.5 text-emerald-600" /> Active</> : "Install first") : "Checked on install"}</span></div> : null}
                                {downloadSize ? <div className="flex items-center justify-between gap-3 border-t pt-3"><span className="text-muted-foreground">Download size</span><span className="font-medium text-foreground">{downloadSize}</span></div> : null}
                            </div>
                            <p className="mt-3 border-t pt-3 text-xs leading-5 text-muted-foreground">Server checks run during installation. This package may add database tables, permissions and menus.</p>
                        </div>
                        {dialog.phase === "error" ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{dialog.error || "Installation could not be completed. Please try again."}</p> : null}
                        {canAddDemoData ? <label className="flex cursor-pointer items-start gap-2.5 text-sm"><input type="checkbox" checked={Boolean(dialog.includeDemoData)} onChange={(event) => onDemoDataChange(event.target.checked)} className="mt-0.5 size-4 accent-primary" /><span><span className="block font-medium">Add sample data</span><span className="text-xs text-muted-foreground">Include example content, if this package provides it.</span></span></label> : null}
                        <div className="flex items-center justify-between gap-3 border-t pt-4"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="button" disabled={!compatible || !parentReady} onClick={onConfirm}><Download className="size-4" /> Install Now</Button></div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <Card
                role="dialog"
                aria-modal="true"
                aria-label={`${action} ${item.name}`}
                className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl"
            >
                <CardContent className="space-y-5 p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-xl font-semibold text-foreground">
                                    {updating ? `${item.name} update` : item.name}
                                </h2>
                                <Badge variant="outline">{packageType}</Badge>
                            </div>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {updating
                                    ? "Review this version before updating."
                                    : "Review this package before installing."}
                            </p>
                        </div>
                        <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            title="Close"
                            disabled={busy}
                            onClick={onClose}
                        >
                            <X className="size-4" />
                        </Button>
                    </div>

                    {!updating && (
                        <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge item={item} />
                            <Badge variant="outline">{priceLabel(item)}</Badge>
                            <Badge variant="outline">
                                {item.installed
                                    ? `Installed v${installedVersion || latestVersion}`
                                    : "Not installed"}
                            </Badge>
                            <Badge variant="outline">Latest v{latestVersion}</Badge>
                        </div>
                    )}

                    {!updating && (item.description || item.summary) ? (
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">What it does</h3>
                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                                {item.description || item.summary}
                            </p>
                        </div>
                    ) : null}

                    {!updating && Array.isArray(item.features) && item.features.length > 0 ? (
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Features</h3>
                            <ul className="mt-2 space-y-1.5">
                                {item.features.map((feature, index) => (
                                    <li key={index} className="flex items-start gap-2 text-sm text-muted-foreground">
                                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                                        <span>{feature}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : null}

                    {updating && (
                        <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
                            <div>
                                <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                    Version
                                </div>
                                <div className="mt-1 text-sm font-semibold text-foreground">
                                    v{installedVersion || "Unknown"} → v{latestVersion}
                                </div>
                            </div>
                            <div>
                                <h3 className="text-sm font-semibold text-foreground">
                                    What's new
                                </h3>
                                {releaseNotes.length ? (
                                    <ul className="mt-2 space-y-2">
                                        {releaseNotes.map((note, index) => (
                                            <li key={index} className="flex items-start gap-2 text-sm leading-5 text-foreground">
                                                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                                                <span className="min-w-0 break-words">{note}</span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="mt-2 text-sm text-muted-foreground">
                                        No release notes provided for this version.
                                    </p>
                                )}
                            </div>
                            {item.minimum_app_version ? (
                                <div>
                                    <h3 className="text-sm font-semibold text-foreground">Requirements</h3>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        App version {item.minimum_app_version} or newer
                                    </p>
                                </div>
                            ) : null}
                            <div>
                                <h3 className="text-sm font-semibold text-foreground">Compatibility</h3>
                                <p className={`mt-1 flex items-center gap-2 text-sm ${compatible ? "text-emerald-700" : "text-amber-700"}`}>
                                    {compatible ? <CheckCircle2 className="size-4 shrink-0" /> : <AlertCircle className="size-4 shrink-0" />}
                                    {compatible
                                        ? `Compatible with your app${item.current_app_version ? ` (v${item.current_app_version})` : ""}.`
                                        : `Update the app to v${item.minimum_app_version} or newer first (current v${item.current_app_version}).`}
                                </p>
                            </div>
                        </div>
                    )}

                    {!updating && item.purchase_message ? (
                        <p className="text-sm text-muted-foreground">{item.purchase_message}</p>
                    ) : null}

                    {canAddDemoData ? (
                        <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-4">
                            <input
                                type="checkbox"
                                checked={Boolean(dialog.includeDemoData)}
                                disabled={busy}
                                onChange={(event) => onDemoDataChange(event.target.checked)}
                                className="mt-1 size-4 accent-primary"
                            />
                            <span>
                                <span className="block text-sm font-medium text-foreground">Add sample data</span>
                                <span className="block text-sm text-muted-foreground">
                                    If available, include example content for this package. Leave off for a clean start.
                                </span>
                            </span>
                        </label>
                    ) : null}

                    <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                        <Button
                            type="button"
                            variant="outline"
                            title="Close"
                            disabled={busy}
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            title={`Confirm ${action}`}
                            disabled={busy || (updating && !compatible)}
                            onClick={onConfirm}
                        >
                            {busy ? <LoaderCircle className="animate-spin" /> : null}
                            {busy
                                ? updating
                                    ? "Updating..."
                                    : "Installing..."
                                : updating
                                  ? "Update Now"
                                  : "Confirm Install"}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

function ManagerList({
    items,
    type,
    loading,
    busyKey,
    onAction,
    onPurchase,
    onLookupPurchase,
    onUseLicense,
    onSettings,
    canManage,
}) {
    const [query, setQuery] = useState("");
    // Kept in the address, so a link such as the Updates menu can open the list already filtered.
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedFilter = searchParams.get("filter");
    const filter = catalogFilterTabs.some((tab) => tab.value === requestedFilter) ? requestedFilter : "all";
    const packageType = packageTypeLabels[searchParams.get("type")] ? searchParams.get("type") : "";
    const typedItems = useMemo(
        () => (packageType ? items.filter((item) => item.package_type === packageType) : items),
        [items, packageType]
    );
    const hasBothTypes = items.some((item) => item.package_type === "module") && items.some((item) => item.package_type === "addon");
    const typeTabs = [
        { value: "", label: "All types", count: items.length },
        ...Object.entries(packageTypeLabels).map(([value, label]) => ({
            value,
            label,
            count: items.filter((item) => item.package_type === value).length,
        })),
    ];
    const changeListView = (nextFilter, nextType = packageType) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            if (nextFilter === "all") next.delete("filter");
            else next.set("filter", nextFilter);
            if (nextType) next.set("type", nextType);
            else next.delete("type");
            return next;
        }, { replace: true });
    };
    const [detailsItem, setDetailsItem] = useState(null);
    const [managementItem, setManagementItem] = useState(null);

    const visibleItems = useMemo(() => {
        const needle = query.trim().toLowerCase();

        return typedItems.filter((item) => {
            const textMatches =
                !needle ||
                [item.name, item.slug, item.module_slug, item.scope]
                    .filter(Boolean)
                    .some((value) => String(value).toLowerCase().includes(needle));

            if (!textMatches) {
                return false;
            }

            return matchesFilter(item, filter);
        });
    }, [filter, query, typedItems]);

    if (loading) {
        return <LoadingList />;
    }

    return (
        <div className="space-y-4">
            <div className="rounded-xl border bg-white shadow-xs dark:bg-cDarkView">
                <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                        <h2 className="text-base font-semibold text-foreground">Package library</h2>
                        <p className="text-sm text-muted-foreground" role="status">
                            Showing <span className="font-medium text-foreground">{visibleItems.length}</span> of {typedItems.length} packages
                        </p>
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:flex-row lg:max-w-xl">
                    {hasBothTypes ? (
                        <select
                            aria-label="Package type"
                            value={packageType}
                            onChange={(event) => changeListView(filter, event.target.value)}
                            className="h-11 shrink-0 rounded-lg sm:w-44"
                        >
                            {typeTabs.map((tab) => (
                                <option key={tab.value || "all"} value={tab.value}>
                                    {tab.label} ({tab.count})
                                </option>
                            ))}
                        </select>
                    ) : null}
                    <div className="relative w-full min-w-0 flex-1">
                        <Input
                            type="search"
                            aria-label="Search modules and add-ons"
                            icon={<Search className="size-4" />}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search by name or keyword..."
                            className="h-11 rounded-lg bg-muted/30 pr-10 shadow-none [&::-webkit-search-cancel-button]:appearance-none"
                        />
                        {query ? (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                title="Clear search"
                                aria-label="Clear search"
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                                onClick={() => setQuery("")}
                            >
                                <X className="size-4" />
                            </Button>
                        ) : null}
                    </div>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 rounded-b-xl border-t bg-muted/20 px-4 py-3 sm:px-5" role="group" aria-label="Filter packages">
                    {catalogFilterTabs.map((tab) => (
                        <Button
                            key={tab.value}
                            type="button"
                            size="sm"
                            variant={filter === tab.value ? "default" : "ghost"}
                            title={`Filter packages: ${tab.label}`}
                            aria-pressed={filter === tab.value}
                            className={`h-9 gap-2 rounded-lg px-3 ${filter === tab.value ? "shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                            onClick={() => changeListView(tab.value)}
                        >
                            <span>{tab.label}</span>
                            <span
                                className={`flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-xs tabular-nums ${
                                    filter === tab.value
                                        ? "bg-white/20 text-current"
                                        : "bg-muted text-muted-foreground"
                                }`}
                            >
                                {filterCount(typedItems, tab.value)}
                            </span>
                        </Button>
                    ))}
                </div>
            </div>

            {visibleItems.length === 0 ? (
                <EmptyState />
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {visibleItems.map((item) => (
                        <ManagerItem
                            key={`${item.package_type || type}:${item.slug}`}
                            item={item}
                            type={item.package_type || type}
                            canManage={canManage}
                            busyKey={busyKey}
                            onAction={onAction}
                            onPurchase={onPurchase}
                            onLookupPurchase={onLookupPurchase}
                            onUseLicense={onUseLicense}
                            onSettings={onSettings}
                            onViewDetails={setDetailsItem}
                            onManage={setManagementItem}
                        />
                    ))}
                </div>
            )}
            <PackageDetailsDrawer
                item={detailsItem}
                canManage={canManage}
                onClose={() => setDetailsItem(null)}
                onAction={onAction}
                onPurchase={onPurchase}
                onManage={setManagementItem}
            />
            {canManage ? (
                <PackageManagementDrawer
                    item={managementItem}
                    busyKey={busyKey}
                    onClose={() => setManagementItem(null)}
                    onAction={onAction}
                    onViewDetails={setDetailsItem}
                />
            ) : null}
        </div>
    );
}

export default function PackageManagerPanel({
    type,
    title,
    subtitle,
    icon: Icon,
    service,
    addonService,
    reloadPageAfterAction = true,
}) {
    const navigate = useNavigate();
    const can = useCan();
    const combined = Boolean(addonService);
    const canView = can("module-manager");
    const canManage = can("module-manager-manage");
    const showModules = canView && (combined || type === "module");
    const showAddons = canView && (combined || type === "addon");
    const moduleData = usePackageData(
        combined ? service : type === "module" ? service : null,
        "modules",
        showModules
    );
    const addonData = usePackageData(
        combined ? addonService : type === "addon" ? service : null,
        "addons",
        showAddons
    );
    const items = useMemo(
        () => [
            ...(showModules
                ? moduleData.items.map((item) => ({ ...item, package_type: "module" }))
                : []),
            ...(showAddons
                ? addonData.items.map((item) => ({ ...item, package_type: "addon" }))
                : []),
        ],
        [addonData.items, moduleData.items, showAddons, showModules]
    );
    const loading = (showModules && moduleData.loading) || (showAddons && addonData.loading);
    const reloadModules = moduleData.reload;
    const reloadAddons = addonData.reload;
    const reload = useCallback(
        async (options = {}) => {
            await Promise.all([
                ...(showModules ? [reloadModules(options)] : []),
                ...(showAddons ? [reloadAddons(options)] : []),
            ]);
            if (options.force) requestUpdateSummaryCheck({ force: true });
        },
        [reloadAddons, reloadModules, showAddons, showModules]
    );
    const serviceForItem = useCallback(
        (item) => (item?.package_type === "addon" ? addonService || service : service),
        [addonService, service]
    );
    const [busyKey, setBusyKey] = useState(null);
    const [checkoutItem, setCheckoutItem] = useState(null);
    const [licenseLookupItem, setLicenseLookupItem] = useState(null);
    const [settingsItem, setSettingsItem] = useState(null);
    const [pageAlert, setPageAlert] = useState(null);
    const [packageDialog, setPackageDialog] = useState(null);
    const confirmModal = useConfirmAlertModalHook();

    const handleSettings = useCallback(
        (item) => {
            const settingsPath = packageSettingsPath(item?.settings_page);

            if (settingsPath) {
                navigate(settingsPath);
                return;
            }

            setSettingsItem(item);
        },
        [navigate]
    );

    const saveMarketplaceEntitlement = useCallback(
        async (item, lookup = {}, lookupPayload = {}) => {
            const packageService = serviceForItem(item);
            if (!packageService.saveEntitlement || !item?.slug || !lookup?.can_install) {
                return;
            }

            const license = lookup?.license || {};
            const order = lookup?.order || {};
            const licenseKey = license.license_key || lookupPayload.license_key || "";

            if (!licenseKey) {
                return;
            }

            await packageService.saveEntitlement({
                product_slug: item.slug,
                license_key: licenseKey,
                buyer_email:
                    license.buyer_email ||
                    order.buyer_email ||
                    lookupPayload.buyer_email ||
                    undefined,
                order_number: order.order_number || lookupPayload.order_number || undefined,
                status: "active",
                license_expires_at: license.expires_at || lookup?.license_expires_at || undefined,
                metadata: {
                    source: "package_manager_lookup",
                    lookup_status: lookup?.status || null,
                },
            });
        },
        [serviceForItem]
    );

    const lookupPurchase = useCallback(
        async (item, lookupValue = null) => {
            const packageService = serviceForItem(item);
            if (!packageService.purchaseStatus) {
                toastNotify.error("Purchase lookup is not available");
                return null;
            }

            const cleaned = (lookupValue ?? "").trim();

            const payload = {
                product_slug: item.slug,
                domain: window.location.hostname,
            };

            if (cleaned.includes("@")) {
                payload.buyer_email = cleaned;
            } else if (cleaned.toUpperCase().startsWith("MP-")) {
                payload.order_number = cleaned;
            } else if (cleaned) {
                payload.license_key = cleaned;
            }

            try {
                const response = await packageService.purchaseStatus(payload);
                const lookup = response.data?.data;

                if (lookup?.can_install) {
                    await saveMarketplaceEntitlement(item, lookup, payload);
                    toastNotify.success("Purchase found. You can install this product now.");
                    await reload();
                } else if (lookup?.status === "expired") {
                    toastNotify.info(
                        "License expired. Renew this product to install or update it."
                    );
                    await reload();
                } else {
                    toastNotify.info(lookup?.message || "Purchase is not ready for install yet.");
                    await reload();
                }

                return lookup;
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Purchase lookup failed");
                return null;
            }
        },
        [reload, saveMarketplaceEntitlement, serviceForItem]
    );

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const checkoutStatus = params.get("checkout_status") || params.get("checkout");

        if (!checkoutStatus) {
            return;
        }

        const orderNumber = params.get("order_number");
        const orderText = orderNumber ? ` Order: ${orderNumber}` : "";

        if (checkoutStatus === "success") {
            toastNotify.success(`Payment completed.${orderText}`);

            if (orderNumber && service.purchaseStatus) {
                service
                    .purchaseStatus({
                        order_number: orderNumber,
                        domain: window.location.hostname,
                    })
                    .then(async (response) => {
                        const lookup = response.data?.data;

                        if (lookup?.can_install) {
                            await saveMarketplaceEntitlement(
                                { slug: lookup?.product?.slug || params.get("product_slug") },
                                lookup,
                                { order_number: orderNumber }
                            );
                            toastNotify.success(
                                "Purchase verified. You can install this product now."
                            );
                        }

                        reload();
                    })
                    .catch(() => {
                        toastNotify.info(
                            "Payment completed. Use License if the Install button does not appear."
                        );
                    });
            }
        } else if (checkoutStatus === "manual_review") {
            toastNotify.success(`Offline order submitted for author review.${orderText}`);
        } else if (checkoutStatus === "cancelled") {
            toastNotify.info("Checkout cancelled.");
        }

        params.delete("checkout_status");
        params.delete("checkout");
        params.delete("order_number");

        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
        window.history.replaceState({}, "", nextUrl);
    }, [reload, saveMarketplaceEntitlement, service]);

    const handlePurchase = useCallback(async (item, mode = "buy") => {
        const demoUrl = demoRequestUrl(item);
        if (mode === "demo" && !demoUrl) {
            toastNotify.info("Demo request is not available for this package yet.");
            return;
        }
        const externalUrl = mode === "demo" && demoUrl
            ? new URL(demoUrl, window.location.origin).toString()
            : mode === "buy" && !item.checkout_url
                ? externalPurchaseUrl(item)
                : null;

        if (externalUrl) {
            window.open(externalUrl, "_blank", "noopener,noreferrer");
            return;
        }

        const authorCheckoutUrl = mode === "buy" ? internalCheckoutUrl(item) : null;

        if (authorCheckoutUrl) {
            window.location.assign(authorCheckoutUrl);
            return;
        }

        setCheckoutItem(item);
    }, []);

    const executeAction = async (item, action, includeDemoData = false) => {
        setPageAlert(null);
        const itemType = item.package_type || type;
        const packageService = serviceForItem(item);

        if (!canManage) {
            toastNotify.error("You do not have permission to manage this package.");
            return;
        }

        const actionText =
            action === "enable" ? "activate" : action === "disable" ? "deactivate" : action;
        const actionLabel = actionText.charAt(0).toUpperCase() + actionText.slice(1);

        if (["disable", "uninstall"].includes(action)) {
            const confirmed = await confirmModal.configAlertModal({
                title: `${actionLabel} ${itemType === "addon" ? "Add-on" : "Module"}?`,
                message: `Are you sure you want to ${actionText} ${item.name}?`,
                type: action === "uninstall" ? "danger" : "warning",
                confirmText: actionLabel,
                cancelText: "Cancel",
            });

            if (!confirmed) {
                return;
            }
        }

        setBusyKey(`${itemType}:${item.slug}:${action}`);

        const authorManaged = isAuthorManaged(item);
        const packageChangingAction = ["install", "update"].includes(action);
        const licenseRequiredAction = ["install", "update"].includes(action);

        if (packageChangingAction && !isAppVersionCompatible(item)) {
            const message = `This package requires app version ${item.minimum_app_version} or newer. Current app version is ${item.current_app_version || "1.0.0"}.`;

            setBusyKey(null);
            toastNotify.info(message);
            setPageAlert({
                title: "App update required.",
                description: message,
                variant: "warning",
            });
            return;
        }

        if (
            action === "update" &&
            authorManaged &&
            item.price_type === "paid" &&
            !item.has_license
        ) {
            setBusyKey(null);
            setPageAlert({
                title: "Paid update available.",
                description: "Buy or use a valid license before updating to the latest version.",
                variant: "warning",
            });
            return;
        }

        if (authorManaged && licenseRequiredAction && packageService.access && !(action === "install" && isLocalReinstall(item))) {
            try {
                const accessResponse = await packageService.access(item.slug);
                const access = accessResponse.data?.data || {};

                if (!access.allowed) {
                    toastNotify.error(
                        access.message || "License is not valid. This package is blocked."
                    );
                    await reload();
                    setBusyKey(null);
                    return;
                }
            } catch (error) {
                toastNotify.error(
                    error.response?.data?.message || "Unable to verify license status."
                );
                setBusyKey(null);
                return;
            }
        }

        if (
            packageChangingAction &&
            (item.coming_soon || normalizeStatus(item) === "coming_soon")
        ) {
            setBusyKey(null);
            toastNotify.info(`${item.name} is coming soon.`);
            return;
        }

        if (
            licenseRequiredAction &&
            authorManaged &&
            ["license_blocked", "payment_rejected"].includes(normalizeStatus(item))
        ) {
            setBusyKey(null);
            toastNotify.error(
                normalizeStatus(item) === "payment_rejected"
                    ? "Payment was rejected. Please buy again to continue."
                    : "License is blocked. Check license status or contact support."
            );
            return;
        }

        if (
            packageChangingAction &&
            authorManaged &&
            item.price_type === "paid" &&
            (item.has_expired_license || normalizeStatus(item) === "license_expired")
        ) {
            setBusyKey(null);
            toastNotify.info(
                "License expired. Renew the purchase to install, update, or reinstall."
            );
            return;
        }

        if (
            packageChangingAction &&
            authorManaged &&
            item.price_type === "paid" &&
            item.has_pending_purchase &&
            !item.has_license
        ) {
            setBusyKey(null);
            toastNotify.info(
                "Payment is not completed yet. Use Check Status after payment is approved."
            );
            return;
        }

        if (
            packageChangingAction &&
            authorManaged &&
            item.price_type === "paid" &&
            !item.has_license
        ) {
            setBusyKey(null);
            setPageAlert({
                title: "Purchase required.",
                description: "Buy or use a valid license before installing this package.",
                variant: "warning",
            });
            return;
        }

        if (action === "update" && !hasAuthorUpdate(item)) {
            setBusyKey(null);
            toastNotify.info(`${item.name} is already up to date.`);
            return;
        }

        const payload =
            packageChangingAction && authorManaged
                ? {
                      source_type: "marketplace",
                      domain: window.location.hostname,
                      version: item.available_version || item.version,
                  }
                : {};

        if (action === "install" && includeDemoData && !item.installed_at && !isLocalReinstall(item)) {
            payload.include_demo_data = true;
        }

        try {
            if (action === "install") {
                setPackageDialog((current) => current ? { ...current, phase: "installing", error: null } : null);
            }
            const response = await packageService.action(item.slug, action, payload);
            toastNotify.success(response.data?.message || `${item.name} ${actionText}d.`);
            confirmModal.handleAlertClose();
            if (action === "install") {
                setPackageDialog(null);
                // Register the new package routes before exposing its sidebar menus.
                window.setTimeout(() => window.location.reload(), 900);
                return;
            }

            window.dispatchEvent(new Event("backend:sidebar-refresh"));
            setPackageDialog(null);

            if (itemType === "addon" || reloadPageAfterAction) {
                // A package's routes, pages, and widgets are registered at page boot.
                window.setTimeout(() => window.location.reload(), 900);
                return;
            }

            await reload({ silent: true });
            setBusyKey(null);
        } catch (error) {
            const message = error.response?.data?.message || `${item.name} action failed`;
            toastNotify.error(message);
            if (action === "install") {
                setPackageDialog((current) => current ? { ...current, phase: "error", error: message } : null);
            }
            confirmModal.handleAlertClose();
            setBusyKey(null);
        }
    };

    const handleAction = (item, action) => {
        if (action === "install" || action === "update") {
            setPackageDialog({ item, action, includeDemoData: false, phase: "ready", error: null });
            return;
        }

        executeAction(item, action);
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-3">
                    {Icon ? (
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
                            <Icon className="size-6" />
                        </div>
                    ) : null}
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                            {title}
                        </h1>
                        {subtitle ? (
                            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
                        ) : null}
                    </div>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    title="Refresh modules, add-ons, and license access"
                    className="h-10 w-full rounded-lg bg-white shadow-xs dark:bg-cDarkView lg:w-auto"
                    disabled={loading}
                    onClick={() => reload({ force: true })}
                >
                    <RefreshCw className={loading ? "animate-spin" : ""} />
                    {loading ? "Refreshing packages..." : "Refresh Modules & Add-ons"}
                </Button>
            </div>

            <PackageManagerAlert alert={pageAlert} onClose={() => setPageAlert(null)} />

            <ManagerList
                items={items}
                type={type}
                loading={loading}
                busyKey={busyKey}
                onAction={handleAction}
                onPurchase={handlePurchase}
                onLookupPurchase={lookupPurchase}
                onUseLicense={service.purchaseStatus ? setLicenseLookupItem : null}
                onSettings={service.settings ? handleSettings : null}
                canManage={canManage}
            />

            <PackageActionModal
                dialog={packageDialog}
                items={items}
                onDemoDataChange={(includeDemoData) =>
                    setPackageDialog((current) => current ? { ...current, includeDemoData } : null)
                }
                busy={Boolean(
                    packageDialog &&
                    busyKey ===
                        `${packageDialog.item.package_type}:${packageDialog.item.slug}:${packageDialog.action}`
                )}
                onClose={() => setPackageDialog(null)}
                onConfirm={() => {
                    if (packageDialog?.action) {
                        executeAction(packageDialog.item, packageDialog.action, packageDialog.includeDemoData);
                    }
                }}
            />

            <ModuleSettingsModal
                item={settingsItem}
                service={settingsItem ? serviceForItem(settingsItem) : service}
                onClose={() => setSettingsItem(null)}
                onSaved={reload}
            />

            <LicenseLookupModal
                item={licenseLookupItem}
                onClose={() => setLicenseLookupItem(null)}
                onSubmit={lookupPurchase}
            />

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />

            <CheckoutModal
                item={checkoutItem}
                type={checkoutItem?.package_type || type}
                service={checkoutItem ? serviceForItem(checkoutItem) : service}
                onClose={() => setCheckoutItem(null)}
                onOrderCreated={reload}
            />
        </div>
    );
}
