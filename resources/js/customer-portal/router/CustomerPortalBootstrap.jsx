import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { loadCustomerPortalPackages } from "@/package-loader/loadCustomerPortalPackages";

import { getModulePortalRoutes } from "./portalRegistry";
import PortalLoading from "../components/PortalLoading";
import CustomerPortalLayout from "../layouts/CustomerPortalLayout";
import { corePortalPages } from "../routes";

export default function CustomerPortalBootstrap() {
    const [moduleRoutes, setModuleRoutes] = useState(null);

    useEffect(() => {
        let active = true;

        loadCustomerPortalPackages()
            .then(() => {
                if (active) setModuleRoutes(getModulePortalRoutes());
            })
            .catch((error) => {
                console.error("Unable to load customer portal extensions.", error);
                if (active) setModuleRoutes([]);
            });

        return () => {
            active = false;
        };
    }, []);

    if (moduleRoutes === null) return <PortalLoading />;

    const Dashboard = corePortalPages.dashboard;
    const Profile = corePortalPages.profile;
    const Security = corePortalPages.security;
    const Wishlist = corePortalPages.wishlist;

    return (
        <Routes>
            <Route element={<CustomerPortalLayout moduleRoutes={moduleRoutes} />}>
                <Route index element={<Dashboard />} />
                <Route path="profile" element={<Profile />} />
                <Route path="security" element={<Security />} />
                <Route path="wishlist" element={<Wishlist />} />
                {moduleRoutes.map(({ id, path, element }) => (
                    <Route key={id} path={path} element={element} />
                ))}
                <Route path="*" element={<Navigate to="/account" replace />} />
            </Route>
        </Routes>
    );
}
