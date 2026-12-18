import api from "@backend/api/axios";

export const documentIntelligenceService = {
    dashboard: () => api.get("/document-intelligence/dashboard"),
    documentTypes: () => api.get("/document-intelligence/document-types"),
    scan: (payload, config = {}) => api.post("/document-intelligence/scan", payload, config),
    scans: (params = {}) => api.get("/document-intelligence/scans", { params }),
    show: (scanId) => api.get(`/document-intelligence/scans/${scanId}`),
    review: (scanId, reviewedData) => api.post(`/document-intelligence/scans/${scanId}/review`, { reviewed_data: reviewedData }),
    settings: () => api.get("/document-intelligence/settings"),
    updateSettings: (payload) => api.put("/document-intelligence/settings", payload),
    providers: () => api.get("/document-intelligence/providers"),
    testProvider: () => api.post("/document-intelligence/providers/test"),
};
