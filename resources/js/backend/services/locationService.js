import api from "@backend/api/axios";

export const locationService = {
    list: (params = {}) => api.get("/locations", { params }),
    options: (params = {}) => api.get("/locations/options", { params }),
    show: (id) => api.get(`/locations/${id}`),
    searchPlaces: (search, module = "") =>
        api.get("/locations/places", { params: { search, ...(module ? { module } : {}) } }),
    createFromPlace: (place, module = "") =>
        api.post("/locations/places", place, { params: module ? { module } : {} }),
    create: (payload, module = "") => api.post("/locations", payload, { params: module ? { module } : {} }),
    update: (id, payload, module = "") => api.put(`/locations/${id}`, payload, { params: module ? { module } : {} }),
    destroy: (id, module = "") => api.delete(`/locations/${id}`, { params: module ? { module } : {} }),
};
