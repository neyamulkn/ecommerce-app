import api from "@backend/api/axios";

export const testimonialService = {
    list:         (params = {}) => api.get("/testimonials",              { params }),
    show:         (id)          => api.get(`/testimonials/${id}`),
    create:       (payload)     => api.post("/testimonials",             payload),
    update:       (id, payload) => api.put(`/testimonials/${id}`,        payload),
    destroy:      (id)          => api.delete(`/testimonials/${id}`),
    updateStatus: (id, status)  => api.post(`/testimonials/${id}/status`,{ status }),
    updateFeatured: (id, is_featured) => api.post(`/testimonials/${id}/featured`, { is_featured }),
    reorder:      (payload)     => api.post("/testimonials/reorder",     payload),
};
