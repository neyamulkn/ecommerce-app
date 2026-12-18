import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { taskManagementService } from "../services/taskManagementService";
import { label } from "../utils/taskFormatters";
import { taskPerformanceDateQuery, taskPerformanceFilterFields } from "../utils/taskPerformanceFilters";

const SCOPES = [["open", "Open"], ["completed", "Completed"], ["overdue", "Overdue"], ["cancelled", "Cancelled"], ["all", "All Tasks"]];
const COLUMNS = [{ label: "Task" }, { label: "Status" }, { label: "Priority" }, { label: "Deadline" }, { label: "Completed" }, { label: "Created" }];

export default function TaskStaffPerformanceDetails() {
    const { staffId } = useParams();
    const [searchParams] = useSearchParams();
    const { user } = useAuth();
    const can = useCan();
    const [data, setData] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(() => ({ date_range: searchParams.get("date_range") || "", from_date: searchParams.get("from_date") || "", to_date: searchParams.get("to_date") || "", scope: "open", per_page: 10 }));

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError("");
        taskManagementService.staffPerformance(staffId, { ...filters, page }, { signal: controller.signal })
            .then((response) => setData(response.data?.data || {}))
            .catch((requestError) => {
                if (requestError.code !== "ERR_CANCELED") {
                    setData({});
                    setError(requestError.response?.data?.message || "Unable to load task performance.");
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [staffId, filters, page]);

    const staff = Number(data.staff?.id) === Number(staffId) ? data.staff : {};
    const summary = data.summary || {};
    const fields = taskPerformanceFilterFields(filters);
    const updateFilters = (next) => {
        setPage(1);
        setFilters((current) => {
            const value = typeof next === "function" ? next(current) : next;
            return { ...value, ...(value.date_range !== "custom" ? { from_date: "", to_date: "" } : {}) };
        });
    };
    const metrics = [
        ["Assigned Tasks", summary.assigned ?? 0],
        ["Completed", summary.completed ?? 0],
        ["In Progress", summary.in_progress ?? 0],
        ["Overdue", summary.overdue ?? 0],
        ["On-time Completion", summary.on_time_rate == null ? "—" : `${summary.on_time_rate}%`],
        ["Average Time", summary.avg_completion_days == null ? "—" : `${summary.avg_completion_days} days`],
    ];

    return (
        <div className="space-y-5">
            <header className="flex flex-wrap items-start gap-3">
                <Button asChild variant="outline" size="sm"><Link to={`/admin/task-management/reports/staff-performance${taskPerformanceDateQuery(filters)}`} title="Back to staff performance"><ArrowLeft className="size-4" /></Link></Button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-semibold">{staff.name || "Staff Task Performance"}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{staff.email ? `${staff.email} · ` : ""}Assigned tasks, deadlines, and results.</p>
                </div>
                {staff.id && (can("user-list") || Number(user?.id) === Number(staff.id)) ? (
                    <Button asChild variant="outline" size="sm"><Link to={`/admin/profile/${staff.id}`} title="View staff profile">View Profile</Link></Button>
                ) : null}
            </header>
            <div>
                <DataTableFilters title="Task Performance" fields={fields} filters={filters} setFilters={updateFilters} variant="dropdown" manual={false} className="rounded-xl border-b" />
            </div>
            {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p> : null}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
                {metrics.map(([name, value]) => (
                    <div key={name} className="rounded-xl border bg-white p-4 shadow-sm">
                        <p className="text-xs font-medium text-slate-500">{name}</p>
                        <p className="mt-2 text-2xl font-semibold">{loading ? "—" : value}</p>
                    </div>
                ))}
            </div>
            <p className="text-xs text-slate-500">On-time completion uses completed tasks with a deadline. Average time runs from task creation to completion.</p>
            <div className="flex flex-wrap gap-2" aria-label="Task status filters">
                {SCOPES.map(([scope, name]) => (
                    <Button key={scope} variant={filters.scope === scope ? "default" : "outline"} size="sm" aria-pressed={filters.scope === scope} title={`Show ${name.toLowerCase()}`} onClick={() => updateFilters({ ...filters, scope })}>
                        {name}{summary[scope] != null ? ` (${summary[scope]})` : ""}
                    </Button>
                ))}
            </div>
            <div>
                <DataTable columns={COLUMNS} data={data.tasks?.items || []} loading={loading} notFoundMessage="No tasks found for this period." renderRow={(task) => (
                    <DataTableRow key={task.id}>
                        <DataTableCell>{can("task-management-tasks") ? <Link to={`/admin/task-management/tasks?task=${task.id}`} title={`Open ${task.title}`} className="font-medium text-sky-700 underline-offset-4 hover:underline">{task.title}</Link> : task.title}</DataTableCell>
                        <DataTableCell>{label(task.status)}</DataTableCell>
                        <DataTableCell>{label(task.priority)}</DataTableCell>
                        <DataTableCell>{formatDateTime(task.deadline_at)}</DataTableCell>
                        <DataTableCell>{formatDateTime(task.completed_at)}</DataTableCell>
                        <DataTableCell>{formatDateTime(task.created_at)}</DataTableCell>
                    </DataTableRow>
                )} />
                <DataTablePagination meta={data.tasks?.meta || {}} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} perPageOptions={[10, 25, 50, 100]} onPerPageChange={(perPage) => updateFilters({ ...filters, per_page: Number(perPage) })} />
            </div>
        </div>
    );
}
