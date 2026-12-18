import api from "@backend/api/axios";

const base = "/ecommerce/collections";

export const ecommerceCollectionService = {
    list: (params = {}) => api.get(base, { params }),
    show: (id) => api.get(`${base}/${id}`),
    save: (id, payload) => (id ? api.put(`${base}/${id}`, payload) : api.post(base, payload)),
    remove: (id) => api.delete(`${base}/${id}`),
    products: (id, params = {}) => api.get(`${base}/${id}/products`, { params }),
    productCandidates: (params = {}) => api.get(`${base}/product-candidates`, { params }),
    metadata: () => api.get(`${base}/metadata`),
    options: (params = {}) => api.get(`${base}/options`, { params }),
};
