import axios from "axios";

import { apiUrl } from "@/shared/utils/apiUrl";

import { clearUserSessionCache, getUserToken, hasUserSession } from "@frontend/lib/userSession";

const VITE_API_VERSION = import.meta.env.VITE_API_VERSION || "v1"; // default to v1 if not set
const API_PATH = `/api/${VITE_API_VERSION}`.replace(/\/+$/, "");

const api = axios.create({
    baseURL: apiUrl(API_PATH),
    withCredentials: true, // required for Sanctum cookies
    headers: {
        Accept: "application/json",
    },
});

// Fetch CSRF cookie before login/register requests (Laravel Sanctum)
export const getCsrfToken = async () => {
    try {
        await axios.get(apiUrl("/sanctum/csrf-cookie"), {
            withCredentials: true,
            headers: {
                Accept: "application/json",
            },
        });
    } catch (error) {
        console.error("CSRF token fetch failed:", error);
    }
};

// Request Interceptor (attach token if exists)
api.interceptors.request.use(
    (config) => {
        const token = getUserToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        // An admin previewing a theme gets that theme's data (pages, templates); see ThemePreview.
        if (window.__THEME_PREVIEW__) {
            config.headers["X-Theme-Preview"] = "1";
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response Interceptor (handle unauthorized globally)
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            if (hasUserSession()) {
                console.warn("Unauthorized: redirecting to login...");
                clearUserSessionCache();

                if (window.location.pathname !== "/login") {
                    const from = `${window.location.pathname}${window.location.search}`;
                    window.location.replace(`/login?from=${encodeURIComponent(from)}`);
                }
            }
        }
        return Promise.reject(error);
    }
);

export default api;
