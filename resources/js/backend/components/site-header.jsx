import { Globe } from "lucide-react";

import NotificationDropdown from "@backend/components/notification/NotificationDropdown";
import { Separator } from "@backend/components/ui/separator";
import { SidebarTrigger } from "@backend/components/ui/sidebar";

import UserDropdown from "./ui/custom/UserDropdown";

export function SiteHeader() {
    return (
        <header className="flex h-(--header-height) fixed block w-full bg-white z-50 top-0 left-0 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
            <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
                <div className="flex w-62 justify-between items-center">
                    <img src="/assets/images/logo/main-logo.svg" alt="Ecommerce ERP" width={120} />
                    <SidebarTrigger className="-ml-1" />
                </div>
                <Separator
                    orientation="vertical"
                    className="mx-2 data-[orientation=vertical]:h-4"
                />
                <a
                    href="/"
                    target="_blank"
                    className="text-base font-medium text-gray-600 hover:text-gray-900 transition"
                >
                    <Globe className="w-5 " />
                </a>
                <div className="ml-auto flex items-center gap-1">
                    <div className="text-gray-600 hover:text-gray-900 transition">
                        <NotificationDropdown size={20} />
                    </div>
                    <UserDropdown />
                </div>
            </div>
        </header>
    );
}
