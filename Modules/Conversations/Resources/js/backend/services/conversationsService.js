import api from "@backend/api/axios";

export const conversationsService = {
    meta: () => api.get("/conversations/meta"),
    dashboard: () => api.get("/conversations/overview"),
    settings: {
        show: () => api.get("/conversations/settings"),
        update: (settings) => api.put("/conversations/settings", { settings }),
        sampleSummary: () => api.get("/conversations/settings/sample-conversations"),
        importSamples: () => api.post("/conversations/settings/sample-conversations"),
        clearSamples: () => api.delete("/conversations/settings/sample-conversations"),
    },

    accounts: {
        list: (params = {}) => api.get("/conversations/accounts", { params }),
        create: (payload) => api.post("/conversations/accounts", payload),
        update: (id, payload) => api.put(`/conversations/accounts/${id}`, payload),
        destroy: (id) => api.delete(`/conversations/accounts/${id}`),
        testConnection: (id) => api.post(`/conversations/accounts/${id}/test-connection`),
        verifyWebhook: (id) => api.post(`/conversations/accounts/${id}/verify-webhook`),
        accessToken: (id) => api.get(`/conversations/accounts/${id}/access-token`),
        syncTemplates: (id) => api.post(`/conversations/accounts/${id}/sync-templates`),
        profile: (id) => api.get(`/conversations/accounts/${id}/profile`),
        updateProfile: (id, profile) => api.put(`/conversations/accounts/${id}/profile`, { profile }),
    },

    metaConnect: {
        config: () => api.get("/conversations/accounts/meta-connect/config"),
        discover: (code, wabaIds = []) =>
            api.post("/conversations/accounts/meta-connect/discover", { code, waba_ids: wabaIds }),
        connect: (payload) => api.post("/conversations/accounts/meta-connect", payload),
    },

    teams: {
        list: () => api.get("/conversations/teams"),
        create: (payload) => api.post("/conversations/teams", payload),
        update: (id, payload) => api.put(`/conversations/teams/${id}`, payload),
        destroy: (id) => api.delete(`/conversations/teams/${id}`),
    },

    labels: {
        list: () => api.get("/conversations/labels"),
        create: (payload) => api.post("/conversations/labels", payload),
        update: (id, payload) => api.put(`/conversations/labels/${id}`, payload),
        destroy: (id) => api.delete(`/conversations/labels/${id}`),
    },

    templates: {
        list: (params = {}) => api.get("/conversations/templates", { params }),
        create: (payload) => api.post("/conversations/templates", payload),
        createMeta: (payload) => api.post("/conversations/templates/meta", payload),
        update: (id, payload) => api.put(`/conversations/templates/${id}`, payload),
        destroy: (id) => api.delete(`/conversations/templates/${id}`),
    },

    automations: {
        list: (params = {}) => api.get("/conversations/automations", { params }),
        create: (payload) => api.post("/conversations/automations", payload),
        update: (id, payload) => api.put(`/conversations/automations/${id}`, payload),
        toggle: (id) => api.post(`/conversations/automations/${id}/toggle`),
        destroy: (id) => api.delete(`/conversations/automations/${id}`),
    },

    reports: {
        show: (params = {}) => api.get("/conversations/reports", { params }),
        exportUrl: (params = {}) => `/api/v1/admin/conversations/reports/export?${new URLSearchParams(params).toString()}`,
    },

    readiness: () => api.get("/conversations/readiness"),

    contacts: {
        list: (params = {}) => api.get("/conversations/contacts", { params }),
        show: (id) => api.get(`/conversations/contacts/${id}`),
        update: (id, payload) => api.put(`/conversations/contacts/${id}`, payload),
        block: (id) => api.post(`/conversations/contacts/${id}/block`),
        unblock: (id) => api.post(`/conversations/contacts/${id}/unblock`),
        convertToLead: (id) => api.post(`/conversations/contacts/${id}/convert-to-lead`),
        linkLead: (id, leadId) => api.post(`/conversations/contacts/${id}/link-lead`, { lead_id: leadId }),
        unlinkLead: (id) => api.post(`/conversations/contacts/${id}/unlink-lead`),
        searchLeads: (search) => api.get("/conversations/crm/leads", { params: { search } }),
        history: (id, params = {}) => api.get(`/conversations/contacts/${id}/history`, { params }),
        searchCustomers: (search) => api.get("/conversations/customers/search", { params: { search } }),
        linkCustomer: (id, userId) => api.put(`/conversations/contacts/${id}/customer`, { user_id: userId }),
        exportUrl: (params = {}) => `/api/v1/admin/conversations/contacts-export?${new URLSearchParams(params).toString()}`,
    },

    conversations: {
        list: (params = {}) => api.get("/conversations/conversations", { params }),
        bulkAction: (payload) => api.post("/conversations/conversations/bulk-action", payload),
        show: (id, params = {}) => api.get(`/conversations/conversations/${id}`, { params }),
        assign: (id, payload) => api.post(`/conversations/conversations/${id}/assign`, payload),
        claim: (id) => api.post(`/conversations/conversations/${id}/claim`),
        updateStatus: (id, status) => api.post(`/conversations/conversations/${id}/status`, { status }),
        markRead: (id) => api.post(`/conversations/conversations/${id}/read`),
        updateLabels: (id, labels) => api.put(`/conversations/conversations/${id}/labels`, { labels }),
        updatePriority: (id, priority) => api.put(`/conversations/conversations/${id}/priority`, { priority }),
        addNote: (id, body) => api.post(`/conversations/conversations/${id}/notes`, { body }),
        retryMessage: (id) => api.post(`/conversations/messages/${id}/retry`),
        sendMessage: (id, payload) =>
            api.post(`/conversations/conversations/${id}/messages`, payload, payload instanceof FormData
                ? { headers: { "Content-Type": "multipart/form-data" } }
                : undefined),
        sendTemplate: (id, templateId, parameters = []) => api.post(`/conversations/conversations/${id}/template-messages`, { template_id: templateId, parameters }),
    },
};

export const CHANNELS = [
    { value: "whatsapp", label: "WhatsApp", short: "WA", color: "bg-emerald-50 text-emerald-700", externalIdLabel: "Phone Number ID", supportsTemplates: true, supportsEntryPoints: false },
    { value: "messenger", label: "Facebook Messenger", short: "MSG", color: "bg-blue-50 text-blue-700", externalIdLabel: "Facebook Page ID", supportsTemplates: false, supportsEntryPoints: true },
    { value: "instagram", label: "Instagram", short: "IG", color: "bg-pink-50 text-pink-700", externalIdLabel: "Instagram Professional Account ID", supportsTemplates: false, supportsEntryPoints: true },
];

export function channelMeta(value) {
    return CHANNELS.find((channel) => channel.value === value) || CHANNELS[0];
}

export const CONVERSATION_STATUSES = [
    { value: "open", label: "Open", color: "bg-blue-50 text-blue-700" },
    { value: "pending", label: "Pending", color: "bg-amber-50 text-amber-700" },
    { value: "resolved", label: "Resolved", color: "bg-emerald-50 text-emerald-700" },
    { value: "closed", label: "Closed", color: "bg-slate-100 text-slate-500" },
];

export function labelize(value) {
    if (!value) return "—";
    return String(value).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function statusStyle(status) {
    return CONVERSATION_STATUSES.find((s) => s.value === status)?.color || "bg-slate-100 text-slate-500";
}
