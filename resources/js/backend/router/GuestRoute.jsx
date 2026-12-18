import { Navigate, Outlet } from "react-router-dom";

import { AppLoadingScreen } from "@backend/components/ui/app-loading-screen";
import { useAuth } from "@backend/contexts/AuthContext";

export default function GuestRoute() {
    const { user, loading } = useAuth();

    if (loading) return <AppLoadingScreen />;

    if (user) return <Navigate to="/admin" replace />;

    return <Outlet />;
}
