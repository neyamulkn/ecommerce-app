// The signed-in customer's session. "Remember me" keeps it in localStorage; otherwise it lives in sessionStorage
// (see customer-portal/lib/customerSession.js), so both are read, the tab's own session first.
const userSessionCleanupKeys = [
    "user_token",
    "user",
];

const storages = () => [sessionStorage, localStorage];

export const clearUserSessionCache = () => {
    storages().forEach((storage) => userSessionCleanupKeys.forEach((key) => storage.removeItem(key)));
};

export const getUserToken = () => sessionStorage.getItem("user_token") || localStorage.getItem("user_token");

export const hasUserSession = () => Boolean(getUserToken());

/** The signed-in customer as saved at login ({ name, email, phone, ... }), or null. */
export const getSavedUser = () => {
    const storage = storages().find((candidate) => candidate.getItem("user_token"));
    try {
        return storage ? JSON.parse(storage.getItem("user") || "null") : null;
    } catch {
        return null;
    }
};
