import api from "@backend/api/axios";

export const customerService = {
    async profile(id, config = {}) {
        const { data } = await api.get(`/customers/${id}`, config);
        return data;
    },

    async payments(id, params = {}, config = {}) {
        const { data } = await api.get(`/customers/${id}/payments`, { ...config, params });
        return data;
    },

    async finance(id, params = {}, config = {}) {
        const { data } = await api.get(`/customers/${id}/finance`, { ...config, params });
        return data;
    },

    async list(params = {}, config = {}) {
        const { data } = await api.get("/customers", { ...config, params });
        return data;
    },

    async stats(config = {}) {
        const { data } = await api.get("/customers/stats", config);
        return data;
    },

    async countExportRecords(params = {}, config = {}) {
        const data = await this.list({ ...params, page: 1, per_page: 1 }, config);
        return Number(data?.total || 0);
    },

    async remove(id) {
        const { data } = await api.delete(`/customers/delete/${id}`);
        return data;
    },

    async bulkAction(action, selectedIds, values = {}) {
        const { data } = await api.post("/customers/bulk-actions", {
            action,
            selection: {
                mode: "ids",
                ids: selectedIds,
            },
            values,
        });

        return data;
    },

    async importExportMeta() {
        const { data } = await api.get("/customers/import-export/meta");
        return data.data;
    },

    async downloadImportTemplate(columns = []) {
        return api.get("/customers/import-template", {
            params: { columns },
            responseType: "blob",
        });
    },

    async previewImport(formData) {
        const { data } = await api.post("/customers/import/preview", formData);
        return data.data;
    },

    async importFile(formData) {
        const { data } = await api.post("/customers/import", formData);
        return data.data;
    },

    async confirmImport(id) {
        const { data } = await api.post(`/customers/import-export/operations/${id}/confirm`);
        return data.data;
    },

    async processImportBatch(id) {
        const { data } = await api.post(`/customers/import-export/operations/${id}/process`);
        return data.data;
    },

    async continueImportInBrowser(id) {
        const { data } = await api.post(`/customers/import-export/operations/${id}/continue-in-browser`);
        return data.data;
    },

    async continueExportSynchronously(id) {
        const { data } = await api.post(`/customers/import-export/operations/${id}/continue-export`);
        return data.data;
    },

    async exportFile(params) {
        const { data } = await api.post("/customers/export", params);
        return data.data;
    },

    async importExportOperation(id) {
        const { data } = await api.get(`/customers/import-export/operations/${id}`);
        return data.data;
    },

    async activeImportOperation() {
        const { data } = await api.get("/customers/import-export/operations/active-import");
        return data.data;
    },

    async downloadImportExportOperation(id) {
        return api.get(`/customers/import-export/operations/${id}/download`, { responseType: "blob" });
    },

    async downloadImportReport(id, report) {
        return api.get(`/customers/import-export/operations/${id}/reports/${report}`, { responseType: "blob" });
    },

    async storeCredit(id, params = {}) {
        const { data } = await api.get(`/customers/${id}/store-credit`, { params });
        return data.data;
    },

    async adjustStoreCredit(id, payload) {
        const { data } = await api.post(`/customers/${id}/store-credit/adjust`, payload);
        return data;
    },
};
