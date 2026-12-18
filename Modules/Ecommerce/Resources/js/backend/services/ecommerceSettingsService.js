import api from "@/backend/api/axios";

const baseUrl = "/ecommerce/settings";

export const ecommerceSettingsService = {
    show: () => api.get(baseUrl),
    update: (settings) => api.put(baseUrl, { settings }),
};
