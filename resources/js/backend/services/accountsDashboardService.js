import api from "@backend/api/axios";

export const accountsDashboardService = {
    async show(params = {}) {
        const { data } = await api.get("/accounts-dashboard", { params });
        return data.data;
    },
};
