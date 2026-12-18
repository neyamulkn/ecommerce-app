import { formatDate as formatAdminDate } from "@backend/utils/adminDateTimeFormat";

export default function AttendanceDetailsReport({ loading, rows = [] }) {
    if (loading) {
        return <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400 shadow-sm">Loading attendance details...</div>;
    }

    const groups = groupAttendanceDetailsRows(rows);

    if (!groups.length) {
        return (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
                <p className="text-sm font-semibold text-slate-700">No attendance found</p>
                <p className="mt-1 text-sm text-slate-500">Try widening the date range or clearing an employee filter.</p>
            </div>
        );
    }

    return (
        <div className="space-y-4" id="hrm-report-table">
            {groups.map((group) => (
                <section key={group.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">{group.employee.name}</h2>
                            <p className="mt-0.5 text-xs text-slate-500">Employee ID: {group.employee.number || "-"}</p>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                            {group.employee.department ? <span>Department: <strong className="font-medium text-slate-700">{group.employee.department}</strong></span> : null}
                            {group.employee.location ? <span>Work Location: <strong className="font-medium text-slate-700">{group.employee.location}</strong></span> : null}
                            {group.employee.shift ? <span>Shift: <strong className="font-medium text-slate-700">{group.employee.shift}</strong></span> : null}
                            <span>{group.records.length} day(s)</span>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-sm">
                            <thead className="bg-white text-left text-xs font-medium text-slate-500">
                                <tr>
                                    {ATTENDANCE_COLUMNS.map((column) => <th key={column.key} className="px-4 py-3">{column.label}</th>)}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {group.records.map((record) => (
                                    <tr key={`${group.key}-${record.date}`} className={`transition ${attendanceRowClass(record.statusCode)}`}>
                                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">{formatReportDate(record.date)}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{record.checkIn || "-"}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{record.checkOut || "-"}</td>
                                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">{record.worked || "-"}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{record.lateMinutes ?? 0}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{record.overtime || "-"}</td>
                                        <td className="whitespace-nowrap px-4 py-3"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${attendanceStatusClass(record.statusCode)}`}>{record.status || "-"}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            ))}
        </div>
    );
}

export const ATTENDANCE_COLUMNS = [
    { key: "date", label: "Date" },
    { key: "checkIn", label: "Check In" },
    { key: "checkOut", label: "Check Out" },
    { key: "worked", label: "Worked Time" },
    { key: "lateMinutes", label: "Late Minutes" },
    { key: "overtime", label: "Overtime" },
    { key: "status", label: "Status" },
];

export function groupAttendanceDetailsRows(rows = []) {
    const groups = new Map();

    rows.forEach((row) => {
        const employeeNumber = row[1] ?? "";
        const employeeName = row[2] ?? "Unknown Employee";
        const key = employeeNumber ? `number:${employeeNumber}` : `name:${employeeName}`;

        if (!groups.has(key)) {
            groups.set(key, {
                key,
                employee: {
                    number: employeeNumber,
                    name: employeeName,
                    department: row[3] ?? "",
                    location: row[4] ?? "",
                    shift: row[5] ?? "",
                },
                records: [],
            });
        }

        groups.get(key).records.push({
            date: row[0] ?? "",
            checkIn: row[6] ?? "",
            checkOut: row[7] ?? "",
            worked: row[8] ?? "",
            lateMinutes: row[9] ?? 0,
            overtime: row[10] ?? "",
            status: row[11] ?? "",
            statusCode: attendanceStatusCode(row[11] ?? ""),
        });
    });

    return Array.from(groups.values())
        .map((group) => ({ ...group, records: group.records.sort((a, b) => a.date.localeCompare(b.date)) }))
        .sort((a, b) => a.employee.name.localeCompare(b.employee.name));
}

function attendanceStatusCode(status) {
    const normalized = String(status).trim().toLowerCase();

    if (normalized.startsWith("holiday")) return "holiday";
    if (normalized === "week off") return "week_off";
    if (normalized === "not marked") return "not_marked";

    return normalized.replaceAll(" ", "_");
}

function attendanceRowClass(status) {
    return {
        holiday: "bg-amber-50/70 hover:bg-amber-100/70",
        week_off: "bg-slate-100/80 hover:bg-slate-200/70",
        leave: "bg-sky-50/70 hover:bg-sky-100/70",
        absent: "bg-rose-50/70 hover:bg-rose-100/70",
        not_marked: "bg-orange-50/60 hover:bg-orange-100/70",
    }[status] || "hover:bg-slate-50";
}

function attendanceStatusClass(status) {
    return {
        present: "bg-emerald-100 text-emerald-700",
        late: "bg-amber-100 text-amber-700",
        half_day: "bg-orange-100 text-orange-700",
        holiday: "bg-amber-100 text-amber-800",
        week_off: "bg-slate-200 text-slate-700",
        leave: "bg-sky-100 text-sky-700",
        absent: "bg-rose-100 text-rose-700",
        not_marked: "bg-orange-100 text-orange-700",
        wfh: "bg-violet-100 text-violet-700",
    }[status] || "bg-slate-100 text-slate-700";
}

function formatReportDate(value) {
    if (!value) return "-";

    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;

    return formatAdminDate(date);
}
