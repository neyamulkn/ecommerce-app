import api from "@backend/api/axios";

export function communicationAccountItems(response) {
    const payload = response.data?.data;
    if (Array.isArray(payload)) return payload;
    return Array.isArray(payload?.data) ? payload.data : [];
}

export const communicationAccountService = {
    list: (channel) =>
        api.get("/settings/communication-accounts", {
            params: channel ? { channel } : {},
        }),
    create: (payload) => api.post("/settings/communication-accounts", payload),
    update: (id, payload) => api.put(`/settings/communication-accounts/${id}`, payload),
    destroy: (id) => api.delete(`/settings/communication-accounts/${id}`),
    test: (id) => api.post(`/settings/communication-accounts/${id}/test`),
    providers: () => api.get("/settings/communication-accounts/providers"),
    sendTestEmail: (id, email) =>
        api.post(`/settings/communication-accounts/${id}/test-email`, { email }),
    sendTestSms: (id, phone) =>
        api.post(`/settings/communication-accounts/${id}/test-sms`, { phone }),
    sendFallbackTestEmail: (email) =>
        api.post("/settings/communication-accounts/fallback/test-email", { email }),
    makeDefault: (id, usage) =>
        api.post(`/settings/communication-accounts/${id}/default`, { usage }),
};
