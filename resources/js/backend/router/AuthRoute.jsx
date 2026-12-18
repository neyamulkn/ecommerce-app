import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "@backend/contexts/AuthContext";
import AdminLayoutSkeleton from "@backend/layouts/AdminLayoutSkeleton";
import Forbidden from "@backend/pages/Forbidden";

export default function AuthRoute({ allowedRoles }) {
    const { user, loading } = useAuth();

    if (loading && !user) {
        return <AdminLayoutSkeleton />;
    }

    if (!user) {
        return <Navigate to="/admin/login" replace />;
    }

    if (user.is_super_admin) {
        return <Outlet />;
    }

    if (allowedRoles && !allowedRoles.includes(user.user_type)) {
        return <Forbidden />;
    }

    return <Outlet />;
}
