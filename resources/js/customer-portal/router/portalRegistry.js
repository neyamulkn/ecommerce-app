import { createElement } from "react";

import { getRuntimeExtensionPackages } from "@/package-loader/packageRegistry";

const normalizePage = (page) =>
    String(page || "")
        .replace(/\\/g, "/")
        .toLowerCase();

export function getModulePortalRoutes() {
    return getRuntimeExtensionPackages().flatMap((definition) =>
        (definition.customerPortalRoutes || []).map((route, index) => {
            const Page = definition.customerPortalPages?.[normalizePage(route.page)];

            return {
                ...route,
                id: route.id || `${definition.key}:customer:${route.path}:${index}`,
                element: Page
                    ? createElement(Page, route.props || {})
                    : createElement(
                          "div",
                          {
                              className:
                                  "rounded-2xl border border-red-100 bg-red-50 p-5 text-sm text-red-700",
                          },
                          "This account page is unavailable."
                      ),
            };
        })
    );
}
