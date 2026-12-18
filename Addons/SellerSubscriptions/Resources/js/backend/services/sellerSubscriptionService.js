import api from "@backend/api/axios";

export const sellerSubscriptionService = {
    plans: (params = {}) => api.get("/seller-subscriptions/plans", { params }),
    createPlan: (payload) => api.post("/seller-subscriptions/plans", payload),
    updatePlan: (id, payload) => api.put(`/seller-subscriptions/plans/${id}`, payload),
    deletePlan: (id) => api.delete(`/seller-subscriptions/plans/${id}`),
    subscriptions: (params = {}) => api.get("/seller-subscriptions/subscriptions", { params }),
    assign: (payload) => api.post("/seller-subscriptions/subscriptions", payload),
    cancel: (id) => api.put(`/seller-subscriptions/subscriptions/${id}/cancel`),
    planOptions: () => api.get("/seller-subscriptions/plan-options"),
};
