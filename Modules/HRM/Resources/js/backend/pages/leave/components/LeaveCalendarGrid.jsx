import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import Avatar from "@backend/components/common/Avatar";
import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState } from "../../../components/PageChrome";
import { hrmService, MONTH_NAMES } from "../../../services/hrmService";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ROWS_PER_PAGE = 8;

const LEAVE_COLOR_PALETTE = [
    { pill: "border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-800", dot: "bg-gradient-to-br from-emerald-500 to-teal-400" },
    { pill: "border-rose-200 bg-gradient-to-r from-rose-50 to-pink-50 text-rose-800", dot: "bg-gradient-to-br from-rose-500 to-pink-400" },
    { pill: "border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 text-amber-800", dot: "bg-gradient-to-br from-amber-500 to-orange-400" },
    { pill: "border-sky-200 bg-gradient-to-r from-sky-50 to-cyan-50 text-sky-800", dot: "bg-gradient-to-br from-sky-500 to-cyan-400" },
    { pill: "border-violet-200 bg-gradient-to-r from-violet-50 to-purple-50 text-violet-800", dot: "bg-gradient-to-br from-violet-500 to-purple-400" },
    { pill: "border-orange-200 bg-gradient-to-r from-orange-50 to-red-50 text-orange-800", dot: "bg-gradient-to-br from-orange-500 to-red-400" },
    { pill: "border-cyan-200 bg-gradient-to-r from-cyan-50 to-blue-50 text-cyan-800", dot: "bg-gradient-to-br from-cyan-500 to-blue-400" },
    { pill: "border-lime-200 bg-gradient-to-r from-lime-50 to-green-50 text-lime-800", dot: "bg-gradient-to-br from-lime-500 to-green-400" },
];

function localMidnight(input) {
    const d = new Date(input);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
}

function dayDiff(a, b) {
    return Math.round((localMidnight(a) - localMidnight(b)) / 86_400_000);
}

