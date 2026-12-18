import api from "../api/axios";

/** Fired after the server marked notifications read (e.g. opening a conversation), so the bell recounts. */
export const NOTIFICATIONS_CHANGED_EVENT = "customer-notifications:changed";
export const announceNotificationsChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));

export const customerNotificationService = {
    async list() {
        const { data } = await api.get("/notifications", { params: { panel: "customer" } });
        return data.data?.items || [];
    },
    async unreadCount() {
        const { data } = await api.get("/notifications/unread-count");
        return Number(data.data?.count || 0);
    },
    markRead(id) {
        return api.post(`/notifications/${id}/read`);
    },
    markAllRead() {
        return api.post("/notifications/mark-all-read");
    },
};
