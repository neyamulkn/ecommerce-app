import { useCallback, useEffect, useSyncExternalStore } from "react";
import { toast } from "react-toastify";

import customerApi from "@customerPortal/api/axios";
import { CUSTOMER_SESSION_EVENT, hasCustomerSession } from "@customerPortal/lib/customerSession";

/**
 * One wishlist for the whole site (shared with runtime packages as GoFlyPackageHost.shared.useWishlist).
 * Guests keep their hearts in this browser; signed-in customers keep them on their account, and what a guest saved is
 * merged into the account at sign-in. Items are keyed "type:id" (product:3, bundle:3), so different kinds never collide.
 */
const STORAGE_KEY = "gofly_wishlist";

let keys = new Set();
let started = false;
let loading = null;
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener());
const keyOf = (type, id) => `${type}:${id}`;

const readGuest = () => {
    try {
        const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");

        return Array.isArray(stored) ? stored.filter((key) => /^[a-z]+:\d+$/.test(key)) : [];
    } catch {
        return [];
    }
};

const writeGuest = (list) => {
    try {
        if (list.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
        // Storage can be blocked; the hearts still work for this visit.
    }
};

const setKeys = (list) => {
    keys = new Set(list);
    emit();
};

/** Loads the hearts: the account's list when signed in (merging this browser's guest list first), else the guest list. */
const load = () => {
    if (!hasCustomerSession()) {
        setKeys(readGuest());
        return Promise.resolve();
    }

    loading ??= (async () => {
        try {
            const guest = readGuest();
            const response = guest.length
                ? await customerApi.post("/wishlist/sync", {
                    items: guest.map((key) => {
                        const [type, id] = key.split(":");

                        return { type, id: Number(id) };
                    }),
                })
                : await customerApi.get("/wishlist");

            if (guest.length) writeGuest([]);
            setKeys(response.data?.data?.keys || []);
        } catch {
            // Offline or signed out meanwhile: keep what is shown.
        } finally {
            loading = null;
        }
    })();

    return loading;
};

const start = () => {
    if (started || typeof window === "undefined") return;
    started = true;
    load();
    window.addEventListener(CUSTOMER_SESSION_EVENT, load);
    // Another tab of a guest changed the list.
    window.addEventListener("storage", (event) => {
        if (event.key === STORAGE_KEY && !hasCustomerSession()) setKeys(readGuest());
    });
};

const subscribe = (listener) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
};

// One toast slot: a tap while the previous message is still shown replaces its text instead of stacking another.
const TOAST = { toastId: "wishlist", autoClose: 2500 };

const notify = (type, message, options = {}) => {
    const settings = { ...TOAST, ...options };

    if (toast.isActive(TOAST.toastId)) toast.update(TOAST.toastId, { render: message, type, ...settings });
    else toast[type](message, settings);
};

/** A short confirmation of every tap; a guest's first save says the list lives in this browser until they sign in. */
const announce = (added) => {
    if (!added) {
        notify("info", "Removed from your wishlist.");
        return;
    }

    let hinted = true;

    if (!hasCustomerSession()) {
        try {
            hinted = Boolean(window.sessionStorage.getItem(`${STORAGE_KEY}_hint`));
            window.sessionStorage.setItem(`${STORAGE_KEY}_hint`, "1");
        } catch {
            hinted = false;
        }
    }

    notify("success", hinted ? "Added to your wishlist." : "Added to your wishlist on this device. Sign in to keep it on every device.", {
        autoClose: hinted ? 2500 : 5000,
    });
};

/** Saves or removes an item: at once on screen, then on the account (put back if the request fails). */
export async function toggleWishlist(type, id) {
    const key = keyOf(type, id);
    const saved = keys.has(key);
    const next = new Set(keys);

    if (saved) next.delete(key);
    else next.add(key);
    setKeys([...next]);
    announce(!saved);

    if (!hasCustomerSession()) {
        writeGuest([...next]);
        return;
    }

    try {
        const response = saved
            ? await customerApi.delete(`/wishlist/${type}/${id}`)
            : await customerApi.post("/wishlist", { type, id });

        setKeys(response.data?.data?.keys || [...next]);
    } catch (error) {
        notify("error", error.response?.data?.message || "Your wishlist could not be updated. Please try again.");
        load();
    }
}

/** Removes an item whatever this page's hearts show (the wishlist page lists items without loading the hearts). */
export async function removeFromWishlist(type, id) {
    const next = new Set(keys);
    next.delete(keyOf(type, id));
    setKeys([...next]);

    if (!hasCustomerSession()) {
        writeGuest(readGuest().filter((key) => key !== keyOf(type, id)));
        return;
    }

    try {
        const response = await customerApi.delete(`/wishlist/${type}/${id}`);
        setKeys(response.data?.data?.keys || [...next]);
    } catch {
        load();
    }
}

/** `{ wished, toggle }` for one item's heart, e.g. useWishlist("product", product.id). */
export default function useWishlist(type, id) {
    useEffect(start, []);

    const wished = useSyncExternalStore(subscribe, () => keys.has(keyOf(type, id)), () => false);
    const toggle = useCallback(() => toggleWishlist(type, id), [type, id]);

    return { wished, toggle };
}

/** How many items are on the wishlist (for header badges). */
export function useWishlistCount() {
    useEffect(start, []);

    return useSyncExternalStore(subscribe, () => keys.size, () => 0);
}
