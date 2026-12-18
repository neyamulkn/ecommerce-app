import api from "@backend/api/axios";

function downloadBlob(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
}

export const paymentTransactionService = {
    async list(params = {}) {
        const { data } = await api.get("/transactions", { params });
        return data;
    },

    async stats() {
        const { data } = await api.get("/transactions/stats");
        return data;
    },

    async show(id) {
        const { data } = await api.get(`/transactions/${id}`);
        return data.data;
    },

    async collect(payload) {
        const { data } = await api.post("/transactions", payload);
        return data.data;
    },

    async void(id, reason) {
        const { data } = await api.post(`/transactions/${id}/void`, { reason });
        return data.data;
    },

    async destroy(id) {
        const { data } = await api.delete(`/transactions/${id}`);
        return data;
    },

    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post("/transactions/bulk-actions", {
            action,
            selection: { mode: "ids", ids: selectedIds },
            values,
        });
        return data;
    },

    async refund(id, payload) {
        const { data } = await api.post(`/transactions/${id}/refund`, payload);
        return data.data;
    },

    async printReceipt(id) {
        const { data } = await api.get(`/transactions/${id}/receipt`, { responseType: "blob" });
        const url = window.URL.createObjectURL(data);
        window.open(url, "_blank");
    },

    async downloadReceipt(id, paymentNo) {
        const { data } = await api.get(`/transactions/${id}/receipt/download`, { responseType: "blob" });
        downloadBlob(data, `${paymentNo || "receipt"}.pdf`);
    },
};
