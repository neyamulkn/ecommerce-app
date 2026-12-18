import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";

import TaskStaffPerformanceLink from "../components/common/TaskStaffPerformanceLink";
import { taskManagementService } from "../services/taskManagementService";
import { taskPerformanceFilterFields } from "../utils/taskPerformanceFilters";

const COLUMNS = [
    { label: "Staff" }, { label: "Assigned Tasks" }, { label: "Completed" },
    { label: "Open" }, { label: "Overdue" }, { label: "Completion Rate" },
];

export default function TaskStaffPerformance() {
    const [searchParams] = useSearchParams();
    const [filters, setFilters] = useState(() => ({
        search: "", date_range: searchParams.get("date_range") || "",
        from_date: searchParams.get("from_date") || "", to_date: searchParams.get("to_date") || "", per_page: 15,
    }));
    const [page, setPage] = useState(1);
    const [data, setData] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const awaitingDates = filters.date_range === "custom" && (!filters.from_date || !filters.to_date);

    useEffect(() => {
        if (awaitingDates) {
            setLoading(false);
            setError("");
            return undefined;
        }
        const controller = new AbortController();
        setLoading(true);
        setError("");
        const timer = setTimeout(() => {
            taskManagementService.staffPerformanceOverview({ ...filters, page }, { signal: controller.signal })
                .then((response) => setData(response.data?.data || {}))
                .catch((requestError) => {
                    if (requestError.code !== "ERR_CANCELED") {
                        setData({});
                        setError(requestError.response?.data?.message || "Unable to load staff performance.");
                    }
                })
                .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        }, 300);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [filters, page, awaitingDates]);

    const updateFilters = (next) => {
        setPage(1);
        setFilters((current) => {
            const value = typeof next === "function" ? next(current) : next;
            return { ...value, ...(value.date_range !== "custom" ? { from_date: "", to_date: "" } : {}) };
        });
    };

    return (
        <div className="space-y-5">
            <header className="flex items-start gap-3">
                <Button asChild variant="outline" size="sm"><Link to="/admin/task-management/reports" title="Back to task reports"><ArrowLeft className="size-4" /></Link></Button>
                <div>
                    <h1 className="text-2xl font-semibold">Staff Task Performance</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Assigned tasks, progress, and results by staff.</p>
                </div>
            </header>
            {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p> : null}
            <div>
                <DataTableFilters title="Staff Performance" variant="dropdown" fields={taskPerformanceFilterFields(filters, true)} filters={filters} setFilters={updateFilters} manual={false} />
                <DataTable columns={COLUMNS} data={awaitingDates ? [] : data.items || []} loading={loading} notFoundMessage={awaitingDates ? "Choose a start and end date." : "No staff tasks found for this period."} renderRow={(staff) => (
                    <DataTableRow key={staff.id}>
                        <DataTableCell>
                            <TaskStaffPerformanceLink staffId={staff.id} name={staff.name} filters={filters} />
                            <p className="mt-1 text-xs text-slate-500">{staff.email}</p>
                        </DataTableCell>
                        <DataTableCell>{staff.total}</DataTableCell>
                        <DataTableCell>{staff.completed}</DataTableCell>
                        <DataTableCell>{staff.open}</DataTableCell>
                        <DataTableCell>{staff.overdue}</DataTableCell>
                        <DataTableCell>{staff.completion_rate}%</DataTableCell>
                    </DataTableRow>
                )} />
                {!awaitingDates && <DataTablePagination meta={data.meta || {}} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} perPageOptions={[15, 25, 50, 100]} onPerPageChange={(perPage) => updateFilters({ ...filters, per_page: Number(perPage) })} />}
            </div>
        </div>
    );
}
