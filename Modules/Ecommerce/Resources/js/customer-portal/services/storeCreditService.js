import api from "@customerPortal/api/axios";

export const storeCreditService = {
    async show(params = {}) {
        const { data } = await api.get("/store-credit", { params });
        return data.data;
    },
};
