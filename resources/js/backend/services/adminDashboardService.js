import api from "@backend/api/axios";

export const adminDashboardService = {
    async show(params = {}) {
        const { data } = await api.get("/admin-dashboard", { params });
        return data.data;
    },
};
