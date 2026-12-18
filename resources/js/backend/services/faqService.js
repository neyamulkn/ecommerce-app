import api from "@backend/api/axios";

export const faqService = {
    list:         (params = {}) => api.get("/faqs",               { params }),
    show:         (id)          => api.get(`/faqs/${id}`),
    create:       (payload)     => api.post("/faqs",              payload),
    update:       (id, payload) => api.put(`/faqs/${id}`,         payload),
    destroy:      (id)          => api.delete(`/faqs/${id}`),
    updateStatus: (id, status)  => api.post(`/faqs/${id}/status`, { status }),
};
