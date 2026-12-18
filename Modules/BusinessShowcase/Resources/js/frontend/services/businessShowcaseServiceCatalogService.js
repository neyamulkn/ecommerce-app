import api from '@frontend/api/axios';

export const getServices = (params = {}, config = {}) => api
    .get('/business-showcase/services', { ...config, params })
    .then((response) => response.data);

export const getService = (slug, config = {}) => api
    .get(`/business-showcase/services/${encodeURIComponent(slug)}`, config)
    .then((response) => response.data);
