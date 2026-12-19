import api from "@backend/api/axios";

const baseUrl = "/ecommerce/orders";

export const ecommerceOrderService = {
    list: (params = {}) => api.get(baseUrl, { params }),
    createOptions: () => api.get(baseUrl + '/create-options'),
    customerOptions: (params = {}) => api.get(baseUrl + '/customer-options', { params }),
    productOptions: (params = {}) => api.get(baseUrl + '/product-options', { params }),
    quote: (payload) => api.post(baseUrl + '/quote', payload),
    create: (payload) => api.post(baseUrl, payload),
    show: (id) => api.get(`${baseUrl}/${id}`),
    workspace: (id) => api.get(`${baseUrl}/${id}/workspace`),
    fulfillment: (id) => api.get(`${baseUrl}/${id}/fulfillment`),
    payments: (id) => api.get(`${baseUrl}/${id}/payments`),
    returns: (id) => api.get(`${baseUrl}/${id}/returns`),
    timeline: (id) => api.get(`${baseUrl}/${id}/timeline`),
    quickShow: (id) => api.get(`${baseUrl}/${id}/quick`),
    update: (id, payload) => api.put(`${baseUrl}/${id}`, payload),
    cancelItems: (id, payload) => api.post(`${baseUrl}/${id}/cancel-items`, payload),
    bulkStatus: (orderIds, orderStatus) =>
        api.post(`${baseUrl}/bulk-status`, { order_ids: orderIds, order_status: orderStatus }),
    assignStaff: (id, assignedTo) =>
        api.post(`${baseUrl}/${id}/assign-staff`, { assigned_to: assignedTo || null }),
    verifyPayment: (id) => api.post(`${baseUrl}/${id}/payment/verify`),
    rejectPayment: (id, reason = null) => api.post(`${baseUrl}/${id}/payment/reject`, { reason }),
    collectPayment: (id, payload) => api.post(`${baseUrl}/${id}/payments`, payload),
    voidPayment: (orderId, paymentId, reason) =>
        api.post(`${baseUrl}/${orderId}/payments/${paymentId}/void`, { reason }),
    refundPayment: (orderId, paymentId, payload) =>
        api.post(`${baseUrl}/${orderId}/payments/${paymentId}/refund`, payload),
    refundOnlinePayment: (orderId, paymentId, payload) =>
        api.post(`${baseUrl}/${orderId}/payments/${paymentId}/online-refund`, payload),
    refundOnlineReview: (orderId, id) => api.post(`${baseUrl}/${orderId}/online-payments/${id}/refund`),
    closeOnlineReview: (orderId, id) => api.post(`${baseUrl}/${orderId}/online-payments/${id}/close`),
    paymentReceipt: (orderId, paymentId) =>
        api.get(`${baseUrl}/${orderId}/payments/${paymentId}/receipt`, { responseType: "blob" }),
    downloadPaymentReceipt: (orderId, paymentId) =>
        api.get(`${baseUrl}/${orderId}/payments/${paymentId}/receipt/download`, { responseType: "blob" }),
    createShipment: (id, payload) => api.post(`${baseUrl}/${id}/shipments`, payload),
    updateShipment: (orderId, shipmentId, status) =>
        api.put(`${baseUrl}/${orderId}/shipments/${shipmentId}`, { status }),
    createReturn: (orderId, payload) =>
        api.post(`${baseUrl}/${orderId}/returns`, payload),
    updateReturn: (orderId, returnId, payload) =>
        api.put(`${baseUrl}/${orderId}/returns/${returnId}`, payload),
    completeReturn: (orderId, returnId, refund) =>
        api.post(`${baseUrl}/${orderId}/returns/${returnId}/complete`, { refund }),
    paymentProof: (id, attachmentId) =>
        api.get(`${baseUrl}/${id}/payment-proof/${attachmentId}`, { responseType: "blob" }),
};
