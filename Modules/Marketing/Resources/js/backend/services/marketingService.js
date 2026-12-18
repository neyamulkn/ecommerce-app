import api from "@backend/api/axios";

const base = "/marketing";

export const marketingService = {
    updateSubscriber: (id, payload) => api.put(base + '/subscribers/' + id, payload),
    deleteSubscriber: (id) => api.delete(base + '/subscribers/' + id),
    bulkSubscribers: (action, ids) => api.post(base + '/subscribers/bulk-' + action, { ids }),
    subscribers: (params = {}) => api.get(base + '/subscribers', { params }),
    importSubscribers: (payload) => api.post(base + '/subscribers', payload),
    unsubscribeSubscriber: (id) => api.post(base + '/subscribers/' + id + '/unsubscribe'),
    exportSubscribers: (params) => api.get(base + '/subscribers/export', { params, responseType: 'blob' }),
    campaigns: (params = {}) => api.get(`${base}/campaigns`, { params }),
    campaign: (id) => api.get(`${base}/campaigns/${id}`),
    campaignSummary: () => api.get(`${base}/campaigns-summary`),
    campaignMeta: () => api.get(`${base}/campaigns-meta`),
    createCampaign: (payload) => api.post(`${base}/campaigns`, payload),
    updateCampaign: (id, payload) => api.put(`${base}/campaigns/${id}`, payload),
    deleteCampaign: (id) => api.delete(`${base}/campaigns/${id}`),
    launchCampaign: (id) => api.post(`${base}/campaigns/${id}/launch`),
    pauseCampaign: (id) => api.post(`${base}/campaigns/${id}/pause`),
    duplicateCampaign: (id) => api.post(`${base}/campaigns/${id}/duplicate`),
    audiences: (params = {}) => api.get(`${base}/audiences`, { params }),
    audienceMeta: () => api.get(`${base}/audiences-meta`),
    previewAudience: (filters, params = {}) =>
        api.post(`${base}/audiences/preview`, { filters, ...params }),
    createAudience: (payload) => api.post(`${base}/audiences`, payload),
    updateAudience: (id, payload) => api.put(`${base}/audiences/${id}`, payload),
    deleteAudience: (id) => api.delete(`${base}/audiences/${id}`),
    reports: (params = {}) => api.get(`${base}/reports`, { params }),
};
