import api from "@backend/api/axios";

export const financeSettingsService = {
    async show(config = {}) {
        const { data } = await api.get("/finance-settings", config);
        return data.data;
    },

    async update(payload) {
        const { data } = await api.put("/finance-settings", payload);
        return data.data;
    },
};
