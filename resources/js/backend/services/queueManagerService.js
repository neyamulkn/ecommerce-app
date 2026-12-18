import api from "@backend/api/axios";

const queueManagerService = {
    dashboard: () => api.get("/queue/dashboard"),
    globalSettings: () => api.get("/queue/global-settings"),
    updateGlobalSettings: (payload) => api.put("/queue/global-settings", payload),
    clearCache: () => api.post("/queue/clear-cache"),
    failedJobs: (params = {}) => api.get("/queue/failed-jobs", { params }),
    retryFailedJob: (id, payload = {}) => api.post(`/queue/failed-jobs/${id}/retry`, payload),
    retryAllFailedJobs: () => api.post("/queue/failed-jobs/retry-all"),
    deleteFailedJob: (id) => api.delete(`/queue/failed-jobs/${id}`),
    flushFailedJobs: () => api.delete("/queue/failed-jobs"),
    jobLogs: (params = {}) => api.get("/queue/job-logs", { params }),
    workers: (params = {}) => api.get("/queue/workers", { params }),
    serverGuide: (params = {}) => api.get("/queue/server-guide", { params }),
    runServerAction: (payload) => api.post("/queue/server/run-action", payload),
    credentials: () => api.get("/queue/credentials"),
    updateCredentials: (payload) => api.put("/queue/credentials", payload),
    testCredentials: (provider) => api.post("/queue/credentials/test", { provider }),
    batches: () => api.get("/queue/batches"),
    cancelBatch: (id) => api.post(`/queue/batches/${id}/cancel`),
    schedules: () => api.get("/queue/schedules"),
    updateSchedule: (id, payload) => api.put(`/queue/schedules/${id}`, payload),
    testJob: () => api.post("/queue/test-job"),
    testJobStatus: (testRunId) => api.get(`/queue/test-job/${testRunId}`),
};

export default queueManagerService;
