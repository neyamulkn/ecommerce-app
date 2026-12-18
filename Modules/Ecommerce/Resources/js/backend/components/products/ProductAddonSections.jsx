import { Suspense } from "react";

import { getRuntimeAddonPackages } from "@/package-loader/packageRegistry";

// Addons expose backend/components/ProductFormExtension.jsx. Seller use is opt-in
// through addon.json product_form.seller; uninstalled addons are absent from the registry.
export default function ProductAddonSections({ extensions = {}, onChange, ...context }) {
    const sections = getRuntimeAddonPackages()
        .filter((definition) => context.portal !== "seller" || definition.productForm?.seller === true)
        .map((definition) => ({
            key: definition.key,
            Component: definition.backendComponents?.ProductFormExtension,
        }))
        .filter(({ Component }) => Boolean(Component));

    return sections.map(({ key, Component }) => (
        <Suspense key={key} fallback={null}>
            <Component
                {...context}
                value={extensions[key] || null}
                onChange={(value) => onChange(key, value)}
            />
        </Suspense>
    ));
}
