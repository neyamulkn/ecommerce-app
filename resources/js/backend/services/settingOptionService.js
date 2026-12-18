import api from "@backend/api/axios";

const baseUrl = "/settings/options";

export const settingOptionService = {
    list: ({ module, groups, activeOnly = false }) => api.get(baseUrl, {
        params: {
            module,
            groups: Array.isArray(groups) ? groups.join(",") : groups,
            active_only: activeOnly,
        },
    }),
    create: (payload) => api.post(baseUrl, payload),
    update: (id, payload) => api.put(`${baseUrl}/${id}`, payload),
    remove: (id) => api.delete(`${baseUrl}/${id}`),
};
