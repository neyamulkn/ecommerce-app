import { Search, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Input } from "@backend/components/ui/input";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

const EMPTY_FILTERS = { search: "", department_id: "", branch_id: "", shift_id: "" };

export default function ShiftEmployeeAssignmentModal({
    open,
    shift,
    shifts = [],
    employees = [],
    departments = [],
    branches = [],
    onClose,
    onAssign,
}) {
    const confirmModal = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [selected, setSelected] = useState([]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;

        setFilters(EMPTY_FILTERS);
        setSelected([]);
        setSaving(false);
    }, [open, shift?.id]);

    const shiftById = useMemo(
        () => new Map(shifts.map((item) => [String(item.id), item])),
        [shifts],
    );
    const filteredEmployees = useMemo(() => {
        const search = filters.search.trim().toLowerCase();

        return employees.filter((employee) => {
            if (filters.department_id && String(employee.department_id || "") !== filters.department_id) return false;
            if (filters.branch_id && String(employee.branch_id || "") !== filters.branch_id) return false;
            if (filters.shift_id === "unassigned" && employee.shift_id) return false;
            if (filters.shift_id && filters.shift_id !== "unassigned" && String(employee.shift_id || "") !== filters.shift_id) return false;

            if (!search) return true;

            return [
                employee.name,
                employee.employee_number,
                employee.department?.name,
                employee.branch?.name,
            ].some((value) => String(value || "").toLowerCase().includes(search));
        });
    }, [employees, filters]);

    const assignableVisibleIds = filteredEmployees
        .filter((employee) => String(employee.shift_id || "") !== String(shift?.id || ""))
        .map((employee) => employee.id);
    const allVisibleSelected = assignableVisibleIds.length > 0
        && assignableVisibleIds.every((id) => selected.includes(id));
    const replacingCount = selected.filter((id) => employees.find((employee) => employee.id === id)?.shift_id).length;

    const updateFilter = (name, value) => setFilters((current) => ({ ...current, [name]: value }));
    const clearFilters = () => setFilters(EMPTY_FILTERS);
    const toggleEmployee = (employeeId) => {
        setSelected((current) => current.includes(employeeId)
            ? current.filter((id) => id !== employeeId)
            : [...current, employeeId]);
    };
    const toggleVisible = () => {
        setSelected((current) => allVisibleSelected
            ? current.filter((id) => !assignableVisibleIds.includes(id))
            : [...new Set([...current, ...assignableVisibleIds])]);
    };

    const submit = async () => {
        if (!selected.length || !shift) {
            toastNotify.error("Select at least one employee.");
            return;
        }

        const changeSummary = replacingCount
            ? `${replacingCount} existing shift assignment(s) will be replaced.`
            : "These employees currently have no shift assignment.";
        const confirmed = await confirmModal.configAlertModal({
            title: `Assign ${shift.name} Shift?`,
            message: `${selected.length} employee(s) will be assigned. ${changeSummary}`,
            type: replacingCount ? "warning" : "info",
            confirmText: `Assign ${selected.length} Employee${selected.length === 1 ? "" : "s"}`,
            cancelText: "Review Selection",
        });

        if (!confirmed) return;

        setSaving(true);
        try {
            await onAssign(selected);
            onClose();
        } finally {
            setSaving(false);
            confirmModal.handleAlertClose();
        }
    };

    const close = () => {
        if (!saving) onClose();
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && close()}>
                <DialogContent className="max-h-[92vh] w-[min(860px,calc(100vw-2rem))] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0">
                    <DialogHeader className="border-b border-slate-200 px-5 py-4 pr-12">
                        <DialogTitle>Assign Employees to {shift?.name || "Shift"}</DialogTitle>
                        <DialogDescription>
                            Filter the employee list, then select only the people who should work this shift.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="min-h-0 flex-1 overflow-y-auto p-5">
                        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
                            <FilterField label="Search">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                                    <Input className="pl-9" value={filters.search} placeholder="Name or employee ID" onChange={(event) => updateFilter("search", event.target.value)} />
                                </div>
                            </FilterField>
                            {departments.length ? (
                                <FilterField label="Department">
                                    <FilterSelect value={filters.department_id} onChange={(event) => updateFilter("department_id", event.target.value)}>
                                        <option value="">All Departments</option>
                                        {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                                    </FilterSelect>
                                </FilterField>
                            ) : null}
                            {branches.length ? (
                                <FilterField label="Work Location">
                                    <FilterSelect value={filters.branch_id} onChange={(event) => updateFilter("branch_id", event.target.value)}>
                                        <option value="">All Locations</option>
                                        {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                                    </FilterSelect>
                                </FilterField>
                            ) : null}
                            {shifts.length ? (
                                <FilterField label="Current Shift">
                                    <FilterSelect value={filters.shift_id} onChange={(event) => updateFilter("shift_id", event.target.value)}>
                                        <option value="">All Current Shifts</option>
                                        <option value="unassigned">Not Assigned</option>
                                        {shifts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                                    </FilterSelect>
                                </FilterField>
                            ) : null}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                            <span>Showing {filteredEmployees.length} of {employees.length} current employees</span>
                            {Object.values(filters).some(Boolean) ? <Button type="button" size="sm" variant="ghost" onClick={clearFilters}>Clear Filters</Button> : null}
                        </div>

                        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                            <div className="max-h-[360px] overflow-auto">
                                <table className="w-full min-w-[620px] text-sm">
                                    <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs text-slate-500">
                                        <tr>
                                            <th className="w-10 px-3 py-2">
                                                <input type="checkbox" title="Select all filtered employees" disabled={!assignableVisibleIds.length} checked={allVisibleSelected} onChange={toggleVisible} />
                                            </th>
                                            <th className="px-3 py-2">Employee</th>
                                            {departments.length ? <th className="px-3 py-2">Department</th> : null}
                                            {branches.length ? <th className="px-3 py-2">Work Location</th> : null}
                                            <th className="px-3 py-2">Current Shift</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredEmployees.length ? filteredEmployees.map((employee) => {
                                            const currentShift = shiftById.get(String(employee.shift_id || ""));
                                            const alreadyAssigned = String(employee.shift_id || "") === String(shift?.id || "");

                                            return (
                                                <tr key={employee.id} className={alreadyAssigned ? "bg-emerald-50/40" : "hover:bg-slate-50"}>
                                                    <td className="px-3 py-2">
                                                        <input
                                                            type="checkbox"
                                                            title={alreadyAssigned ? `Already assigned to ${shift?.name}` : "Select employee"}
                                                            disabled={alreadyAssigned}
                                                            checked={selected.includes(employee.id)}
                                                            onChange={() => toggleEmployee(employee.id)}
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 font-medium text-slate-800">
                                                        {employee.name}
                                                        <div className="text-xs font-normal text-slate-400">{employee.employee_number}</div>
                                                    </td>
                                                    {departments.length ? <td className="px-3 py-2 text-slate-600">{employee.department?.name || "-"}</td> : null}
                                                    {branches.length ? <td className="px-3 py-2 text-slate-600">{employee.branch?.name || "-"}</td> : null}
                                                    <td className="px-3 py-2">
                                                        {alreadyAssigned
                                                            ? <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">Already assigned</span>
                                                            : <span className="text-slate-600">{currentShift?.name || "Not assigned"}</span>}
                                                    </td>
                                                </tr>
                                            );
                                        }) : (
                                            <tr><td colSpan={3 + (departments.length ? 1 : 0) + (branches.length ? 1 : 0)} className="px-3 py-8 text-center text-slate-400">No employees match these filters.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {selected.length ? (
                            <div className="mt-3 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
                                <Users className="mt-0.5 size-4 shrink-0" />
                                <span>
                                    <strong>{selected.length} employee(s) selected.</strong>{" "}
                                    {replacingCount ? `${replacingCount} existing shift assignment(s) will be replaced.` : "No existing shift will be replaced."}
                                </span>
                            </div>
                        ) : null}
                    </div>

                    <DialogFooter className="border-t border-slate-200 px-5 py-4">
                        <Button type="button" variant="outline" disabled={saving} onClick={close}>Cancel</Button>
                        <Button type="button" disabled={saving || !selected.length} onClick={submit}>
                            {saving ? "Assigning..." : selected.length ? `Assign ${selected.length} Employee${selected.length === 1 ? "" : "s"}` : "Select Employees"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}

function FilterField({ label, children }) {
    return <label className="grid gap-1 text-xs font-medium text-slate-600">{label}{children}</label>;
}

function FilterSelect({ children, ...props }) {
    return <select className="h-9 min-w-0 rounded-md border border-input bg-background px-3 text-sm font-normal text-slate-800" {...props}>{children}</select>;
}
