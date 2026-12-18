import api from "@backend/api/axios";

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
}

export const proposalService = {
    async options(config = {}) {
        const { data } = await api.get("/proposals/options", config);
        return data.data;
    },
    async prefill(params, config = {}) {
        const { data } = await api.get("/proposals/prefill", { ...config, params });
        return data.data;
    },
    async catalogItems(params = {}) {
        const { data } = await api.get("/proposals/catalog-items", { params });
        return data;
    },
    async list(params = {}, config = {}) {
        const { data } = await api.get("/proposals", { ...config, params });
        return data;
    },
    async show(id, config = {}) {
        const { data } = await api.get(`/proposals/${id}`, config);
        return data.data;
    },
    async create(payload) {
        const { data } = await api.post("/proposals", payload);
        return data.data;
    },
    async update(id, payload) {
        const { data } = await api.put(`/proposals/${id}`, payload);
        return data.data;
    },
    async changeStatus(id, status) {
        const { data } = await api.post(`/proposals/${id}/status`, { status });
        return data.data;
    },
    async send(id, email) {
        const { data } = await api.post(`/proposals/${id}/send`, { email });
        return data.data;
    },
    async extend(id, expiryDate) {
        const { data } = await api.post(`/proposals/${id}/extend`, { expiry_date: expiryDate });
        return data.data;
    },
    async convert(id, payload) {
        const { data } = await api.post(`/proposals/${id}/convert`, payload);
        return data.data;
    },
    async createQuotation(id, payload) {
        const { data } = await api.post(`/proposals/${id}/quotation`, payload);
        return data.data;
    },
    async convertToInvoice(id, payload) {
        const { data } = await api.post(`/proposals/${id}/convert-to-invoice`, payload);
        return data.data;
    },
    async revise(id) {
        const { data } = await api.post(`/proposals/${id}/revisions`);
        return data.data;
    },
    async cancel(id, reason) {
        const { data } = await api.post(`/proposals/${id}/cancel`, { reason });
        return data.data;
    },
    async previewPdf(id) {
        const { data } = await api.get(`/proposals/${id}/pdf`, { responseType: "blob" });
        const url = URL.createObjectURL(data);
        window.open(url, "_blank", "noopener,noreferrer");
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    async downloadPdf(id, proposalNo) {
        const { data } = await api.get(`/proposals/${id}/pdf/download`, { responseType: "blob" });
        downloadBlob(data, `${proposalNo || "proposal"}.pdf`);
    },
    async remove(id) {
        const { data } = await api.delete(`/proposals/${id}`);
        return data;
    },
    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post("/proposals/bulk-actions", {
            action,
            selection: { mode: "ids", ids: selectedIds },
            values,
        });
        return data;
    },
};
