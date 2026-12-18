import api from "@backend/api/axios";

const base = "/multi-vendor/sellers";

export const sellerService = {
    list: (params) => api.get(base, { params }),
    show: (id) => api.get(`${base}/${id}`),
    products: (id, params = {}) => api.get(`${base}/${id}/products`, { params }),
    orders: (id, params = {}) => api.get(`${base}/${id}/orders`, { params }),
    financeSummaryFor: (id) => api.get(`${base}/${id}/finance-summary`),
    transactions: (id, params = {}) => api.get(`${base}/${id}/transactions`, { params }),
    payoutsFor: (id, params = {}) => api.get(`${base}/${id}/payouts`, { params }),
    create: (payload) => api.post(base, payload),
    update: (id, payload) => api.put(`${base}/${id}`, payload),
    remove: (id) => api.delete(`${base}/${id}`),
    approve: (id) => api.post(`${base}/${id}/approve`),
    portalSettings: () => api.get("/multi-vendor/portal-settings"),
    updatePortalSettings: (payload) => api.put("/multi-vendor/portal-settings", payload),
    financeSummary: () => api.get("/multi-vendor/finance/summary"),
    payouts: (params = {}) => api.get("/multi-vendor/finance/payouts", { params }),
    updatePayout: (id, payload) => api.put(`/multi-vendor/finance/payouts/${id}`, payload),
    commissionRules: (params = {}) => api.get("/multi-vendor/finance/commission-rules", { params }),
    createCommissionRule: (payload) => api.post("/multi-vendor/finance/commission-rules", payload),
    updateCommissionRule: (id, payload) =>
        api.put(`/multi-vendor/finance/commission-rules/${id}`, payload),
    deleteCommissionRule: (id) => api.delete(`/multi-vendor/finance/commission-rules/${id}`),
    financeOptions: (search = "") =>
        api.get("/multi-vendor/finance/options", { params: { search } }),
};
