import { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ToastContainer } from "react-toastify";

import { loadBackendPackages } from "@/package-loader/loadBackendPackages";

import { AppRouteLoadingFallback } from "@backend/components/ui/app-route-loading-fallback";
import { AuthProvider } from "@backend/contexts/AuthContext";
import { BackendTranslationProvider } from "@backend/contexts/BackendTranslationContext";
import { SettingsProvider } from "@backend/contexts/SettingsContext";
import { ModalFormProvider } from "@backend/modal/ModalFormProvider";

import AppStartupError from "@components/ui/AppStartupError";

import "./assets/styles/app.css";

const rootElement = document.getElementById("backend-root");

if (!rootElement) {
    throw new Error("Backend root element was not found.");
}

const backendRoot = ReactDOM.createRoot(rootElement);
backendRoot.render(<AppRouteLoadingFallback />);

async function bootstrapBackend() {
    await loadBackendPackages();

    const { default: AppRoutes } = await import("@backend/router/AppRoutes");

    backendRoot.render(
        <BrowserRouter>
            <AuthProvider>
                <SettingsProvider>
                    <BackendTranslationProvider>
                        <Suspense fallback={<AppRouteLoadingFallback />}>
                            <AppRoutes />
                        </Suspense>
                        <ModalFormProvider />
                        <ToastContainer
                            position="top-right"
                            autoClose={4000}
                            hideProgressBar={false}
                            newestOnTop
                            closeOnClick
                            pauseOnHover
                            draggable
                            limit={5}
                            theme="colored"
                        />
                    </BackendTranslationProvider>
                </SettingsProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}

bootstrapBackend().catch((error) => {
    console.error("Unable to start the backend application.", error);
    backendRoot.render(
        <AppStartupError
            title="We couldn't open the admin panel"
            description="A temporary connection or update issue interrupted loading. Refresh the page to try again."
        />
    );
});
