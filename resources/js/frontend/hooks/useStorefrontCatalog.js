import { useEffect, useState } from 'react';

import api from '@frontend/api/axios';

let catalogRequest = null;
let catalogData = null;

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
    catalogRequest ??= api.get('/ecommerce/catalog-options')
        .then((response) => {
            const data = response.data?.data || {};
            const categories = Array.isArray(data.categories) ? data.categories : [];
            catalogData = { categories: buildTree(categories), brands: Array.isArray(data.brands) ? data.brands : [] };

            return catalogData;
        })
        .catch(() => {
            catalogRequest = null;

            return { categories: [], brands: [] };
        });

    return catalogRequest;
};

/** Store categories (top level, each with its children) and brands, fetched once per page load. */
export default function useStorefrontCatalog() {
    const [catalog, setCatalog] = useState(catalogData || { categories: [], brands: [] });

    useEffect(() => {
        let active = true;
        loadCatalog().then((data) => active && setCatalog(data));

        return () => {
            active = false;
        };
    }, []);

    return catalog;
}
