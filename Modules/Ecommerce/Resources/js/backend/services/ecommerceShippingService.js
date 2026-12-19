import api from "@/backend/api/axios";

const baseUrl = "/ecommerce/shipping";

export const ecommerceShippingService = {
    show: () => api.get(baseUrl),
    createZone: (zone) => api.post(`${baseUrl}/zones`, zone),
    updateZone: (id, zone) => api.put(`${baseUrl}/zones/${id}`, zone),
    deleteZone: (id) => api.delete(`${baseUrl}/zones/${id}`),
    updateOptions: (options) => api.put(`${baseUrl}/options`, options),
    useZonesForProducts: () => api.post(`${baseUrl}/products/use-zones`),
};
