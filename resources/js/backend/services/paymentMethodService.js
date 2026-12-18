import api from "@backend/api/axios";

const baseUrl = "/settings/payment-methods";

export const paymentMethodService = {
    list: ({ usage, activeOnly = false } = {}) => api.get(baseUrl, {
        params: {
            usage,
            active_only: activeOnly,
        },
    }),
    options: ({ usage } = {}) => api.get(`${baseUrl}/options`, {
        params: { usage },
    }),
    create: (payload) => api.post(baseUrl, payload),
    update: (id, payload) => api.put(`${baseUrl}/${id}`, payload),
    reorder: (items) => api.put(`${baseUrl}/reorder`, { items }),
    remove: (id) => api.delete(`${baseUrl}/${id}`),
};
