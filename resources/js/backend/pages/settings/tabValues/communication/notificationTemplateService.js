import api from "@backend/api/axios";

function payload(response) {
    return response.data?.data || {};
}

export const notificationTemplateService = {
    async list(params = {}) {
        return payload(await api.get("/settings/notification-templates", { params }));
    },

    async update(id, data) {
        return payload(await api.put(`/settings/notification-templates/${id}`, data));
    },

    async design() {
        return payload(await api.get("/settings/notification-templates/design"));
    },

    async updateDesign(data) {
        return payload(await api.put("/settings/notification-templates/design", data));
    },
};
