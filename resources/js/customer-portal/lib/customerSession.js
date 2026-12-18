const TOKEN_KEY = "user_token";
const CUSTOMER_KEY = "user";
const LEGACY_KEYS = ["customer_token", "customerInfo"];
export const CUSTOMER_SESSION_EVENT = "gofly:customer-session";

const announceSession = (customer = null) => {
    window.dispatchEvent(new CustomEvent(CUSTOMER_SESSION_EVENT, { detail: { customer } }));
};

export const clearCustomerSession = () => {
    [localStorage, sessionStorage].forEach((storage) => {
        [TOKEN_KEY, CUSTOMER_KEY, ...LEGACY_KEYS].forEach((key) => storage.removeItem(key));
    });
    announceSession();
};

const activeStorage = () => (sessionStorage.getItem(TOKEN_KEY) ? sessionStorage : localStorage);

export const getCustomerToken = () =>
    sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);

export const hasCustomerSession = () => Boolean(getCustomerToken());

export const saveCustomerSession = (token, customer, persistent = true) => {
    clearCustomerSession();
    const storage = persistent ? localStorage : sessionStorage;
    storage.setItem(TOKEN_KEY, token);
    saveCustomer(customer, storage);
};

export const saveCustomer = (customer, storage = activeStorage()) => {
    storage.setItem(CUSTOMER_KEY, JSON.stringify(customer));
    announceSession(customer);
};

export const getSavedCustomer = () => {
    try {
        return JSON.parse(activeStorage().getItem(CUSTOMER_KEY) || "null");
    } catch {
        return null;
    }
};
