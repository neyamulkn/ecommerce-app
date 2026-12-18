import axios from "axios";

import { apiUrl } from "@/shared/utils/apiUrl";

export const sellerCampaignHttp = axios.create({
    baseURL: apiUrl("/api/v1/seller/offers-promotions"),
    withCredentials: true,
    withXSRFToken: true,
    headers: { Accept: "application/json" },
});

const prepareSession = () => axios.get(apiUrl("/sanctum/csrf-cookie"), { withCredentials: true });

export const sellerCampaignService = {
    overview: () => sellerCampaignHttp.get("/overview"),
    offerMetadata: () => sellerCampaignHttp.get("/offers/metadata"),
    offers: (params = {}) => sellerCampaignHttp.get("/offers", { params }),
    offer: (id) => sellerCampaignHttp.get(`/offers/${id}`),
    saveOffer: async (id, form) => {
        await prepareSession();
        return id
            ? sellerCampaignHttp.put(`/offers/${id}`, form)
            : sellerCampaignHttp.post("/offers", form);
    },
    updateOfferStatus: async (id, status) => {
        await prepareSession();
        return sellerCampaignHttp.patch(`/offers/${id}/status`, { status });
    },
    deleteOffer: async (id) => {
        await prepareSession();
        return sellerCampaignHttp.delete(`/offers/${id}`);
    },
    offerItems: (id, params = {}) => sellerCampaignHttp.get(`/offers/${id}/items`, { params }),
    saveOfferProduct: async (id, form) => {
        await prepareSession();
        return sellerCampaignHttp.post(`/offers/${id}/items`, form);
    },
    deleteOfferProduct: async (offerId, itemId) => {
        await prepareSession();
        return sellerCampaignHttp.delete(`/offers/${offerId}/items/${itemId}`);
    },
    coupons: (params = {}) => sellerCampaignHttp.get("/coupons", { params }),
    coupon: (id) => sellerCampaignHttp.get(`/coupons/${id}`),
    saveCoupon: async (id, form) => {
        await prepareSession();
        return id
            ? sellerCampaignHttp.put(`/coupons/${id}`, form)
            : sellerCampaignHttp.post("/coupons", form);
    },
    updateCouponStatus: async (id, isActive) => {
        await prepareSession();
        return sellerCampaignHttp.patch(`/coupons/${id}/status`, { is_active: isActive });
    },
    deleteCoupon: async (id) => {
        await prepareSession();
        return sellerCampaignHttp.delete(`/coupons/${id}`);
    },
    couponTargets: (form) => sellerCampaignHttp.post("/coupons/product-records", form),
    couponCategories: () => sellerCampaignHttp.get("/coupons/category-options"),
    marketplace: (params = {}) => sellerCampaignHttp.get("/marketplace", { params }),
    marketplaceItems: (offerId, params = {}) =>
        sellerCampaignHttp.get(`/marketplace/${offerId}/items`, { params }),
    submitProduct: async (offerId, form) => {
        await prepareSession();
        return sellerCampaignHttp.post(`/marketplace/${offerId}/items`, form);
    },
};

export const sellerCouponPickerService = {
    options: () => sellerCampaignService.couponCategories(),
    targets: (form) => sellerCampaignService.couponTargets(form),
};
