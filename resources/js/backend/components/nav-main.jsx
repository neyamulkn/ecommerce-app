import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@backend/components/ui/collapsible";
import {
    SidebarGroup,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from "@backend/components/ui/sidebar";

import DynamicIcon from "../helpers/DynamicIcon";

function menuKey(item, index) {
    if (item?.id) {
        return item.id;
    }

    return `${item?.url || "#"}:${item?.title || "menu-item"}:${index}`;
}

function groupMenusBySidebarGroup(items = []) {
    const menuItems = Array.isArray(items) ? items : [];

    // If backend already returns grouped data:
    // [{ title: "DASHBOARD", items: [...] }]
    const alreadyGrouped = menuItems.every(
        (item) => item && Array.isArray(item.items) && !item.url && !item.icon && !item.page
    );

    if (alreadyGrouped) {
        return menuItems.map((group, index) => ({
            id: group.id || group.title || `group-${index}`,
            title: group.title || group.label,
            items: Array.isArray(group.items) ? group.items : [],
        }));
    }

    // If backend returns flat/tree menus:
    // [{ title: "Dashboard", sidebar_group: "DASHBOARD", items: [...] }]
    const groups = new Map();

    menuItems.forEach((item) => {
        const groupTitle = item.sidebar_group || item.group;

        if (!groups.has(groupTitle)) {
            groups.set(groupTitle, {
                id: groupTitle,
                title: groupTitle,
                items: [],
            });
        }

        groups.get(groupTitle).items.push(item);
    });

    return Array.from(groups.values());
}

/** The one menu item for the current page: the closest match wins, so /admin/ecommerce/products/settings is not also /admin/ecommerce/products. */
export function findActiveUrl(groups, pathname, search) {
    const current = pathname.replace(/\/+$/, "");
    const params = new URLSearchParams(search);
    const matches = (url) => {
        const [rawPath, query] = url.split("?");
        const path = rawPath.replace(/\/+$/, "");
        const onPage = current === path || (path !== "/admin" && current.startsWith(`${path}/`));

        return onPage && [...new URLSearchParams(query)].every(([key, value]) => params.get(key) === value);
    };
    const urls = [];
    const collect = (items = []) =>
        items.forEach((item) => {
            if (item.url && item.url !== "#" && !item.external) urls.push(item.url);
            collect(item.items);
        });

    groups.forEach((group) => collect(group.items));

    return urls.filter(matches).sort((a, b) => b.length - a.length)[0] || null;
}

export const containsUrl = (item, url) =>
    Boolean(url) && (item.items || []).some((child) => child.url === url || containsUrl(child, url));

/** A menu whose pages show as tabs under the top bar instead of opening in the sidebar. */
export const opensAsTabs = (item) =>
    item?.submenu_layout === "tabs" && Array.isArray(item.items) && item.items.length > 0;

/** Where a tabs menu's sidebar link goes: its first page. */
const firstPageUrl = (item) => {
    for (const child of item.items || []) {
        if (child.url && child.url !== "#") return child.url;

        const nested = firstPageUrl(child);
        if (nested) return nested;
    }

    return item.url || "#";
};

/** A group opens by itself when the current page is inside it, and can still be closed by hand. */
function useMenuOpen(item, activeUrl) {
    const hasCurrentPage = containsUrl(item, activeUrl);
    const [open, setOpen] = useState(hasCurrentPage);

    useEffect(() => {
        if (hasCurrentPage) setOpen(true);
    }, [hasCurrentPage]);

    return [open, setOpen];
}

/** The menu button passes its look, active state and tooltip through props, so they all go on to the link. */
function SidebarNavLink({ item, children, onClick, ...props }) {
    const { setOpenMobile } = useSidebar();

    if (item.external) {
        return (
            <a href={item.url || "#"} title={item.title} onClick={onClick} {...props}>
                {children}
            </a>
        );
    }

    return (
        <Link
            to={item.url || "#"}
            title={item.title}
            onClick={(event) => {
                onClick?.(event);
                setOpenMobile(false);
            }}
            {...props}
        >
            {children}
        </Link>
    );
}

/** The icon sits on a small tile; the tile takes the sidebar colour when the current page is inside its group. */
function NavIcon({ name, highlighted = false }) {
    return (
        <span
            className={`flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-300 in-data-[active=true]:bg-black/10 ${
                highlighted
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "bg-sidebar-foreground/8"
            }`}
        >
            <DynamicIcon name={name} size={16} strokeWidth={1.7} />
        </span>
    );
}

const navLabelClass = "min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden";
const navCaretClass = "ml-auto size-[15px]! opacity-50 transition-transform duration-300";

function NavSubItem({ item, activeUrl }) {
    const childItems = Array.isArray(item.items) ? item.items : [];
    const hasChildren = childItems.length > 0;
    const [open, setOpen] = useMenuOpen(item, activeUrl);

    // One link here; its pages are reached from the tabs under the top bar.
    if (opensAsTabs(item)) {
        return (
            <SidebarMenuSubItem>
                <SidebarMenuSubButton asChild isActive={containsUrl(item, activeUrl)}>
                    <SidebarNavLink item={{ ...item, url: firstPageUrl(item), external: false }}>
                        <span>{item.title}</span>
                    </SidebarNavLink>
                </SidebarMenuSubButton>
            </SidebarMenuSubItem>
        );
    }

    if (!hasChildren) {
        return (
            <SidebarMenuSubItem>
                <SidebarMenuSubButton asChild isActive={item.url === activeUrl}>
                    <SidebarNavLink item={item}>
                        <span>{item.title}</span>
                    </SidebarNavLink>
                </SidebarMenuSubButton>
            </SidebarMenuSubItem>
        );
    }

    return (
        <Collapsible asChild open={open} onOpenChange={setOpen} className="group/sub-collapsible">
            <SidebarMenuSubItem>
                <CollapsibleTrigger asChild>
                    <SidebarMenuSubButton title={item.title}>
                        <span>{item.title}</span>
                        <ChevronDown className={`${navCaretClass} group-data-[state=open]/sub-collapsible:rotate-180`} />
                    </SidebarMenuSubButton>
                </CollapsibleTrigger>

                <CollapsibleContent>
                    <SidebarMenuSub>
                        {childItems.map((childItem, childIndex) => (
                            <NavSubItem
                                key={menuKey(childItem, childIndex)}
                                item={childItem}
                                activeUrl={activeUrl}
                            />
                        ))}
                    </SidebarMenuSub>
                </CollapsibleContent>
            </SidebarMenuSubItem>
        </Collapsible>
    );
}

function NavMainItem({ item, index, activeUrl }) {
    const childItems = Array.isArray(item.items) ? item.items : [];
    const hasChildren = childItems.length > 0;
    const { state, isMobile, setOpen: setSidebarOpen } = useSidebar();
    const [open, setOpen] = useMenuOpen(item, activeUrl);
    const iconsOnly = state === "collapsed" && !isMobile;
    const hasCurrentPage = containsUrl(item, activeUrl);

    // One link in the sidebar; its pages are reached from the tabs under the top bar.
    if (opensAsTabs(item)) {
        return (
            <SidebarMenuItem key={menuKey(item, index)}>
                <SidebarMenuButton asChild tooltip={item.title} isActive={hasCurrentPage}>
                    <SidebarNavLink item={{ ...item, url: firstPageUrl(item), external: false }}>
                        <NavIcon name={item.icon} />
                        <span className={navLabelClass}>{item.title}</span>
                    </SidebarNavLink>
                </SidebarMenuButton>
            </SidebarMenuItem>
        );
    }

    if (!hasChildren) {
        return (
            <SidebarMenuItem key={menuKey(item, index)}>
                <SidebarMenuButton asChild tooltip={item.title} isActive={item.url === activeUrl}>
                    <SidebarNavLink item={item}>
                        <NavIcon name={item.icon} />
                        <span className={navLabelClass}>{item.title}</span>
                    </SidebarNavLink>
                </SidebarMenuButton>
            </SidebarMenuItem>
        );
    }

    return (
        <Collapsible
            key={menuKey(item, index)}
            asChild
            open={open}
            onOpenChange={(next) => {
                // With icons only there is no room for the list: open the sidebar and show it.
                if (iconsOnly) setSidebarOpen(true);
                setOpen(iconsOnly || next);
            }}
            className="group/collapsible"
        >
            <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                        tooltip={item.title}
                        isActive={iconsOnly && hasCurrentPage}
                        className={hasCurrentPage ? "font-semibold text-sidebar-foreground" : ""}
                    >
                        <NavIcon name={item.icon} highlighted={hasCurrentPage && !iconsOnly} />
                        <span className={navLabelClass}>{item.title}</span>
                        <ChevronDown className={`${navCaretClass} group-data-[collapsible=icon]:hidden group-data-[state=open]/collapsible:rotate-180`} />
                    </SidebarMenuButton>
                </CollapsibleTrigger>

                <CollapsibleContent>
                    <SidebarMenuSub>
                        {childItems.map((subItem, subIndex) => (
                            <NavSubItem
                                key={menuKey(subItem, subIndex)}
                                item={subItem}
                                activeUrl={activeUrl}
                            />
                        ))}
                    </SidebarMenuSub>
                </CollapsibleContent>
            </SidebarMenuItem>
        </Collapsible>
    );
}

export function NavMain({ items = [] }) {
    const { pathname, search } = useLocation();
    const groups = useMemo(() => groupMenusBySidebarGroup(items), [items]);
    const activeUrl = useMemo(() => findActiveUrl(groups, pathname, search), [groups, pathname, search]);

    return (
        <>
            {groups.map((group, groupIndex) => (
                <SidebarGroup key={group.id || group.title || `group-${groupIndex}`} className="group-data-[collapsible=icon]:px-0">
                    {group.title && (
                        <div className="flex h-8 items-end px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap text-sidebar-foreground/45 group-data-[collapsible=icon]:hidden">
                            {group.title}
                        </div>
                    )}
                    {/* With icons only, a thin line keeps the groups apart. */}
                    {groupIndex > 0 && (
                        <div className="mx-3.5 my-2 hidden h-px bg-sidebar-foreground/12 group-data-[collapsible=icon]:block" />
                    )}

                    <SidebarMenu className="gap-1 group-data-[collapsible=icon]:items-center">
                        {(group.items || []).map((item, index) => (
                            <NavMainItem
                                key={menuKey(item, index)}
                                item={item}
                                index={index}
                                activeUrl={activeUrl}
                            />
                        ))}
                    </SidebarMenu>
                </SidebarGroup>
            ))}
        </>
    );
}
