import api from '@backend/api/axios';

const contactSubmissionService = {
    list: (params = {}) => api.get('/contact-form/submissions', { params }),
    show: (id) => api.get(`/contact-form/submissions/${id}`),
    update: (id, payload) => api.put(`/contact-form/submissions/${id}`, payload),
    remove: (id) => api.delete(`/contact-form/submissions/${id}`),
    bulkAction: (action, ids) => api.post('/contact-form/submissions/bulk-actions', {
        action,
        selection: { mode: 'ids', ids },
        values: {},
    }),
    crmStatus: (id) => api.get(`/crm/contact-submissions/${id}/lead`),
    convertToLead: (id, payload = {}) => api.post(`/crm/contact-submissions/${id}/convert`, payload),
};

export default contactSubmissionService;
