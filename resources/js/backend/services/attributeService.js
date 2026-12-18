import api from "@backend/api/axios";

export const attributeService = {
    list:          (moduleKey, params = {}) => api.get("/attributes", { params: { module_key: moduleKey, ...params } }),
    show:          (id) => api.get(`/attributes/${id}`),
    create:        (payload) => api.post("/attributes", payload),
    update:        (id, payload) => api.put(`/attributes/${id}`, payload),
    destroy:       (id) => api.delete(`/attributes/${id}`),

    createOption:  (attributeId, payload) => api.post(`/attributes/${attributeId}/options`, payload),
    updateOption:  (attributeId, optionId, payload) => api.put(`/attributes/${attributeId}/options/${optionId}`, payload),
    destroyOption: (attributeId, optionId) => api.delete(`/attributes/${attributeId}/options/${optionId}`),
};
