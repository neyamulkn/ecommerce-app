import api from "@customerPortal/api/axios";

const multipart = (payload, files = []) => {
    const data = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== "") data.append(key, value);
    });
    files.forEach((file) => data.append("attachments[]", file));
    return data;
};

export const supportTicketPortalService = {
    async list(params = {}) {
        const { data } = await api.get("/support-tickets", { params });
        return data.data;
    },

    async formOptions() {
        const { data } = await api.get("/support-tickets/form-options");
        return data.data;
    },

    async create(payload, files = []) {
        const { data } = await api.post("/support-tickets", multipart(payload, files));
        return data;
    },

    async get(ticketId) {
        const { data } = await api.get(`/support-tickets/${ticketId}`);
        return data.data;
    },

    async reply(ticketId, message, files = []) {
        const { data } = await api.post(
            `/support-tickets/${ticketId}/replies`,
            multipart({ message }, files)
        );
        return data;
    },

    async close(ticketId) {
        const { data } = await api.post(`/support-tickets/${ticketId}/close`);
        return data;
    },

    async downloadAttachment(ticketId, attachment) {
        const { data } = await api.get(
            `/support-tickets/${ticketId}/attachments/${attachment.id}/download`,
            { responseType: "blob" }
        );
        const objectUrl = URL.createObjectURL(data);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = attachment.file_name || "attachment";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(objectUrl);
    },
};

export function supportTicketError(error, fallback) {
    const errors = error.response?.data?.errors;
    const firstError = errors && Object.values(errors).flat()[0];
    return firstError || error.response?.data?.message || fallback;
}
