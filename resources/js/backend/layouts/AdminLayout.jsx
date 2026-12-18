import { useEffect, useRef, useState } from "react";
import { Outlet } from "react-router-dom";

import { SidebarInset, SidebarProvider } from "@backend/components/ui/sidebar";
import { UpdateSummaryProvider } from "@backend/contexts/UpdateSummaryContext";
import { AppSidebar, SidebarMenusProvider } from "@backend/layouts/partials/AppSidebar";
import { SiteHeader } from "@backend/layouts/partials/SiteHeader";

/** Height of the sticky top bar area, which grows when a section shows its tabs row. */
function useMeasuredHeight() {
    const ref = useRef(null);
    const [height, setHeight] = useState(null);

    useEffect(() => {
        const element = ref.current;

        if (!element || typeof ResizeObserver === "undefined") {
            return undefined;
        }

        const observer = new ResizeObserver(([entry]) => {
            setHeight(Math.round(entry.target.getBoundingClientRect().height));
        });
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    return [ref, height];
}

export default function AdminLayout() {
    const [headerRef, headerHeight] = useMeasuredHeight();

    return (
        <UpdateSummaryProvider>
            <SidebarMenusProvider>
                {/* --header-height = the top bar plus the gap above it: where sticky page titles stop.
                    The classes are the starting value; the measured height takes over once known. */}
                <SidebarProvider
                    className="[--header-height:76px] md:[--header-height:84px]"
                    style={headerHeight ? { "--header-height": `${headerHeight}px` } : undefined}
                >
                    <AppSidebar />

                    <SidebarInset className="min-w-0">
                        {/* The top bar stays in view; the page colour behind it hides content scrolling underneath. */}
                        <div ref={headerRef} className="sticky top-0 z-40 bg-background px-3 pt-3 md:px-5 md:pt-5">
                            <SiteHeader />
                        </div>

                        <div className="w-full flex-1 p-3 md:p-5">
                            <Outlet />
                        </div>
                    </SidebarInset>
                </SidebarProvider>
            </SidebarMenusProvider>
        </UpdateSummaryProvider>
    );
}
