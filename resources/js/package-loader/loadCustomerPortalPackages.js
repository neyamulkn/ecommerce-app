import FrontendBrandLogo from "@frontend/components/FrontendBrandLogo";
import FrontendFooterRegion from "@frontend/components/layout/FrontendFooterRegion";
import FrontendLink from "@frontend/components/navigation/FrontendLink";
import FrontendLogoLink from "@frontend/components/navigation/FrontendLogoLink";
import useFrontendMenu from "@frontend/hooks/useFrontendMenu";
import useHeaderScrollState from "@frontend/hooks/useHeaderScrollState";
import useLanguageSwitcher from "@frontend/hooks/useLanguageSwitcher";
import useWishlist from "@frontend/hooks/useWishlist";

import customerPortalApi from "@customerPortal/api/axios";
import useCustomerAccountMenu from "@customerPortal/hooks/useCustomerAccountMenu";

import { loadRuntimePackageAssets, loadRuntimePackageAssetUrls, registerRuntimePackageSharedModules } from "./packageHost";

registerRuntimePackageSharedModules({
    CustomerPortalApi: customerPortalApi,
    FrontendBrandLogo,
    FrontendFooterRegion,
    FrontendLink,
    FrontendLogoLink,
    useCustomerAccountMenu,
    useFrontendMenu,
    useHeaderScrollState,
    useLanguageSwitcher,
    useWishlist,
});

let customerPortalPackagesPromise;

export async function loadCustomerPortalPackages() {
    customerPortalPackagesPromise ??= (async () => {
        // The frontend bootstrap already registers every frontend package once (re-registering would overwrite
        // them); only the packages that serve the portal but not the site (e.g. Support Tickets) are added here.
        if (document.getElementById("frontend-root")) {
            if (!import.meta.env.DEV) await loadRuntimePackageAssetUrls(globalThis.__GOFLY_PORTAL_PACKAGES__ || {});
            return;
        }

        if (import.meta.env.DEV) {
            const { registerCustomerPortalSourcePackages } =
                await import("./sourcePackageRegistry");
            await registerCustomerPortalSourcePackages();
            return;
        }

        await loadRuntimePackageAssets();
    })();

    return customerPortalPackagesPromise;
}
