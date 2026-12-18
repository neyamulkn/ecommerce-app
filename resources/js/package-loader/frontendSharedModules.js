import { lazy } from "react";


import RichTextContent from "@backend/components/text-editor/RichTextContent";

import frontendApi from "@frontend/api/axios";
import CustomerAccountActions from "@frontend/components/CustomerAccountActions";
import CustomerHeaderBell from "@frontend/components/CustomerHeaderBell";
import FrontendBrandLogo from "@frontend/components/FrontendBrandLogo";
import FrontendFooterRegion from "@frontend/components/layout/FrontendFooterRegion";
import FrontendLink from "@frontend/components/navigation/FrontendLink";
import FrontendLogoLink from "@frontend/components/navigation/FrontendLogoLink";
import * as FrontendSettingsContext from "@frontend/context/FrontendSettingsContext";
import * as LocaleContext from "@frontend/context/LocaleContext";
import useFrontendMenu from "@frontend/hooks/useFrontendMenu";
import useHeaderScrollState from "@frontend/hooks/useHeaderScrollState";
import useLanguageSwitcher from "@frontend/hooks/useLanguageSwitcher";
import useWishlist from "@frontend/hooks/useWishlist";

import customerPortalApi from "@customerPortal/api/axios";
import OrderSupport from "@customerPortal/components/OrderSupport";
import useCustomerAccountMenu from "@customerPortal/hooks/useCustomerAccountMenu";

// Loaded on first use, so the builder renderer stays out of the initial bundle (route pages are already lazy).
const PageSectionsRenderer = lazy(() => import("@frontend/components/builder/PageSectionsRenderer"));
// Module pages that are Page Builder pages (with their own fallback) render the host's BuilderPage and its cache.
const BuilderPage = lazy(() => import("@frontend/pages/BuilderPage"));

export const frontendSharedModules = {
    FrontendApi: frontendApi,
    FrontendSettingsContext,
    LocaleContext,
    PageSectionsRenderer,
    BuilderPage,
    RichTextContent,
    CustomerPortalApi: customerPortalApi,
    OrderSupport,
    CustomerAccountActions,
    CustomerHeaderBell,
    FrontendBrandLogo,
    FrontendFooterRegion,
    FrontendLink,
    FrontendLogoLink,
    useFrontendMenu,
    useHeaderScrollState,
    useCustomerAccountMenu,
    useLanguageSwitcher,
    useWishlist,
};
