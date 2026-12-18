import { ChevronRight, Menu } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";

import CommonTitle from "@/backend/components/CommonTitle";

import PageTitle from "@backend/components/PageTitle";
import { Skeleton } from "@backend/components/skeletons/skeleton";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@backend/components/ui/sheet";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import Forbidden from "@backend/pages/Forbidden";

import NavItem from "./components/SettingSidebar";
import { settingsTabItems } from "./tabValues/settingsTabItems";

const tabSlug = (name = "") => String(name).toLowerCase().replaceAll("_", "-");

function SettingPageContent() {
    const can = useCan();
    // Website look (Theme, Header & Footer, SEO) lives on the Theme Settings page instead.
    const visibleTabItems = useMemo(
        () => settingsTabItems.filter((item) => !item.themeTab && can(item.permission || "settings")),
        [can]
    );
    const [searchParams, setSearchParams] = useSearchParams();
    const movedTab = settingsTabItems.find(
        (item) => item.themeTab && tabSlug(item.name) === searchParams.get("tab")
    );
    const [contentLoading, setContentLoading] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const tabParam = searchParams.get("tab") || tabSlug(visibleTabItems[0]?.name);
    const activeTab = useMemo(() => {
        return (
            visibleTabItems.find((item) => tabSlug(item.name) === tabParam) || visibleTabItems[0]
        );
    }, [tabParam, visibleTabItems]);

    const ActiveTabIcon = activeTab?.icon;

    const selectTab = useCallback(
        (item) => {
            if (item?.name === activeTab?.name) {
                return;
            }

            setContentLoading(true);
            setSearchParams({ tab: tabSlug(item.name) });
        },
        [activeTab, setSearchParams]
    );

    useEffect(() => {
        if (!contentLoading) {
            return undefined;
        }

        const timer = window.setTimeout(() => setContentLoading(false), 150);
        return () => window.clearTimeout(timer);
    }, [activeTab, contentLoading]);

    const memoizedTabItems = useMemo(() => {
        return visibleTabItems.map((item, index) => (
            <div key={`${item.link}-${index}`}>
                <NavItem
                    icon={item.icon}
                    onClick={() => selectTab(item)}
                    isActive={item?.name === activeTab?.name}
                    title={item.label}
                />
            </div>
        ));
    }, [activeTab, selectTab, visibleTabItems]);

    // Old links such as /settings?tab=themes keep working.
    if (movedTab) {
        return <Navigate to={ROUTES.themeSettings(movedTab.themeTab)} replace />;
    }

    if (!activeTab) {
        return <Forbidden />;
    }

    return (
        <div>
            <PageTitle>{activeTab.label} Settings</PageTitle>
            <CommonTitle title="Settings" />
            <div className="card">
                <div className="sticky top-(--header-height) z-40 flex h-16 items-center border-b border-cGray200 bg-white/95 px-3 backdrop-blur lg:hidden">
                    <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                        <SheetTrigger asChild>
                            <button
                                type="button"
                                title="Open settings menu"
                                className="flex h-11 w-full items-center gap-3 rounded-lg border border-cGray200 bg-white px-3 text-left text-sm font-medium text-cPageTitle shadow-sm transition hover:border-cPrimary200 hover:bg-cPrimary50"
                            >
                                <Menu size={19} className="shrink-0 text-cPrimary600" />
                                <span className="min-w-0 flex-1 truncate">
                                    {activeTab.label} Settings
                                </span>
                                <ChevronRight size={17} className="shrink-0 text-cGray400" />
                            </button>
                        </SheetTrigger>

                        <SheetContent side="left" className="w-[86vw] max-w-sm gap-0 bg-white p-0">
                            <SheetHeader className="border-b border-cGray200 px-5 py-4 text-left">
                                <SheetTitle className="text-lg text-cPageTitle">
                                    Settings menu
                                </SheetTitle>
                                <SheetDescription>
                                    Choose the section you want to manage.
                                </SheetDescription>
                            </SheetHeader>

                            <nav
                                aria-label="Settings sections"
                                className="min-h-0 flex-1 overflow-y-auto p-3"
                            >
                                <div className="flex flex-col gap-1.5">
                                    {visibleTabItems.map((item) => {
                                        const ItemIcon = item.icon;
                                        const isActive = item.name === activeTab?.name;

                                        return (
                                            <button
                                                key={item.name}
                                                type="button"
                                                title={`${item.label} settings`}
                                                aria-current={isActive ? "page" : undefined}
                                                onClick={() => {
                                                    setMobileMenuOpen(false);
                                                    selectTab(item);
                                                }}
                                                className={`flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition ${
                                                    isActive
                                                        ? "border-cPrimary200 bg-cPrimary50 text-cPrimary700"
                                                        : "border-transparent bg-white text-body hover:border-cGray200 hover:bg-cGray50 hover:text-cPrimary700"
                                                }`}
                                            >
                                                {ItemIcon && (
                                                    <ItemIcon
                                                        size={18}
                                                        className="shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                )}
                                                <span className="min-w-0 flex-1">{item.label}</span>
                                                {isActive && (
                                                    <span className="h-2 w-2 shrink-0 rounded-full bg-cPrimary600" />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </nav>
                        </SheetContent>
                    </Sheet>
                </div>
                {/* Use h-[calc(100vh-OFFSET)] — adjust OFFSET to match your header height */}
                <div className="grid grid-cols-1 lg:grid-cols-11">
                    {/* LEFT SIDEBAR — fixed, no scroll */}
                    <aside className="sticky top-20 hidden max-h-[calc(100vh-6rem)] self-start flex-col gap-4 overflow-hidden border-r border-cGray200 p-4 pr-4 lg:col-span-2 lg:flex">
                        <div className="relative shrink-0 overflow-hidden rounded-lg bg-cPrimary50 p-4">
                            <div className="relative text-cPageTitle">
                                <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] backdrop-blur-sm">
                                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                                    System Live
                                </span>
                                <h1 className="text-md font-semibold tracking-[-0.02em]">
                                    Site Settings
                                </h1>
                                <p className="mt-1 text-xs text-body">
                                    Manage workspace controls with a polished, modern experience.
                                </p>
                            </div>
                        </div>

                        <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto">
                            <div className="flex flex-col gap-2">{memoizedTabItems}</div>
                        </div>
                    </aside>

                    {/* RIGHT PANEL — scrollable */}
                    <aside className="col-span-1 flex min-w-0 flex-col lg:col-span-9">
                        {/* Sticky header — does NOT scroll */}
                        <header className="flex shrink-0 items-center justify-between border-b px-4 py-3">
                            <div>
                                <h6 className="flex items-center gap-2 text-lg font-medium text-cPageTitle sm:text-xl">
                                    {ActiveTabIcon && (
                                        <span className="flex p-1 items-center justify-center rounded-lg bg-cPrimary50 text-cPrimary600">
                                            <ActiveTabIcon size={18} />
                                        </span>
                                    )}
                                    <span>{activeTab.label} Settings</span>
                                </h6>
                                <p className="text-sm text-body">{activeTab.desc}</p>
                            </div>
                        </header>

                        {/* Scrollable content area */}
                        <div className="min-w-0 flex-1 p-3 sm:p-6">
                            <div key={activeTab.name}>
                                {contentLoading ? <SettingsTabSkeleton /> : activeTab.component}
                            </div>
                        </div>
                    </aside>
                </div>
            </div>
        </div>
    );
}

function SettingsTabSkeleton() {
    return (
        <div className="space-y-5">
            <Skeleton className="h-20 w-full rounded-lg" />
            <div className="rounded-lg border bg-white p-4">
                <div className="space-y-3">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-4 w-80 max-w-full" />
                </div>
                <div className="mt-6 space-y-3">
                    {Array.from({ length: 5 }).map((_, index) => (
                        <Skeleton key={index} className="h-11 w-full rounded-md" />
                    ))}
                </div>
            </div>
        </div>
    );
}

export default function SettingPage() {
    return <SettingPageContent />;
}
