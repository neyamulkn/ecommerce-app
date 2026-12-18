import axios from "axios";

import { apiUrl } from "@/shared/utils/apiUrl";

import { clearAdminSessionCache, getAdminToken, hasAdminSession } from "@backend/lib/adminSession";

const VITE_API_VERSION = import.meta.env.VITE_API_VERSION || "v1";
const ADMIN_PREFIX = import.meta.env.VITE_ADMIN_PREFIX || "";
const API_PATH = `/api/${VITE_API_VERSION}/${ADMIN_PREFIX}`.replace(/\/+$/, "");

const api = axios.create({
    baseURL: apiUrl(API_PATH),
    withCredentials: true,
    withXSRFToken: true,
    headers: {
        Accept: "application/json",
    },
});

export const prepareAdminSession = () =>
    axios.get(apiUrl("/sanctum/csrf-cookie"), { withCredentials: true });

// Another app can host the admin forms (the partner portal): it sets { baseURL, loginPath } here so the forms' calls go
// to its own endpoints, with its own session instead of the admin token.
const hostApi = () => globalThis.__GOFLY_BACKEND_API__ || null;

// Request Interceptor (attach token if exists)
api.interceptors.request.use(
    (config) => {
        const host = hostApi();
        if (host?.baseURL) {
            config.baseURL = apiUrl(host.baseURL);
            return config;
        }

        const token = getAdminToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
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
            const host = hostApi();
            if (host?.loginPath) {
                if (window.location.pathname !== host.loginPath) window.location.replace(host.loginPath);
                return Promise.reject(error);
            }

            const currentPath = window.location.pathname;
            if (hasAdminSession()) {
                clearAdminSessionCache();
            }

            if (currentPath !== "/admin/login") {
                console.warn("Unauthorized: redirecting to login...");
                window.location.replace("/admin/login");
            }
        }
        return Promise.reject(error);
    }
);

export default api;
