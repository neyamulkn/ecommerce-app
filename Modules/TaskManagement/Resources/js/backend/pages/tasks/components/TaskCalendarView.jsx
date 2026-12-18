import { formatDate, formatTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { TaskPriorityBadge } from "../../../components/common/TaskBadges";
import { display } from "../../../utils/taskFormatters";

export default function TaskCalendarView({ lookupMeta, onView, rows }) {
    const groupedRows = rows.reduce((groups, task) => {
        const key = dateKey(task.deadline_at);
        groups[key] = [...(groups[key] || []), task];
        return groups;
    }, {});
    const days = Object.keys(groupedRows).sort((a, b) => calendarSortValue(a) - calendarSortValue(b));

    return (
        <div className="rounded border border-slate-200 bg-white">
            {days.map((day) => (
                <section key={day} className="border-b border-slate-100 last:border-b-0">
                    <div className="flex items-center justify-between gap-2 bg-slate-50 px-4 py-2">
                        <h3 className="text-sm font-semibold text-slate-700">{day === "No due date" ? day : formatDate(day)}</h3>
                        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-500">{groupedRows[day].length}</span>
                    </div>
                    <div className="grid gap-2 p-3 md:grid-cols-2 xl:grid-cols-3">
                        {groupedRows[day].map((task) => (
                            <button
                                key={task.id}
                                type="button"
                                title="Open task drawer"
                                className="rounded border border-slate-200 px-3 py-2 text-left transition hover:border-sky-200 hover:bg-sky-50/40"
                                onClick={() => onView(task)}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="min-w-0 text-sm font-medium text-slate-800">{display(task.title)}</span>
                                    <TaskPriorityBadge meta={lookupMeta} value={task.priority} />
                                </div>
                                <p className="mt-1 text-xs text-slate-500">{timeLabel(task.deadline_at)}</p>
                            </button>
                        ))}
                    </div>
                </section>
            ))}
            {days.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-400">No dated tasks found.</p>
            ) : null}
        </div>
    );
}

function dateKey(value) {
    if (!value) {
        return "No due date";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "No due date";
    }

    return getAdminDateInputValue(date);
}

function timeLabel(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "No due time";
    }

    return formatTime(date);
}

function calendarSortValue(value) {
    if (value === "No due date") {
        return Number.MAX_SAFE_INTEGER;
    }

    return new Date(value).getTime();
}