function toDateInput(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isSameDay(a, b) {
    return dayDiff(a, b) === 0;
}

function startOfWeek(date) {
    const d = localMidnight(date);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    return addDays(d, diff);
}

export default function LeaveCalendarGrid() {
    const [view, setView] = useState("day"); // 'employee' | 'day'
    const [windowStart, setWindowStart] = useState(() => startOfWeek(new Date()));
    const [dayViewMonth, setDayViewMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
    const [selectedDay, setSelectedDay] = useState(() => localMidnight(new Date()));
    const [employeeId, setEmployeeId] = useState("");
    const [selectedEmployee, setSelectedEmployee] = useState(null);
    const [leaveTypes, setLeaveTypes] = useState([]);
    const [entries, setEntries] = useState([]);
    const [loadingEntries, setLoadingEntries] = useState(true);
    const [page, setPage] = useState(1);

    const windowDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(windowStart, i)), [windowStart]);
    const windowEnd = windowDays[6];
    const today = useMemo(() => localMidnight(new Date()), []);

    const dayGrid = useMemo(() => {
        const first = new Date(dayViewMonth.getFullYear(), dayViewMonth.getMonth(), 1);
        const last = new Date(dayViewMonth.getFullYear(), dayViewMonth.getMonth() + 1, 0);
        const gridStart = addDays(first, -first.getDay());
        const gridEnd = addDays(last, 6 - last.getDay());
        const totalDays = dayDiff(gridEnd, gridStart) + 1;
        return { gridStart, gridEnd, days: Array.from({ length: totalDays }, (_, i) => addDays(gridStart, i)) };
    }, [dayViewMonth]);

    useEffect(() => {
        hrmService.leaveTypes.list().then((r) => setLeaveTypes(r.data?.data || [])).catch(() => {});
    }, []);

    useEffect(() => {
        setLoadingEntries(true);
        const range = view === "day"
            ? { start: toDateInput(dayGrid.gridStart), end: toDateInput(dayGrid.gridEnd) }
            : { start: toDateInput(windowStart), end: toDateInput(windowEnd) };
        hrmService.leaveRequests
            .calendar({ ...range, employee_id: employeeId || undefined })
            .then((response) => setEntries(response.data?.data || []))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load leave calendar"))
            .finally(() => setLoadingEntries(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, windowStart, dayGrid, employeeId]);

    useEffect(() => { setPage(1); }, [employeeId]);

    const rows = useMemo(() => {
        if (employeeId) {
            const match = selectedEmployee || entries.find((entry) => String(entry.employee?.id) === String(employeeId))?.employee;
            return match ? [match] : [];
        }

        return Array.from(new Map(entries.filter((entry) => entry.employee?.id).map((entry) => [entry.employee.id, entry.employee])).values())
            .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    }, [entries, employeeId, selectedEmployee]);

    const totalPages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
    const pageRows = rows.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

    const shiftWindow = (days) => setWindowStart((current) => addDays(current, days));

    // Jumping to day 1 of the target month, then snapping to that week's Monday,
    // can land the window start *before* day 1 (whenever day 1 isn't itself a
    // Monday) — occasionally landing exactly back on the current week, making
    // "next/previous month" appear to do nothing. Nudge by a further week
    // whenever the snap didn't actually move the window in the requested direction.
    const jumpMonth = (delta) => {
        setWindowStart((current) => {
            const target = startOfWeek(new Date(current.getFullYear(), current.getMonth() + delta, 1));
            if (delta > 0 && target <= current) return addDays(target, 7);
            if (delta < 0 && target >= current) return addDays(target, -7);
            return target;
        });
    };

    const monthLabel = `${MONTH_NAMES[windowStart.getMonth()]} ${windowStart.getFullYear()}`;
    const dayViewMonthLabel = `${MONTH_NAMES[dayViewMonth.getMonth()]} ${dayViewMonth.getFullYear()}`;

    const goPrev = () => (view === "day" ? setDayViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1)) : jumpMonth(-1));
    const goNext = () => (view === "day" ? setDayViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1)) : jumpMonth(1));
    const goToday = () => {
        const now = new Date();
        if (view === "day") {
            setDayViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
            setSelectedDay(localMidnight(now));
        } else {
            setWindowStart(startOfWeek(now));
        }
    };

    const colorFor = (leaveTypeId) => {
        const idx = leaveTypes.findIndex((t) => t.id === leaveTypeId);
        return LEAVE_COLOR_PALETTE[(idx >= 0 ? idx : 0) % LEAVE_COLOR_PALETTE.length];
    };

    const blocksFor = (employee) => {
        return entries
            .filter((entry) => entry.employee?.id === employee.id)
            .map((entry) => {
                const start = Math.max(0, dayDiff(entry.start_date, windowStart));
                const end = Math.min(6, dayDiff(entry.end_date, windowStart));
                if (end < start || start > 6 || end < 0) return null;
                return { entry, colStart: start, colSpan: end - start + 1 };
            })
            .filter(Boolean);
    };

    const entriesForDay = (day) => {
        return entries
            .filter((entry) => dayDiff(entry.start_date, day) <= 0 && dayDiff(entry.end_date, day) >= 0)
            .sort((a, b) => (a.employee?.name || "").localeCompare(b.employee?.name || ""));
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button type="button" onClick={goPrev} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"><ChevronLeft size={16} /></button>
                    <span className="min-w-36 text-center text-sm font-semibold text-slate-800">{view === "day" ? dayViewMonthLabel : monthLabel}</span>
                    <button type="button" onClick={goNext} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"><ChevronRight size={16} /></button>
                    <button type="button" onClick={goToday} className="ml-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50">Today</button>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                        <button type="button" onClick={() => setView("day")} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${view === "day" ? "bg-white text-cPrimary700 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-700"}`}>Calendar</button>
                        <button type="button" onClick={() => setView("employee")} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${view === "employee" ? "bg-white text-cPrimary700 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-700"}`}>Timeline</button>
                    </div>
                <div className="w-full min-w-64 sm:w-72">
                    <AsyncSearchableSelect
                        endpoint="/hrm/employees"
                        value={employeeId}
                        valueKey="id"
                        labelKey="name"
                        descriptionKey="employee_number"
                        params={{ statuses: ["active", "probation", "on_notice"], per_page: 20 }}
                        limit={20}
                        placeholder="All employees on leave"
                        searchPlaceholder="Search employee..."
                        emptyText="No employees found"
                        onChange={(value, option) => { setEmployeeId(value || ""); setSelectedEmployee(option?.raw || null); }}
                    />
                </div>
                </div>
            </div>

            {view === "employee" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="min-w-[860px]">
                    <div className="grid grid-cols-[220px_repeat(7,minmax(0,1fr))] items-center border-b border-slate-200">
                        <div className="flex items-center gap-2 px-4 py-3">
                            <button type="button" onClick={() => shiftWindow(-7)} title="Previous week" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ChevronLeft size={15} /></button>
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Employee</span>
                        </div>
                        {windowDays.map((day, idx) => (
                            <div key={idx} className={`relative border-l border-slate-100 px-2 py-2.5 text-center ${isSameDay(day, today) ? "bg-cPrimary50/40" : ""}`}>
                                {idx === 6 && (
                                    <button type="button" onClick={() => shiftWindow(7)} title="Next week" className="absolute right-1 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                                        <ChevronRight size={15} />
                                    </button>
                                )}
                                <div className={`mx-auto flex size-7 items-center justify-center rounded-full text-sm font-semibold ${isSameDay(day, today) ? "bg-gradient-to-br from-cPrimary500 to-cPrimary400 text-white shadow-sm shadow-cPrimary500/30" : "text-slate-800"}`}>{day.getDate()}</div>
                                <div className="mt-0.5 text-[11px] text-slate-400">{DAY_LABELS[day.getDay()]}</div>
                            </div>
                        ))}
                    </div>

                    {loadingEntries ? (
                        <p className="p-6 text-center text-sm text-slate-400">Loading...</p>
                    ) : pageRows.length ? (
                        <div className="divide-y divide-slate-100">
                            {pageRows.map((employee) => (
                                <div key={employee.id} className="group relative grid grid-cols-[220px_repeat(7,minmax(0,1fr))] items-stretch transition-colors hover:bg-slate-50/70">
                                    <div className="flex items-center gap-2.5 px-4 py-3">
                                        <Avatar name={employee.name} imageUrl={employee.photo_url} size="sm" />
                                        <div className="min-w-0">
                                            <div className="truncate text-sm font-medium text-slate-800">{employee.name}</div>
                                            <div className="truncate text-xs text-slate-400">{employee.designation?.name || "—"}</div>
                                        </div>
                                    </div>
                                    {windowDays.map((day, idx) => (
                                        <div key={idx} className={`border-l border-slate-100 ${isSameDay(day, today) ? "bg-cPrimary50/25" : ""}`} style={{ gridColumn: idx + 2, gridRow: 1 }} />
                                    ))}
                                    {blocksFor(employee).map(({ entry, colStart, colSpan }) => {
                                        const colors = colorFor(entry.leave_type?.id);
                                        return (
                                            <div
                                                key={entry.id}
                                                className={`z-10 my-2 flex items-center gap-2 rounded-full border px-3 py-1.5 shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md ${colors.pill}`}
                                                style={{ gridColumn: `${colStart + 2} / span ${colSpan}`, gridRow: 1 }}
                                            >
                                                <span className={`size-2 shrink-0 rounded-full ${colors.dot}`} />
                                                <div className="min-w-0 leading-tight">
                                                    <div className="truncate text-xs font-semibold">{entry.leave_type?.name}</div>
                                                    {colSpan > 1 && <div className="truncate text-[10px] opacity-70">{entry.leave_type?.is_paid ? "Paid Leave" : "Unpaid Leave"}</div>}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState title="No employees to show" description="Employees will appear here once added." />
                    )}
                </div>
            </div>
            )}

            {view === "day" && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="mb-2 grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-slate-100 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
                            {DAY_LABELS.map((label) => <div key={label} className="bg-slate-50 py-2.5">{label}</div>)}
                        </div>
                        {loadingEntries ? (
                            <p className="p-6 text-center text-sm text-slate-400">Loading...</p>
                        ) : (
                            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-slate-100">
                                {dayGrid.days.map((day, idx) => {
                                    const inMonth = day.getMonth() === dayViewMonth.getMonth();
                                    const dayEntries = entriesForDay(day);
                                    const todayFlag = isSameDay(day, today);
                                    const selectedFlag = isSameDay(day, selectedDay);
                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => {
                                                setSelectedDay(day);
                                                if (!inMonth) setDayViewMonth(new Date(day.getFullYear(), day.getMonth(), 1));
                                            }}
                                            className={`flex min-h-18 flex-col items-center gap-2 bg-white p-2.5 pt-3 transition hover:bg-slate-50 ${!inMonth ? "opacity-40" : ""} ${selectedFlag ? "ring-2 ring-inset ring-cPrimary500" : ""}`}
                                        >
                                            <span className={`flex size-8 items-center justify-center rounded-full text-sm font-semibold ${todayFlag ? "bg-gradient-to-br from-cPrimary500 to-cPrimary400 text-white shadow-sm shadow-cPrimary500/30" : "text-slate-700"}`}>{day.getDate()}</span>
                                            {dayEntries.length > 0 && (
                                                <span className="rounded-full bg-cPrimary50 px-2 py-0.5 text-[11px] font-semibold text-cPrimary700">
                                                    {dayEntries.length} {dayEntries.length === 1 ? "leave" : "leaves"}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="mb-3 border-b border-slate-100 pb-3">
                            <div className="text-sm font-semibold text-slate-800">{formatDateTime(toDateInput(selectedDay), "l M d", "date")}</div>
                            <div className="text-xs text-slate-400">{entriesForDay(selectedDay).length} on leave</div>
                        </div>
                        <div className="space-y-2">
                            {entriesForDay(selectedDay).length ? entriesForDay(selectedDay).map((entry) => {
                                const colors = colorFor(entry.leave_type?.id);
                                return (
                                    <div key={entry.id} className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${colors.pill}`}>
                                        <Avatar name={entry.employee?.name} imageUrl={entry.employee?.photo_url} size="sm" />
                                        <div className="min-w-0 leading-tight">
                                            <div className="truncate text-xs font-semibold">{entry.employee?.name}</div>
                                            <div className="flex items-center gap-1 text-[10px] opacity-70">
                                                <span className={`size-1.5 shrink-0 rounded-full ${colors.dot}`} />
                                                <span className="truncate">{entry.leave_type?.name}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            }) : (
                                <p className="py-6 text-center text-xs text-slate-300">No one on leave this day</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {view === "employee" && rows.length > ROWS_PER_PAGE && (
                <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Page {page} of {totalPages}</span>
                    <div className="flex gap-2">
                        <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Previous</button>
                        <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Next</button>
                    </div>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-sm">
                <span className="font-medium text-slate-500">Legend:</span>
                <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-gradient-to-br from-cPrimary500 to-cPrimary400" />
                    Today
                </span>
                {leaveTypes.map((type) => {
                    const colors = colorFor(type.id);
                    return (
                        <span key={type.id} className="flex items-center gap-1.5">
                            <span className={`size-2.5 rounded-full ${colors.dot}`} />
                            {type.name}
                        </span>
                    );
                })}
            </div>
        </div>
    );
}
