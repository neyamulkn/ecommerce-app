import { CalendarDays } from "lucide-react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import { Input } from "@backend/components/ui/input";

import { EMPLOYEE_STATUSES, hrmService } from "../../../services/hrmService";

export default function ReportFilters({ settings, filters, lookups, onChange }) {
    const enabled = new Set(settings.filters);

    if (enabled.has("attendance_period")) {
        return <AttendanceSummaryFilters filters={filters} lookups={lookups} onChange={onChange} />;
    }

    return (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {enabled.has("date_range") ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:col-span-2">
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <CalendarDays size={14} /> {settings.dateLabel || "Date Range"}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <FilterLabel label="From">
                            <Input type="date" value={filters.date_from} onChange={(event) => onChange("date_from", event.target.value)} />
                        </FilterLabel>
                        <FilterLabel label="To">
                            <Input type="date" min={filters.date_from || undefined} value={filters.date_to} onChange={(event) => onChange("date_to", event.target.value)} />
                        </FilterLabel>
                    </div>
                </div>
            ) : null}

            {enabled.has("month") ? (
                <FilterLabel label="Attendance Month">
                    <Input type="month" value={filters.month} onChange={(event) => onChange("month", event.target.value)} />
                </FilterLabel>
            ) : null}

            {enabled.has("year") ? (
                <FilterLabel label="Balance Year">
                    <Input type="number" min="2000" max="2100" value={filters.year} onChange={(event) => onChange("year", event.target.value)} />
                </FilterLabel>
            ) : null}

            {enabled.has("employee") ? (
                <FilterLabel label="Employee">
                    <EmployeeFilter value={filters.employee_id} onChange={(value) => onChange("employee_id", value)} />
                </FilterLabel>
            ) : null}

            {enabled.has("department") && lookups.departments.length ? (
                <FilterLabel label="Department">
                    <FilterSelect value={filters.department_id} onChange={(value) => onChange("department_id", value)}>
                        <option value="">All departments</option>
                        {lookups.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                    </FilterSelect>
                </FilterLabel>
            ) : null}

            {enabled.has("designation") && lookups.designations.length ? (
                <FilterLabel label="Designation">
                    <FilterSelect value={filters.designation_id} onChange={(value) => onChange("designation_id", value)}>
                        <option value="">All designations</option>
                        {lookups.designations.map((designation) => <option key={designation.id} value={designation.id}>{designation.name}</option>)}
                    </FilterSelect>
                </FilterLabel>
            ) : null}

            {enabled.has("branch") && lookups.branches.length ? (
                <FilterLabel label="Work Location">
                    <FilterSelect value={filters.branch_id} onChange={(value) => onChange("branch_id", value)}>
                        <option value="">All locations</option>
                        {lookups.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                    </FilterSelect>
                </FilterLabel>
            ) : null}

            {enabled.has("employee_status") ? (
                <FilterLabel label="Employee Status">
                    <FilterSelect value={filters.status} onChange={(value) => onChange("status", value)}>
                        <option value="">All statuses</option>
                        {EMPLOYEE_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                    </FilterSelect>
                </FilterLabel>
            ) : null}
        </div>
    );
}

function AttendanceSummaryFilters({ filters, lookups, onChange }) {
    const activeAdvancedFilters = [filters.department_id, filters.designation_id, filters.branch_id, filters.status].filter(Boolean).length;

    return (
        <div className="space-y-3">
            <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <FilterLabel label="Period Type">
                    <div className="grid h-9 grid-cols-2 rounded-md border border-input bg-slate-50 p-0.5" aria-label="Attendance period type">
                        <PeriodTypeButton selected={filters.period_mode === "month"} title="Choose a whole month" onClick={() => onChange("period_mode", "month")}>Monthly</PeriodTypeButton>
                        <PeriodTypeButton selected={filters.period_mode === "custom"} title="Choose your own start and end dates" onClick={() => onChange("period_mode", "custom")}>Custom Dates</PeriodTypeButton>
                    </div>
                </FilterLabel>
                {filters.period_mode === "custom" ? (
                    <>
                        <FilterLabel label="From">
                            <Input type="date" value={filters.date_from} onChange={(event) => onChange("date_from", event.target.value)} />
                        </FilterLabel>
                        <FilterLabel label="To">
                            <Input type="date" min={filters.date_from || undefined} value={filters.date_to} onChange={(event) => onChange("date_to", event.target.value)} />
                        </FilterLabel>
                    </>
                ) : (
                    <FilterLabel label="Month">
                        <Input type="month" value={filters.month} onChange={(event) => onChange("month", event.target.value)} />
                    </FilterLabel>
                )}
                <FilterLabel label="Employee">
                    <EmployeeFilter value={filters.employee_id} onChange={(value) => onChange("employee_id", value)} />
                </FilterLabel>
            </div>

            <details className="group">
                <summary className="w-fit cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900">
                    More filters{activeAdvancedFilters ? ` - ${activeAdvancedFilters} active` : " (optional)"}
                </summary>
                <div className="mt-3 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-4">
                    {lookups.departments.length ? (
                        <FilterLabel label="Department">
                            <FilterSelect value={filters.department_id} onChange={(value) => onChange("department_id", value)}>
                                <option value="">All departments</option>
                                {lookups.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                            </FilterSelect>
                        </FilterLabel>
                    ) : null}
                    {lookups.designations.length ? (
                        <FilterLabel label="Designation">
                            <FilterSelect value={filters.designation_id} onChange={(value) => onChange("designation_id", value)}>
                                <option value="">All designations</option>
                                {lookups.designations.map((designation) => <option key={designation.id} value={designation.id}>{designation.name}</option>)}
                            </FilterSelect>
                        </FilterLabel>
                    ) : null}
                    {lookups.branches.length ? (
                        <FilterLabel label="Work Location">
                            <FilterSelect value={filters.branch_id} onChange={(value) => onChange("branch_id", value)}>
                                <option value="">All locations</option>
                                {lookups.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                            </FilterSelect>
                        </FilterLabel>
                    ) : null}
                    <FilterLabel label="Employee Status">
                        <FilterSelect value={filters.status} onChange={(value) => onChange("status", value)}>
                            <option value="">All statuses</option>
                            {EMPLOYEE_STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                        </FilterSelect>
                    </FilterLabel>
                </div>
            </details>
        </div>
    );
}

function PeriodTypeButton({ selected, title, onClick, children }) {
    return (
        <button
            type="button"
            title={title}
            aria-pressed={selected}
            className={`rounded px-2 text-xs font-medium transition ${selected ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
            onClick={onClick}
        >
            {children}
        </button>
    );
}

function FilterLabel({ label, children }) {
    return <label className="grid min-w-0 content-start gap-1.5 text-xs font-medium text-slate-600"><span>{label}</span>{children}</label>;
}

function EmployeeFilter({ value, onChange }) {
    return <AsyncSearchableSelect endpoint={hrmService.reports.employeeLookupUrl} value={value} onChange={onChange} placeholder="All employees" searchPlaceholder="Search name or employee number..." emptyText="No employees found." limit={50} />;
}

function FilterSelect({ value, onChange, children }) {
    return (
        <select
            className="h-9 min-w-0 w-full rounded-md border border-input bg-background px-3 text-sm text-slate-700"
            value={value}
            onChange={(event) => onChange(event.target.value)}
        >
            {children}
        </select>
    );
}
