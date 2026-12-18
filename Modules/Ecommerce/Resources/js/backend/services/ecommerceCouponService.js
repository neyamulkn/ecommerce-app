import api from "@backend/api/axios";

const base = "/ecommerce/coupons";
export const ecommerceCouponService = {
    options: (data) => api.post("/ecommerce/coupon-options/search", data),
    targets: (data) => api.post("/ecommerce/coupon-targets/search", data),
    usages: (id, params) => api.get(`${base}/${id}/usages`, { params }),
    list: (params) => api.get(base, { params }),
    show: (id) => api.get(`${base}/${id}`),
    save: (id, data) => (id ? api.put(`${base}/${id}`, data) : api.post(base, data)),
    updateStatus: (id, isActive) => api.patch(`${base}/${id}/status`, { is_active: isActive }),
    remove: (id) => api.delete(`${base}/${id}`),
};
