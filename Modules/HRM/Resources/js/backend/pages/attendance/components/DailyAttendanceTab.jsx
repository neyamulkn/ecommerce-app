import { CalendarX2 } from "lucide-react";
import { useEffect, useState } from "react";

import Avatar from "@backend/components/common/Avatar";
import { Button } from "@backend/components/ui/button";
import { Input } from "@backend/components/ui/input";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { formatDate, formatTime, getAdminDateInputValue, getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import openAttendanceEntryModal from "./openAttendanceEntryModal";
import { EmptyState } from "../../../components/PageChrome";
import { attendanceStatusMeta, attendanceStatusStyle, ATTENDANCE_STATUSES, hrmService } from "../../../services/hrmService";

const MARKABLE_STATUSES = ATTENDANCE_STATUSES.filter((s) => s.value !== "not_marked");

export default function DailyAttendanceTab({ initialDate, onDateChange, refreshKey = 0, canManage = false }) {
    const confirmModal = useConfirmAlertModalHook();
    const [date, setDate] = useState(initialDate || getAdminDateInputValue());
    const [filters, setFilters] = useState({ department_id: "", branch_id: "", shift_id: "", status: "", search: "" });
    const [lookups, setLookups] = useState({ departments: [], branches: [], shifts: [] });
    const [rows, setRows] = useState([]);
    const [summary, setSummary] = useState(emptySummary);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState([]);
    const [bulkStatus, setBulkStatus] = useState("present");
    const tableColumnCount = canManage ? 10 : 8;

    useEffect(() => {
        Promise.all([hrmService.departments.list(), hrmService.branches.list(), hrmService.shifts.list()]).then(([departments, branches, shifts]) => {
            setLookups({
                departments: departments.data?.data || [],
                branches: branches.data?.data || [],
                shifts: shifts.data?.data || [],
            });
        }).catch(() => {});
    }, []);

    useEffect(() => {
        if (initialDate && initialDate !== date) setDate(initialDate);
    }, [initialDate]); // eslint-disable-line react-hooks/exhaustive-deps

    const changeDate = (nextDate) => {
        setDate(nextDate);
        onDateChange?.(nextDate);
    };

    const load = (nextFilters = filters) => {
        setLoading(true);
        hrmService.attendance.daily({ date, ...nextFilters })
            .then((response) => {
                setRows(response.data?.data?.rows || []);
                setSummary(response.data?.data?.summary || emptySummary);
                setSelected([]);
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load attendance"))
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, [date, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

    const applyFilters = (event) => {
        event?.preventDefault?.();
        load();
    };

    const clearFilters = () => {
        const emptyFilters = { department_id: "", branch_id: "", shift_id: "", status: "", search: "" };
        setFilters(emptyFilters);
        load(emptyFilters);
    };

    const hasActiveFilters = Object.values(filters).some(Boolean);

    const toggleSelect = (row) => {
        if (row.status !== "not_marked") return;
        setSelected((current) => (
            current.includes(row.employee.id) ? current.filter((id) => id !== row.employee.id) : [...current, row.employee.id]
        ));
    };

    const selectableEmployeeIds = rows.filter((row) => row.status === "not_marked").map((row) => row.employee.id);
    const toggleSelectAll = () => setSelected((current) => (
        selectableEmployeeIds.length > 0 && selectableEmployeeIds.every((id) => current.includes(id)) ? [] : selectableEmployeeIds
    ));

    const openTimeModal = (row, action) => {
        const isCheckIn = action === "check_in";
        const actionLabel = isCheckIn ? "Check In" : "Check Out";

        openFormModal({
            mode: "create",
            title: actionLabel,
            description: `${row.employee.name} \u00B7 ${formatDisplayDate(date)}`,
            buttonName: `Confirm ${actionLabel}`,
            maxWidth: "sm:max-w-md",
            initialData: { time: getCurrentTime() },
            fields: [
                {
                    name: "time",
                    label: `${actionLabel} Time`,
                    type: "time",
                    required: true,
                    helpText: "Current time is prefilled. Change it before confirming if needed.",
                },
            ],
            onSubmit: async ({ inputValues }) => {
                const checkoutDate = !isCheckIn && isOvernightShift(row.employee.shift) ? addDays(date, 1) : date;
                const payload = { employee_id: row.employee.id, time: `${checkoutDate} ${inputValues.time}` };

                try {
                    const response = isCheckIn
                        ? await hrmService.attendance.checkIn(payload)
                        : await hrmService.attendance.checkOut(payload);
                    toastNotify.success(response.data?.message || `${actionLabel} saved.`);
                    load();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || `${actionLabel} failed`);
                    throw error;
                }
            },
        });
    };

    const applyBulkMark = async () => {
        if (!selected.length) {
            toastNotify.error("Select at least one employee.");
            return;
        }

        const statusLabel = MARKABLE_STATUSES.find((status) => status.value === bulkStatus)?.label || bulkStatus;
        const confirmed = await confirmModal.configAlertModal({
            title: "Confirm Bulk Attendance",
            message: `Mark ${selected.length} unrecorded employee(s) as ${statusLabel} for ${formatDisplayDate(date)}? Check-in and check-out times will not be added.`,
            type: "warning",
            confirmText: "Yes, Mark Attendance",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            const response = await hrmService.attendance.bulkMark({ employee_ids: selected, date, status: bulkStatus });
            toastNotify.success(response.data?.message || "Bulk attendance saved.");
            setSelected([]);
            load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk mark failed");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <DailySummaryCard label="Employees" value={summary.employees} tone="text-slate-800" />
                <DailySummaryCard label="Working" value={summary.working} tone="text-emerald-600" note={summary.late ? `${summary.late} late arrival(s)` : "Present, late, half day & WFH"} />
                <DailySummaryCard label="Absent" value={summary.absent} tone="text-red-600" />
                <DailySummaryCard label="On Leave" value={summary.leave} tone="text-purple-600" />
                <DailySummaryCard label="Off Day" value={summary.off_day} tone="text-sky-600" note={`${summary.holiday} holiday · ${summary.week_off} week off`} />
                <DailySummaryCard label="Not Marked" value={summary.not_marked} tone="text-slate-500" />
            </div>

            <form className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3" onSubmit={applyFilters}>
                <Field label="Date"><Input type="date" value={date} onChange={(e) => changeDate(e.target.value)} /></Field>
                {lookups.departments.length > 1 && (
                    <Field label="Department">
                        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={filters.department_id} onChange={(e) => setFilters((f) => ({ ...f, department_id: e.target.value }))}>
                            <option value="">All Departments</option>
                            {lookups.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </select>
                    </Field>
                )}
                {lookups.branches.length > 1 && (
                    <Field label="Work Location">
                        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={filters.branch_id} onChange={(e) => setFilters((f) => ({ ...f, branch_id: e.target.value }))}>
                            <option value="">All Locations</option>
                            {lookups.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                    </Field>
                )}
                {lookups.shifts.length > 1 && (
                    <Field label="Shift">
                        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={filters.shift_id} onChange={(e) => setFilters((f) => ({ ...f, shift_id: e.target.value }))}>
                            <option value="">All Shifts</option>
                            {lookups.shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.name}</option>)}
                        </select>
                    </Field>
                )}
                <Field label="Status">
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
                        <option value="">All Statuses</option>
                        {ATTENDANCE_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                    </select>
                </Field>
                <Field label="Search"><Input placeholder="Name or employee ID" value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))} /></Field>
                <Button type="submit">Apply Filters</Button>
                {hasActiveFilters && <Button type="button" variant="outline" onClick={clearFilters}>Clear</Button>}
            </form>

            {canManage && selected.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-cPrimary200 bg-cPrimary50/60 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="text-sm font-medium">{selected.length} unrecorded employee(s) selected</p>
                        <p className="text-xs text-slate-500">Bulk attendance saves status only. Check-in and check-out times remain individual.</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                            {MARKABLE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                        <Button type="button" size="sm" onClick={applyBulkMark}>Mark Selected</Button>
                    </div>
                </div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full min-w-[1120px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
                        <tr>
                            {canManage && <th className="px-4 py-3"><input type="checkbox" title="Select all unrecorded employees" disabled={!selectableEmployeeIds.length} checked={selectableEmployeeIds.length > 0 && selectableEmployeeIds.every((id) => selected.includes(id))} onChange={toggleSelectAll} /></th>}
                            <th className="px-4 py-3">Employee</th>
                            <th className="px-4 py-3">Department</th>
                            <th className="px-4 py-3">Shift</th>
                            <th className="px-4 py-3">Check In</th>
                            <th className="px-4 py-3">Check Out</th>
                            <th className="px-4 py-3">Worked</th>
                            <th className="px-4 py-3">Overtime</th>
                            <th className="px-4 py-3">Status</th>
                            {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr><td colSpan={tableColumnCount} className="px-4 py-6 text-center text-slate-400">Loading...</td></tr>
                        ) : rows.length ? rows.map((row) => (
                            <tr key={row.employee.id} className="transition hover:bg-slate-50">
                                {canManage && <td className="px-4 py-3"><input type="checkbox" title={row.status === "not_marked" ? "Select for bulk attendance" : "Existing attendance must be edited individually"} disabled={row.status !== "not_marked"} checked={selected.includes(row.employee.id)} onChange={() => toggleSelect(row)} /></td>}
                                <td className="px-4 py-3 font-medium">
                                    <div className="flex items-center gap-3">
                                        <Avatar name={row.employee.name} imageUrl={row.employee.photo_url} size="sm" />
                                        <div className="min-w-0">
                                            <div className="truncate text-slate-800">{row.employee.name}</div>
                                            <div className="text-xs text-slate-400">{row.employee.employee_number}</div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-3 text-slate-500">{row.employee.department?.name || "-"}</td>
                                <td className="px-4 py-3 text-slate-500">{row.employee.shift?.name || "-"}</td>
                                <td className="px-4 py-3 text-slate-500">{row.attendance?.check_in ? formatTime(row.attendance.check_in) : "-"}</td>
                                <td className="px-4 py-3 text-slate-500">{row.attendance?.check_out ? formatTime(row.attendance.check_out) : "-"}</td>
                                <td className="px-4 py-3 font-medium tabular-nums text-slate-700">{formatMinutes(row.attendance?.worked_minutes)}</td>
                                <td className="px-4 py-3 tabular-nums text-slate-500">{formatMinutes(row.attendance?.overtime_minutes)}</td>
                                <td className="px-4 py-3">
                                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${attendanceStatusStyle(row.status)}`}>
                                        {attendanceStatusMeta(row.status).symbol} {attendanceStatusMeta(row.status).label}
                                    </span>
                                    {Number(row.attendance?.late_minutes || 0) > 0 ? <div className="mt-1 text-[10px] font-medium text-amber-600">{row.attendance.late_minutes} min late</div> : null}
                                </td>
                                {canManage && <td className="px-4 py-3 text-right">
                                    <div className="flex justify-end gap-1">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            title={row.attendance ? "Edit attendance with a reason" : "Mark attendance"}
                                            onClick={() => openAttendanceEntryModal({
                                                employee: row.employee,
                                                date,
                                                details: row.attendance ? { ...row.attendance, status: row.status } : null,
                                                onSaved: load,
                                            })}
                                        >
                                            {row.attendance ? "Edit" : "Mark"}
                                        </Button>
                                        <Button type="button" size="sm" variant="outline" title="Set check-in time" disabled={!!row.attendance?.check_in} onClick={() => openTimeModal(row, "check_in")}>Check In</Button>
                                        <Button type="button" size="sm" variant="outline" title="Set check-out time" disabled={!row.attendance?.check_in || !!row.attendance?.check_out} onClick={() => openTimeModal(row, "check_out")}>Check Out</Button>
                                    </div>
                                </td>}
                            </tr>
                        )) : (
                            <tr><td colSpan={tableColumnCount} className="p-0"><EmptyState icon={CalendarX2} title="No employees found" description="Adjust your filters to see attendance for other departments or branches." /></td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function Field({ label, children }) {
    return <label className="grid gap-1 text-xs font-medium text-slate-600">{label}{children}</label>;
}

function DailySummaryCard({ label, value, tone, note = "" }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="text-xs text-slate-500">{label}</div>
            <div className={`mt-1 text-xl font-bold tabular-nums ${tone}`}>{value}</div>
            {note ? <div className="mt-1 text-[10px] text-slate-400">{note}</div> : null}
        </div>
    );
}

function formatMinutes(value) {
    const minutes = Number(value || 0);
    if (minutes <= 0) return "-";

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    return `${hours}h ${String(remainingMinutes).padStart(2, "0")}m`;
}

const emptySummary = {
    employees: 0,
    working: 0,
    present: 0,
    absent: 0,
    late: 0,
    half_day: 0,
    wfh: 0,
    leave: 0,
    holiday: 0,
    week_off: 0,
    off_day: 0,
    not_marked: 0,
};

function getCurrentTime() {
    return getDateTimeInputValue().slice(11, 16);
}

function formatDisplayDate(value) {
    return formatDate(value);
}

function isOvernightShift(shift) {
    return Boolean(shift?.start_time && shift?.end_time && shift.end_time.slice(0, 5) <= shift.start_time.slice(0, 5));
}

function addDays(value, days) {
    const date = new Date(`${value}T00:00:00`);
    date.setDate(date.getDate() + days);
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}
