import api from "@backend/api/axios";

export const businessShowcaseDashboardService = {
    overview: (config = {}) => api.get("/business-showcase/overview", config),
};

export const businessShowcaseProductService = {
    list: (params = {}) => api.get("/business-showcase/products", { params }),
    options: (params = {}) => api.get("/business-showcase/products/options", { params }),
    show: (id) => api.get(`/business-showcase/products/${id}`),
    create: (payload) => api.post("/business-showcase/products", payload),
    update: (id, payload) => api.put(`/business-showcase/products/${id}`, payload),
    destroy: (id) => api.delete(`/business-showcase/products/${id}`),
    updateStatus: (id, status) => api.post(`/business-showcase/products/${id}/status`, { status }),
};

export const businessShowcaseBrandService = {
    list: (params = {}) => api.get("/business-showcase/brands", { params }),
    create: (payload) => api.post("/business-showcase/brands", payload),
    update: (id, payload) => api.put(`/business-showcase/brands/${id}`, payload),
    destroy: (id) => api.delete(`/business-showcase/brands/${id}`),
};

export const businessShowcaseReviewService = {
    list: (params = {}) => api.get("/business-showcase/reviews", { params }),
    updateStatus: (id, status) => api.post(`/business-showcase/reviews/${id}/status`, { status }),
    destroy: (id) => api.delete(`/business-showcase/reviews/${id}`),
};

export const businessShowcaseEntryService = {
    list: (type, params = {}) => api.get(`/business-showcase/${type}`, { params }),
    show: (type, id) => api.get(`/business-showcase/${type}/${id}`),
    create: (type, payload) => api.post(`/business-showcase/${type}`, payload),
    update: (type, id, payload) => api.put(`/business-showcase/${type}/${id}`, payload),
    destroy: (type, id) => api.delete(`/business-showcase/${type}/${id}`),
    updateStatus: (type, id, status) => api.post(`/business-showcase/${type}/${id}/status`, { status }),
};
