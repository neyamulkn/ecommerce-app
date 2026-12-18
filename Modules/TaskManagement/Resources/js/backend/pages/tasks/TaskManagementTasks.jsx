import { RefreshCw, Trash2, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";
import useTaskActions from "../../hooks/useTaskActions";
import useTaskList from "../../hooks/useTaskList";
import { taskManagementService } from "../../services/taskManagementService";
import { ENTITY } from "../../utils/taskPageHelpers";
import TaskDetailsModal from "./components/TaskDetailsModal";
import TaskCalendarView from "./components/TaskCalendarView";
import { buildFilterFields } from "./components/TaskFilters";
import TaskKanbanView from "./components/TaskKanbanView";
import TaskPageHeader from "./components/TaskPageHeader";
import TaskQuickCards from "./components/TaskQuickCards";
import TaskTableSection from "./components/TaskTableSection";
import TaskViewSwitcher from "./components/TaskViewSwitcher";

export default function TaskManagementTasks() {
    const can = useCan();
    const { user: authUser } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const confirmModal = useConfirmAlertModalHook();
    const [detailTask, setDetailTask] = useState(null);
    const [view, setView] = useState(searchParams.get("view") || "list");
    const linkedTaskId = searchParams.get("task");
    const linkedCommentId = searchParams.get("comment");
    const {
        changePerPage,
        filters,
        load,
        loading,
        lookupMeta,
        meta,
        options,
        page,
        rows,
        scopeCounts,
        setFilters,
        setPage,
        setRows,
        submitSearch,
    } = useTaskList(view);
    const selection = useBulkSelection(rows);
    const filterFields = useMemo(() => buildFilterFields(options), [options]);
    const canCreate = can("task-management-tasks-create");
    const canEdit = can("task-management-tasks-edit");
    const canAssign = can("task-management-tasks-assign");
    const canWatchers = can("task-management-tasks-watchers");
    const canComments = can("task-management-tasks-comments");
    const canChecklists = can("task-management-tasks-checklists");
    const canSubtasks = can("task-management-tasks-subtasks");
    const canReminders = can("task-management-tasks-reminders");
    const canAttachments = can("task-management-tasks-attachments");
    const canTags = can("task-management-tasks-tags");
    const canDelete = can("task-management-tasks-delete");
    const {
        markComplete,
        openCreateModal,
        openEditModal,
        remove,
        reorderTasks,
        createSubtask,
        removeSubtask,
        syncWatchers,
        toggleWatch,
        updateSubtask,
        updateTask,
    } = useTaskActions({
        canAssign,
        canTags,
        confirmModal,
        filters,
        load,
        options,
        page,
        rows,
        setDetailTask,
        setPage,
        setRows,
    });

    useEffect(() => {
        if (!linkedTaskId || String(detailTask?.id || "") === String(linkedTaskId)) {
            return undefined;
        }

        let active = true;

        taskManagementService.show(ENTITY, linkedTaskId)
            .then((response) => {
                if (active) {
                    setDetailTask(response.data?.data || null);
                }
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to open linked task"));

        return () => {
            active = false;
        };
    }, [linkedTaskId, detailTask?.id]);

    const closeDetailModal = () => {
        setDetailTask(null);

        if (searchParams.has("task") || searchParams.has("comment")) {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete("task");
            nextParams.delete("comment");
            setSearchParams(nextParams, { replace: true });
        }
    };

    const changeView = (nextView) => {
        setView(nextView);
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set("view", nextView);
        setSearchParams(nextParams, { replace: true });
    };

    const changeQuickScope = (scope) => {
        const nextFilters = {
            ...filters,
            ...scope.filters,
        };

        setFilters(nextFilters);
        submitSearch(nextFilters);
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await taskManagementService.bulkTaskAction(action.key, selectedIds, values);
            toastNotify.success(response.data?.message || `${selectedIds.length} tasks updated.`);
            load(page, filters);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk task action failed.");
            throw error;
        }
    };

    const bulkActions = [
        canEdit ? {
            key: "change_status",
            label: "Change status",
            icon: RefreshCw,
            fields: [{ name: "status", label: "Status", type: "select", required: true, options: (options.task_status || []).map(optionValue) }],
            confirm: (count) => `Choose a status for ${count} selected tasks.`,
            confirmLabel: "Update tasks",
            handler: runBulkAction,
        } : null,
        canAssign ? {
            key: "assign",
            label: "Assign",
            icon: UserCheck,
            fields: [{ name: "assigned_to", label: "Assign to", type: "select", required: true, options: (options.assigned_to || []).map(optionValue) }],
            confirm: (count) => `Assign one staff member to ${count} selected tasks. Existing task assignees will be replaced.`,
            confirmLabel: "Assign tasks",
            handler: runBulkAction,
        } : null,
        canDelete ? { key: "delete", label: "Delete", icon: Trash2, variant: "danger", dialogTitle: "Delete selected tasks?", confirm: (count) => `Move ${count} selected tasks to trash?`, confirmLabel: "Delete tasks", handler: runBulkAction } : null,
    ].filter(Boolean);

    return (
        <>
            <div className="space-y-4">
                <TaskPageHeader canCreate={canCreate} onCreate={openCreateModal} />
                <TaskQuickCards counts={scopeCounts} filters={filters} onChange={changeQuickScope} />
                <div className="relative z-20"><DataTableFilters
                    variant="dropdown"
                    title={(
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="text-sm font-semibold text-slate-800">Task List</span>
                            <TaskViewSwitcher value={view} onChange={changeView} />
                        </div>
                    )}
                    fields={filterFields}
                    filters={filters}
                    setFilters={setFilters}
                    manual={false}
                    onSearch={submitSearch}
                    debounceMs={500}
                    className={view === "list" ? undefined : "rounded-b-xl border-b"}
                />
                {view === "list" ? <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="task" entityNamePlural="tasks" floating /> : null}</div>
                {view === "kanban" ? (
                    <TaskKanbanView
                        canEdit={canEdit}
                        lookupMeta={lookupMeta}
                        onReorder={reorderTasks}
                        onStatusChange={updateTask}
                        onView={setDetailTask}
                        options={options}
                        rows={rows}
                    />
                ) : null}
                {view === "calendar" ? (
                    <TaskCalendarView lookupMeta={lookupMeta} onView={setDetailTask} rows={rows} />
                ) : null}
                {view === "list" ? (
                    <TaskTableSection
                        canDelete={canDelete}
                        canEdit={canEdit}
                        filters={filters}
                        loading={loading}
                        lookupMeta={lookupMeta}
                        meta={meta}
                        onDelete={remove}
                        onEdit={openEditModal}
                        onPerPageChange={changePerPage}
                        onStatusChange={updateTask}
                        onView={setDetailTask}
                        options={options}
                        page={page}
                        rows={rows}
                        selection={selection}
                        setPage={setPage}
                    />
                ) : null}
            </div>
            <TaskDetailsModal
                canDelete={canDelete}
                canEdit={canEdit}
                canAssign={canAssign}
                canAttachments={canAttachments}
                canChecklists={canChecklists}
                canComments={canComments}
                canReminders={canReminders}
                canSubtasks={canSubtasks}
                canTags={canTags}
                canWatchers={canWatchers}
                highlightCommentId={linkedCommentId}
                lookupMeta={lookupMeta}
                onClose={closeDetailModal}
                onDelete={remove}
                onMarkComplete={markComplete}
                onCreateSubtask={createSubtask}
                onDeleteSubtask={removeSubtask}
                onEdit={openEditModal}
                onSyncWatchers={syncWatchers}
                onToggleWatch={toggleWatch}
                onUpdateSubtask={updateSubtask}
                onUpdate={updateTask}
                open={Boolean(detailTask)}
                options={options}
                task={detailTask}
                confirmModal={confirmModal}
                user={authUser}
            />
            <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
        </>
    );
}

function optionValue(option) {
    return {
        value: option.value ?? option.id ?? option.key,
        label: option.label ?? option.name ?? option.value ?? option.key,
    };
}
