import { lazy } from "react";

export const corePortalNavigation = [
    { path: "/account", label: "Overview", icon: "LayoutDashboard", end: true, sortOrder: 10 },
    { path: "/account/wishlist", label: "Wishlist", icon: "Heart", sortOrder: 70 },
    { path: "/account/profile", label: "Profile & address", icon: "UserRound", sortOrder: 80 },
    { path: "/account/security", label: "Login & security", icon: "ShieldCheck", sortOrder: 90 },
];

/** The account menu: the core sections and the module pages shown in the menu, in sortOrder. */
export const buildPortalNavigation = (moduleRoutes = []) =>
    [
        ...corePortalNavigation,
        ...moduleRoutes
            .filter((route) => route.showInMenu)
            .map((route) => ({
                path: route.path.startsWith("/") ? route.path : `/account/${route.path}`,
                label: route.label,
                icon: route.icon || "Package",
                sortOrder: route.sortOrder || 50,
            })),
    ].sort((left, right) => left.sortOrder - right.sortOrder);

export const corePortalPages = {
    dashboard: lazy(() => import("./pages/Dashboard")),
    profile: lazy(() => import("./pages/Profile")),
    security: lazy(() => import("./pages/Security")),
    wishlist: lazy(() => import("./pages/Wishlist")),
};
