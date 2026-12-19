import axios from "axios";

import { apiUrl } from "@/shared/utils/apiUrl";

const api = axios.create({
    baseURL: apiUrl("/api/v1/seller"),
    withCredentials: true,
    withXSRFToken: true,
    headers: { Accept: "application/json" },
});

const prepareSession = () => axios.get(apiUrl("/sanctum/csrf-cookie"), { withCredentials: true });

export const sellerApi = {
    settings: () => api.get("/settings"),
    me: () => api.get("/me"),
    updateProfile: async (form) => {
        await prepareSession();
        return api.put("/profile", form);
    },
    deliveryRates: () => api.get("/shipping"),
    saveDeliveryRates: async (rates) => {
        await prepareSession();
        return api.put("/shipping", { rates });
    },
    switchWorkspace: async (sellerId) => {
        await prepareSession();
        return api.post("/workspace", { seller_id: sellerId });
    },
    register: async (form) => {
        await prepareSession();
        return api.post("/register", form);
    },
    login: async (form) => {
        await prepareSession();
        return api.post("/login", form);
    },
    resendVerification: async (email) => {
        await prepareSession();
        return api.post("/email/verification-notification", { email });
    },
    forgotPassword: async (email) => {
        await prepareSession();
        return api.post("/forgot-password", { email });
    },
    resetPassword: async (form) => {
        await prepareSession();
        return api.post("/reset-password", form);
    },
    products: (params = {}) => api.get("/products", { params }),
    product: (id) => api.get(`/products/${id}`),
    productCategories: (search = "") => api.get("/products/categories", { params: { search } }),
    productMedia: (params = {}, options = {}) => api.get("/products/media", { ...options, params }),
    uploadProductMedia: async (file, fileType = "image", options = {}) => {
        await prepareSession();
        const form = new globalThis.FormData();
        form.append("file", file);
        form.append("file_type", fileType);
        const response = await api.post("/products/media", form, options);
        return response.data.data;
    },
    createProduct: async (form) => {
        await prepareSession();
        return api.post("/products", form);
    },
    updateProduct: async (id, form) => {
        await prepareSession();
        return api.put(`/products/${id}`, form);
    },
    orders: (params = {}) => api.get("/orders", { params }),
    order: (id) => api.get(`/orders/${id}`),
    cancelOrderItems: async (id, payload) => {
        await prepareSession();
        return api.post(`/orders/${id}/cancel-items`, payload);
    },
    createOrderShipment: async (orderId, form) => {
        await prepareSession();
        return api.post(`/orders/${orderId}/shipments`, form);
    },
    updateOrderShipment: async (orderId, shipmentId, status) => {
        await prepareSession();
        return api.put(`/orders/${orderId}/shipments/${shipmentId}`, { status });
    },
    returns: (params = {}) => api.get("/returns", { params }),
    returnDetails: (id) => api.get(`/returns/${id}`),
    updateReturn: async (id, form) => {
        await prepareSession();
        return api.put(`/returns/${id}`, form);
    },
    dashboard: () => api.get("/dashboard"),
    financeSummary: () => api.get("/finance/summary"),
    financeTransactions: (params = {}) => api.get("/finance/transactions", { params }),
    financePayouts: (params = {}) => api.get("/finance/payouts", { params }),
    payoutMethods: () => api.get("/finance/payout-methods"),
    createPayoutMethod: async (form) => {
        await prepareSession();
        return api.post("/finance/payout-methods", form);
    },
    updatePayoutMethod: async (id, form) => {
        await prepareSession();
        return api.put(`/finance/payout-methods/${id}`, form);
    },
    deletePayoutMethod: async (id) => {
        await prepareSession();
        return api.delete(`/finance/payout-methods/${id}`);
    },
    requestPayout: async (form) => {
        await prepareSession();
        return api.post("/finance/payouts", form);
    },
    cancelPayout: async (id) => {
        await prepareSession();
        return api.put(`/finance/payouts/${id}/cancel`);
    },
    staff: (params = {}) => api.get("/staff", { params }),
    createStaff: async (form) => {
        await prepareSession();
        return api.post("/staff", form);
    },
    updateStaff: async (id, form) => {
        await prepareSession();
        return api.put(`/staff/${id}`, form);
    },
    deleteStaff: async (id) => {
        await prepareSession();
        return api.delete(`/staff/${id}`);
    },
    roles: (params = {}) => api.get("/roles", { params }),
    roleOptions: () => api.get("/roles/options"),
    rolePermissions: () => api.get("/roles/permissions"),
    createRole: async (form) => {
        await prepareSession();
        return api.post("/roles", form);
    },
    updateRole: async (id, form) => {
        await prepareSession();
        return api.put(`/roles/${id}`, form);
    },
    deleteRole: async (id) => {
        await prepareSession();
        return api.delete(`/roles/${id}`);
    },
    logout: async () => {
        await prepareSession();
        return api.post("/logout");
    },
};
