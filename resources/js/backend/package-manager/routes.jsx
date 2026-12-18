import { lazy } from "react";
import { Route } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import PermissionRoute from "@backend/router/PermissionRoute";

import { packageRoutes, getPackageComponent } from "./registry";

const packageManagerPages = {
    ModuleManager: lazy(() => import("./pages/ModuleManager")),
    SidebarMenuManager: lazy(() => import("./pages/SidebarMenuManager")),
};
const NotFound = lazy(() => import("@backend/pages/NotFound"));

const managerRoutes = [
    {
        path: "modules-addons",
        page: "ModuleManager",
        title: "Modules & Add-ons",
        permission: "module-manager",
    },
    {
        path: "module-manager/sidebar-menu",
        page: "SidebarMenuManager",
        title: "Sidebar Menu Manager",
        permission: "module-manager",
    },
];

function renderManagerRoute(route) {
    const Component = packageManagerPages[route.page];

    return (
        <Route
            key={route.path}
            path={route.path}
            element={
                <PermissionRoute permission={route.permission}>
                    <>
                        <PageTitle>{route.title}</PageTitle>
                        <Component />
                    </>
                </PermissionRoute>
            }
        />
    );
}

function renderPackageRoute(route) {
    const PackageComponent = getPackageComponent(route.page);

    return (
        <Route
            key={`${route.path}:${route.page}`}
            path={route.path}
            element={
                <PermissionRoute
                    permission={route.permission || route.permission_key || route.path}
                >
                    {PackageComponent ? (
                        <>
                            <PageTitle>{route.title}</PageTitle>
                            <PackageComponent />
                        </>
                    ) : (
                        <NotFound />
                    )}
                </PermissionRoute>
            }
        />
    );
}

export const packageRouteElements = [
    ...managerRoutes.map(renderManagerRoute),
    ...packageRoutes.filter((route) => route.layout !== "fullscreen").map(renderPackageRoute),
];

export const packageFullscreenRouteElements = [
    ...packageRoutes.filter((route) => route.layout === "fullscreen").map(renderPackageRoute),
];
