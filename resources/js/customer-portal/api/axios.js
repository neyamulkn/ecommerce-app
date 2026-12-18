import axios from "axios";

import { apiUrl } from "@/shared/utils/apiUrl";

import { clearCustomerSession, getCustomerToken } from "../lib/customerSession";

const api = axios.create({
    baseURL: apiUrl("/api/v1/customer"),
    withCredentials: true,
    headers: { Accept: "application/json" },
});

api.interceptors.request.use((config) => {
    const token = getCustomerToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    // The customer portal uses the storefront theme, so it follows a theme preview too (see ThemePreview).
    if (window.__THEME_PREVIEW__) config.headers["X-Theme-Preview"] = "1";

    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 && getCustomerToken()) {
            clearCustomerSession();
        }

        return Promise.reject(error);
    }
);

export default api;
