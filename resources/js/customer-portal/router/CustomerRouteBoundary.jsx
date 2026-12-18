import { Suspense } from "react";
import { Outlet } from "react-router-dom";

import PortalLoading from "../components/PortalLoading";
import { CustomerAuthProvider } from "../context/CustomerAuthContext";

export default function CustomerRouteBoundary() {
    return (
        <CustomerAuthProvider>
            <Suspense fallback={<PortalLoading />}>
                <Outlet />
            </Suspense>
        </CustomerAuthProvider>
    );
}
