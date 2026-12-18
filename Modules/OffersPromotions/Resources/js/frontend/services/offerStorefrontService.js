import api from "@frontend/api/axios";

const requestCache = new Map();

const cacheKey = (params = {}) => JSON.stringify(Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .sort(([left], [right]) => left.localeCompare(right)));

export const offerStorefrontService = {
    list: (params = {}, config = {}) => {
        const key = `list:${cacheKey(params)}`;
        const cached = requestCache.get(key);
        if (cached && cached.expiresAt > Date.now()) return cached.promise;

        const promise = api.get('/offers', { ...config, params })
            .then((response) => response.data)
            .catch((error) => {
                requestCache.delete(key);
                throw error;
            });
        requestCache.set(key, { expiresAt: Date.now() + 30_000, promise });
        return promise;
    },
    show: (slug, params = {}, config = {}) =>
        api.get(`/offers/${encodeURIComponent(slug)}`, { ...config, params }),
    items: (slug, params = {}, config = {}) =>
        api.get(`/offers/${encodeURIComponent(slug)}/items`, { ...config, params })
            .then((response) => response.data),
};
