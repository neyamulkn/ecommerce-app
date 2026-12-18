import api from "@backend/api/axios";

export const profitLossReportService = {
    async show(params = {}) {
        const { data } = await api.get("/profit-loss-report", { params });
        return data.data;
    },
    async exportFile(payload) {
        return api.post("/profit-loss-report/export", payload, { responseType: "blob" });
    },
};
