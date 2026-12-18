import api from "@backend/api/axios";

export const googleSheetsService = {
    meta: () => api.get("/google-sheets/meta"),
    connections: (params = {}) => api.get("/google-sheets/connections", { params }),
    show: (id) => api.get(`/google-sheets/connections/${id}`),
    create: (payload) => api.post("/google-sheets/connections", payload),
    update: (id, payload) => api.put(`/google-sheets/connections/${id}`, payload),
    remove: (id) => api.delete(`/google-sheets/connections/${id}`),
    setup: (id) => api.get(`/google-sheets/connections/${id}/setup`),
    regenerateSecret: (id) => api.post(`/google-sheets/connections/${id}/regenerate-secret`),
    submissions: (params = {}) => api.get("/google-sheets/submissions", { params }),
    retry: (id) => api.post(`/google-sheets/submissions/${id}/retry`),
};
