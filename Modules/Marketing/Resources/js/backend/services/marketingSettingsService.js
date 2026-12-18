import api from "@backend/api/axios";

const baseUrl = "/marketing/settings";

export const marketingSettingsService = {
    show: () => api.get(baseUrl),
    update: (settings) => api.put(baseUrl, { settings }),
};