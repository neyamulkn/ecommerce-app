export const adminSessionCleanupKeys = [
    "admin_token",
    "adminInfo",
    "siteSettings",
    "sidebar_menus",
    "sidebar_data_cache_v1",
    "builder_sections",
];

export const getAdminToken = () =>
    sessionStorage.getItem("admin_token") || localStorage.getItem("admin_token");

export const getAdminInfo = () =>
    sessionStorage.getItem("adminInfo") || localStorage.getItem("adminInfo");

export const saveAdminSession = (token, user) => {
    clearAdminSessionCache();
    if (token) sessionStorage.setItem("admin_token", token);
    sessionStorage.setItem("adminInfo", JSON.stringify(user));
};

export const saveAdminInfo = (user) => {
    const storage = localStorage.getItem("admin_token") ? localStorage : sessionStorage;
    storage.setItem("adminInfo", JSON.stringify(user));
};

export const clearAdminSessionCache = () => {
    adminSessionCleanupKeys.forEach((key) => {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
    });
};

export const hasAdminSession = () => Boolean(getAdminToken());
