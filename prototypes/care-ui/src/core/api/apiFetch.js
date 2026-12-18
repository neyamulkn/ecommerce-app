// Stand-in for the main app's resources/js/frontend/api/apiFetch.js — SAME usage (returns the JSON body directly):
//   import apiFetch from '@/core/api/apiFetch';  const json = await apiFetch.get('/public/areas?q=mir');  json.data
// Demo: answered by src/mock/api. Go-live: replace this file with the real apiFetch.js; pages stay unchanged.

import { handle } from '../../mock/api/server';

async function apiConfig(endpoint, options = {}) {
    const { status, body } = await handle(options.method || 'GET', endpoint, { data: options.body ? JSON.parse(options.body) : undefined });
    if (status === 401) throw new Error('Unauthorized');
    if (status >= 400) throw new Error(JSON.stringify(body)); // the real helper throws the response text
    return body;
}

const apiFetch = {
    get: (endpoint, options = {}) => apiConfig(endpoint, { ...options, method: 'GET' }),
    post: (endpoint, data = {}, options = {}) => apiConfig(endpoint, { ...options, method: 'POST', body: JSON.stringify(data) }),
    put: (endpoint, data = {}, options = {}) => apiConfig(endpoint, { ...options, method: 'PUT', body: JSON.stringify(data) }),
    delete: (endpoint, options = {}) => apiConfig(endpoint, { ...options, method: 'DELETE' }),
};

export default apiFetch;
