import { useEffect, useState } from 'react';

import api from '@frontend/api/axios';

const CART_TOKEN_KEY = 'ecommerce_cart_token';
const EMPTY = { count: 0, subtotal: 0, currency: null };

const readCart = () => {
    const token = window.localStorage.getItem(CART_TOKEN_KEY);
    // No token yet: the visitor has no cart, so there is nothing to ask the server.
    if (!token) return Promise.resolve(EMPTY);

    return api.get('/ecommerce/cart', { headers: { 'X-Cart-Token': token } })
        .then((response) => {
            const cart = response.data?.data?.cart || {};

            return { count: Number(cart.items_count || 0), subtotal: Number(cart.subtotal || 0), currency: cart.currency || null };
        })
        .catch(() => EMPTY);
};

/** The visitor's cart size and subtotal, refreshed whenever a page adds to the cart ("ecommerce:cart-updated"). */
export default function useStorefrontCart() {
    const [cart, setCart] = useState(EMPTY);

    useEffect(() => {
        let active = true;
        const refresh = () => readCart().then((next) => active && setCart(next));
        refresh();
        window.addEventListener('ecommerce:cart-updated', refresh);

        return () => {
            active = false;
            window.removeEventListener('ecommerce:cart-updated', refresh);
        };
    }, []);

    return cart;
}
