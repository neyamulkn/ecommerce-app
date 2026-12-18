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

function toFormData(payload) {
    const formData = new FormData();

    Object.entries(payload).forEach(([key, value]) => {
        if (value === undefined || value === null) return;

        if (key === "attachments" && Array.isArray(value)) {
            value.forEach((file) => formData.append("attachments[]", file));
            return;
        }

        if (Array.isArray(value) || (typeof value === "object" && !(value instanceof File))) {
            formData.append(key, JSON.stringify(value));
            return;
        }

        formData.append(key, value);
    });

    return formData;
}

export const invoiceService = {
    async list(params = {}, config = {}) {
        const { data } = await api.get("/invoices", { ...config, params });
        return data;
    },

    async show(id, config = {}) {
        const { data } = await api.get(`/invoices/${id}`, config);
        return data.data;
    },

    async options(config = {}) {
        const { data } = await api.get("/invoices/options", config);
        return data.data;
    },

    async prefill(params) {
        const { data } = await api.get("/invoices/prefill", { params });
        return data.data;
    },

    async create(payload) {
        const hasFiles = Array.isArray(payload.attachments) && payload.attachments.length > 0;
        const body = hasFiles ? toFormData(payload) : payload;
        const { data } = await api.post(
            "/invoices",
            body,
            hasFiles ? { headers: { "Content-Type": "multipart/form-data" } } : undefined
        );
        return data.data;
    },

    async update(id, payload) {
        const hasFiles = Array.isArray(payload.attachments) && payload.attachments.length > 0;
        const body = hasFiles ? toFormData({ ...payload, _method: "PUT" }) : payload;
        const { data } = hasFiles
            ? await api.post(`/invoices/${id}`, body, {
                  headers: { "Content-Type": "multipart/form-data" },
              })
            : await api.put(`/invoices/${id}`, body);
        return data.data;
    },

    async remove(id) {
        const { data } = await api.delete(`/invoices/${id}`);
        return data;
    },

    async cancel(id) {
        const { data } = await api.post(`/invoices/${id}/cancel`);
        return data.data;
    },

    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post("/invoices/bulk-actions", {
            action,
            selection: { mode: "ids", ids: selectedIds },
            values,
        });
        return data;
    },

    async downloadPdf(id, invoiceNo) {
        const { data } = await api.get(`/invoices/${id}/pdf/download`, { responseType: "blob" });
        downloadBlob(data, `${invoiceNo || "invoice"}.pdf`);
    },
};
