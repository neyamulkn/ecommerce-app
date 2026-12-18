// API helper for backend admin with auth (like axios.js)
import { apiUrl } from "@/shared/utils/apiUrl";

import { clearAdminSessionCache, getAdminToken, hasAdminSession } from "@backend/lib/adminSession";

const VITE_API_VERSION = import.meta.env.VITE_API_VERSION || "v1";
const ADMIN_PREFIX = import.meta.env.VITE_ADMIN_PREFIX || "";
const API_PATH = `/api/${VITE_API_VERSION}/${ADMIN_PREFIX}`.replace(/\/+$/, "");

async function apiConfig(endpoint, options = {}) {
  const token = getAdminToken();
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(options.headers || {})
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const xsrfCookie = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith('XSRF-TOKEN='));
  if (xsrfCookie) {
    headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrfCookie.slice('XSRF-TOKEN='.length));
  }
  let url = endpoint.startsWith("http") ? endpoint : apiUrl(API_PATH + (endpoint.startsWith("/") ? endpoint : "/" + endpoint));
  const res = await fetch(url, {
    credentials: 'include',
    headers,
    ...options,
  });
  if (res.status === 401) {
    if (hasAdminSession()) {
      clearAdminSessionCache();
    }

    if (window.location.pathname !== "/admin/login") {
      window.location.replace("/admin/login");
    }
    throw new Error("Unauthorized");
  }
  if (!res.ok) throw new Error(await res.text());
  return await res.json();
}

const apiFetch = {
  get: (endpoint, options = {}) => apiConfig(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, data = {}, options = {}) =>
    apiConfig(endpoint, {
      ...options,
      method: 'POST',
      body: JSON.stringify(data),
    }),
  put: (endpoint, data = {}, options = {}) =>
    apiConfig(endpoint, {
      ...options,
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  delete: (endpoint, options = {}) =>
    apiConfig(endpoint, { ...options, method: 'DELETE' }),
};

export default apiFetch;
