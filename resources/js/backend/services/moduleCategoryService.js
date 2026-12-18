import api from "@backend/api/axios";

export const moduleCategoryService = {
    list: (params = {}) => api.get("/categories", { params }),
    options: (params = {}) => api.get("/categories/options", { params }),
    show: (id) => api.get(`/categories/${id}`),
    create: (payload) => api.post("/categories", payload),
    update: (id, payload) => api.put(`/categories/${id}`, payload),
    destroy: (id) => api.delete(`/categories/${id}`),
};
