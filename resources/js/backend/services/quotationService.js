import api from "@backend/api/axios";

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

export const quotationService = {
    async options(config = {}) {
        const { data } = await api.get("/quotations/options", config);
        return data.data;
    },

    async prefill(params, config = {}) {
        const { data } = await api.get("/quotations/prefill", { ...config, params });
        return data.data;
    },

    async catalogItems(params = {}) {
        const { data } = await api.get("/quotations/catalog-items", { params });
        return data;
    },

    async list(params = {}, config = {}) {
        const { data } = await api.get("/quotations", { ...config, params });
        return data;
    },
    async show(id, config = {}) {
        const { data } = await api.get(`/quotations/${id}`, config);
        return data.data;
    },
    async create(payload) {
        const { data } = await api.post("/quotations", payload);
        return data.data;
    },
    async update(id, payload) {
        const { data } = await api.put(`/quotations/${id}`, payload);
        return data.data;
    },
    async changeStatus(id, status) {
        const { data } = await api.post(`/quotations/${id}/status`, { status });
        return data.data;
    },
    async send(id, email) {
        const { data } = await api.post(`/quotations/${id}/send`, { email });
        return data.data;
    },
    async extend(id, expiryDate) {
        const { data } = await api.post(`/quotations/${id}/extend`, { expiry_date: expiryDate });
        return data.data;
    },
    async convert(id, payload) {
        const { data } = await api.post(`/quotations/${id}/convert`, payload);
        return data.data;
    },
    async revise(id) {
        const { data } = await api.post(`/quotations/${id}/revisions`);
        return data.data;
    },
    async cancel(id, reason) {
        const { data } = await api.post(`/quotations/${id}/cancel`, { reason });
        return data.data;
    },
    async previewPdf(id) {
        const preview = window.open("", "_blank");
        try {
            const { data } = await api.get(`/quotations/${id}/pdf`, { responseType: "blob" });
            const url = URL.createObjectURL(data);
            if (preview) preview.location.href = url;
            else window.open(url, "_blank");
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (error) {
            preview?.close();
            throw error;
        }
    },
    async downloadPdf(id, quotationNo) {
        const { data } = await api.get(`/quotations/${id}/pdf/download`, { responseType: "blob" });
        downloadBlob(data, `${quotationNo || "quotation"}.pdf`);
    },
    async remove(id) {
        const { data } = await api.delete(`/quotations/${id}`);
        return data;
    },
    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post("/quotations/bulk-actions", {
            action,
            selection: { mode: "ids", ids: selectedIds },
            values,
        });
        return data;
    },
};
