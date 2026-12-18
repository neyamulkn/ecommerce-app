import api from "../api/axios";

export const customerAccountService = {
    async login(credentials) {
        const { data } = await api.post("/login", credentials);
        return data;
    },

    async requestLoginOtp(identifier, deliveryChannel = null) {
        const { data } = await api.post("/login/otp/request", {
            identifier,
            delivery_channel: deliveryChannel || undefined,
        });
        return data;
    },

    async verifyLoginOtp(payload) {
        const { data } = await api.post("/login/otp/verify", payload);
        return data;
    },

    async register(payload) {
        const { data } = await api.post("/register", payload);
        return data;
    },

    async exchangeSocialLogin(code) {
        const { data } = await api.post("/social/exchange", { code });
        return data;
    },

    async forgotPassword(email) {
        const { data } = await api.post("/forgot-password", { email });
        return data;
    },

    async resetPassword(payload) {
        const { data } = await api.post("/reset-password", payload);
        return data;
    },

    async getCurrent() {
        const { data } = await api.get("/me");
        return data.data;
    },

    async updateProfile(payload) {
        const { data } = await api.put("/profile", payload);
        return data;
    },

    async requestContactChange(payload) {
        const { data } = await api.post("/profile/contact-change/request", payload);
        return data;
    },

    async verifyContactChange(payload) {
        const { data } = await api.post("/profile/contact-change/verify", payload);
        return data;
    },

    async updatePassword(payload) {
        const { data } = await api.put("/password", payload);
        return data;
    },

    async logout() {
        await api.post("/logout");
    },

    async resendEmailVerification() {
        const { data } = await api.post("/email/verification-notification");
        return data;
    },

    async getSessions() {
        const { data } = await api.get("/sessions");
        return data.data;
    },

    async revokeSession(tokenId) {
        const { data } = await api.delete(`/sessions/${tokenId}`);
        return data;
    },

    async revokeOtherSessions() {
        const { data } = await api.delete("/sessions");
        return data;
    },

    async getSetupAccount(token) {
        const { data } = await api.get("/account/setup", { params: { token } });
        return data.data;
    },

    async setPassword(payload) {
        const { data } = await api.post("/account/setup", payload);
        return data;
    },
};
