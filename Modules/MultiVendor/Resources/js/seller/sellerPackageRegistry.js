import { createElement } from "react";

import { getRuntimeExtensionPackages } from "@/package-loader/packageRegistry";

const normalizePage = (page) =>
    String(page || "")
        .replace(/\\/g, "/")
        .toLowerCase();

export function getSellerPortalRoutes() {
    return getRuntimeExtensionPackages().flatMap((definition) =>
        (definition.sellerPortalRoutes || []).map((route, index) => {
            const Page = definition.sellerPortalPages?.[normalizePage(route.page)];

            return {
                ...route,
                id: route.id || `${definition.key}:seller:${route.path}:${index}`,
                element: Page
                    ? createElement(Page, route.props || {})
                    : createElement(
                          "div",
                          { className: "rounded-xl border border-red-100 bg-red-50 p-5 text-sm text-red-700" },
                          "This seller page is unavailable."
                      ),
            };
        })
    );
}
