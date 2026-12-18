import { Navigate, Outlet } from "react-router-dom";

import { hasUserSession } from "@frontend/lib/userSession";

export default function GuestRoute() {
    return hasUserSession() ? <Navigate to="/" replace /> : <Outlet />;
}
