import { PanelLeftIcon } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import api from "@backend/api/axios";
import { NavMain } from "@backend/components/nav-main";
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuSkeleton,
    useSidebar,
} from "@backend/components/ui/sidebar";
import { useAuth } from "@backend/contexts/AuthContext";
import { useSiteSetting } from "@backend/helpers/SiteSettings";

const SIDEBAR_CACHE_KEY = "sidebar_menus";
export const SIDEBAR_REFRESH_EVENT = "backend:sidebar-refresh";

function normalizeSidebarMenus(menus) {
    if (!Array.isArray(menus)) {
        return [];
    }

    return menus
        .filter((menu) => menu && typeof menu === "object")
        .map((menu) => ({
            ...menu,
            items: Array.isArray(menu.items) ? menu.items : [],
        }));
}

export function readSidebarCache() {
    if (typeof window === "undefined") {
        return null;
    }

    try {
        const cached = JSON.parse(window.localStorage.getItem(SIDEBAR_CACHE_KEY) || "null");

        if (!cached || !Array.isArray(cached.menus) || !cached.version) {
            return null;
        }

        return {
            ...cached,
            menus: normalizeSidebarMenus(cached.menus),
        };
    } catch {
        return null;
    }
}

function writeSidebarCache(menus, version) {
    if (typeof window === "undefined" || !version) {
        return;
    }

    window.localStorage.setItem(
        SIDEBAR_CACHE_KEY,
        JSON.stringify({ menus: normalizeSidebarMenus(menus), version })
    );
}

const SidebarMenusContext = createContext({ menus: [], loading: true });

/** The admin's menus, loaded once and shared by the sidebar and the top bar's section tabs. */
export function useSidebarMenus() {
    return useContext(SidebarMenusContext);
}

export function SidebarMenusProvider({ children }) {
    const [menus, setMenus] = useState(readSidebarCache()?.menus || []);
    const [loading, setLoading] = useState(readSidebarCache()?.menus ? false : true);

    useEffect(() => {
        const fetchData = async (forceRefresh = false) => {
            const cached = readSidebarCache();

            try {
                const response = await api.get("/sidebar-data");
                const latestMenus = normalizeSidebarMenus(response.data?.menus);
                const latestVersion = response.data?.cache_version;

                if (forceRefresh || !cached || cached.version !== latestVersion) {
                    setMenus(latestMenus);
                    writeSidebarCache(latestMenus, latestVersion);
                } else {
                    setMenus(cached.menus);
                }
            } catch (error) {
                console.error("Failed to load sidebar data:", error);
                // Fallback to cached data if available
                if (cached) {
                    setMenus(cached.menus);
                }
            } finally {
                setLoading(false);
            }
        };

        fetchData();

        const handleSidebarRefresh = () => {
            setLoading(true);
            fetchData(true);
        };

        window.addEventListener(SIDEBAR_REFRESH_EVENT, handleSidebarRefresh);

        return () => {
            window.removeEventListener(SIDEBAR_REFRESH_EVENT, handleSidebarRefresh);
        };
    }, []);

    const value = useMemo(() => ({ menus, loading }), [menus, loading]);

    return <SidebarMenusContext.Provider value={value}>{children}</SidebarMenusContext.Provider>;
}

export function AppSidebar({ ...props }) {
    const { menus, loading } = useSidebarMenus();
    const { user } = useAuth();
    const { state, isMobile, toggleSidebar } = useSidebar();
    const sidebarLogo = useSiteSetting("branding_settings.admin_sidebar_logo", "");
    const adminLogo = useSiteSetting("branding_settings.admin_logo", "");
    const mainLogo = useSiteSetting("branding_settings.main_logo", "");
    const logo = adminLogo || mainLogo || "/assets/images/logo/main-logo.svg";
    const collapseLabel = state === "collapsed" ? "Expand menu" : "Collapse menu";

    return (
        <Sidebar collapsible="icon" variant="floating" {...props}>
            {/* A light sidebar logo sits straight on the dark panel and uses the full width; otherwise the
                admin logo keeps the white plate it was designed for. With icons only there is no room. */}
            <SidebarHeader className="flex-row items-center gap-2.5 px-3 pt-5 pb-3 group-data-[collapsible=icon]:hidden">
                {sidebarLogo ? (
                    <Link to="/admin" title="Dashboard" className="flex h-10 min-w-0 flex-1 items-center px-2">
                        <img
                            src={sidebarLogo}
                            alt="Admin logo"
                            className="max-h-7 w-auto max-w-[80%] object-contain"
                        />
                    </Link>
                ) : (
                    <Link
                        to="/admin"
                        title="Dashboard"
                        className="flex h-10 min-w-0 items-center rounded-xl bg-white px-3"
                    >
                        <img src={logo} alt="Admin logo" className="max-h-7 w-auto max-w-full object-contain" />
                    </Link>
                )}
                {user?.role && !sidebarLogo ? (
                    <span className="ml-auto max-w-24 shrink-0 truncate rounded-full bg-sidebar-foreground/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-sidebar-foreground">
                        {user.role}
                    </span>
                ) : null}
            </SidebarHeader>
            <SidebarContent className="scrollbar-hover px-3 pb-1 group-data-[collapsible=icon]:pt-4">
                {loading ? (
                    <SidebarMenu className="gap-1">
                        {Array.from({ length: 6 }, (_, index) => (
                            <SidebarMenuSkeleton key={index} showIcon />
                        ))}
                    </SidebarMenu>
                ) : (
                    <NavMain items={menus} />
                )}
            </SidebarContent>
            {/* On phones the menu is a slide-in panel, so there is nothing to collapse. */}
            {isMobile ? null : (
                <SidebarFooter className="px-3 pt-0 pb-3">
                    <button
                        type="button"
                        title={collapseLabel}
                        aria-label={collapseLabel}
                        onClick={toggleSidebar}
                        className="flex h-11 w-full items-center gap-3 border-t border-sidebar-border px-2.5 text-sm font-medium whitespace-nowrap text-sidebar-foreground/55 transition-colors duration-300 hover:text-sidebar-foreground group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
                    >
                        <span className="flex size-7 shrink-0 items-center justify-center">
                            <PanelLeftIcon className="size-[18px] group-data-[collapsible=icon]:-scale-x-100" />
                        </span>
                        <span className="group-data-[collapsible=icon]:hidden">Collapse menu</span>
                    </button>
                </SidebarFooter>
            )}
        </Sidebar>
    );
}
