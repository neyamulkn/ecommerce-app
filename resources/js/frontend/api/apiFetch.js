import { apiUrl } from "@/shared/utils/apiUrl";

import { clearUserSessionCache, getUserToken, hasUserSession } from "@frontend/lib/userSession";

// API helper for backend admin with auth (like axios.js)
const VITE_API_VERSION = import.meta.env.VITE_API_VERSION || "v1"; // default to v1 if not set
const API_PATH = `/api/${VITE_API_VERSION}`.replace(/\/+$/, "");
async function apiConfig(endpoint, options = {}) {
    const token = getUserToken();
    const headers = {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(options.headers || {}),
    };
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    let url = endpoint.startsWith("http")
        ? endpoint
        : apiUrl(API_PATH + (endpoint.startsWith("/") ? endpoint : "/" + endpoint));
    const res = await fetch(url, {
        credentials: "include",
        headers,
        ...options,
    });
    if (res.status === 401) {
        if (hasUserSession()) {
            clearUserSessionCache();

            if (window.location.pathname !== "/login") {
                const from = `${window.location.pathname}${window.location.search}`;
                window.location.replace(`/login?from=${encodeURIComponent(from)}`);
            }
        }
        throw new Error("Unauthorized");
    }
    if (!res.ok) throw new Error(await res.text());
    return await res.json();
}

const apiFetch = {
    get: (endpoint, options = {}) => apiConfig(endpoint, { ...options, method: "GET" }),
    post: (endpoint, data = {}, options = {}) =>
        apiConfig(endpoint, {
            ...options,
            method: "POST",
            body: JSON.stringify(data),
        }),
    put: (endpoint, data = {}, options = {}) =>
        apiConfig(endpoint, {
            ...options,
            method: "PUT",
            body: JSON.stringify(data),
        }),
    delete: (endpoint, options = {}) => apiConfig(endpoint, { ...options, method: "DELETE" }),
};

export default apiFetch;
