import api from '@frontend/api/axios';

export const getProjects = (params = {}, config = {}) => api
    .get('/business-showcase/projects', { ...config, params })
    .then((response) => response.data);

export const getProject = (slug, config = {}) => api
    .get(`/business-showcase/projects/${encodeURIComponent(slug)}`, config)
    .then((response) => response.data);
