import api from "@customerPortal/api/axios";

export const customerOrderService = {
    async list(params = {}) {
        const { data } = await api.get("/ecommerce/orders", { params });
        return data.data;
    },

    async show(orderId) {
        const { data } = await api.get(`/ecommerce/orders/${orderId}`);
        return data.data;
    },

    async submitPayment(orderId, values) {
        const form = new FormData();
        Object.entries(values).forEach(([key, value]) => {
            if (value !== null && value !== undefined && value !== "") form.append(key, value);
        });
        const { data } = await api.post(`/ecommerce/orders/${orderId}/payment-submission`, form);
        return data;
    },

    async createReturn(orderId, payload) {
        const { data } = await api.post(`/ecommerce/orders/${orderId}/returns`, payload);
        return data;
    },

    async cancel(orderId, reason) {
        const { data } = await api.post(`/ecommerce/orders/${orderId}/cancel`, { reason });
        return data;
    },

    async cancelItems(orderId, payload) {
        const { data } = await api.post(`/ecommerce/orders/${orderId}/cancel-items`, payload);
        return data;
    },

    async downloadPaymentReceipt(orderId, paymentId, paymentNo) {
        const { data } = await api.get(
            `/ecommerce/orders/${orderId}/payments/${paymentId}/receipt/download`,
            { responseType: "blob" }
        );
        const url = URL.createObjectURL(data);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${paymentNo || "payment-receipt"}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    },
};
