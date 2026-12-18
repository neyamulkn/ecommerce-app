import api from "@backend/api/axios";

function centralCatalogItem(product) {
    const licensed = Boolean(product.has_license || product.purchased);
    const expired = product.status === "expired";
    const claimable = Boolean(product.can_claim);
    const installable = !expired && Boolean(product.can_install) && (licensed || claimable);

    return {
        ...product,
        status: product.status || (installable ? "available" : "coming_soon"),
        version: product.current_version || "1.0.0",
        available_version: product.current_version || "1.0.0",
        source_type: "marketplace",
        author_managed: true,
        purchased: licensed,
        has_license: licensed && !expired,
        has_expired_license: expired,
        license_expires_at: product.expires_at || null,
        can_claim: claimable,
        can_install: installable,
        coming_soon: Boolean(product.coming_soon),
        has_pending_purchase: false,
        purchase_status: expired ? "expired" : licensed ? "active" : null,
        purchase_message: product.purchase_message || null,
    };
}

export function createPackageManagerService(type, options = {}) {
    const baseUrl = type === "addon" ? "/addon-manager" : "/module-manager";

    return {
        marketplaceEnabled: true,
        marketplaceLabel: type === "addon" ? "Central Addons" : "Central Modules",
        list: () => api.get(baseUrl),
        marketplace: (force = false) =>
            api
                .get(baseUrl + "/central-catalog", {
                    params: { force: force ? 1 : 0 },
                })
                .then((response) => ({
                    ...response,
                    data: {
                        ...response.data,
                        data: {
                            ...response.data?.data,
                            items: (response.data?.data?.items || []).map(centralCatalogItem),
                        },
                    },
                })),
        purchase: undefined,
        purchaseStatus: undefined,
        saveEntitlement: undefined,
        entitlements: (force = false) =>
            api.get(baseUrl + "/central-catalog", {
                params: { force: force ? 1 : 0 },
            }),
        access: (slug) =>
            api
                .get(baseUrl + "/central-catalog", {
                    params: { force: 1 },
                })
                .then((response) => {
                    const item = (response.data?.data?.items || []).find(
                        (product) => product.slug === slug
                    );
                    const allowed =
                        Boolean(item?.has_license || item?.purchased || item?.can_claim) &&
                        Boolean(item?.can_install) &&
                        item?.status !== "expired";

                    return {
                        ...response,
                        data: {
                            ...response.data,
                            data: {
                                allowed,
                                message: allowed
                                    ? null
                                    : item?.purchase_message ||
                                      "This package is not included in the current license.",
                            },
                        },
                    };
                }),
        action: (slug, action, payload = {}) => {
            const centralInstall =
                payload.source_type === "marketplace" && ["install", "update"].includes(action);
            const endpoint = centralInstall
                ? baseUrl + "/" + slug + "/central-install"
                : baseUrl + "/" + slug + "/" + action;

            return api.post(endpoint, centralInstall ? { ...payload, action } : payload);
        },
        ...options,
    };
}
