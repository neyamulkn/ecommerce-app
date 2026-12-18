import api from "@backend/api/axios";

import { normalizeLeadListFilters } from "../utils/leadListFilters";

const baseUrl = "/crm";

export const crmMetaScopes = {
    customers: {
        include_related_records: false,
        include_customer_profile: false,
        include_settings: false,
        include_pipeline_stages: false,
        static_groups: "customer_statuses,customer_groups,priorities",
        setting_option_groups: "customer_statuses",
    },
    customerForm: {
        include_related_records: false,
        include_settings: false,
        include_pipeline_stages: false,
        static_groups:
            "customer_statuses,customer_groups,customer_sources,priorities,preferred_contact_channels,preferred_languages",
    },
    leads: {
        include_related_records: false,
        include_customer_profile: false,
        include_settings: true,
        include_setting_options: false,
        static_groups: "lead_sources,lead_statuses,priorities,tags,interested_services,follow_up_types",
    },
    leadDetails: {
        include_related_records: false,
        include_customer_profile: false,
        static_groups:
            "customer_statuses,customer_groups,customer_sources,lead_sources,lead_statuses,priorities,tags,interested_services,follow_up_statuses,follow_up_types,document_types",
    },
    pipeline: {
        include_related_records: false,
        include_customer_profile: false,
        include_settings: false,
        include_setting_options: false,
        static_groups: "lead_sources,lead_statuses,priorities,tags,interested_services",
        pipeline_entities: "lead",
    },
    crmActivity: {
        include_related_records: false,
        include_customer_profile: false,
        include_settings: false,
        include_pipeline_stages: false,
        static_groups: "follow_up_statuses,follow_up_types,document_types,priorities",
    },
    followUps: {
        include_related_records: false,
        include_customer_profile: false,
        include_pipeline_stages: false,
        static_groups: "follow_up_statuses,follow_up_types",
    },
};

export const crmService = {
    overview: () => api.get(`${baseUrl}/overview`),
    todayWork: () => api.get(`${baseUrl}/today-work`),
    calendar: (params = {}, config = {}) => api.get(`${baseUrl}/calendar`, { ...config, params }),
    completeCalendarEvent: ({ url, method = "post", payload = {} }) =>
        api.request({ url, method, data: payload }),
    reports: (params = {}) => api.get(`${baseUrl}/reports`, { params }),
    staffPerformance: (params = {}, config = {}) => api.get(`${baseUrl}/reports/staff-performance`, { ...config, params }),
    staffPerformanceDetails: (staffId, params = {}, config = {}) => api.get(`${baseUrl}/reports/staff-performance/${staffId}`, { ...config, params }),
    meta: (params = {}) => api.get(`${baseUrl}/meta`, { params }),
    list: (entity, params = {}, config = {}) => api.get(`${baseUrl}/${entity}`, { ...config, params }),
    show: (entity, id) => api.get(`${baseUrl}/${entity}/${id}`),
    create: (entity, payload) => api.post(`${baseUrl}/${entity}`, payload, requestConfig(payload)),
    update: (entity, id, payload) =>
        api.post(`${baseUrl}/${entity}/${id}`, withMethod(payload, "put"), requestConfig(payload)),
    remove: (entity, id) => api.delete(`${baseUrl}/${entity}/${id}`),
    reorderLeads: (leads = []) => api.post(`${baseUrl}/leads/reorder`, { leads }),
    reorderPipelineStages: (stageIds) => api.post(`${baseUrl}/pipeline-stages/reorder`, { stage_ids: stageIds }),
    bulkFollowUpAction: (action, ids, values = {}) => api.post(`${baseUrl}/follow-ups/bulk-actions`, {
        action,
        selection: { mode: "ids", ids },
        values,
    }),
    bulkLeadAction: (action, ids, values = {}) => api.post(`${baseUrl}/leads/bulk-actions`, {
        action,
        selection: { mode: "ids", ids },
        values,
    }),
    createTask: (payload) => api.post("/task-management/tasks", payload),
    updateTask: (id, payload) =>
        api.post(`/task-management/tasks/${id}`, withMethod(payload, "put")),
    removeTask: (id) => api.delete(`/task-management/tasks/${id}`),
    taskMeta: () =>
        api.get("/task-management/meta", { params: { include_related_records: false } }),
    leadDetails: (id) => api.get(`${baseUrl}/leads/${id}/profile`),
    downloadLeadDocuments: (id) =>
        api.get(`${baseUrl}/leads/${id}/documents/download`, { responseType: "blob" }),
    customerProfile: (id) => api.get(`${baseUrl}/customers/${id}/profile`),
    customerDuplicates: (id) => api.get(`${baseUrl}/customers/${id}/duplicates`),
    leadProfile: (id) => api.get(`${baseUrl}/leads/${id}/profile`),
    leadDuplicates: (id) => api.get(`${baseUrl}/leads/${id}/duplicates`),
    checkLeadDuplicates: (payload) => api.post(`${baseUrl}/leads/check-duplicates`, payload),
    countLeadExportRecords: async (params = {}, config = {}) => {
        const response = await api.get(`${baseUrl}/leads`, { ...config, params: { ...normalizeLeadListFilters(params), page: 1, per_page: 1 } });
        return Number(response.data?.data?.meta?.total || 0);
    },
    leadImportExportMeta: async () => (await api.get(`${baseUrl}/leads/import-export/meta`)).data.data,
    downloadLeadImportTemplate: (columns = []) => api.get(`${baseUrl}/leads/import-template`, { params: { columns }, responseType: "blob" }),
    importLeads: async (formData) => (await api.post(`${baseUrl}/leads/import`, formData)).data.data,
    confirmLeadImport: async (id) => (await api.post(`${baseUrl}/leads/import-export/operations/${id}/confirm`)).data.data,
    processLeadImportBatch: async (id) => (await api.post(`${baseUrl}/leads/import-export/operations/${id}/process`)).data.data,
    continueLeadImportInBrowser: async (id) => (await api.post(`${baseUrl}/leads/import-export/operations/${id}/continue-in-browser`)).data.data,
    continueLeadExportSynchronously: async (id) => (await api.post(`${baseUrl}/leads/import-export/operations/${id}/continue-export`)).data.data,
    exportLeads: async (payload) => (await api.post(`${baseUrl}/leads/export`, normalizeLeadListFilters(payload))).data.data,
    leadImportExportOperation: async (id) => (await api.get(`${baseUrl}/leads/import-export/operations/${id}`)).data.data,
    activeLeadImportOperation: async () => (await api.get(`${baseUrl}/leads/import-export/operations/active-import`)).data.data,
    downloadLeadImportExportOperation: (id) => api.get(`${baseUrl}/leads/import-export/operations/${id}/download`, { responseType: "blob" }),
    downloadLeadImportReport: (id, report) => api.get(`${baseUrl}/leads/import-export/operations/${id}/reports/${report}`, { responseType: "blob" }),
    convertLead: (id, payload = {}) => api.post(`${baseUrl}/leads/${id}/convert`, payload),
    settings: () => api.get(`${baseUrl}/settings`),
    updateSettings: (settings) => api.put(`${baseUrl}/settings`, { settings }),
};

function withMethod(payload, method) {
    if (payload instanceof globalThis.FormData) {
        payload.append("_method", method);
        return payload;
    }

    return { ...payload, _method: method };
}

function requestConfig(payload) {
    if (payload instanceof globalThis.FormData) {
        return { headers: { "Content-Type": "multipart/form-data" } };
    }

    return {};
}
