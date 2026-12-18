import api from "@backend/api/axios";

export function communicationProviderTemplateItems(response) {
    const payload = response.data?.data;

    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;

    return [];
}

export const communicationProviderTemplateService = {
    list: (params = {}) => api.get("/settings/communication-provider-templates", { params }),
    create: (payload) => api.post("/settings/communication-provider-templates", payload),
    sync: (accountId) =>
        api.post("/settings/communication-provider-templates/sync", {
            account_id: Number(accountId),
        }),
    makeDefault: (templateId) =>
        api.post("/settings/communication-provider-templates/" + templateId + "/default"),
};
