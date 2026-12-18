import api from '@backend/api/axios';

export default {
    list: (params, signal) => api.get('/reviews', { params, signal }),
    show: (id, signal) => api.get(`/reviews/${id}`, { signal }),
    status: (id, status) => api.patch(`/reviews/${id}/status`, { status }),
    reply: (id, reply) => api.put(`/reviews/${id}/reply`, { reply }),
    remove: (id) => api.delete(`/reviews/${id}`),
    bulkAction: (action, ids) => api.post('/reviews/bulk-actions', { action, selection: { mode: 'ids', ids } }),
};
