import api from "@backend/api/axios";

const base = "/customer-audiences";

export const customerAudienceService = {
    list: (params = {}) => api.get(base, { params }),
    show: (id) => api.get(`${base}/${id}`),
    metadata: () => api.get(`${base}/metadata`),
    options: (params = {}) => api.get(`${base}/options`, { params }),
    preview: (filters, cursor = null, includeCount = true) =>
        api.post(`${base}/preview`, {
            filters,
            cursor,
            include_count: includeCount,
        }),
    customerCandidates: (params = {}) => api.post(`${base}/customer-candidates`, params),
    create: (payload) => api.post(base, payload),
    update: (id, payload) => api.put(`${base}/${id}`, payload),
    remove: (id) => api.delete(`${base}/${id}`),
};
