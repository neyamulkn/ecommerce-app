import api from "@backend/api/axios";

export const supportTicketService = {
    /* â”€â”€ Dashboard â”€â”€ */
    dashboard:      ()              => api.get("/support-tickets/dashboard"),
    reports:        (params = {})   => api.get("/support-tickets/reports", { params }),

    /* â”€â”€ Tickets â”€â”€ */
    list:           (params = {})  => api.get("/support-tickets",               { params }),
    formOptions:    ()             => api.get("/support-tickets/form-options"),
    show:           (id)           => api.get(`/support-tickets/${id}`),
    create:         (payload)      => api.post("/support-tickets",              payload),
    update:         (id, payload)  => api.put(`/support-tickets/${id}`,         payload),
    destroy:        (id)           => api.delete(`/support-tickets/${id}`),
    updateStatus:   (id, status)   => api.post(`/support-tickets/${id}/status`, { status }),
    assign:         (id, assigneeIds) => api.post(`/support-tickets/${id}/assign`, { assignee_ids: assigneeIds }),
    attachMedia:    (id, mediaIds) => api.post(`/support-tickets/${id}/attachments`, { media_ids: mediaIds }),
    removeAttachment: (id, attachmentId) => api.delete(`/support-tickets/${id}/attachments/${attachmentId}`),
    downloadAttachment: (id, attachmentId) => api.get(`/support-tickets/${id}/attachments/${attachmentId}/download`, { responseType: "blob" }),
    bulkAction:     (action, ids, values = {}) => api.post('/support-tickets/bulk-actions', {
        action,
        selection: { mode: 'ids', ids },
        values,
    }),

    /* â”€â”€ Replies â”€â”€ */
    replies:        (id, params = {}) => api.get(`/support-tickets/${id}/replies`, { params }),
    addReply:       (id, payload, attachments = []) => {
        if (!attachments.length) return api.post(`/support-tickets/${id}/replies`, payload);

        const formData = new FormData();
        formData.append("message", payload.message);
        formData.append("is_internal", payload.is_internal ? "1" : "0");
        attachments.forEach((file) => formData.append("attachments[]", file));

        return api.post(`/support-tickets/${id}/replies`, formData);
    },
    updateReply:    (id, rId, payload, attachments = [], removeAttachmentIds = []) => {
        if (!attachments.length && !removeAttachmentIds.length) {
            return api.put(`/support-tickets/${id}/replies/${rId}`, payload);
        }

        const formData = new FormData();
        formData.append("message", payload.message || "");
        formData.append("is_internal", payload.is_internal ? "1" : "0");
        attachments.forEach((file) => formData.append("attachments[]", file));
        removeAttachmentIds.forEach((attachmentId) => formData.append("remove_attachment_ids[]", attachmentId));

        return api.post(`/support-tickets/${id}/replies/${rId}`, formData);
    },
    deleteReply:    (id, rId)      => api.delete(`/support-tickets/${id}/replies/${rId}`),
    activity:       (id, params = {}) => api.get(`/support-tickets/${id}/activity`, { params }),

    /* â”€â”€ Categories â”€â”€ */
    categories:     (params = {})  => api.get("/support-ticket-categories",               { params }),
    createCategory: (payload)      => api.post("/support-ticket-categories",              payload),
    updateCategory: (id, payload)  => api.put(`/support-ticket-categories/${id}`,        payload),
    updateCategoryStatus: (id, status) => api.post(`/support-ticket-categories/${id}/status/${status}`),
    deleteCategory: (id)           => api.delete(`/support-ticket-categories/${id}`),

    /* â”€â”€ Settings â”€â”€ */
    settings:       ()             => api.get("/support-tickets/settings"),
    saveSettings:   ({ settings, supportAvatar = null, removeSupportAvatar = false }) => {
        const payload = new FormData();
        payload.append("settings", JSON.stringify(settings));
        payload.append("remove_support_avatar", removeSupportAvatar ? "1" : "0");
        if (supportAvatar) payload.append("support_avatar", supportAvatar);

        return api.post("/support-tickets/settings", payload);
    },
};

/* â”€â”€ shared constants â”€â”€ */
export const PRIORITIES = [
    { value: "low",    label: "Low",    color: "bg-slate-100 text-slate-600" },
    { value: "medium", label: "Medium", color: "bg-blue-50 text-blue-700"   },
    { value: "high",   label: "High",   color: "bg-amber-50 text-amber-700" },
    { value: "urgent", label: "Urgent", color: "bg-red-50 text-red-700"     },
];

export const STATUSES = [
    { value: "open",        label: "Open",        color: "bg-blue-50 text-blue-700"     },
    { value: "in_progress", label: "In Progress", color: "bg-violet-50 text-violet-700" },
    { value: "pending",     label: "Pending",     color: "bg-amber-50 text-amber-700"   },
    { value: "awaiting_response", label: "Awaiting Response", color: "bg-orange-50 text-orange-700" },
    { value: "resolved",    label: "Resolved",    color: "bg-emerald-50 text-emerald-700"},
    { value: "closed",      label: "Closed",      color: "bg-slate-100 text-slate-600"  },
];

export const MODULES = [
    { value: "general",  label: "General"  },
    { value: "order",    label: "Order"    },
    { value: "product",  label: "Product"  },
    { value: "payment",  label: "Payment"  },
    { value: "shipping", label: "Shipping" },
    { value: "return",   label: "Return"   },
];

export function labelize(value) {
    return String(value || "").replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase());
}
