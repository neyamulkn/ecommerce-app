import {
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Eye,
    Loader2,
    RefreshCw,
    Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { Skeleton } from "@backend/components/skeletons/skeleton";
import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import { useIsMobile } from "@backend/hooks/use-mobile";
import useCan from "@backend/hooks/useCan";
import { formatDate, formatDateTime, formatTime, getAdminCalendarDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import FollowUpContactCard from "../components/common/FollowUpContactCard";
import { hasClosedFollowUpResult, isFollowUpResolved, openFollowUpOutcomeModal } from "../components/common/FollowUpOutcomeModal";
import FollowUpResultModal from "../components/common/FollowUpResultModal";
import FollowUpViewToggle from "../components/common/FollowUpViewToggle";
import { crmMetaScopes, crmService } from "../services/crmService";
import { buildCrmOptions } from "../utils/crmFormHelpers";

const toneStyles = {
    amber: {
        dot: "bg-amber-500",
        badge: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
        event: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
    },
    sky: {
        dot: "bg-sky-500",
        badge: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300",
        event: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
    },
    emerald: {
        dot: "bg-emerald-500",
        badge: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
        event: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    },
    violet: {
        dot: "bg-violet-500",
        badge: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-300",
        event: "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
    },
    rose: {
        dot: "bg-rose-500",
        badge: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300",
        event: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
    },
    slate: {
        dot: "bg-slate-500",
        badge: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300",
        event: "bg-slate-50 text-slate-700 dark:bg-slate-900/60 dark:text-slate-300",
    },
};

export default function CRMCalendar() {
    const isMobile = useIsMobile();
    const [searchParams] = useSearchParams();
    const requestedView = searchParams.get("view");
    const view = ["month", "agenda"].includes(requestedView) ? requestedView : isMobile ? "agenda" : "month";
    const can = useCan();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [followUpStatuses, setFollowUpStatuses] = useState([]);
    const [followUpAssignees, setFollowUpAssignees] = useState([]);
    const [followUpMeta, setFollowUpMeta] = useState({});
    const [resultEvent, setResultEvent] = useState(null);
    const [activeFilter, setActiveFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(getAdminCalendarDate()));
    const [selectedDate, setSelectedDate] = useState(() => startOfDay(getAdminCalendarDate()));

    const load = (signal) => {
        setLoading(true);
        setLoadError(false);
        Promise.all([
            crmService.calendar({ month: toMonthValue(visibleMonth) }, { signal }),
            crmService.meta(crmMetaScopes.followUps),
        ])
            .then(([response, metaResponse]) => {
                if (signal?.aborted) return;

                setData(response.data?.data || {});
                const options = buildCrmOptions(metaResponse.data?.data || {});
                setFollowUpMeta(metaResponse.data?.data || {});

                setFollowUpStatuses(options.follow_up_status || []);
                setFollowUpAssignees(options.assigned_to || []);
            })
            .catch((error) => {
                if (!signal?.aborted && error.code !== "ERR_CANCELED") {
                    setLoadError(true);
                    toastNotify.error(
                        error.response?.data?.message || "Failed to load CRM calendar"
                    );
                }
            })
            .finally(() => {
                if (!signal?.aborted) setLoading(false);
            });
    };

    useEffect(() => {
        const controller = new AbortController();
        load(controller.signal);

        return () => controller.abort();
    }, [visibleMonth]);

    const calendar = data?.calendar_widget || data || {};
    const eventTypes = useMemo(() => normalizeEventTypes(calendar.event_types), [calendar]);
    const filters = useMemo(
        () => [
            { key: "all", label: "All" },
            ...eventTypes.map((type) => ({ key: type.key, label: type.label })),
            { key: "overdue", label: "Overdue" },
        ],
        [eventTypes]
    );

    useEffect(() => {
        if (!filters.some((filter) => filter.key === activeFilter)) {
            setActiveFilter("all");
        }
    }, [activeFilter, filters]);

    const items = useMemo(
        () => buildScheduleItems(calendar.events, eventTypes),
        [calendar.events, eventTypes]
    );
    const filteredItems = useMemo(() => {
        const term = search.trim().toLowerCase();

        return filterItems(items, activeFilter).filter((item) => {
            const searchable =
                `${item.title} ${item.related?.label || ""} ${item.contact?.phone || ""} ${item.contact?.email || ""}`.toLowerCase();

            return !term || searchable.includes(term);
        });
    }, [items, activeFilter, search]);
    const days = useMemo(() => calendarDays(visibleMonth), [visibleMonth]);
    const selectedItems = filteredItems.filter((item) => isSameDay(getAdminCalendarDate(item.at), selectedDate));
    const visibleMonthItems = filteredItems.filter((item) => {
        const date = getAdminCalendarDate(item.at);

        return (
            date.getFullYear() === visibleMonth.getFullYear() &&
            date.getMonth() === visibleMonth.getMonth()
        );
    });
    const monthLabel = formatDateTime(toDateKey(visibleMonth), "F Y", "date");
    const stats = calendarStats(visibleMonthItems);

    const completeEvent = (row) => {
        if (!row.completion) {
            return;
        }

        openFollowUpOutcomeModal({
            followUp: {
                ...row.completion.payload,
                ...row.followUp,
                id: row.id,
                status: row.status,
            },
            options: {
                follow_up_status: followUpStatuses,
                assigned_to: followUpAssignees,
            },
            onChanged: () => load(),
        });
    };

    if (loading && !data) {
        return (
            <div className="space-y-4 p-4 md:p-6">
                <Skeleton className="h-24 rounded-lg" />
                <div className="grid gap-4 md:grid-cols-4">
                    {[1, 2, 3, 4].map((item) => (
                        <Skeleton key={item} className="h-24 rounded-lg" />
                    ))}
                </div>
                <Skeleton className="h-96 rounded-lg" />
            </div>
        );
    }

    return (
        <div className="space-y-5 p-4 md:p-6">
            <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Calendar</h1>
                    <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                        View follow-ups, meetings, and scheduled activities in one place.
                    </p>
                </div>
            </header>

            <div className="grid gap-3 md:grid-cols-4">
                <StatCard label="Scheduled" value={stats.total} helper="Visible items" loading={loading} />
                <StatCard label="Today" value={stats.today} helper="Scheduled today" loading={loading} />
                <StatCard
                    label="Overdue"
                    value={stats.overdue}
                    helper="Pending past date"
                    tone="text-red-700"
                    loading={loading}
                />
                <StatCard
                    label="Selected Day"
                    value={selectedItems.length}
                    helper={formatDate(toDateKey(selectedDate))}
                    loading={loading}
                />
            </div>

            <div className="flex flex-col gap-3 rounded-xl border common-border-color bg-white p-3 shadow-sales-report dark:bg-cDarkView xl:flex-row xl:items-center xl:justify-between">
                <div className="self-start xl:self-auto"><FollowUpViewToggle active={view} /></div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center xl:justify-end">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search customer or event"
                            aria-label="Search CRM calendar"
                            className="h-9 w-full rounded-md border common-border-color bg-white pl-9 pr-3 text-sm outline-none focus:border-sky-500 dark:bg-cDarkView"
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {filters.map((filter) => (
                            <Button
                                key={filter.key}
                                type="button"
                                size="sm"
                                variant={activeFilter === filter.key ? "default" : "outline"}
                                aria-pressed={activeFilter === filter.key}
                                title={`Show ${filter.label}`}
                                onClick={() => setActiveFilter(filter.key)}
                            >
                                {filter.label}
                            </Button>
                        ))}
                    </div>
                </div>
            </div>

            {loadError ? (
                <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                        CRM calendar events could not be loaded. Try again when the connection is
                        ready.
                    </span>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={() => load()}
                    >
                        <RefreshCw /> Try again
                    </Button>
                </div>
            ) : null}

            <div className="relative grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_390px]" aria-busy={loading}>
                {loading ? (
                    <div className="absolute inset-0 z-20 flex items-start justify-center rounded-xl bg-white/70 pt-24 dark:bg-cDarkView/80" role="status">
                        <span className="flex items-center gap-2 rounded-lg border common-border-color bg-white px-4 py-2 text-sm text-muted-foreground shadow-sm dark:bg-cDarkView">
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            Loading schedule...
                        </span>
                    </div>
                ) : null}
                {view === "month" ? (
                    <MonthCalendar
                        days={days}
                        items={filteredItems}
                        month={visibleMonth}
                        monthLabel={monthLabel}
                        eventTypes={eventTypes}
                        loading={loading}
                        selectedDate={selectedDate}
                        onSelectDate={setSelectedDate}
                        onPreviousMonth={() => changeMonth(-1)}
                        onToday={goToday}
                        onNextMonth={() => changeMonth(1)}
                    />
                ) : (
                    <AgendaView
                        items={filteredItems}
                        month={visibleMonth}
                        monthLabel={monthLabel}
                        selectedDate={selectedDate}
                        loading={loading}
                        onSelectDate={setSelectedDate}
                        onPreviousMonth={() => changeMonth(-1)}
                        onToday={goToday}
                        onNextMonth={() => changeMonth(1)}
                    />
                )}
                <SchedulePanel
                    title={formatDateTime(toDateKey(selectedDate), "l M d", "date")}
                    rows={selectedItems}
                    empty="No CRM events on this date."
                    followUpStatuses={followUpStatuses}
                    canComplete={(row) =>
                        !loading && Boolean(row.completion?.permission && can(row.completion.permission))
                    }
                    onComplete={completeEvent}
                    canViewResult={!loading && can("crm-follow-ups")}
                    onViewResult={setResultEvent}
                />
            </div>
            <FollowUpResultModal
                followUp={resultEvent?.followUp}
                meta={followUpMeta}
                relatedRecord={resultEvent?.related?.label}
                onClose={() => setResultEvent(null)}
            />
        </div>
    );

    function changeMonth(offset) {
        const nextMonth = addMonths(visibleMonth, offset);
        setVisibleMonth(nextMonth);
        setSelectedDate(nextMonth);
    }

    function goToday() {
        const today = startOfDay(getAdminCalendarDate());
        setVisibleMonth(startOfMonth(today));
        setSelectedDate(today);
    }
}

function StatCard({ label, value, helper, tone = "text-foreground", loading = false }) {
    return (
        <div className="rounded-xl border common-border-color bg-white p-4 shadow-sales-report dark:bg-cDarkView">
            <div className="text-xs font-medium uppercase text-muted-foreground">{label}</div>
            <div className={`mt-2 text-2xl font-semibold ${tone}`}>
                {loading ? <Skeleton className="h-8 w-10" /> : value}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">{helper}</div>
        </div>
    );
}

function MonthCalendar({
    days,
    items,
    month,
    monthLabel,
    eventTypes,
    loading,
    selectedDate,
    onSelectDate,
    onPreviousMonth,
    onToday,
    onNextMonth,
}) {
    return (
        <div className="min-w-0 overflow-hidden rounded-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkView 2xl:sticky 2xl:top-4">
            <div className="flex flex-col gap-3 border-b common-border-color px-4 py-3 xl:flex-row xl:items-center xl:justify-between">
                <div>
                    <h2 className="text-base font-semibold text-foreground">{monthLabel}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        {eventTypes.map((type) => (
                            <LegendDot
                                key={type.key}
                                className={toneFor(type.tone).dot}
                                label={type.label}
                            />
                        ))}
                    </div>
                </div>
                <div className="flex flex-wrap gap-2 xl:justify-end">
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Previous month"
                        disabled={loading}
                        onClick={onPreviousMonth}
                    >
                        <ChevronLeft />
                        Prev
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Go to current month"
                        disabled={loading}
                        onClick={onToday}
                    >
                        Today
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Next month"
                        disabled={loading}
                        onClick={onNextMonth}
                    >
                        Next
                        <ChevronRight />
                    </Button>
                </div>
            </div>
            <div className="overflow-x-auto">
                <div className="w-full min-w-[420px] sm:min-w-0">
                    <div className="grid grid-cols-7 border-b common-border-color bg-slate-50 text-center text-xs font-medium uppercase text-muted-foreground dark:bg-cDarkGray">
                        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                            <div key={day} className="px-2 py-2">
                                {day}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7">
                        {days.map((date) => {
                            const dayItems = items.filter((item) => isSameDay(getAdminCalendarDate(item.at), date));
                            const muted = date.getMonth() !== month.getMonth();
                            const selected = isSameDay(date, selectedDate);

                            return (
                                <button
                                    key={date.toISOString()}
                                    type="button"
                                    title={`View ${formatDate(toDateKey(date))} events`}
                                    aria-pressed={selected}
                                    onClick={() => onSelectDate(startOfDay(date))}
                                    className={`min-h-[88px] min-w-0 border-b border-r common-border-color p-1.5 text-left transition hover:bg-sky-50 dark:hover:bg-cDarkGray 2xl:min-h-[100px] 2xl:p-2 ${muted ? "bg-slate-50 text-muted-foreground dark:bg-cDarkGray/50" : "bg-white dark:bg-cDarkView"} ${selected ? "ring-2 ring-inset ring-sky-500" : ""}`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span
                                            className={`inline-flex size-7 items-center justify-center rounded-full text-sm font-medium ${isToday(date) ? "bg-sky-600 text-white" : ""}`}
                                        >
                                            {date.getDate()}
                                        </span>
                                        {dayItems.length ? (
                                            <span className="text-xs text-muted-foreground">
                                                {dayItems.length}
                                            </span>
                                        ) : null}
                                    </div>
                                    <div className="mt-2 space-y-1">
                                        {dayItems.slice(0, 3).map((item) => (
                                            <div
                                                key={item.key}
                                                title={item.title}
                                                className={`truncate rounded px-2 py-1 text-xs ${item.eventClassName}`}
                                            >
                                                {item.title}
                                            </div>
                                        ))}
                                        {dayItems.length > 3 ? (
                                            <div className="text-xs text-muted-foreground">
                                                +{dayItems.length - 3} more
                                            </div>
                                        ) : null}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}

function AgendaView({
    items,
    month,
    monthLabel,
    selectedDate,
    loading,
    onSelectDate,
    onPreviousMonth,
    onToday,
    onNextMonth,
}) {
    const monthItems = items.filter((item) => {
        const date = getAdminCalendarDate(item.at);
        return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
    });
    const groups = Object.values(
        monthItems.reduce((result, item) => {
            const date = startOfDay(getAdminCalendarDate(item.at));
            const key = toDateKey(date);
            result[key] ||= { date, items: [] };
            result[key].items.push(item);
            return result;
        }, {})
    );

    return (
        <div className="overflow-hidden rounded-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkView 2xl:sticky 2xl:top-4">
            <div className="flex flex-col gap-3 border-b common-border-color px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-semibold text-foreground">{monthLabel} schedule</h2>
                <CalendarNavigation
                    onPreviousMonth={onPreviousMonth}
                    onToday={onToday}
                    onNextMonth={onNextMonth}
                    loading={loading}
                />
            </div>
            {groups.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                    No CRM events match these filters.
                </div>
            ) : (
                <div className="divide-y">
                    {groups.map((group) => (
                        <button
                            key={toDateKey(group.date)}
                            type="button"
                            onClick={() => onSelectDate(group.date)}
                            aria-pressed={isSameDay(group.date, selectedDate)}
                            className={`flex w-full gap-4 p-4 text-left transition hover:bg-sky-50 ${isSameDay(group.date, selectedDate) ? "bg-sky-50" : ""}`}
                        >
                            <div className="w-14 shrink-0 text-center">
                                <div className="text-xs font-medium uppercase text-muted-foreground">
                                    {formatDateTime(toDateKey(group.date), "D", "date")}
                                </div>
                                <div className="mt-1 text-xl font-semibold text-foreground">
                                    {group.date.getDate()}
                                </div>
                            </div>
                            <div className="min-w-0 flex-1 space-y-2">
                                {group.items.map((item) => (
                                    <div
                                        key={item.key}
                                        className={`flex min-w-0 items-center gap-2 rounded-md px-3 py-2 text-sm ${item.eventClassName}`}
                                    >
                                        <span
                                            className={`size-2 shrink-0 rounded-full ${item.dotClassName}`}
                                        />
                                        <span className="truncate font-medium">{item.title}</span>
                                        <span className="ml-auto shrink-0 text-xs">
                                            {item.allDay
                                                ? "All day"
                                                : formatTime(item.at)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function CalendarNavigation({ onPreviousMonth, onToday, onNextMonth, loading }) {
    return (
        <div className="flex gap-2">
            <Button
                type="button"
                size="sm"
                variant="outline"
                title="Previous month"
                disabled={loading}
                onClick={onPreviousMonth}
            >
                <ChevronLeft />
                <span className="sr-only">Previous month</span>
            </Button>
            <Button
                type="button"
                size="sm"
                variant="outline"
                title="Go to current month"
                disabled={loading}
                onClick={onToday}
            >
                Today
            </Button>
            <Button
                type="button"
                size="sm"
                variant="outline"
                title="Next month"
                disabled={loading}
                onClick={onNextMonth}
            >
                <ChevronRight />
                <span className="sr-only">Next month</span>
            </Button>
        </div>
    );
}

function LegendDot({ className, label }) {
    return (
        <span className="inline-flex items-center gap-1">
            <span className={`size-2 rounded-full ${className}`} />
            {label}
        </span>
    );
}

function SchedulePanel({ title, rows, empty, followUpStatuses, canComplete, onComplete, canViewResult, onViewResult }) {
    return (
        <div className="rounded-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkView 2xl:sticky 2xl:top-4 2xl:max-h-[calc(100vh-2rem)] 2xl:overflow-hidden">
            <div className="border-b common-border-color px-4 py-3">
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
            </div>
            <div className="divide-y common-border-color 2xl:max-h-[calc(100vh-5.5rem)] 2xl:overflow-y-auto">
                {rows.length === 0 ? (
                    <div className="p-5 text-sm text-muted-foreground">{empty}</div>
                ) : (
                    rows.map((row) => (
                        <EventCard
                            key={row.key}
                            row={row}
                            followUpStatuses={followUpStatuses}
                            canComplete={canComplete(row)}
                            onComplete={onComplete}
                            canViewResult={canViewResult}
                            onViewResult={onViewResult}
                        />
                    ))
                )}
            </div>
        </div>
    );
}

function EventCard({ row, followUpStatuses, canComplete, onComplete, canViewResult, onViewResult }) {
    const relatedUrl = row.viewUrl || relatedRoute(row.related);
    const closedResult = row.followUp
        ? hasClosedFollowUpResult(row.followUp, followUpStatuses)
        : isFollowUpResolved(row.status, followUpStatuses);
    const showComplete = canComplete && row.completion && !closedResult;
    const contactFollowUp = row.followUp || { related: row.related, contact: row.contact, assigned_staff: row.assignedStaff };
    const recordLabel = row.related?.entity === "lead" ? "View Lead" : row.related?.entity === "customer" ? "View Customer" : "View Record";

    return (
        <div className="p-4">
            <div className="flex gap-3">
                <div className={`mt-1 size-2 rounded-full ${row.dotClassName}`} />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="font-medium text-foreground">{row.title}</div>
                        <Badge variant="outline" className={row.badgeClassName}>
                            {row.type}
                        </Badge>
                        {row.priority ? (
                            <Badge
                                variant="outline"
                                className={priorityBadgeClassName(row.priority)}
                            >
                                {display(row.priority)}
                            </Badge>
                        ) : null}
                    </div>
                    <div className="mt-1 text-sm text-muted-foreground">
                        {row.allDay ? formatDate(row.at) : formatDateTime(row.at)}
                    </div>

                    <div className="mt-3">
                        <FollowUpContactCard followUp={contactFollowUp} showPurpose={Boolean(row.followUp)} showAssignee compact />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={statusBadgeClassName(row.status)}>
                            {display(row.status)}
                        </Badge>
                        {row.followUp?.metadata?.next_follow_up_id ? (
                            <span title="Next follow-up scheduled" className="text-xs text-muted-foreground">Next scheduled</span>
                        ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        {showComplete ? (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title={row.followUp ? "Update follow-up outcome and remarks" : `Add ${row.type.toLowerCase()} result`}
                                onClick={() => onComplete(row)}
                            >
                                <CheckCircle2 />
                                {row.followUp ? "Update Follow-up" : "Add Result"}
                            </Button>
                        ) : null}
                        {row.followUp && closedResult && canViewResult ? (
                            <Button type="button" size="sm" variant="outline" title="View follow-up details" onClick={() => onViewResult(row)}>
                                <Eye />
                                View Details
                            </Button>
                        ) : null}
                        {relatedUrl ? (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                title={recordLabel}
                                asChild
                            >
                                <Link to={relatedUrl}>
                                    <ExternalLink />
                                    {recordLabel}
                                </Link>
                            </Button>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
}

function normalizeEventTypes(types = []) {
    return types.map((type) => ({
        key: type.key,
        label: type.label,
        tone: toneStyles[type.tone] ? type.tone : "slate",
    }));
}

function buildScheduleItems(events = [], eventTypes = []) {
    const types = new Map(eventTypes.map((type) => [type.key, type]));

    return events
        .map((event) => {
            const type = types.get(event.type_key);
            const style = toneFor(type?.tone);

            return {
                key: event.key,
                id: event.id,
                typeKey: event.type_key,
                type: event.type_label || type?.label || "Event",
                title: event.title,
                at: event.at,
                allDay: Boolean(event.all_day),
                status: event.status,
                priority: event.priority,
                assignedStaff: event.assigned_staff,
                related: event.related,
                contact: event.contact,
                viewUrl: event.view_url,
                dotClassName: style.dot,
                badgeClassName: style.badge,
                eventClassName: style.event,
                completion: event.completion,
                followUp: event.follow_up,
            };
        })
        .filter((item) => item.at)
        .sort((left, right) => new Date(left.at).getTime() - new Date(right.at).getTime());
}

function toneFor(tone) {
    return toneStyles[tone] || toneStyles.slate;
}

function filterItems(items, activeFilter) {
    if (activeFilter === "all") {
        return items;
    }

    if (activeFilter === "overdue") {
        return items.filter((item) => isOverdue(item));
    }

    return items.filter((item) => item.typeKey === activeFilter);
}

function calendarStats(items) {
    return {
        total: items.length,
        today: items.filter((item) => isToday(item.at)).length,
        overdue: items.filter((item) => isOverdue(item)).length,
    };
}

function isOverdue(item) {
    const overdueStatuses = [
        "pending",
        "open",
        "draft",
        "in_progress",
        "waiting",
        "missed",
        "at_risk",
    ];

    if (!item?.at || !overdueStatuses.includes(item.status)) {
        return false;
    }

    return getAdminCalendarDate(item.at).getTime() < startOfDay(getAdminCalendarDate()).getTime();
}

function relatedRoute(related) {
    if (!related?.entity || !related?.id) {
        return null;
    }

    if (related.entity === "lead") {
        return `/admin/crm/leads/${related.id}`;
    }

    if (related.entity === "customer") {
        return `/admin/customers/${related.id}/profile`;
    }

    return null;
}

function calendarDays(month) {
    const first = startOfMonth(month);
    const start = addDays(first, -first.getDay());

    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

function startOfMonth(value) {
    return new Date(value.getFullYear(), value.getMonth(), 1);
}

function startOfDay(value) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function addDays(value, days) {
    const next = new Date(value);
    next.setDate(next.getDate() + days);
    return next;
}

function addMonths(value, months) {
    return new Date(value.getFullYear(), value.getMonth() + months, 1);
}

function toMonthValue(value) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
}

function toDateKey(value) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function isSameDay(left, right) {
    if (!left || !right) return false;

    const leftDate = left instanceof Date ? left : new Date(left);
    const rightDate = right instanceof Date ? right : new Date(right);

    return (
        leftDate.getFullYear() === rightDate.getFullYear() &&
        leftDate.getMonth() === rightDate.getMonth() &&
        leftDate.getDate() === rightDate.getDate()
    );
}

function isToday(value) {
    if (!value) return false;

    const date = getAdminCalendarDate(value);
    const today = getAdminCalendarDate();

    return (
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate()
    );
}

function display(value) {
    if (value === null || value === undefined || value === "") return "-";
    return String(value)
        .replace(/_/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusBadgeClassName(value) {
    if (["completed", "closed", "accepted", "converted", "active", "confirmed"].includes(value)) {
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
    }

    if (["in_progress", "contacted", "sent", "waiting", "open", "draft"].includes(value)) {
        return "border-sky-200 bg-sky-50 text-sky-700";
    }

    if (value === "pending") {
        return "border-amber-200 bg-amber-50 text-amber-700";
    }

    if (["missed", "expired"].includes(value)) {
        return "border-amber-200 bg-amber-50 text-amber-700";
    }

    if (["cancelled", "rejected", "blocked", "lost", "at_risk"].includes(value)) {
        return "border-red-200 bg-red-50 text-red-700";
    }

    return "border-slate-200 bg-slate-50 text-slate-700";
}

function priorityBadgeClassName(value) {
    if (["urgent", "high"].includes(value)) {
        return "border-red-200 bg-red-50 text-red-700";
    }

    if (value === "medium") {
        return "border-amber-200 bg-amber-50 text-amber-700";
    }

    return "border-slate-200 bg-slate-50 text-slate-700";
}
