import api from '@frontend/api/axios';

export const getClients = (params = {}, config = {}) => api
    .get('/business-showcase/clients', { ...config, params })
    .then((response) => response.data);
