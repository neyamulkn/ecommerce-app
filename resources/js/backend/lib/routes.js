// lib/routes.js
const ADMIN_PREFIX = import.meta.env.VITE_ADMIN_PREFIX; // This should ideally come from a config or environment variable

const prefix =
    ADMIN_PREFIX === "/" || ADMIN_PREFIX === ""
        ? ""
        : ADMIN_PREFIX.startsWith("/")
          ? ADMIN_PREFIX
          : `/${ADMIN_PREFIX}`;

const makeUrl = (path = "") => {
    const p = path.startsWith("/") ? path : `/${path}`;
    return `${prefix}${p}`.replace(/\/+/g, "/") || "/";
};

export const ROUTES = {
    login: makeUrl("/login"),
    forgotPassword: makeUrl("/forgot-password"),
    profile: makeUrl("/profile"),
    notifications: makeUrl("/notifications"),
    dashboard: makeUrl("/"),
    queue: makeUrl("/settings?tab=queue"),
    accountsDashboard: makeUrl("/accounts-dashboard"),
    paymentTransactions: makeUrl("/transactions"),
    refunds: makeUrl("/refunds"),
    profitLoss: makeUrl("/profit-loss-report"),
    financeSettings: makeUrl("/finance-settings"),
    page: {
        list: makeUrl("/pages"),
        create: makeUrl("/page/create"),
        edit: (id) => makeUrl(`/page/edit/${id}`),
        delete: (id) => makeUrl(`/page/delete/${id}`),
        builderEdit: (id) => makeUrl(`/page/builder/${id}`),
    },

    category: {
        list: makeUrl("/categories"),
        create: makeUrl("/categories/create"),
        edit: (id) => makeUrl(`/categories/${id}`),
        delete: (id) => makeUrl(`/categories/delete/${id}`),
    },

    setting: {
        list: makeUrl("/settings"),
    },

    media: {
        list: makeUrl("/media"),
    },

    menu: {
        list: makeUrl("/menu"),
        create: makeUrl("/menu/create"),
        edit: (id) => makeUrl(`/menu/${id}`),
    },

    language: {
        list: makeUrl("/languages"),
        translations: (locale) => makeUrl(`/languages/translations/${locale || ""}`),
    },

    user: {
        list: makeUrl("/users"),
        profile: (id) => makeUrl(`/profile/${id}`),
        create: makeUrl("/users/create"),
        edit: (id) => makeUrl(`/users/${id}`),
        delete: (id) => makeUrl(`/users/${id}`),
    },

    hrm: {
        employees: {
            list: makeUrl("/hrm/employees"),
            create: makeUrl("/hrm/employees/create"),
            details: (id) => makeUrl(`/hrm/employees/${id}`),
            edit: (id) => makeUrl(`/hrm/employees/${id}/edit`),
        },
    },

    customers: {
        list: makeUrl("/customers"),
        profile: (id) => makeUrl(`/customers/${id}/profile`),
    },

    invoice: {
        list: makeUrl("/invoices"),
        create: makeUrl("/invoices/create"),
        edit: (id) => makeUrl(`/invoices/${id}/edit`),
        details: (id) => makeUrl(`/invoices/${id}`),
    },
    quotation: {
        list: makeUrl("/quotations"),
        create: makeUrl("/quotations/create"),
        edit: (id) => makeUrl(`/quotations/${id}/edit`),
        details: (id) => makeUrl(`/quotations/${id}`),
    },
    proposal: {
        list: makeUrl("/proposals"),
        create: makeUrl("/proposals/create"),
        edit: (id) => makeUrl(`/proposals/${id}/edit`),
        details: (id) => makeUrl(`/proposals/${id}`),
    },
    expense: {
        list: makeUrl("/expenses"),
        create: makeUrl("/expenses/create"),
        edit: (id) => makeUrl(`/expenses/${id}/edit`),
        details: (id) => makeUrl(`/expenses/${id}`),
        categories: makeUrl("/expense-categories"),
    },
    supplier: {
        list: makeUrl("/suppliers"),
        details: (id) => makeUrl(`/suppliers/${id}`),
        payments: makeUrl("/supplier-payments"),
    },
    themeSettings: (tab) => makeUrl(`/theme-settings${tab ? `?tab=${encodeURIComponent(tab)}` : ""}`),
};
