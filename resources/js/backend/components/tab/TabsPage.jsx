import { useCallback, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";

import { Tabs as BaseTabs, TabsContent, TabsList, TabsTrigger } from "@backend/components/ui/tabs";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import { cn } from "@backend/lib/utils";

const listClassByVariant = {
    horizontal: "scrollbar-hide h-auto w-full justify-start gap-0 overflow-x-auto rounded-xl border border-slate-200 bg-white px-2 py-0 shadow-sm",
    vertical: "flex h-auto w-full flex-col items-stretch gap-1 bg-transparent p-0",
};

const triggerClassByVariant = {
    horizontal: [
        "group relative h-12 min-w-[108px] flex-1 justify-center rounded-none border-0 bg-transparent px-4 py-2 text-center text-sm font-medium text-slate-500 shadow-none transition-colors duration-150",
        "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-center after:scale-x-0 after:rounded-full after:bg-cPrimary600 after:transition-transform after:duration-200 after:content-['']",
        "hover:bg-slate-50/80 hover:text-slate-900",
        "data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-cPageTitle data-[state=active]:shadow-none data-[state=active]:after:scale-x-100",
    ].join(" "),
    vertical: [
        "group h-auto min-h-10 w-full flex-none justify-start rounded-md border border-transparent bg-transparent px-3 py-2 text-left text-cGray500 shadow-none transition",
        "hover:border-cPrimary100 hover:bg-white hover:text-cPageTitle",
        "data-[state=active]:border-cPrimary200 data-[state=active]:bg-white data-[state=active]:text-cPrimary700 data-[state=active]:shadow-sm",
    ].join(" "),
};

const EMPTY_ALIASES = {};

export default function TabsPage({
    tabs = [],
    activeTab,
    setActiveTab,
    orientation = "horizontal",
    className = "",
    listClassName = "",
    triggerClassName = "",
    asideClassName = "",
    contentClassName = "",
    showIcons,
    urlParam = "",
    urlAliases = EMPTY_ALIASES,
    children,
}) {
    const [searchParams, setSearchParams] = useSearchParams();
    const isVertical = orientation === "vertical";
    const displayIcons = showIcons ?? true;
    const tabValues = useMemo(() => tabs.map((tab) => tab.value), [tabs]);
    const isKnownTab = useCallback((value) => tabValues.includes(value), [tabValues]);
    const setActiveTabRef = useRef(setActiveTab);

    useEffect(() => {
        setActiveTabRef.current = setActiveTab;
    }, [setActiveTab]);

    useEffect(() => {
        if (tabValues.length && !isKnownTab(activeTab)) {
            setActiveTab(tabValues[0]);
        }
    }, [activeTab, isKnownTab, setActiveTab, tabValues]);

    useEffect(() => {
        if (!urlParam) {
            return;
        }

        const tabFromUrl = searchParams.get(urlParam);
        const defaultTab = tabValues[0];

        if (!tabFromUrl) {
            if (defaultTab) {
                setActiveTabRef.current(defaultTab);
            }
            return;
        }

        const normalizedTab = urlAliases[tabFromUrl] || tabFromUrl;

        if (isKnownTab(normalizedTab)) {
            setActiveTabRef.current(normalizedTab);

            if (normalizedTab !== tabFromUrl) {
                setSearchParams((currentParams) => {
                    const nextParams = new URLSearchParams(currentParams);
                    nextParams.set(urlParam, normalizedTab);
                    return nextParams;
                }, { replace: true });
            }

            return;
        }

        setSearchParams((currentParams) => {
            const nextParams = new URLSearchParams(currentParams);
            nextParams.delete(urlParam);
            return nextParams;
        }, { replace: true });

        if (defaultTab) {
            setActiveTabRef.current(defaultTab);
        }
    }, [isKnownTab, searchParams, setSearchParams, tabValues, urlAliases, urlParam]);

    const changeTab = useCallback((nextTab) => {
        setActiveTab(nextTab);

        if (!urlParam) {
            return;
        }

        setSearchParams((currentParams) => {
            const nextParams = new URLSearchParams(currentParams);
            if (nextTab === tabs[0]?.value) {
                nextParams.delete(urlParam);
            } else {
                nextParams.set(urlParam, nextTab);
            }
            return nextParams;
        }, { replace: true });
    }, [setActiveTab, setSearchParams, tabs, urlParam]);

    const tabList = (
        <TabsList className={cn(listClassByVariant[orientation] || listClassByVariant.horizontal, listClassName)}>
            {tabs.map((tab) => (
                <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    title={tab.title || tab.label}
                    className={cn(
                        triggerClassByVariant[orientation] || triggerClassByVariant.horizontal,
                        triggerClassName,
                        tab.triggerClassName
                    )}
                >
                    {displayIcons ? <TabIcon icon={tab.icon} boxed={isVertical} /> : null}
                    <span className="min-w-0">
                        <span className={cn("block truncate text-sm", isVertical ? "font-semibold" : "font-medium group-data-[state=active]:font-semibold")}>{tab.label || tab.title}</span>
                        {isVertical && tab.description ? (
                            <span className="mt-0.5 block truncate text-xs font-normal text-cGray400 group-data-[state=active]:text-cPrimary500">
                                {tab.description}
                            </span>
                        ) : null}
                    </span>
                    {tab.badge ? <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">{tab.badge}</span> : null}
                </TabsTrigger>
            ))}
        </TabsList>
    );

    return (
        <BaseTabs
            value={activeTab}
            onValueChange={changeTab}
            orientation={orientation}
            className={cn(isVertical ? "contents" : "space-y-6", className)}
        >
            {isVertical ? (
                <aside className={cn("h-full rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm lg:sticky lg:top-4 lg:self-start", asideClassName)}>
                    {tabList}
                </aside>
            ) : tabList}

            {children ? <div className={cn("min-w-0", contentClassName)}>{children}</div> : null}
        </BaseTabs>
    );
}

function TabIcon({ icon, boxed = false }) {
    if (!icon) {
        return null;
    }

    const wrapperClassName = boxed
        ? "flex size-7 shrink-0 items-center justify-center rounded-md bg-white text-cGray400 ring-1 ring-cGray200 transition group-data-[state=active]:bg-cPrimary50 group-data-[state=active]:text-cPrimary600 group-data-[state=active]:ring-cPrimary100"
        : "flex size-5 shrink-0 items-center justify-center text-slate-400 transition-colors group-hover:text-slate-600 group-data-[state=active]:text-cPrimary600";

    if (typeof icon === "string") {
        return (
            <span className={wrapperClassName}>
                <DynamicIcon name={icon} size={15} />
            </span>
        );
    }

    const Icon = icon;
    return (
        <span className={wrapperClassName}>
            <Icon className="size-4" />
        </span>
    );
}

function TabsPageContent({ className, ...props }) {
    return <TabsContent className={cn("mt-0 space-y-6", className)} {...props} />;
}

export { TabsPageContent as TabsContent };
