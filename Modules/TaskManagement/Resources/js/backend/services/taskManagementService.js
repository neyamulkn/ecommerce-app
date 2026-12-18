import api from "@backend/api/axios";

const baseUrl = "/task-management";

export const taskManagementMetaScopes = {
    tasks: {
        include_related_records: false,
        include_customer_profile: false,
        include_settings: false,
        include_pipeline_stages: false,
        static_groups: "task_statuses,follow_up_statuses,follow_up_types,document_types",
    },
};

export const taskManagementService = {
    reports: (params = {}) => api.get(`${baseUrl}/reports`, { params }),
    staffPerformanceOverview: (params = {}, config = {}) => api.get(`${baseUrl}/reports/staff-performance`, { ...config, params }),
    staffPerformance: (staffId, params = {}, config = {}) => api.get(`${baseUrl}/reports/staff-performance/${staffId}`, { ...config, params }),
    settings: () => api.get(`${baseUrl}/settings`),
    meta: (params = {}) => api.get(`${baseUrl}/meta`, { params }),
    list: (entity, params = {}) => api.get(`${baseUrl}/${entity}`, { params }),
    show: (entity, id) => api.get(`${baseUrl}/${entity}/${id}`),
    create: (entity, payload) => api.post(`${baseUrl}/${entity}`, payload, requestConfig(payload)),
    update: (entity, id, payload) => api.post(`${baseUrl}/${entity}/${id}`, withMethod(payload, "put"), requestConfig(payload)),
    remove: (entity, id) => api.delete(`${baseUrl}/${entity}/${id}`),
    bulkTaskAction: (action, ids, values = {}) => api.post(`${baseUrl}/tasks/bulk-actions`, {
        action,
        selection: { mode: "ids", ids },
        values,
    }),
    assignTask: (taskId, assigneeIds = []) => api.post(`${baseUrl}/tasks/${taskId}/assign`, { assignee_ids: assigneeIds }),
    syncTaskWatchers: (taskId, watchers = []) => api.post(`${baseUrl}/tasks/${taskId}/watchers`, { watchers }),
    watchTask: (taskId) => api.post(`${baseUrl}/tasks/${taskId}/watch`),
    unwatchTask: (taskId) => api.post(`${baseUrl}/tasks/${taskId}/unwatch`),
    completeTask: (taskId) => api.post(`${baseUrl}/tasks/${taskId}/complete`),
    reopenTask: (taskId) => api.post(`${baseUrl}/tasks/${taskId}/reopen`),
    archiveTask: (taskId) => api.post(`${baseUrl}/tasks/${taskId}/archive`),
    reorderTasks: (tasks = []) => api.post(`${baseUrl}/tasks/reorder`, { tasks }),
    createSubtask: (taskId, payload) => api.post(`${baseUrl}/tasks/${taskId}/subtasks`, payload),
    updateSubtask: (taskId, subtaskId, payload) => api.post(`${baseUrl}/tasks/${taskId}/subtasks/${subtaskId}`, withMethod(payload, "put")),
    removeSubtask: (taskId, subtaskId) => api.delete(`${baseUrl}/tasks/${taskId}/subtasks/${subtaskId}`),
    taskComments: (taskId) => api.get(`${baseUrl}/tasks/${taskId}/comments`),
    createTaskComment: (taskId, payload) => api.post(`${baseUrl}/tasks/${taskId}/comments`, payload),
    updateTaskComment: (taskId, commentId, payload) => api.post(`${baseUrl}/tasks/${taskId}/comments/${commentId}`, withMethod(payload, "put")),
    pinTaskComment: (taskId, commentId, isPinned) => api.post(`${baseUrl}/tasks/${taskId}/comments/${commentId}/pin`, { is_pinned: isPinned }),
    removeTaskComment: (taskId, commentId) => api.delete(`${baseUrl}/tasks/${taskId}/comments/${commentId}`),
    taskReminders: (taskId) => api.get(`${baseUrl}/tasks/${taskId}/reminders`),
    createTaskReminder: (taskId, payload) => api.post(`${baseUrl}/tasks/${taskId}/reminders`, payload),
    updateTaskReminder: (taskId, reminderId, payload) => api.post(`${baseUrl}/tasks/${taskId}/reminders/${reminderId}`, withMethod(payload, "put")),
    removeTaskReminder: (taskId, reminderId) => api.delete(`${baseUrl}/tasks/${taskId}/reminders/${reminderId}`),
};

function withMethod(payload, method) {
    if (payload instanceof FormData) {
        payload.append("_method", method);
        return payload;
    }

    return { ...payload, _method: method };
}

function requestConfig(payload) {
    if (payload instanceof FormData) {
        return { headers: { "Content-Type": "multipart/form-data" } };
    }

    return {};
}
