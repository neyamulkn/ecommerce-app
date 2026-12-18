import { useEffect, useState } from 'react';

const menuCache = new Map();
const menuRequests = new Map();
const menuEtags = new Map();

const normalizeItem = (item, index = 0) => {
    if (Array.isArray(item)) {
        return {
            id: `${item[0] || 'item'}-${index}`,
            label: item[0] || 'Menu item',
            href: item[1] || '#',
            children: [],
        };
    }

    const children = Array.isArray(item?.children)
        ? item.children.map(normalizeItem)
        : [];

    return {
        id: item?.id ?? `${item?.title || item?.label || 'item'}-${index}`,
        label: item?.title || item?.label || 'Menu item',
        href: item?.url || item?.href || '#',
        target: item?.target === '_blank' || item?.target === true ? '_blank' : undefined,
        imageUrl: item?.image_url || item?.imageUrl || '',
        mega: Boolean(item?.mega),
        megaColumn: Number(item?.mega_column || item?.megaColumn || 0),
        children,
    };
};

const normalizeItems = (items) => (
    Array.isArray(items) ? items.map(normalizeItem) : []
);

Object.entries(globalThis.__FRONTEND_SETTINGS__?.menus || {}).forEach(([location, payload]) => {
    menuCache.set(location, normalizeItems(payload?.items));
});

const requestMenu = (location) => {
    if (menuRequests.has(location)) {
        return menuRequests.get(location);
    }

    const headers = { Accept: 'application/json' };
    if (menuEtags.has(location)) headers['If-None-Match'] = menuEtags.get(location);

    const request = fetch(`/api/v1/menus/${encodeURIComponent(location)}`, {
        headers,
        credentials: 'same-origin',
        cache: 'no-cache',
    })
        .then(async (response) => {
            if (response.status === 304) return menuCache.get(location) || [];
            if (response.status === 404) {
                menuCache.set(location, []);
                return [];
            }
            if (!response.ok) throw new Error(`Menu ${location} is unavailable.`);
            const payload = await response.json();
            const items = normalizeItems(payload?.items);
            menuCache.set(location, items);
            menuEtags.set(location, response.headers.get('ETag') || '');
            return items;
        })
        .finally(() => {
            menuRequests.delete(location);
        });

    menuRequests.set(location, request);
    return request;
};

export default function useFrontendMenu(location) {
    const hasCachedMenu = menuCache.has(location);
    const [items, setItems] = useState(() => menuCache.get(location) || []);

    useEffect(() => {
        let active = true;

        const refresh = () => requestMenu(location)
            .then((menuItems) => {
                if (active) {
                    setItems((current) => JSON.stringify(current) === JSON.stringify(menuItems) ? current : menuItems);
                }
            })
            .catch(() => {
                // Keep the last successfully loaded menu during a temporary network failure.
            });

        if (!hasCachedMenu) refresh();
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') refresh();
        };
        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('focus', refresh);

        return () => {
            active = false;
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('focus', refresh);
        };
    }, [hasCachedMenu, location]);

    return items;
}
