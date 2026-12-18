import { useState } from "react";

import InlineStatusSelect from "@backend/components/input/InlineStatusSelect";
import RelatedRecord from "@backend/components/input/RelatedRecord";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { TableViewButton } from "@backend/components/ui/buttons";
import { toastNotify } from "@backend/utils/toast";

import TaskActionDropdown from "./TaskActionDropdown";
import { columns } from "./TaskFilters";
import { TaskPriorityBadge } from "../../../components/common/TaskBadges";
import TaskStaffPerformanceLink from "../../../components/common/TaskStaffPerformanceLink";
import { display } from "../../../utils/taskFormatters";
import {
    checklistStats,
    dueSummary,
    relatedLabel,
    startSummary,
    taskAssigneeSummary,
    subtaskStats,
} from "../../../utils/taskPageHelpers";

export default function TaskTableSection({
    canDelete,
    canEdit,
    filters,
    loading,
    lookupMeta,
    meta,
    onDelete,
    onEdit,
    onPerPageChange,
    onStatusChange,
    onView,
    options,
    page,
    rows,
    selection,
    setPage,
}) {
    const [statusSavingId, setStatusSavingId] = useState(null);
    const rowStart = ((meta?.current_page || page) - 1) * Number(filters.per_page) + 1;
    const taskStatusOptions = lookupMeta?.setting_options?.task_statuses || options.task_status || [];

    const changeStatus = async (row, status) => {
        if (!status || String(status) === String(row.status || "")) {
            return;
        }

        setStatusSavingId(row.id);

        try {
            await onStatusChange(row, { status }, "Task status updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update task status");
        } finally {
            setStatusSavingId(null);
        }
    };

    return (
        <>
            <DataTable className="overflow-x-auto" columns={columns()} data={rows} loading={loading} selection={{ ...selection, disabled: loading, entityName: "task" }} tableClassName="min-w-full table-fixed" renderRow={(row, index) => (
                <DataTableRow key={row.id}>
                    <DataTableCell className="text-slate-400">{rowStart + index}</DataTableCell>
                    <DataTableCell title={display(row.title)}>
                        <TaskTitleCell row={row} onView={onView} />
                    </DataTableCell>
                    <DataTableCell truncate title={startSummary(row)}>{startSummary(row)}</DataTableCell>
                    <DataTableCell truncate title={dueSummary(row)}>{dueSummary(row)}</DataTableCell>

                    <DataTableCell truncate title={relatedLabel(row)}>
                        <RelatedRecordCell row={row} />
                    </DataTableCell>
                    <DataTableCell truncate title={taskAssigneeSummary(row, options.assigned_to)}><TaskStaffPerformanceLink staffId={row.assigned_to} name={taskAssigneeSummary(row, options.assigned_to)} /></DataTableCell>
                    <DataTableCell truncate title={display(row.priority)}><TaskPriorityBadge meta={lookupMeta} value={row.priority} /></DataTableCell>
                    <DataTableCell title={display(row.status)}>
                        <InlineStatusSelect
                            value={row.status || ""}
                            options={taskStatusOptions}
                            loading={statusSavingId === row.id}
                            disabled={!canEdit}
                            title="Change task status"
                            onChange={(status) => changeStatus(row, status)}
                        />
                    </DataTableCell>

                    <DataTableCell>
                        <div className="flex justify-end gap-1">
                            <TableViewButton title="View task details" onClick={() => onView(row)}>
                                View
                            </TableViewButton>
                            <TaskActionDropdown
                                row={row}
                                onEdit={onEdit}
                                onDelete={onDelete}
                                canEdit={canEdit}
                                canDelete={canDelete}
                            />
                        </div>
                    </DataTableCell>
                </DataTableRow>
            )} notFoundMessage="No tasks found." />
            <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={onPerPageChange} className="-mt-4 rounded-b border border-t-0 bg-white" />
        </>
    );
}

function RelatedRecordCell({ row }) {
    return (
        <RelatedRecord
            record={row.related_record}
            emptyText='General Task'
        />
    );
}

function TaskTitleCell({ onView, row }) {
    const subtasks = subtaskStats(row);
    const checklist = checklistStats(row);
    const showMeta = subtasks.total > 0 || checklist.total > 0;

    return (
        <div className="min-w-0 group"  onClick={() => onView(row)}>
            <button type="button" title="View task details" className="max-w-full  cursor-pointer text-wrap text-left  text-sky-700 group-hover:text-sky-900 group-hover:underline">
                {display(row.title)}
            </button>
            {showMeta ? (
                <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                    {subtasks.total > 0 ? <SubtaskMeta stats={subtasks} /> : null}
                    {checklist.total > 0 ? (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                            Checklist {checklist.completed}/{checklist.total}
                        </span>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

function SubtaskMeta({ stats }) {
    return (
        <>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {stats.completed}/{stats.total} subtasks
            </span>
            {stats.blocked > 0 ? (
                <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
                    {stats.blocked} blocked
                </span>
            ) : null}
            {stats.overdue > 0 ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                    {stats.overdue} overdue
                </span>
            ) : null}
        </>
    );
}
