import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { clearCustomerSession, CUSTOMER_SESSION_EVENT, getSavedCustomer } from "../lib/customerSession";
import { buildPortalNavigation } from "../routes";
import { customerAccountService } from "../services/customerAccountService";

const ACCOUNT_PAGES = ["/account", "/account/profile", "/account/security"];

// Module sections (Support tickets...) come with the portal packages, so pages load without them until asked for.
const loadModuleRoutes = async () => {
    const [{ loadCustomerPortalPackages }, { getModulePortalRoutes }] = await Promise.all([
        import("@/package-loader/loadCustomerPortalPackages"),
        import("../router/portalRegistry"),
    ]);
    await loadCustomerPortalPackages();

    return getModulePortalRoutes();
};

/**
 * What every customer account menu shows, whichever core or theme component draws it: the signed-in customer, the
 * links and signing out. Shared with themes through the package host, so all of them read one session and one list.
 */
export default function useCustomerAccountMenu({ includeModuleSections = false } = {}) {
    const navigate = useNavigate();
    const [customer, setCustomer] = useState(getSavedCustomer);
    const [moduleRoutes, setModuleRoutes] = useState([]);

    useEffect(() => {
        const sync = (event) => setCustomer(event?.detail?.customer || getSavedCustomer());

        window.addEventListener(CUSTOMER_SESSION_EVENT, sync);
        window.addEventListener("storage", sync);

        return () => {
            window.removeEventListener(CUSTOMER_SESSION_EVENT, sync);
            window.removeEventListener("storage", sync);
        };
    }, []);

    useEffect(() => {
        if (!includeModuleSections) return undefined;

        let active = true;
        loadModuleRoutes()
            .then((routes) => {
                if (active) setModuleRoutes(routes);
            })
            .catch(() => {});

        return () => {
            active = false;
        };
    }, [includeModuleSections]);

    const signOut = useCallback(async () => {
        try {
            await customerAccountService.logout();
        } catch {
            // Local sign-out must still complete when the token is already expired.
        } finally {
            clearCustomerSession();
            navigate("/login", { replace: true });
        }
    }, [navigate]);

    const navigation = buildPortalNavigation(moduleRoutes);

    return {
        customer,
        firstName: String(customer?.name || "").trim().split(/\s+/)[0],
        navigation,
        shortcuts: navigation.filter((item) => !ACCOUNT_PAGES.includes(item.path)),
        accountLinks: navigation
            .filter((item) => ACCOUNT_PAGES.includes(item.path))
            .map((item) => (item.path === "/account" ? { ...item, label: "My account" } : item)),
        signOut,
    };
}
