import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { authModalBackground } from "@customerPortal/lib/authModal";

import { getActiveModuleRoutes } from "@frontend/router/moduleRouteRegistry";

import ThemeablePage from "./components/ThemeablePage";
import MainLayout from "./layouts/MainLayout";
import BuilderPage from "./pages/BuilderPage";
import NotFound from "./pages/NotFound";

const BlogDetailPage = lazy(() => import("./pages/blog/BlogDetailPage"));
const CustomerRouteBoundary = lazy(() => import("@customerPortal/router/CustomerRouteBoundary"));
const CustomerAuthRoute = lazy(() => import("@customerPortal/router/CustomerAuthRoute"));
const CustomerGuestRoute = lazy(() => import("@customerPortal/router/CustomerGuestRoute"));
const CustomerPortalBootstrap = lazy(
    () => import("@customerPortal/router/CustomerPortalBootstrap")
);
const CustomerLogin = lazy(() => import("@customerPortal/pages/Login"));
const CustomerRegister = lazy(() => import("@customerPortal/pages/Register"));
const CustomerForgotPassword = lazy(() => import("@customerPortal/pages/ForgotPassword"));
const CustomerResetPassword = lazy(() => import("@customerPortal/pages/ResetPassword"));
const CustomerAuthModal = lazy(() => import("@customerPortal/components/AuthModal"));

// Sign in, sign up and password help; the same pages whether they open as a full page or as a dialog.
const guestAuthRoutes = (
    <Route element={<CustomerGuestRoute />}>
        <Route path="/login" element={<ThemeablePage name="Login" fallback={CustomerLogin} />} />
        <Route path="/register" element={<ThemeablePage name="Register" fallback={CustomerRegister} />} />
        <Route
            path="/forgot-password"
            element={<ThemeablePage name="ForgotPassword" fallback={CustomerForgotPassword} />}
        />
    </Route>
);

function renderModuleRoute({ id, standalone: _standalone, ...route }) {
    return <Route key={id || route.path} {...route} />;
}

export default function FrontRoutes() {
    const moduleRoutes = getActiveModuleRoutes();
    const location = useLocation();
    // An auth link that carries the page it was opened from keeps drawing that page and puts the auth page over it.
    const background = authModalBackground(location);

    return (
        <>
        <Routes location={background || location}>
            {moduleRoutes.filter((route) => route.standalone).map(renderModuleRoute)}
            <Route element={<MainLayout />}>
                <Route path="/" element={<BuilderPage pageSlug="home" />} />
                {moduleRoutes.filter((route) => !route.standalone).map(renderModuleRoute)}
                <Route path="/about-us" element={<BuilderPage pageSlug="about-us" />} />
                <Route path="/contact" element={<BuilderPage pageSlug="contact" />} />
                <Route path="/services" element={<BuilderPage pageSlug="services" />} />
                <Route path="/blog" element={<BuilderPage pageSlug="blog" />} />
                <Route
                    path="/blog/:slug"
                    element={<ThemeablePage name="blog/BlogDetailPage" fallback={BlogDetailPage} />}
                />
                <Route element={<CustomerRouteBoundary />}>
                    {guestAuthRoutes}
                    <Route
                        path="/reset-password/:token"
                        element={
                            <ThemeablePage name="ResetPassword" fallback={CustomerResetPassword} />
                        }
                    />
                    <Route path="/account/login" element={<Navigate to="/login" replace />} />
                    <Route path="/account/register" element={<Navigate to="/register" replace />} />
                    <Route element={<CustomerAuthRoute />}>
                        <Route path="/account/*" element={<CustomerPortalBootstrap />} />
                    </Route>
                </Route>
                <Route path="/:locale/:slug" element={<BuilderPage />} />
                <Route path="/:slug" element={<BuilderPage />} />
                <Route path="*" element={<ThemeablePage name="NotFound" fallback={NotFound} />} />
            </Route>
        </Routes>
        {background ? (
            // Its own wait, so the page underneath stays on screen while the dialog loads.
            <Suspense fallback={null}>
                <Routes>
                    <Route element={<CustomerAuthModal />}>{guestAuthRoutes}</Route>
                </Routes>
            </Suspense>
        ) : null}
        </>
    );
}
