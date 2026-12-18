import api from "@backend/api/axios";

const base = "/offers-promotions/offers";

export const offerService = {
    metadata: () => api.get(`${base}/metadata`),
    optionEndpoint: `${base}/options`,
    options: (data = {}) => api.post(`${base}/target-options`, data),
    targets: (data = {}) => api.post(`${base}/target-records`, data),
    list: (params) => api.get(base, { params }),
    show: (id) => api.get(`${base}/${id}`),
    summary: (id) => api.get(`${base}/${id}/summary`),
    save: (id, data) => (id ? api.put(`${base}/${id}`, data) : api.post(base, data)),
    updateStatus: (id, status) => api.patch(`${base}/${id}/status`, { status }),
    remove: (id) => api.delete(`${base}/${id}`),
    items: (id, params) => api.get(`${base}/${id}/items`, { params }),
    usages: (id, params) => api.get(`${base}/${id}/usages`, { params }),
    sellers: (id, params) => api.get(`${base}/${id}/sellers`, { params }),
    saveItem: (id, data) => api.post(`${base}/${id}/items`, data),
    saveItems: (id, items) => api.post(`${base}/${id}/items/bulk`, { items }),
    productOptionsMany: (id, productIds) =>
        api.post(`${base}/${id}/product-options/bulk`, { product_ids: productIds }),
    removeItem: (id, itemId) => api.delete(`${base}/${id}/items/${itemId}`),
    reviewItem: (id, itemId, status, rejectionReason = null) =>
        api.patch(`${base}/${id}/items/${itemId}/status`, {
            status,
            rejection_reason: rejectionReason,
        }),
    bulkReviewItems: (id, itemIds, action, rejectionReason = null) =>
        api.patch(`${base}/${id}/items/bulk-status`, {
            item_ids: itemIds,
            action,
            rejection_reason: rejectionReason,
        }),
    bulkRemoveItems: (id, itemIds) =>
        api.post(`${base}/${id}/items/bulk-remove`, { item_ids: itemIds }),
    productOptions: (id, productId) =>
        api.get(`${base}/${id}/product-options`, { params: { product_id: productId } }),
};
