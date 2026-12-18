import api from "@backend/api/axios";

const baseUrl = "/ecommerce/products";

export const ecommerceProductService = {
    list: (params = {}) => api.get(baseUrl, { params }),
    summary: () => api.get("/ecommerce/products-summary"),
    formOptions: () => api.get(`${baseUrl}/form-options`),
    show: (id) => api.get(`${baseUrl}/${id}`),
    create: (payload) => api.post(baseUrl, payload),
    update: (id, payload) => api.put(`${baseUrl}/${id}`, payload),
    destroy: (id) => api.delete(`${baseUrl}/${id}`),
    bulkStatus: (ids, status) => api.post(`${baseUrl}/bulk-status`, { ids, status }),
    bulkDelete: (ids) => api.post(`${baseUrl}/bulk-delete`, { ids }),
};
