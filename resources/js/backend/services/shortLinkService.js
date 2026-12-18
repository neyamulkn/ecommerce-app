import api from "@backend/api/axios";

export const shortLinkService = {
    list: (params = {}) => api.get("/short-links", { params }),
    create: (payload) => api.post("/short-links", payload),
    setActive: (id, isActive) => api.patch(`/short-links/${id}/status`, { is_active: isActive }),
    remove: (id) => api.delete(`/short-links/${id}`),
    bulkAction: (action, ids, values = {}) => api.post('/short-links/bulk-actions', {
        action,
        selection: { mode: 'ids', ids },
        values,
    }),
};
