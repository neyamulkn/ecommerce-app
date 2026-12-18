import { useCallback, useEffect, useState } from "react";

import { paymentMethodService } from "@backend/services/paymentMethodService";

import { normalizePaymentMethod } from "./paymentMethodConfig";

const PAYMENT_METHODS_CHANGED_EVENT = "payment-methods:changed";
let requestPromise = null;

function requestPaymentMethods(force = false) {
    if (!requestPromise || force) {
        requestPromise = paymentMethodService
            .options()
            .then((response) => (response.data?.data?.items || []).map(normalizePaymentMethod))
            .catch((error) => {
                requestPromise = null;
                throw error;
            });
    }

    return requestPromise;
}

function usePaymentMethods(usage) {
    const [methods, setMethods] = useState([]);
    const [loading, setLoading] = useState(true);

    const load = useCallback((force = false) => {
        setLoading(true);

        return requestPaymentMethods(force)
            .then((items) => setMethods(items.filter((method) => !usage || method.usages.includes(usage))))
            .catch(() => setMethods([]))
            .finally(() => setLoading(false));
    }, [usage]);

    useEffect(() => {
        load();
        const reload = () => load();
        window.addEventListener(PAYMENT_METHODS_CHANGED_EVENT, reload);

        return () => window.removeEventListener(PAYMENT_METHODS_CHANGED_EVENT, reload);
    }, [load]);

    return { methods, loading, reload: () => load(true) };
}

function notifyPaymentMethodsChanged() {
    requestPromise = null;
    window.dispatchEvent(new Event(PAYMENT_METHODS_CHANGED_EVENT));
}

export { PAYMENT_METHODS_CHANGED_EVENT, notifyPaymentMethodsChanged, requestPaymentMethods, usePaymentMethods };
