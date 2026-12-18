import { CalendarDays, Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { formatDate, formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { ATTENDANCE_STATUSES, hrmService } from "../../../services/hrmService";
import { downloadCsvResponse } from "../../employees/components/employeeCsvDownload";
import openAttendanceEntryModal from "./openAttendanceEntryModal";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function MonthlySheetTab({ onOpenDaily, refreshKey = 0, canManage = false }) {
    const now = new Date();
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [departmentId, setDepartmentId] = useState("");
    const [branchId, setBranchId] = useState("");
    const [departments, setDepartments] = useState([]);
    const [branches, setBranches] = useState([]);
    const [data, setData] = useState({ days: 0, rows: [] });
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);

    useEffect(() => {
        Promise.all([hrmService.departments.list(), hrmService.branches.list()])
            .then(([departmentResponse, branchResponse]) => {
                setDepartments(departmentResponse.data?.data || []);
                setBranches(branchResponse.data?.data || []);
            })
            .catch(() => {});
    }, []);

    const load = () => {
        setLoading(true);
        hrmService.attendance.monthly({ month, year, department_id: departmentId || undefined, branch_id: branchId || undefined })
            .then((response) => setData(response.data?.data || { days: 0, rows: [] }))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load monthly sheet"))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, [month, year, departmentId, branchId, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

    const exportMonthly = async () => {
        setExporting(true);
        try {
            const response = await hrmService.attendance.exportMonthly({
                month,
                year,
                department_id: departmentId || undefined,
                branch_id: branchId || undefined,
            });
            downloadCsvResponse(response, `attendance-${year}-${String(month).padStart(2, "0")}.csv`);
            toastNotify.success("Monthly attendance exported.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to export monthly attendance");
        } finally {
            setExporting(false);
        }
    };

    const days = Array.from({ length: data.days }, (_, i) => i + 1);
    const monthlySummary = useMemo(() => data.rows.reduce((summary, row) => ({
        employees: summary.employees + 1,
        present: summary.present + Number(row.summary?.present || 0),
        absent: summary.absent + Number(row.summary?.absent || 0),
        late: summary.late + Number(row.summary?.late || 0),
        halfDay: summary.halfDay + Number(row.summary?.half_day || 0),
        leave: summary.leave + Number(row.summary?.leave || 0),
        holiday: summary.holiday + Number(row.summary?.holiday || 0),
    }), { employees: 0, present: 0, absent: 0, late: 0, halfDay: 0, leave: 0, holiday: 0 }), [data.rows]);

    const openAttendanceModal = (row, day) => {
        if (!canManage) return;

        const date = buildDate(year, month, day);
        const details = row.cell_details?.[day];
        openAttendanceEntryModal({
            employee: { id: row.employee_id, name: row.name, employee_number: row.employee_number },
            date,
            details,
            onSaved: load,
        });
    };

    return (
        <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                <SummaryCard label="Employees" value={monthlySummary.employees} tone="text-slate-800" />
                <SummaryCard label="Present Days" value={monthlySummary.present} tone="text-emerald-600" />
                <SummaryCard label="Absent Days" value={monthlySummary.absent} tone="text-red-600" />
                <SummaryCard label="Late Arrivals" value={monthlySummary.late} tone="text-amber-600" />
                <SummaryCard label="Half Days" value={monthlySummary.halfDay} tone="text-orange-600" />
                <SummaryCard label="Leave Days" value={monthlySummary.leave} tone="text-purple-600" />
                <SummaryCard label="Holiday Days" value={monthlySummary.holiday} tone="text-slate-500" />
            </div>

            <div className="flex flex-wrap items-end gap-3">
                <Field label="Month">
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                        {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                    </select>
                </Field>
                <Field label="Year">
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                        {[year - 1, year, year + 1].map((y) => <option key={y} value={y}>{y}</option>)}
                    </select>
                </Field>
                {departments.length > 1 ? <Field label="Department">
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                        <option value="">All</option>
                        {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                </Field> : null}
                {branches.length > 1 ? <Field label="Work Location">
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                        <option value="">All</option>
                        {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                    </select>
                </Field> : null}
                <Button type="button" variant="outline" className="gap-2" disabled={loading || exporting || !data.rows.length} onClick={exportMonthly}>
                    <Download size={14} /> {exporting ? "Exporting..." : "Export CSV"}
                </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><CalendarDays className="size-4 text-cPrimary600" /> {MONTHS[month - 1]} {year}</div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    {Object.values(STATUS_META).map((status) => <span key={status.label} className="inline-flex items-center gap-1"><span className={status.tone}>{status.symbol}</span>{status.label}</span>)}
                </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full border-separate border-spacing-0 text-xs">
                    <thead className="bg-slate-50 text-left text-slate-500">
                        <tr>
                            <th className="sticky left-0 z-20 min-w-48 border-b border-r border-slate-200 bg-slate-50 px-3 py-2">Employee</th>
                            {days.map((day) => (
                                <th key={day} className="min-w-10 border-b border-r border-slate-200 p-0 text-center">
                                    <button type="button" title={`Open daily attendance for ${formatDisplayDate(year, month, day)}`} onClick={() => onOpenDaily?.(buildDate(year, month, day))} className="w-full px-1 py-2 transition hover:bg-cPrimary50 hover:text-cPrimary700">
                                        <span className="block font-semibold text-slate-700">{day}</span>
                                        <span className="block text-[9px] font-normal text-slate-400">{weekday(year, month, day)}</span>
                                    </button>
                                </th>
                            ))}
                            <th className="min-w-12 px-2 py-2 text-center">P</th>
                            <th className="min-w-12 px-2 py-2 text-center">A</th>
                            <th className="min-w-12 px-2 py-2 text-center">L</th>
                            <th className="min-w-12 px-2 py-2 text-center">HD</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr><td colSpan={days.length + 5} className="px-3 py-4 text-center text-slate-400">Loading...</td></tr>
                        ) : data.rows.length ? data.rows.map((row) => (
                            <tr key={row.employee_id}>
                                <td className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-3 py-2 font-medium">{row.name}<div className="text-[10px] font-normal text-slate-400">{row.employee_number}{row.department ? ` \u00B7 ${row.department}` : ""}{row.work_location ? ` \u00B7 ${row.work_location}` : ""}</div></td>
                                {days.map((day) => {
                                    const status = statusFromCell(row.cells[day]);
                                    return (
                                        <td key={day} className="border-b border-r border-slate-100 p-0 text-center">
                                            <button type="button" title={attendanceCellTitle(row, day, year, month, status)} onClick={() => openAttendanceModal(row, day)} className={`flex min-h-10 w-full items-center justify-center text-sm font-semibold transition hover:bg-slate-50 ${status.tone}`}>
                                                {status.symbol}
                                            </button>
                                        </td>
                                    );
                                })}
                                <td className="px-2 py-2 text-center font-medium text-emerald-600">{row.summary.present}</td>
                                <td className="px-2 py-2 text-center font-medium text-red-600">{row.summary.absent}</td>
                                <td className="px-2 py-2 text-center font-medium text-amber-600">{row.summary.late}</td>
                                <td className="px-2 py-2 text-center font-medium text-orange-600">{row.summary.half_day}</td>
                            </tr>
                        )) : (
                            <tr><td colSpan={days.length + 5} className="px-3 py-4 text-center text-slate-400">No employees found.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

const STATUS_META = Object.fromEntries(ATTENDANCE_STATUSES.map(({ code, label, symbol, tone }) => [code, { label, symbol, tone }]));

function statusFromCell(value) {
    return STATUS_META[value] || { label: "Not Marked", symbol: "\u00B7", tone: "text-slate-300" };
}

function attendanceCellTitle(row, day, year, month, status) {
    const details = row.cell_details?.[day];
    const lines = [row.name, formatDisplayDate(year, month, day), status.label];

    if (details) {
        lines.push(`Check In: ${details.check_in || "-"}`);
        lines.push(`Check Out: ${details.check_out || "-"}`);
        lines.push(`Worked: ${formatMinutes(details.worked_minutes)}`);
        if (Number(details.late_minutes || 0) > 0) lines.push(`Late: ${details.late_minutes} min`);
        if (Number(details.overtime_minutes || 0) > 0) lines.push(`Overtime: ${formatMinutes(details.overtime_minutes)}`);
    }

    return lines.join("\n");
}

function buildDate(year, month, day) {
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function weekday(year, month, day) {
    return formatDateTime(buildDate(year, month, day), "D", "date");
}

function formatDisplayDate(year, month, day) {
    return formatDate(buildDate(year, month, day));
}

function formatMinutes(value) {
    const minutes = Number(value || 0);
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return `${hours}h ${String(remainingMinutes).padStart(2, "0")}m`;
}

function Field({ label, children }) {
    return <label className="grid gap-1 text-xs font-medium text-slate-600">{label}{children}</label>;
}

function SummaryCard({ label, value, tone }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs text-slate-500">{label}</div>
            <div className={`mt-1 text-xl font-bold tabular-nums ${tone}`}>{value}</div>
        </div>
    );
}
