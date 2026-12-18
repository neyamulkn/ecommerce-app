import { useState } from "react";

import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import { cn } from "@backend/lib/utils";

export default function SettingsTabs({
    items = [],
    value,
    defaultValue,
    onValueChange,
    orientation = "horizontal",
    className,
    listClassName,
    triggerClassName,
    contentClassName,
    children,
}) {
    const [internalValue, setInternalValue] = useState(defaultValue || items[0]?.value || "");
    const activeTab = value ?? internalValue;
    const isVertical = orientation === "vertical";

    const changeTab = (nextTab) => {
        if (value === undefined) {
            setInternalValue(nextTab);
        }

        onValueChange?.(nextTab);
    };

    return (
        <TabsPage
            tabs={items}
            activeTab={activeTab}
            setActiveTab={changeTab}
            orientation={orientation}
            className={cn(
                children &&
                    isVertical &&
                    "!flex !flex-col gap-5 lg:!grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start",
                className
            )}
            listClassName={cn(
                !isVertical && "sticky top-32 z-30 bg-white/95 backdrop-blur lg:top-20",
                listClassName
            )}
            asideClassName={isVertical ? "lg:static" : undefined}
            triggerClassName={triggerClassName}
            contentClassName={contentClassName}
        >
            {children}
        </TabsPage>
    );
}

export { TabsContent as SettingsTabsContent };
