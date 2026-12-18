// Stand-in for the main app's resources/js/frontend/api/axios.js — SAME usage:
//   import api from '@/core/api/axios';  const res = await api.get('/public/medicines', { params: { q } });  res.data.data
// Demo: answered by src/mock/api (routes + JSON data). Go-live: replace this file with the real axios.js
// (baseURL /api/v1, Sanctum token, 401 → login); pages stay unchanged.

import { handle } from '../../mock/api/server';

const request = async (method, url, data, config = {}) => {
    const { status, body } = await handle(method, url, { params: config.params, data });
    if (status >= 400) throw Object.assign(new Error(body?.message || 'Request failed'), { response: { status, data: body } });
    return { status, data: body, headers: {}, config };
};

const api = {
    get: (url, config) => request('GET', url, undefined, config),
    delete: (url, config) => request('DELETE', url, undefined, config),
    post: (url, data, config) => request('POST', url, data, config),
    put: (url, data, config) => request('PUT', url, data, config),
    patch: (url, data, config) => request('PATCH', url, data, config),
};

export default api;
