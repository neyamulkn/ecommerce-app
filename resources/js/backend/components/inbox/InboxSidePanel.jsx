import { ChevronLeft, ChevronRight, PanelRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { cn } from "@backend/lib/utils";

import InboxDetailsPanel from "./InboxDetailsPanel";
import InboxEmptyState from "./InboxEmptyState";

export default function InboxSidePanel({
    className,
    collapsed = false,
    detailsProps = {},
    extensions = [],
    item,
    onCollapsedChange,
    onItemChange,
    renderDetails,
    source,
}) {
    const tabs = useMemo(() => [
        { id: "details", label: "Details" },
        ...extensions.filter((tab) => tab?.id && tab?.label),
    ], [extensions]);
    const [activeTab, setActiveTab] = useState("details");

    useEffect(() => {
        if (!tabs.some((tab) => tab.id === activeTab)) setActiveTab("details");
    }, [activeTab, tabs]);

    if (collapsed) {
        return (
            <aside className={cn("flex min-h-0 flex-col items-center border-l border-slate-200 bg-white py-3 dark:border-slate-800 dark:bg-cDarkView", className)}>
                <button type="button" title="Open details" onClick={() => onCollapsedChange?.(false)} className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-cPrimary700"><ChevronLeft size={17} /></button>
                <PanelRight size={17} className="mt-4 text-slate-300" />
            </aside>
        );
    }

    const active = tabs.find((tab) => tab.id === activeTab) || tabs[0];

    return (
        <aside className={cn("flex min-h-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-cDarkView", className)}>
            <div className="flex h-12 shrink-0 items-center border-b border-slate-200 px-2 dark:border-slate-800">
                <div className="flex min-w-0 flex-1 overflow-x-auto">
                    {tabs.map((tab) => <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={cn("relative shrink-0 px-3 py-4 text-xs font-semibold", activeTab === tab.id ? "text-cPrimary700" : "text-slate-500 hover:text-slate-800")}>{tab.label}{activeTab === tab.id ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-cPrimary600" /> : null}</button>)}
                </div>
                {onCollapsedChange ? <button type="button" title="Collapse details" onClick={() => onCollapsedChange(true)} className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><ChevronRight size={16} /></button> : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
                {!item ? <InboxEmptyState label="Select a conversation to view details." /> : active.id === "details"
                    ? (renderDetails
                        ? renderDetails({ item, onItemChange, source })
                        : <InboxDetailsPanel {...detailsProps} className="h-full" item={item} source={source} onItemChange={onItemChange} />)
                    : active.render?.({ item, onItemChange, source })}
            </div>
        </aside>
    );
}
