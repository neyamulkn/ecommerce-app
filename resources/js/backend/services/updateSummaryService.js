import api from "@backend/api/axios";

const CACHE_TTL = 24 * 60 * 60 * 1000;
const cache = new Map();
const requests = new Map();
export const UPDATE_SUMMARY_CHECK_EVENT = "backend:updates-check";

export function requestUpdateSummaryCheck({ force = false } = {}) {
    window.dispatchEvent(new CustomEvent(UPDATE_SUMMARY_CHECK_EVENT, { detail: { force } }));
}

export const updateSummaryService = {
    async get({ cacheKey, force = false } = {}) {
        const cached = cache.get(cacheKey);
        if (!force && cached?.expiresAt > Date.now()) return cached.summary;
        if (requests.has(cacheKey)) return requests.get(cacheKey);

        const request = api.get("/system-update/summary", { timeout: 30000 })
            .then((response) => {
                const summary = response.data.data;
                cache.set(cacheKey, { summary, expiresAt: Date.now() + CACHE_TTL });
                return summary;
            })
            .finally(() => requests.delete(cacheKey));

        requests.set(cacheKey, request);
        return request;
    },
};
