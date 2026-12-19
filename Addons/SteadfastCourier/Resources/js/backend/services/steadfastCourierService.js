import api from "@backend/api/axios";

const baseUrl = "/steadfast-courier/settings";

export const steadfastCourierService = {
    show: () => api.get(baseUrl),
    webhook: () => api.get(`${baseUrl}/webhook`),
    connect: (keys) => api.put(baseUrl, keys),
    disconnect: () => api.delete(baseUrl),
};
