import api from "@backend/api/axios";

export const inboxService = {
    sources(config = {}) {
        return api.get("/inbox/sources", config);
    },
    appearance(config = {}) {
        return api.get("/inbox/appearance", config);
    },
    updateAppearance(payload) {
        return api.put("/inbox/appearance", payload);
    },
    list(params = {}, config = {}) {
        return api.get("/inbox", { ...config, params });
    },
    show(id, config = {}) {
        return api.get(`/inbox/${id}`, config);
    },
    messages(id, params = {}, config = {}) {
        return api.get(`/inbox/${id}/messages`, { ...config, params });
    },
    attachment(url, config = {}) {
        return api.get(url, { ...config, responseType: "blob" });
    },
    reply(id, payload, files = []) {
        if (!files.length) return api.post(`/inbox/${id}/messages`, payload);
        const formData = new FormData();
        Object.entries(payload).forEach(([key, value]) => formData.append(key, value));
        files.forEach((file) => formData.append("attachments[]", file));
        return api.post(`/inbox/${id}/messages`, formData);
    },
    updateMessage(id, messageId, payload, files = [], removeAttachmentIds = []) {
        const url = "/inbox/" + id + "/messages/" + messageId;
        if (!files.length && !removeAttachmentIds.length) {
            return api.put(url, payload);
        }

        const formData = new FormData();
        formData.append("_method", "PUT");
        formData.append("body", payload.body || "");
        files.forEach((file) => formData.append("attachments[]", file));
        removeAttachmentIds.forEach((attachmentId) => formData.append("remove_attachment_ids[]", attachmentId));

        return api.post(url, formData);
    },
    deleteMessage(id, messageId) {
        return api.delete(`/inbox/${id}/messages/${messageId}`);
    },
    markRead(id) {
        return api.post(`/inbox/${id}/read`);
    },
    updateStatus(id, status) {
        return api.patch(`/inbox/${id}/status`, { status });
    },
    assign(id, payload) {
        return api.put(`/inbox/${id}/assignees`, payload);
    },
};
