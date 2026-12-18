import { Inbox, Mail, MessageCircle, Search, Ticket } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";

import InboxEmptyState from "./InboxEmptyState";
import { sourceLabel, timeAgo } from "./inboxFormatters";
import InboxLoadingState from "./InboxLoadingState";

const sourceIcons = { enquiries: Mail, conversations: MessageCircle, "support-tickets": Ticket };
const defaultStatusTabs = [
    { value: "", label: "All" },
    { value: "open", label: "Open" },
    { value: "pending", label: "Pending" },
    { value: "closed", label: "Closed" },
];

export default function InboxQueuePanel({
    className,
    classNames = {},
    display,
    emptyLabel = "No conversations match this queue.",
    header,
    items = [],
    loading = false,
    lockedSource = false,
    meta = {},
    onLoadMore,
    onSearch,
    onSearchChange,
    onSelect,
    onSourceChange,
    onStatusChange,
    renderItem,
    search = "",
    searchPlaceholder = "Search conversations",
    selectedId,
    selectedSource = "",
    sources = [],
    status = "",
    statusTabs = defaultStatusTabs,
    title = "Inbox",
}) {
    const view = { header: true, search: true, sourceFilter: true, statusTabs: true, ...(display || {}) };
    const showFilters = (view.sourceFilter && !lockedSource) || view.search;

    return (
        <aside className={cn("min-h-0 flex-col border-r border-slate-200 dark:border-slate-800", className)}>
            <div className={cn("border-b border-slate-200 dark:border-slate-800", classNames.header)}>
                {header || (view.header ? (
                    <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
                        <div className="flex items-center gap-2"><Inbox className="size-5 text-cPrimary600" /><h1 className="font-bold text-slate-900 dark:text-white">{title}</h1>{items.length ? <span className="rounded-full bg-cPrimary600 px-2 py-0.5 text-[10px] font-bold text-white">{items.length}{meta.has_more ? "+" : ""}</span> : null}</div>
                    </div>
                ) : null)}
                {view.statusTabs ? <div className={cn("flex border-b border-slate-100 px-2 dark:border-slate-800", classNames.statusTabs)}>
                    {statusTabs.map((tab) => <button key={tab.label} type="button" onClick={() => onStatusChange?.(tab.value)} className={`relative flex-1 px-2 py-2.5 text-xs font-semibold ${status === tab.value ? "text-cPrimary700" : "text-slate-500"}`}>{tab.label}{tab.count != null ? <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px]">{tab.count}</span> : null}{status === tab.value ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-cPrimary600" /> : null}</button>)}
                </div> : null}
                {showFilters ? <div className={cn("space-y-2 p-3", classNames.filters)}>
                    {view.sourceFilter && !lockedSource ? <select value={selectedSource} onChange={(event) => onSourceChange?.(event.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-cDarkBody"><option value="">All sources</option>{sources.map((source) => <option key={source.key} value={source.key}>{source.label}</option>)}</select> : null}
                    {view.search ? <form onSubmit={(event) => { event.preventDefault(); onSearch?.(); }} className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => onSearchChange?.(event.target.value)} placeholder={searchPlaceholder} maxLength={150} className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-cPrimary500 dark:border-slate-700 dark:bg-cDarkBody" /></form> : null}
                </div> : null}
            </div>
            <div className={cn("flex-1 overflow-y-auto", classNames.list)}>
                {loading && items.length === 0 ? <InboxLoadingState label="Loading inbox..." /> : null}
                {!loading && items.length === 0 ? <InboxEmptyState label={emptyLabel} /> : null}
                {items.map((item) => renderItem
                    ? <div key={item.id} className="contents">{renderItem({ active: item.id === selectedId, item, onSelect })}</div>
                    : <InboxQueueItem key={item.id} active={item.id === selectedId} item={item} onClick={() => onSelect?.(item)} />)}
            </div>
            {items.length ? <footer className={cn("flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-3 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-cDarkView", classNames.footer)}><span>Loaded {items.length} conversation{items.length === 1 ? "" : "s"}</span>{meta.next_cursor ? <Button variant="outline" size="sm" disabled={loading} onClick={onLoadMore}>{loading ? "Loading..." : "Load older"}</Button> : <span className="font-medium text-slate-400">End of queue</span>}</footer> : null}
        </aside>
    );
}

export function InboxQueueItem({ active, className, item, onClick }) {
    const primary = item.sources?.find((source) => source.is_primary) || item.sources?.[0];
    const Icon = sourceIcons[primary?.provider] || MessageCircle;
    const priority = String(item.priority || "normal").toLowerCase();

    return (
        <button type="button" onClick={onClick} className={cn("w-full border-b border-l-[3px] border-b-slate-100 px-3.5 py-3 text-left transition", active ? "border-l-cPrimary600 bg-cPrimary50/70" : "border-l-transparent hover:bg-slate-50", className)}>
            <div className="flex items-start gap-3">
                <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500"><Icon size={15} />{item.unread_count ? <span className="absolute -right-0.5 -top-0.5 grid min-h-4 min-w-4 place-items-center rounded-full border-2 border-white bg-cPrimary600 px-0.5 text-[8px] font-bold text-white">{item.unread_count > 9 ? "9+" : item.unread_count}</span> : null}</span>
                <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2"><strong className="truncate text-sm text-slate-800">{item.contact?.name || "Unknown customer"}</strong><time className="shrink-0 text-[10px] text-slate-400">{timeAgo(item.last_activity_at)}</time></span>
                    <span className="mt-0.5 block truncate text-xs font-semibold text-slate-700">{item.subject}</span>
                    <span className="mt-1 block truncate text-xs text-slate-500">{item.preview || "No message preview"}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5"><QueueBadge className="bg-sky-50 text-sky-700">{sourceLabel(item.status)}</QueueBadge>{priority !== "normal" ? <QueueBadge className={priority === "urgent" || priority === "high" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}>{sourceLabel(priority)}</QueueBadge> : null}<span className="ml-auto truncate text-[10px] font-medium text-slate-400">{sourceLabel(primary?.channel || primary?.provider)}</span></span>
                </span>
            </div>
        </button>
    );
}

function QueueBadge({ children, className }) {
    return <span className={cn("rounded-full px-2 py-0.5 text-[9px] font-semibold", className)}>{children}</span>;
}