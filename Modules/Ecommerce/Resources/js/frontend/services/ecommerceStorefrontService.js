import api from "@frontend/api/axios";

const CART_TOKEN_KEY = "ecommerce_cart_token";
const CHECKOUT_TOKEN_KEY = "ecommerce_checkout_token";

const tokenConfig = (key) => {
    const token = localStorage.getItem(key);

    return token
        ? { headers: { [key === CART_TOKEN_KEY ? "X-Cart-Token" : "X-Checkout-Token"]: token } }
        : {};
};

const rememberToken = (key, response, field) => {
    const token = response.data?.data?.[field];
    if (token) localStorage.setItem(key, token);

    return response;
};

const appendFormValue = (formData, key, value) => {
    if (value === null || value === undefined || value === "") return;

    if (value instanceof File) {
        formData.append(key, value);
        return;
    }

    if (typeof value === "object" && !Array.isArray(value)) {
        Object.entries(value).forEach(([childKey, childValue]) =>
            appendFormValue(formData, `${key}[${childKey}]`, childValue)
        );
        return;
    }

    formData.append(key, typeof value === "boolean" ? (value ? "1" : "0") : value);
};

const orderFormData = (payload) => {
    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => appendFormValue(formData, key, value));
    return formData;
};

export const ecommerceStorefrontService = {
    bundleQuote: (id, payload, config = {}) => api.post(`/ecommerce/bundles/${id}/quote`, payload, config),
    list: (params = {}, config = {}) => api.get("/ecommerce/products", { ...config, params }),
    catalogOptions: (config = {}) => api.get("/ecommerce/catalog-options", config),
    show: (slug, config = {}) => api.get(`/ecommerce/products/${encodeURIComponent(slug)}`, config),
    cart: () =>
        api
            .get("/ecommerce/cart", tokenConfig(CART_TOKEN_KEY))
            .then((response) => rememberToken(CART_TOKEN_KEY, response, "cart_token")),
    addToCart: (payload) =>
        api
            .post("/ecommerce/cart/items", payload, tokenConfig(CART_TOKEN_KEY))
            .then((response) => rememberToken(CART_TOKEN_KEY, response, "cart_token")),
    updateCartItem: (itemId, quantity) =>
        api
            .patch(`/ecommerce/cart/items/${itemId}`, { quantity }, tokenConfig(CART_TOKEN_KEY))
            .then((response) => rememberToken(CART_TOKEN_KEY, response, "cart_token")),
    removeCartItem: (itemId) =>
        api
            .delete(`/ecommerce/cart/items/${itemId}`, tokenConfig(CART_TOKEN_KEY))
            .then((response) => rememberToken(CART_TOKEN_KEY, response, "cart_token")),
    startCheckout: (payload) =>
        api
            .post("/ecommerce/checkout", payload, tokenConfig(CART_TOKEN_KEY))
            .then((response) => rememberToken(CHECKOUT_TOKEN_KEY, response, "checkout_token")),
    checkout: (params = {}) =>
        api.get("/ecommerce/checkout", { ...tokenConfig(CHECKOUT_TOKEN_KEY), params }),
    chooseDeliveryArea: (payload) =>
        api.patch("/ecommerce/checkout/area", payload, tokenConfig(CHECKOUT_TOKEN_KEY)),
    deliveryAreas: () => api.get("/ecommerce/shipping/areas"),
    shippingQuote: (payload) => api.post("/ecommerce/shipping/quote", payload, tokenConfig(CART_TOKEN_KEY)),
    applyCoupon: (payload) => api.patch("/ecommerce/checkout/coupon", payload, tokenConfig(CHECKOUT_TOKEN_KEY)),
    placeOrder: (payload) =>
        api.post(
            "/ecommerce/checkout/place-order",
            orderFormData(payload),
            tokenConfig(CHECKOUT_TOKEN_KEY)
        ),
    orderPayment: (token) => api.get(`/ecommerce/payments/order/${token}`, { params: { check: 1 } }),
    payOrder: (token, gateway) => api.post(`/ecommerce/payments/order/${token}`, { gateway }),
    clearCheckout: () => localStorage.removeItem(CHECKOUT_TOKEN_KEY),
};
