import { Settings, UserMinus, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import { Input } from "@backend/components/ui/input";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../../services/hrmService";
import ShiftEmployeeAssignmentModal from "./ShiftEmployeeAssignmentModal";

export default function ShiftsTab() {
    const can = useCan();
    const [shifts, setShifts] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [branches, setBranches] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [assignmentShift, setAssignmentShift] = useState(null);
    const [employeeFilters, setEmployeeFilters] = useState({ search: "", department_id: "" });
    const [loading, setLoading] = useState(true);

    const load = () => {
        setLoading(true);
        Promise.all([
            hrmService.shifts.list(),
            hrmService.departments.list(),
            hrmService.branches.list(),
            hrmService.employees.list({ statuses: ["active", "probation", "on_notice"], per_page: 500 }),
        ]).then(([shiftResponse, departmentResponse, branchResponse, employeeResponse]) => {
            setShifts(shiftResponse.data?.data || []);
            setDepartments(departmentResponse.data?.data || []);
            setBranches(branchResponse.data?.data || []);
            setEmployees(employeeResponse.data?.data || []);
        }).catch((error) => {
            toastNotify.error(error.response?.data?.message || "Failed to load shift assignments");
        }).finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const activeShifts = useMemo(() => shifts.filter((shift) => shift.is_active), [shifts]);
    const shiftById = useMemo(() => new Map(shifts.map((shift) => [String(shift.id), shift])), [shifts]);
    const filteredEmployees = useMemo(() => {
        const search = employeeFilters.search.trim().toLowerCase();

        return employees.filter((employee) => {
            if (employeeFilters.department_id && String(employee.department_id) !== String(employeeFilters.department_id)) return false;
            if (!search) return true;

            return [employee.name, employee.employee_number, employee.department?.name]
                .some((value) => String(value || "").toLowerCase().includes(search));
        });
    }, [employeeFilters, employees]);
    const canManageAssignments = can("hrm-attendance-approve");
    const hasDepartments = departments.length > 0;
    const employeeTableColumnCount = 2 + (hasDepartments ? 1 : 0) + (canManageAssignments ? 1 : 0);

    const openEmployeeShift = (employee) => {
        openFormModal({
            mode: "edit",
            title: "Change Employee Shift",
            description: `${employee.name} (${employee.employee_number})`,
            buttonName: "Save Assignment",
            maxWidth: "sm:max-w-md",
            initialData: { shift_id: employee.shift_id || "" },
            fields: [
                { name: "shift_id", label: "Shift", type: "select", options: [{ value: "", label: "No Shift" }, ...activeShifts.map((shift) => ({ value: shift.id, label: `${shift.name} (${formatHours(shift)})` }))] },
            ],
            onSubmit: async ({ inputValues }) => {
                try {
                    const response = inputValues.shift_id
                        ? await hrmService.shifts.assign(inputValues.shift_id, { employee_ids: [employee.id] })
                        : await hrmService.shifts.unassign({ employee_ids: [employee.id] });
                    toastNotify.success(response.data?.message || "Shift assignment saved.");
                    load();
                    return response;
                } catch (error) {
                    toastNotify.error(error.response?.data?.message || "Assignment failed");
                    throw error;
                }
            },
        });
    };

    const submitAssignment = async (shift, payload) => {
        try {
            const response = await hrmService.shifts.assign(shift.id, payload);
            toastNotify.success(response.data?.message || "Shift assigned.");
            load();
            return response;
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Assignment failed");
            throw error;
        }
    };

    if (loading) return <p className="py-8 text-center text-sm text-slate-400">Loading shift assignments...</p>;

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900">Shift Assignments</h3>
                    <p className="mt-1 text-xs text-slate-500">
                        Assign shifts to selected employees, or change one employee directly from the list below.
                    </p>
                </div>
                {can("hrm-settings") ? (
                    <Button asChild type="button" size="sm" variant="outline" className="gap-2">
                        <Link to="/admin/hrm/settings?tab=attendance"><Settings size={14} /> Manage Shift Templates</Link>
                    </Button>
                ) : null}
            </div>

            {shifts.length ? (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {shifts.map((shift) => (
                        <div key={shift.id} className={`rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${shift.is_active ? "border-slate-200 bg-white" : "border-slate-200 bg-slate-50 opacity-70"}`}>
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                        {shift.name}
                                        <span className={`rounded-full px-2 py-0.5 text-[10px] ${shift.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>{shift.is_active ? "Active" : "Inactive"}</span>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500">{formatHours(shift)} · Grace {shift.grace_minutes}m · Break {shift.break_minutes}m · Half Day {shift.half_day_threshold_minutes ? `${formatThreshold(shift.half_day_threshold_minutes)}h` : "Default"}</p>
                                    <p className="mt-1 text-xs text-slate-400">{shift.employees_count || 0} employee(s) assigned</p>
                                </div>
                                <Users className="size-5 text-slate-300" />
                            </div>
                            {canManageAssignments && shift.is_active ? (
                                <div className="mt-4 grid">
                                    <Button type="button" size="sm" variant="outline" className="gap-1" disabled={!employees.length} onClick={() => setAssignmentShift(shift)}><Users size={13} /> Assign Employees</Button>
                                </div>
                            ) : null}
                        </div>
                    ))}
                </div>
            ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">No shift templates configured. Create one from HRM Settings.</div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 bg-slate-50 p-3">
                    <label className="grid gap-1 text-xs font-medium text-slate-600">
                        Search Employee
                        <Input value={employeeFilters.search} onChange={(event) => setEmployeeFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Name or employee ID" />
                    </label>
                    {departments.length > 1 ? (
                        <label className="grid gap-1 text-xs font-medium text-slate-600">
                            Department
                            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={employeeFilters.department_id} onChange={(event) => setEmployeeFilters((current) => ({ ...current, department_id: event.target.value }))}>
                                <option value="">All Departments</option>
                                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                            </select>
                        </label>
                    ) : null}
                    <span className="pb-2 text-xs text-slate-500">Showing {filteredEmployees.length} of {employees.length} current employees</span>
                </div>
                <table className="w-full min-w-[680px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500">
                        <tr>
                            <th className="px-3 py-2">Employee</th>
                            {hasDepartments ? <th className="px-3 py-2">Department</th> : null}
                            <th className="px-3 py-2">Current Shift</th>
                            {canManageAssignments ? <th className="px-3 py-2 text-right">Action</th> : null}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {filteredEmployees.length ? filteredEmployees.map((employee) => {
                            const shift = shiftById.get(String(employee.shift_id));
                            return (
                                <tr key={employee.id} className="transition hover:bg-slate-50">
                                    <td className="px-3 py-2 font-medium text-slate-800">{employee.name}<div className="text-xs font-normal text-slate-400">{employee.employee_number}</div></td>
                                    {hasDepartments ? <td className="px-3 py-2 text-slate-600">{employee.department?.name || "-"}</td> : null}
                                    <td className="px-3 py-2">
                                        {shift ? <span className="rounded-full bg-sky-50 px-2 py-1 text-xs font-medium text-sky-700">{shift.name}</span> : <span className="inline-flex items-center gap-1 text-xs text-slate-400"><UserMinus size={13} /> Not assigned</span>}
                                    </td>
                                    {canManageAssignments ? <td className="px-3 py-2 text-right"><Button type="button" size="sm" variant="ghost" onClick={() => openEmployeeShift(employee)}>Change</Button></td> : null}
                                </tr>
                            );
                        }) : (
                            <tr><td colSpan={employeeTableColumnCount} className="px-3 py-6 text-center text-sm text-slate-400">No current employees match these filters.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <ShiftEmployeeAssignmentModal
                open={Boolean(assignmentShift)}
                shift={assignmentShift}
                shifts={shifts}
                employees={employees}
                departments={departments}
                branches={branches}
                onClose={() => setAssignmentShift(null)}
                onAssign={(employeeIds) => submitAssignment(assignmentShift, { employee_ids: employeeIds })}
            />
        </div>
    );
}

function formatHours(shift) {
    return `${shift.start_time?.slice(0, 5)} - ${shift.end_time?.slice(0, 5)}`;
}

function formatThreshold(minutes) {
    return Number((Number(minutes) / 60).toFixed(2));
}
