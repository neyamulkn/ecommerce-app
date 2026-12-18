import { Globe, LogOut, Store } from "lucide-react";
import { createElement } from "react";
import { Link, useLocation } from "react-router-dom";

import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarInset,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    SidebarProvider,
    SidebarRail,
    SidebarTrigger,
} from "@backend/components/ui/sidebar";

import "@backend/assets/styles/app.css";
import DynamicIcon from "@backend/helpers/DynamicIcon";

import { sellerNavigation } from "./sellerNavigation";
import useSellerCan from "./useSellerCan";

export default function SellerLayout({ seller, onLogout, children }) {
    const { pathname } = useLocation();
    const can = useSellerCan();
    const moduleNavigation = (seller.navigation || []).flatMap((item) =>
        item.slug === "seller-workspace" ? item.children || [] : [item]
    );
    const navigation = [...sellerNavigation, ...moduleNavigation]
        .map((item) => item.children
            ? { ...item, children: item.children.filter((child) => can(child.permission)) }
            : item)
        .filter((item) => item.children ? item.children.length > 0 : can(item.permission));

    const MenuIcon = ({ icon }) => typeof icon === "string"
        ? <DynamicIcon name={icon} className="size-4" />
        : createElement(icon);

    const switchWorkspace = async (event) => {
        const sellerId = Number(event.target.value);
        if (!sellerId || sellerId === Number(seller.id)) return;
        await import("./sellerApi").then(({ sellerApi }) => sellerApi.switchWorkspace(sellerId));
        window.location.assign("/seller");
    };

    return (
        <SidebarProvider style={{ "--sidebar-width": "264px", "--header-height": "64px" }}>
            <header className="fixed inset-x-0 top-0 z-50 flex h-(--header-height) items-center border-b border-border bg-background/95 px-4 backdrop-blur-sm lg:px-6">
                <div className="flex w-62 items-center justify-between gap-3">
                    <Link
                        to="/seller"
                        className="flex min-w-0 items-center gap-2 font-bold text-foreground"
                    >
                        <Store className="size-6 shrink-0 text-primary" />
                        <span className="truncate">Seller Portal</span>
                    </Link>
                    <SidebarTrigger title="Toggle sidebar" />
                </div>
                <div className="ml-auto flex items-center gap-4">
                    <a
                        href="/"
                        target="_blank"
                        rel="noreferrer"
                        title="Visit website"
                        className="text-muted-foreground hover:text-foreground"
                    >
                        <Globe className="size-5" />
                    </a>
                    {(seller.workspaces || []).length > 1 ? (
                        <select
                            value={seller.id}
                            onChange={switchWorkspace}
                            title="Switch seller workspace"
                            className="hidden max-w-52 rounded-lg border border-border bg-background px-2 py-1.5 text-sm font-medium sm:block"
                        >
                            {seller.workspaces.map((workspace) => (
                                <option key={workspace.id} value={workspace.id}>
                                    {workspace.display_name}
                                </option>
                            ))}
                        </select>
                    ) : (
                        <span className="hidden max-w-48 truncate text-sm font-medium text-foreground sm:block">
                            {seller.display_name}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={onLogout}
                        title="Sign out"
                        className="text-sm font-semibold text-muted-foreground hover:text-red-600"
                    >
                        Sign out
                    </button>
                </div>
            </header>
            <div className="flex min-h-svh w-full" style={{ paddingTop: "var(--header-height)" }}>
                <Sidebar
                    collapsible="icon"
                    style={{
                        top: "var(--header-height)",
                        height: "calc(100svh - var(--header-height))",
                    }}
                >
                    <SidebarContent className="p-4">
                        <SidebarGroup>
                            <SidebarGroupLabel>Seller workspace</SidebarGroupLabel>
                            <SidebarMenu>
                                {navigation.map(({ label, href, icon, children: items }) => (
                                    <SidebarMenuItem key={href || label}>
                                        {items ? (
                                            <>
                                                <SidebarMenuButton
                                                    isActive={items.some((item) => pathname.startsWith(item.href))}
                                                    tooltip={label}
                                                >
                                                    <MenuIcon icon={icon} />
                                                    <span>{label}</span>
                                                </SidebarMenuButton>
                                                <SidebarMenuSub>
                                                    {items.map((item) => (
                                                        <SidebarMenuSubItem key={item.href}>
                                                            <SidebarMenuSubButton asChild isActive={pathname.startsWith(item.href)}>
                                                                <Link to={item.href} title={item.label}>
                                                                    <MenuIcon icon={item.icon} />
                                                                    <span>{item.label}</span>
                                                                </Link>
                                                            </SidebarMenuSubButton>
                                                        </SidebarMenuSubItem>
                                                    ))}
                                                </SidebarMenuSub>
                                            </>
                                        ) : (
                                            <SidebarMenuButton
                                                asChild
                                                isActive={href === "/seller" ? pathname === href : pathname.startsWith(href)}
                                                tooltip={label}
                                            >
                                                <Link to={href} title={label}>
                                                    <MenuIcon icon={icon} />
                                                    <span>{label}</span>
                                                </Link>
                                            </SidebarMenuButton>
                                        )}
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroup>
                    </SidebarContent>
                    <SidebarFooter className="border-t border-border p-4">
                        <div className="mb-2 truncate px-2 text-xs text-muted-foreground">
                            {seller.user.email}
                        </div>
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <SidebarMenuButton onClick={onLogout} title="Sign out">
                                    <LogOut />
                                    <span>Sign out</span>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarFooter>
                    <SidebarRail />
                </Sidebar>
                <SidebarInset className="flex min-w-0 flex-1 flex-col">
                    <main className="flex-1 bg-slate-50">
                        <div className="mx-auto w-full px-6 py-6 sm:px-8 sm:py-8">{children}</div>
                    </main>
                </SidebarInset>
            </div>
        </SidebarProvider>
    );
}
