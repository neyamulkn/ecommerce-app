import api from "@backend/api/axios";

const baseUrl = "/settings/currencies";

export const currencyService = {
    rateApiSettings: () => api.get(`${baseUrl}/rate-api`),
    saveRateApiSettings: (payload) => api.put(`${baseUrl}/rate-api`, payload),
    syncRates: () => api.post(`${baseUrl}/sync-rates`),
    publicSettings: () => api.get("/currency-settings"),
    list: ({ search = "", status = "", page = 1, perPage = 15 } = {}) =>
        api.get(baseUrl, {
            params: {
                search,
                status,
                page,
                per_page: perPage,
            },
    }),
    options: () => api.get(`${baseUrl}/options`),
    create: (payload) => api.post(baseUrl, payload),
    update: (id, payload) => api.put(`${baseUrl}/${id}`, payload),
    remove: (id) => api.delete(`${baseUrl}/${id}`),
    setBase: (id) => api.post(`${baseUrl}/${id}/base`),
};
