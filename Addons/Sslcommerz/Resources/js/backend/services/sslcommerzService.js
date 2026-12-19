import api from "@backend/api/axios";

const baseUrl = "/sslcommerz/settings";

export const sslcommerzService = {
    show: () => api.get(baseUrl),
    connect: (store) => api.put(baseUrl, store),
    disconnect: () => api.delete(baseUrl),
};
