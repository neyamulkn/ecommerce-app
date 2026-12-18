import { Navigate, Outlet, useLocation } from "react-router-dom";

import PortalLoading from "../components/PortalLoading";
import { useCustomerAuth } from "../context/CustomerAuthContext";

export default function CustomerAuthRoute() {
    const { customer, loading } = useCustomerAuth();
    const location = useLocation();

    if (loading) return <PortalLoading />;
    if (!customer) {
        const from = `${location.pathname}${location.search}`;
        // The fragment (an email link's #email=...) goes along so sign in can fill it in.
        return <Navigate to={`/login?from=${encodeURIComponent(from)}${location.hash}`} replace />;
    }

    return <Outlet />;
}
