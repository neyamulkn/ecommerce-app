import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import ActivityEventBadge from "@backend/components/activity/ActivityEventBadge";
import ActivityEventIcon from "@backend/components/activity/ActivityEventIcon";
import { activityActor, activityDayLabel, activityPresentation, labelizeActivity, normalizeActivityKind } from "@backend/components/activity/activityPresentation";
import DynamicIcon from "@backend/helpers/DynamicIcon";
import { cn } from "@backend/lib/utils";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

export default function ActivityTimeline({
    items = [],
    title = "Activity Timeline",
    description,
    emptyMessage = "No timeline activity yet.",
    moduleKey,
    group,
    type,
    itemKey,
    eventKey,
    filters,
    variant = "grouped",
    showHeader = true,
    showSummary = true,
    className = "",
}) {
    const normalizedItems = useMemo(() => normalizeItems(items), [items]);
    const scopedItems = useMemo(
        () => filterItems(normalizedItems, { moduleKey, group, type, itemKey, eventKey }),
        [normalizedItems, moduleKey, group, type, itemKey, eventKey],
    );
    const filterOptions = useMemo(() => buildFilters(scopedItems, filters), [scopedItems, filters]);
    const [activeFilter, setActiveFilter] = useState("all");
    const visibleItems = activeFilter === "all"
        ? scopedItems
        : scopedItems.filter((item) => item.kind === activeFilter || item.group === activeFilter || item.type === activeFilter);
    const groupedItems = useMemo(() => groupByDay(visibleItems), [visibleItems]);
    const latest = scopedItems[0];

    return (
        <section className={cn("rounded-md border bg-white", className)}>
            {showHeader ? (
                <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <DynamicIcon name="Activity" size={20} className="text-sky-600" />
                            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
                        </div>
                        {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
                    </div>
                    {showSummary ? (
                        <div className="grid grid-cols-2 gap-2 sm:flex">
                            <SummaryPill label="Activities" value={scopedItems.length} />
                            <SummaryPill label="Latest" value={latest ? formatDateTime(latest.at, null, "date") : "-"} />
                        </div>
                    ) : null}
                </div>
            ) : null}

            <div className="p-4">
                {filterOptions.length > 1 ? (
                    <div className="mb-4 flex flex-wrap gap-2">
                        {filterOptions.map((filter) => {
                            const isActive = activeFilter === filter.value;

                            return (
                                <button
                                    key={filter.value}
                                    type="button"
                                    title={`Show ${filter.label.toLowerCase()} activity`}
                                    className={cn(
                                        "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs transition",
                                        isActive
                                            ? "border-sky-200 bg-sky-50 font-semibold text-sky-700"
                                            : "border-slate-200 bg-white font-medium text-slate-600 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700",
                                    )}
                                    onClick={() => setActiveFilter(filter.value)}
                                >
                                    {filter.label}
                                    <span className={isActive ? "text-sky-500" : "text-slate-400"}>{filter.count}</span>
                                </button>
                            );
                        })}
                    </div>
                ) : null}

                {scopedItems.length === 0 ? <TimelineEmpty message={emptyMessage} /> : null}
                {scopedItems.length > 0 && visibleItems.length === 0 ? <TimelineEmpty message="No matching activity." /> : null}

                {variant === "compact" ? (
                    <div className="space-y-0">
                        {visibleItems.map((item, index) => (
                            <TimelineItem
                                compact
                                isLast={index === visibleItems.length - 1}
                                item={item}
                                key={item.id || `${item.eventKey}-${item.at}-${index}`}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="space-y-6">
                        {Object.entries(groupedItems).map(([day, rows]) => (
                            <div key={day} className="grid gap-4 lg:grid-cols-[160px_minmax(0,1fr)]">
                                <div className="lg:pt-1">
                                    <div className="sticky top-4 rounded-md border bg-slate-50 px-3 py-2">
                                        <div className="text-sm font-semibold text-slate-900">{day}</div>
                                        <div className="mt-0.5 text-xs text-slate-500">{rows.length} activities</div>
                                    </div>
                                </div>
                                <div className="relative space-y-4 before:absolute before:left-5 before:top-2 before:h-[calc(100%-1rem)] before:w-px before:bg-slate-200">
                                    {rows.map((item, index) => (
                                        <TimelineItem
                                            item={item}
                                            key={item.id || `${item.eventKey}-${item.at}-${index}`}
                                        />
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

function TimelineItem({ compact = false, isLast = false, item }) {
    const presentation = activityPresentation(item, "timeline");
    const note = item.data?.note || item.data?.reason || item.meta?.note || item.meta?.reason;
    const noteLabel = item.data?.reason || item.meta?.reason ? "Reason" : "Note";

    if (compact) {
        return (
            <div className="grid grid-cols-[32px_minmax(0,1fr)] gap-3">
                <div className="relative flex justify-center">
                    <ActivityEventIcon item={item} className="relative z-10 mt-1 size-8 rounded-full" size={15} />
                    {!isLast ? <span className="absolute left-1/2 top-9 h-[calc(100%-1rem)] w-px -translate-x-1/2 bg-slate-200" /> : null}
                </div>
                <div className="min-w-0 pb-4">
                    <div className="rounded-md border border-slate-100 bg-white px-3 py-2 shadow-sm">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-700">{item.title}</p>
                                <p className="mt-0.5 text-xs text-slate-400">{item.actor}, {formatDateTime(item.at)}</p>
                                {note ? <p className="mt-2 text-xs leading-5 text-slate-600"><span className="font-semibold">{noteLabel}:</span> {note}</p> : null}
                            </div>
                            <ActivityEventBadge label={item.kindLabel} tone={presentation.tone} />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <article className="relative pl-12">
            <ActivityEventIcon item={item} className="absolute left-0 top-1 z-10 size-10 bg-white shadow-sm" size={20} />
            <div className="rounded-md border bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                            <ActivityEventBadge label={item.kindLabel} tone={presentation.tone} />
                            {item.type ? <ActivityEventBadge label={labelizeActivity(item.type)} /> : null}
                            {item.relatedUrl && item.relatedLabel ? (
                                <Link
                                    to={item.relatedUrl}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                                >
                                    {item.relatedLabel}
                                    <DynamicIcon name="ArrowUpRight" size={13} />
                                </Link>
                            ) : null}
                        </div>
                        {item.description ? <p className="mt-2 line-clamp-3 text-sm text-slate-600">{item.description}</p> : null}
                    </div>
                </div>
                {note ? (
                    <div className="mt-3 rounded-md border border-sky-100 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                        <span className="font-semibold">Note:</span> {note}
                    </div>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-slate-400">
                    <span>{item.actor}</span>
                    <span className="size-1 rounded-full bg-slate-300" />
                    <span>{formatDateTime(item.at)}</span>
                    {item.eventKey ? (
                        <>
                            <span className="size-1 rounded-full bg-slate-300" />
                            <span>{item.eventKey}</span>
                        </>
                    ) : null}
                </div>
            </div>
        </article>
    );
}

function SummaryPill({ label, value }) {
    return (
        <div className="rounded-md border bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium uppercase text-slate-500">{label}</div>
            <div className="mt-0.5 text-sm font-semibold text-slate-900">{value}</div>
        </div>
    );
}

function TimelineEmpty({ message }) {
    return (
        <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
            <DynamicIcon name="CalendarClock" size={32} className="mx-auto text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-500">{message}</p>
        </div>
    );
}

function normalizeItems(items) {
    return [...(items || [])]
        .map((item) => {
            const data = item.data || item.meta || {};
            const group = item.group || data.group || "general";
            const type = item.type || data.type || "event";
            const eventKey = item.event_key || item.eventKey || item.event || type;
            const title = item.title || item.label || item.event || labelizeActivity(eventKey);
            const at = item.created_at || item.at || item.updated_at;
            const actor = activityActor(item);
            const kind = normalizeActivityKind({ ...item, group, type, eventKey, title });

            return {
                ...item,
                at,
                actor,
                data,
                description: item.description || item.detail || item.message || data.description,
                eventKey,
                group,
                kind,
                kindLabel: labelizeActivity(kind),
                moduleKey: item.module_key || item.moduleKey || data.module_key,
                relatedLabel: item.related_label || item.relatedLabel || item.reference,
                relatedUrl: item.related_url || item.relatedUrl,
                title,
                type,
            };
        })
        .filter((item) => item.at)
        .sort((a, b) => new Date(b.at) - new Date(a.at));
}

function filterItems(items, filters) {
    return items.filter((item) => {
        if (!matches(item.moduleKey, filters.moduleKey)) return false;
        if (!matches(item.group, filters.group)) return false;
        if (!matches(item.type, filters.type)) return false;
        if (!matches(item.key, filters.itemKey)) return false;
        if (!matches(item.eventKey, filters.eventKey)) return false;

        return true;
    });
}

function buildFilters(items, filters) {
    if (Array.isArray(filters) && filters.length > 0) {
        return filters.map((filter) => ({
            ...filter,
            count: filter.value === "all" ? items.length : items.filter((item) => item.kind === filter.value || item.group === filter.value || item.type === filter.value).length,
        })).filter((filter) => filter.value === "all" || filter.count > 0);
    }

    const counts = items.reduce((summary, item) => {
        summary[item.kind] = (summary[item.kind] || 0) + 1;

        return summary;
    }, {});

    return [
        { label: "All", value: "all", count: items.length },
        ...Object.entries(counts).map(([value, count]) => ({
            label: labelizeActivity(value),
            value,
            count,
        })),
    ];
}

function groupByDay(rows) {
    return rows.reduce((groups, row) => {
        const day = activityDayLabel(row.at);

        return {
            ...groups,
            [day]: [...(groups[day] || []), row],
        };
    }, {});
}

function matches(value, expected) {
    if (!expected || expected === "all") return true;
    if (Array.isArray(expected)) return expected.includes(value);

    return value === expected;
}
