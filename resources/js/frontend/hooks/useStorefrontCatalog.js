import { useEffect, useState } from 'react';

import api from '@frontend/api/axios';

// Kept on window so the core header and module widgets (separate bundles) share one request per page load.
const shared = (window.__storefrontCatalog ??= { request: null, data: null });

const buildTree = (categories) => {
    const byParent = new Map();
    categories.forEach((category) => {
        const key = category.parent_id ?? 0;
        if (!byParent.has(key)) byParent.set(key, []);
        byParent.get(key).push(category);
    });

    return (byParent.get(0) || []).map((category) => ({ ...category, children: byParent.get(category.id) || [] }));
};

const loadCatalog = () => {
    shared.request ??= api.get('/ecommerce/catalog-options')
        .then((response) => {
            const data = response.data?.data || {};
            const categories = Array.isArray(data.categories) ? data.categories : [];
            shared.data = { categories: buildTree(categories), flat: categories, brands: Array.isArray(data.brands) ? data.brands : [] };

            return shared.data;
        })
        .catch(() => {
            shared.request = null;

            return { categories: [], flat: [], brands: [] };
        });

    return shared.request;
};

/** Store categories (top level, each with its children) and brands, fetched once per page load. */
export default function useStorefrontCatalog() {
    const [catalog, setCatalog] = useState(shared.data || { categories: [], flat: [], brands: [] });

    useEffect(() => {
        let active = true;
        loadCatalog().then((data) => active && setCatalog(data));

        return () => {
            active = false;
        };
    }, []);

    return catalog;
}
