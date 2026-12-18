import { AppLoadingScreen } from "@backend/components/ui/app-loading-screen";
import AdminLayoutSkeleton from "@backend/layouts/AdminLayoutSkeleton";

const guestAdminPaths = ["/admin/login", "/admin/forgot-password"];

function AppRouteLoadingFallback() {
    const pathname = typeof window === "undefined" ? "/" : window.location.pathname;
    const isAdminWorkspace =
        pathname.startsWith("/admin") &&
        !guestAdminPaths.includes(pathname) &&
        !pathname.startsWith("/admin/reset-password/");

    return isAdminWorkspace ? <AdminLayoutSkeleton /> : <AppLoadingScreen />;
}

export { AppRouteLoadingFallback };
