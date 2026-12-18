import { Navigate, Outlet } from "react-router-dom";

import PortalLoading from "../components/PortalLoading";
import { useCustomerAuth } from "../context/CustomerAuthContext";

export default function CustomerGuestRoute() {
    const { customer, loading } = useCustomerAuth();

    if (loading) return <PortalLoading />;

    return customer ? <Navigate to="/account" replace /> : <Outlet />;
}
