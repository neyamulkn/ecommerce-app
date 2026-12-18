import api from "@backend/api/axios";

export const staffPerformanceService = {
    report: (params = {}, config = {}) => api.get("/staff-performance", { ...config, params }),
};
