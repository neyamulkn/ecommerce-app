import api from "@backend/api/axios";

export const b2bWholesaleService = {
    availability: () => api.get("/ecommerce-b2b-wholesale/availability"),
    customers: (params = {}) => api.get("/ecommerce-b2b-wholesale/customers", { params }),
    customerOptions: () => api.get("/ecommerce-b2b-wholesale/customers/options"),
    createCustomer: (payload) => api.post("/ecommerce-b2b-wholesale/customers", payload),
    updateCustomer: (profileId, payload) =>
        api.put(`/ecommerce-b2b-wholesale/customers/${profileId}`, payload),
    deleteCustomer: (profileId) => api.delete(`/ecommerce-b2b-wholesale/customers/${profileId}`),
    groups: (params = {}) => api.get("/ecommerce-b2b-wholesale/groups", { params }),
    group: (groupId) => api.get(`/ecommerce-b2b-wholesale/groups/${groupId}`),
    groupCustomerOptions: (params = {}) =>
        api.get("/ecommerce-b2b-wholesale/groups/customer-options", { params }),
    groupMeta: () => api.get("/ecommerce-b2b-wholesale/groups/meta"),
    previewGroup: (filters, params = {}) =>
        api.post("/ecommerce-b2b-wholesale/groups/preview", { filters, ...params }),
    createGroup: (payload) => api.post("/ecommerce-b2b-wholesale/groups", payload),
    updateGroup: (groupId, payload) =>
        api.put(`/ecommerce-b2b-wholesale/groups/${groupId}`, payload),
    deleteGroup: (groupId) => api.delete(`/ecommerce-b2b-wholesale/groups/${groupId}`),
    pricingRules: (params = {}) => api.get("/ecommerce-b2b-wholesale/pricing-rules", { params }),
    pricingRuleOptions: () => api.get("/ecommerce-b2b-wholesale/pricing-rules/options"),
    applicablePricingRule: (categoryId) =>
        api.get("/ecommerce-b2b-wholesale/pricing-rules/applicable", {
            params: categoryId ? { category_id: categoryId } : {},
        }),
    createPricingRule: (payload) => api.post("/ecommerce-b2b-wholesale/pricing-rules", payload),
    updatePricingRule: (ruleId, payload) =>
        api.put(`/ecommerce-b2b-wholesale/pricing-rules/${ruleId}`, payload),
    deletePricingRule: (ruleId) => api.delete(`/ecommerce-b2b-wholesale/pricing-rules/${ruleId}`),
    applications: (params = {}) => api.get("/ecommerce-b2b-wholesale/applications", { params }),
    applicationOptions: () => api.get("/ecommerce-b2b-wholesale/applications/options"),
    application: (applicationId) =>
        api.get(`/ecommerce-b2b-wholesale/applications/${applicationId}`),
    reviewApplication: (applicationId, payload) =>
        api.put(`/ecommerce-b2b-wholesale/applications/${applicationId}/review`, payload),
    applicationDocument: (applicationId, documentId) =>
        api.get(`/ecommerce-b2b-wholesale/applications/${applicationId}/documents/${documentId}`, {
            responseType: "blob",
        }),
    settings: () => api.get("/ecommerce-b2b-wholesale/settings"),
    updateSettings: (settings) => api.put("/ecommerce-b2b-wholesale/settings", { settings }),
};
