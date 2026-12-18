import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import {
    CUSTOMER_SESSION_EVENT,
    clearCustomerSession,
    hasCustomerSession,
    saveCustomer,
    saveCustomerSession,
} from "../lib/customerSession";
import { customerAccountService } from "../services/customerAccountService";

const CustomerAuthContext = createContext(null);

export function CustomerAuthProvider({ children }) {
    const [customer, setCustomer] = useState(null);
    const [loading, setLoading] = useState(true);

    const refreshCustomer = useCallback(async () => {
        const account = await customerAccountService.getCurrent();
        setCustomer(account);
        saveCustomer(account);
        return account;
    }, []);

    useEffect(() => {
        if (!hasCustomerSession()) {
            setLoading(false);
            return;
        }

        refreshCustomer()
            .catch(() => {
                clearCustomerSession();
                setCustomer(null);
            })
            .finally(() => setLoading(false));
    }, [refreshCustomer]);

    useEffect(() => {
        const syncSession = (event) => {
            setCustomer(event.detail?.customer || null);
            setLoading(false);
        };

        window.addEventListener(CUSTOMER_SESSION_EVENT, syncSession);
        return () => window.removeEventListener(CUSTOMER_SESSION_EVENT, syncSession);
    }, []);

    const establishSession = useCallback((token, account, persistent = true) => {
        saveCustomerSession(token, account, persistent);
        setCustomer(account);
    }, []);

    const logout = useCallback(async () => {
        try {
            await customerAccountService.logout();
        } finally {
            clearCustomerSession();
            setCustomer(null);
        }
    }, []);

    const value = useMemo(
        () => ({
            customer,
            loading,
            establishSession,
            logout,
            refreshCustomer,
        }),
        [customer, establishSession, loading, logout, refreshCustomer]
    );

    return <CustomerAuthContext.Provider value={value}>{children}</CustomerAuthContext.Provider>;
}

export const useCustomerAuth = () => {
    const context = useContext(CustomerAuthContext);
    if (!context) throw new Error("useCustomerAuth must be used inside CustomerAuthProvider.");
    return context;
};
