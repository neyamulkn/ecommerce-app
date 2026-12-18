import api from "@backend/api/axios";

export const supplierService = {
    async list(params = {}, config = {}) {
        const { data } = await api.get("/suppliers", { ...config, params });
        return data;
    },
    async options() {
        const { data } = await api.get("/suppliers/options");
        return data.data || [];
    },
    types(params = {}) {
        return api.get("/suppliers/types", {
            params: { active_only: params.activeOnly || false },
        });
    },
    createType(payload) {
        return api.post("/suppliers/types", payload);
    },
    updateType(id, payload) {
        return api.put(`/suppliers/types/${id}`, payload);
    },
    removeType(id) {
        return api.delete(`/suppliers/types/${id}`);
    },
    async create(payload) {
        const { data } = await api.post("/suppliers", payload);
        return data.data;
    },
    async update(id, payload) {
        const { data } = await api.put(`/suppliers/${id}`, payload);
        return data.data;
    },
    async remove(id) {
        const { data } = await api.delete(`/suppliers/${id}`);
        return data;
    },
    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post("/suppliers/bulk-actions", {
            action,
            selection: { mode: "ids", ids: selectedIds },
            values,
        });
        return data;
    },
    async payables(params = {}, config = {}) {
        const { data } = await api.get("/suppliers/payables", { ...config, params });
        return data;
    },
    async show(id, params = {}, config = {}) {
        const { data } = await api.get(`/suppliers/${id}`, { ...config, params });
        return data.data;
    },
};
