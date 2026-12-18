import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";

import { containsUrl, findActiveUrl, opensAsTabs } from "@backend/components/nav-main";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import { useSidebarMenus } from "@backend/layouts/partials/AppSidebar";

/** Every menu, including those inside groups that the sidebar API returns already grouped. */
function flattenRootMenus(menus = []) {
    return menus.flatMap((menu) =>
        Array.isArray(menu.items) && !menu.url && !menu.icon && !menu.page ? menu.items : [menu]
    );
}

/** The innermost tabs menu holding the current page, at any depth (Products at the top, Blogs inside Website & CMS). */
function findTabsSection(items, url) {
    for (const item of items) {
        const inner = findTabsSection(item.items || [], url);

        if (inner) return inner;
        if (opensAsTabs(item) && containsUrl(item, url)) return item;
    }

    return null;
}

/**
 * Second row of the top bar: the pages of the current section, for sections whose sidebar entry
 * is a single link (submenu_layout "tabs", e.g. Products or Blogs). Renders nothing elsewhere.
 */
export default function SectionTabs() {
    const { menus } = useSidebarMenus();
    const { pathname, search } = useLocation();

    const { section, activeUrl } = useMemo(() => {
        const roots = flattenRootMenus(menus);
        const url = findActiveUrl([{ items: roots }], pathname, search);

        return {
            section: findTabsSection(roots, url),
            activeUrl: url,
        };
    }, [menus, pathname, search]);

    if (!section) {
        return null;
    }

    const pages = section.items.filter((page) => page.url && page.url !== "#");

    return (
        <nav
            aria-label={`${section.title} pages`}
            className="flex items-center gap-1 overflow-x-auto border-t px-2 py-2 [scrollbar-width:none] sm:px-3 [&::-webkit-scrollbar]:hidden"
        >
            {pages.map((page) => {
                const current = page.url === activeUrl;
                const className = `inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors duration-300 ${
                    current
                        ? "bg-muted font-semibold text-foreground"
                        : "font-medium text-foreground/75 hover:bg-background hover:text-foreground"
                }`;
                const content = (
                    <>
                        <DynamicIcon
                            name={page.icon}
                            size={17}
                            strokeWidth={1.7}
                            className={current ? "text-foreground" : "text-muted-foreground"}
                        />
                        {page.title}
                    </>
                );

                return page.external ? (
                    <a key={page.id || page.url} href={page.url} title={page.title} className={className}>
                        {content}
                    </a>
                ) : (
                    <Link
                        key={page.id || page.url}
                        to={page.url}
                        title={page.title}
                        aria-current={current ? "page" : undefined}
                        className={className}
                    >
                        {content}
                    </Link>
                );
            })}
        </nav>
    );
}
