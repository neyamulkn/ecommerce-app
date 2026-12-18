import api from "@backend/api/axios";

export const notificationRuleService = {
    list: () => api.get("/settings/notification-rules"),
    toggle: (id, channel, enabled) =>
        api.patch(`/settings/notification-rules/${id}/channel`, { channel, enabled }),
    updateText: (id, payload) => api.put(`/settings/notification-rules/${id}/text`, payload),
};
