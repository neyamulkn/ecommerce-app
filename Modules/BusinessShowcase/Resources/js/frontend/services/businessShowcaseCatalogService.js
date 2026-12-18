import api from '@frontend/api/axios';

const requestCache = new Map();

const cacheKey = (params = {}) => JSON.stringify(
    Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .sort(([left], [right]) => left.localeCompare(right)),
);

export const getCatalogProducts = (params = {}, config = {}) => {
    const key = cacheKey(params);
    const cached = requestCache.get(key);

    if (cached && cached.expiresAt > Date.now()) return cached.promise;

    const promise = api.get('/business-showcase/products', { ...config, params })
        .then((response) => response.data)
        .catch((error) => {
            requestCache.delete(key);
            throw error;
        });

    requestCache.set(key, { expiresAt: Date.now() + 30000, promise });

    return promise;
};

export const getCatalogCategories = (config = {}) => api
    .get('/business-showcase/categories', config)
    .then((response) => response.data);

export const getCatalogProduct = (slug, config = {}) => api
    .get(`/business-showcase/products/${encodeURIComponent(slug)}`, config)
    .then((response) => response.data);

export const getProductReviews = (slug, page = 1, config = {}) => api
    .get(`/business-showcase/products/${encodeURIComponent(slug)}/reviews`, {
        ...config,
        params: { ...config.params, page },
    })
    .then((response) => response.data);

export const submitProductReview = (slug, payload) => api
    .post(`/business-showcase/products/${encodeURIComponent(slug)}/reviews`, payload)
    .then((response) => response.data);
