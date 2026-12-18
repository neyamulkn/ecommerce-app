import api from "@backend/api/axios";

function formData(payload) {
    const data = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
        if (value === undefined || value === null) return;
        if (key === "attachments") {
            value.forEach((file) => data.append("attachments[]", file));
        } else if (value instanceof File) {
            data.append(key, value);
        } else if (typeof value === "boolean") {
            data.append(key, value ? "1" : "0");
        } else if (Array.isArray(value) || typeof value === "object") {
            data.append(key, JSON.stringify(value));
        } else {
            data.append(key, value);
        }
    });
    return data;
}

export const expenseService = {
    async sourceContext(sourceType, sourceId, config = {}) { const { data } = await api.get('/expenses/source-context', { ...config, params: { source_type: sourceType, source_id: sourceId } }); return data.data; },
    async bill(id, invoiceId) { const { data } = await api.post(`/expenses/${id}/bill`, { invoice_id: invoiceId || null }); return data.data; },
    async list(params = {}, config = {}) { const { data } = await api.get("/expenses", { ...config, params }); return data; },
    async show(id, config = {}) { const { data } = await api.get(`/expenses/${id}`, config); return data.data; },
    async options(moduleKey = "", config = {}) { const { data } = await api.get("/expenses/options", { ...config, params: { ...config.params, module_key: moduleKey || undefined } }); return data.data; },
    async checkDuplicate(params) { const { data } = await api.get("/expenses/duplicate-check", { params }); return data.data; },
    async create(payload) { const { data } = await api.post("/expenses", formData(payload), { headers: { "Content-Type": "multipart/form-data" } }); return data.data; },
    async update(id, payload) { const { data } = await api.post(`/expenses/${id}`, formData({ ...payload, _method: "PUT" }), { headers: { "Content-Type": "multipart/form-data" } }); return data.data; },
    async remove(id) { const { data } = await api.delete(`/expenses/${id}`); return data; },
    async approve(id) { const { data } = await api.post(`/expenses/${id}/approve`); return data.data; },
    async cancel(id) { const { data } = await api.post(`/expenses/${id}/cancel`); return data.data; },
    async pay(id, payload) { const { data } = await api.post(`/expenses/${id}/payments`, formData(payload), { headers: { "Content-Type": "multipart/form-data" } }); return data.data; },
    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post("/expenses/bulk-actions", {
            action,
            selection: { mode: "ids", ids: selectedIds },
            values,
        });
        return data;
    },
};

export const expenseCategoryService = {
    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post('/expense-categories/bulk-actions', {
            action,
            selection: { mode: 'ids', ids: selectedIds },
            values,
        });
        return data;
    },
    async list(params = {}) { const { data } = await api.get("/expense-categories", { params }); return data; },
    async create(payload) { const { data } = await api.post("/expense-categories", payload); return data.data; },
    async update(id, payload) { const { data } = await api.put(`/expense-categories/${id}`, payload); return data.data; },
    async remove(id) { const { data } = await api.delete(`/expense-categories/${id}`); return data; },
};
