import { useEffect, useSyncExternalStore } from 'react';

import api from '@frontend/api/axios';

// Same keys as Modules/Ecommerce/.../ecommerceStorefrontService.js.
const CART_TOKEN_KEY = 'ecommerce_cart_token';
const CHECKOUT_TOKEN_KEY = 'ecommerce_checkout_token';

/**
 * One cart state for the whole storefront: header, tab bar, cart drawer and cart page read the same data,
 * so the cart is fetched once per change, not once per component. It lives on `window` because module
 * bundles carry their own copy of this file.
 */
const store = (window.__storefrontCartStore ??= {
    snapshot: { cart: null, loaded: false },
    listeners: new Set(),
    request: null,
    listening: false,
});

const emit = (cart) => {
    store.snapshot = { cart, loaded: true };
    store.listeners.forEach((listener) => listener());
};

const tokenHeaders = (key = CART_TOKEN_KEY) => {
    const token = window.localStorage.getItem(key);

    return token ? { headers: { [key === CART_TOKEN_KEY ? 'X-Cart-Token' : 'X-Checkout-Token']: token } } : {};
};

/** Saves the cart token and the cart from a cart API response. */
const acceptCart = (response) => {
    const data = response.data?.data || {};
    if (data.cart_token) window.localStorage.setItem(CART_TOKEN_KEY, data.cart_token);
    emit(data.cart || null);

    return data.cart || null;
};

export function refreshCart() {
    // No token yet: the visitor has no cart, so there is nothing to ask the server.
    if (!window.localStorage.getItem(CART_TOKEN_KEY)) {
        emit(null);
        return Promise.resolve(null);
    }

    store.request ??= api.get('/ecommerce/cart', tokenHeaders())
        .then(acceptCart)
        .catch(() => {
            emit(store.snapshot.cart);
            return store.snapshot.cart;
        })
        .finally(() => {
            store.request = null;
        });

    return store.request;
}

export const updateCartItem = (itemId, quantity) =>
    api.patch(`/ecommerce/cart/items/${itemId}`, { quantity }, tokenHeaders()).then(acceptCart);

export const removeCartItem = (itemId) =>
    api.delete(`/ecommerce/cart/items/${itemId}`, tokenHeaders()).then(acceptCart);

/** Applies a coupon to the cart; `null` removes it. Rejects with the server's message when the code does not apply. */
export const applyCartCoupon = (code) =>
    api.patch('/ecommerce/cart/coupon', { code }, tokenHeaders()).then(acceptCart);

/** Starts checkout for the given cart items and remembers the checkout session. */
export const startCartCheckout = (cartItemIds) =>
    api.post('/ecommerce/checkout', { source: 'cart', cart_item_ids: cartItemIds }, tokenHeaders())
        .then((response) => {
            const token = response.data?.data?.checkout_token;
            if (token) window.localStorage.setItem(CHECKOUT_TOKEN_KEY, token);

            return response;
        });

/** The first validation message of a failed cart request. */
export const cartErrorMessage = (error, fallback = 'Something went wrong. Please try again.') =>
    Object.values(error?.response?.data?.errors || {})?.[0]?.[0] || error?.response?.data?.message || fallback;

const subscribe = (listener) => {
    store.listeners.add(listener);

    return () => store.listeners.delete(listener);
};

const getSnapshot = () => store.snapshot;

/** The full cart (`cart` is null while loading or when the visitor has none) plus `loaded`. */
export function useCart() {
    const snapshot = useSyncExternalStore(subscribe, getSnapshot);

    useEffect(() => {
        if (!store.snapshot.loaded) refreshCart();
        // Pages that add to the cart announce it with this event (Product page, Quick add…).
        if (!store.listening) {
            store.listening = true;
            window.addEventListener('ecommerce:cart-updated', () => refreshCart());
        }
    }, []);

    return snapshot;
}

/** Cart size and subtotal for the header and tab bar. */
export default function useStorefrontCart() {
    const { cart } = useCart();

    return {
        count: Number(cart?.items_count || 0),
        subtotal: Number(cart?.subtotal || 0),
        currency: cart?.currency || null,
    };
}
