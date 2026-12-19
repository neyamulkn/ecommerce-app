import api from "@backend/api/axios";

const baseUrl = "/ecommerce/couriers";
const shipmentUrl = (orderId, shipmentId) =>
    `/ecommerce/orders/${orderId}/shipments/${shipmentId}/courier`;

export const ecommerceCourierService = {
    parcels: (params = {}) => api.get(baseUrl, { params }),
    options: () => api.get(`${baseUrl}/options`),
    send: (orderId, shipmentId, payload) => api.post(shipmentUrl(orderId, shipmentId), payload),
    refresh: (orderId, shipmentId) => api.post(`${shipmentUrl(orderId, shipmentId)}/refresh`),
    sendOrders: (orderIds, courier) =>
        api.post(`${baseUrl}/send-orders`, { order_ids: orderIds, courier }),
    cashReceived: (payload) => api.post(`${baseUrl}/cash-received`, payload),
};
