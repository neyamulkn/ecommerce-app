import { useEffect, useMemo, useState } from "react";
import { closestCorners, DndContext, DragOverlay, PointerSensor, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarClock, UserRound } from "lucide-react";

import RelatedRecord from "@backend/components/input/RelatedRecord";
import { toastNotify } from "@backend/utils/toast";
import { TaskOptionBadge, TaskPriorityBadge } from "../../../components/common/TaskBadges";
import { display, formatDateTime } from "../../../utils/taskFormatters";
import { subtaskStats, taskAssigneeSummary } from "../../../utils/taskPageHelpers";

const COLUMN_PREFIX = "kanban-column:";
const TASK_PREFIX = "kanban-task:";

export default function TaskKanbanView({
    canEdit = false,
    lookupMeta,
    onReorder,
    onStatusChange,
    onView,
    options,
    rows,
}) {
    const [draggingId, setDraggingId] = useState(null);
    const [dropIndicator, setDropIndicator] = useState(null);
    const [localRows, setLocalRows] = useState(normalizeBoardRows(rows));
    const [movingId, setMovingId] = useState(null);
    const [recentlyDraggedId, setRecentlyDraggedId] = useState(null);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

    useEffect(() => {
        if (!movingId) {
            setLocalRows(normalizeBoardRows(rows));
        }
    }, [movingId, rows]);

    const statuses = lookupMeta?.setting_options?.task_statuses || [];
    const statusKeys = statuses.map((status) => status.key);

    const groupedRows = useMemo(() => groupRowsByStatus(localRows), [localRows]);
    const columns = [
        ...statuses,
        ...Object.keys(groupedRows)
            .filter((key) => !statusKeys.includes(key))
            .map((key) => ({ key, name: display(key) })),
    ];
    const activeTask = useMemo(
        () => localRows.find((item) => Number(item.id) === Number(draggingId)),
        [draggingId, localRows],
    );

    const handleDragStart = ({ active }) => {
        setDraggingId(taskIdFromDragId(active?.id));
        setDropIndicator(null);
        setRecentlyDraggedId(null);
    };

    const holdClickAfterDrag = (taskId) => {
        setRecentlyDraggedId(taskId);
        window.setTimeout(() => {
            setRecentlyDraggedId((current) => current === taskId ? null : current);
        }, 120);
    };

    const handleDragOver = ({ active, over }) => {
        const taskId = taskIdFromDragId(active?.id);
        const overData = dragTargetFromOver(over, localRows);
        const task = localRows.find((item) => Number(item.id) === Number(taskId));

        if (!canEdit || !task || !overData.status || String(task.status || "todo") === String(overData.status)) {
            setDropIndicator(null);
            return;
        }

        setDropIndicator({
            status: overData.status,
            overTaskId: overData.overTaskId,
            insertAfter: overData.overTaskId ? shouldInsertAfter(active, over) : true,
        });
    };

    const handleDragEnd = async ({ active, over }) => {
        const taskId = taskIdFromDragId(active?.id);
        const overData = dragTargetFromOver(over, localRows);
        const task = localRows.find((item) => Number(item.id) === Number(taskId));

        setDraggingId(null);
        setDropIndicator(null);
        holdClickAfterDrag(taskId);

        if (!canEdit || !task || !overData.status) {
            return;
        }

        const previousRows = localRows;
        const nextRows = moveTaskOnBoard(
            localRows,
            taskId,
            overData.status,
            overData.overTaskId,
            overData.overTaskId ? shouldInsertAfter(active, over) : false,
        );

        if (sameBoardOrder(previousRows, nextRows)) {
            return;
        }

        setMovingId(taskId);
        setLocalRows(nextRows);

        try {
            if (typeof onReorder === "function") {
                await onReorder(buildReorderPayload(nextRows));
            } else if (typeof onStatusChange === "function" && String(task.status || "") !== String(overData.status)) {
                await onStatusChange(task, { status: overData.status }, "Task status updated.");
            }
        } catch (error) {
            setLocalRows(previousRows);
            toastNotify.error(error.response?.data?.message || "Failed to update task order");
        } finally {
            setMovingId(null);
        }
    };

    const handleDragCancel = ({ active }) => {
        const taskId = taskIdFromDragId(active?.id);

        setDraggingId(null);
        setDropIndicator(null);
        holdClickAfterDrag(taskId);
    };

    return (
        <DndContext
            collisionDetection={closestCorners}
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
        >
            <div className="grid min-h-[68vh] gap-4 overflow-x-auto pb-2 lg:grid-flow-col lg:auto-cols-[minmax(290px,1fr)]">
                {columns.map((status) => (
                    <TaskKanbanColumn
                        key={status.key}
                        canEdit={canEdit}
                        draggingId={draggingId}
                        dropIndicator={dropIndicator}
                        lookupMeta={lookupMeta}
                        movingId={movingId}
                        onView={onView}
                        options={options}
                        recentlyDraggedId={recentlyDraggedId}
                        status={status}
                        tasks={groupedRows[status.key] || []}
                    />
                ))}
            </div>
            <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)" }}>
                {activeTask ? (
                    <TaskKanbanCardContent
                        lookupMeta={lookupMeta}
                        options={options}
                        task={activeTask}
                        variant="overlay"
                    />
                ) : null}
            </DragOverlay>
        </DndContext>
    );
}

function TaskKanbanColumn({ canEdit, draggingId, dropIndicator, lookupMeta, movingId, onView, options, recentlyDraggedId, status, tasks }) {
    const { isOver, setNodeRef } = useDroppable({
        id: columnDragId(status.key),
        data: { type: "column", status: status.key },
    });
    const isDragging = Boolean(draggingId);
    const showColumnDrop = isDragging
        && canEdit
        && String(dropIndicator?.status || "") === String(status.key)
        && !dropIndicator?.overTaskId;
    const taskIds = tasks.map((task) => taskDragId(task.id));

    return (
        <section
            ref={setNodeRef}
            className={`flex max-h-[72vh] min-h-96 flex-col overflow-hidden rounded-lg border bg-slate-50 transition ${isOver ? "border-sky-400 bg-sky-50/70 ring-2 ring-sky-100" : "border-slate-200"}`}
        >
            <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-3 py-3">
                <div className="flex items-center justify-between gap-2">
                    <TaskOptionBadge value={status.key} group="task_statuses" meta={lookupMeta} />
                    <span className="rounded-full bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-500">{tasks.length}</span>
                </div>
            </div>
            <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
                <div className={`flex-1 space-y-2 overflow-y-auto p-2 transition ${isOver ? "bg-sky-50/50" : ""}`}>
                    {tasks.map((task) => {
                        const showBefore = isDropTarget(dropIndicator, status.key, task.id, false);
                        const showAfter = isDropTarget(dropIndicator, status.key, task.id, true);

                        return (
                            <div key={task.id} className="space-y-2">
                                {showBefore ? <TaskDropIndicator /> : null}
                                <TaskKanbanCard
                                    disabled={!canEdit || movingId === task.id}
                                    dragging={draggingId === task.id}
                                    lookupMeta={lookupMeta}
                                    onView={onView}
                                    options={options}
                                    recentlyDragged={recentlyDraggedId === task.id}
                                    status={status.key}
                                    task={task}
                                />
                                {showAfter ? <TaskDropIndicator /> : null}
                            </div>
                        );
                    })}
                    {showColumnDrop && tasks.length > 0 ? <TaskDropIndicator label="Drop at end" /> : null}
                    {tasks.length === 0 ? (
                        <div className={`rounded-lg border border-dashed px-3 py-8 text-center text-sm transition ${isDragging && canEdit ? "border-sky-300 bg-white text-sky-600" : "border-slate-200 bg-white text-slate-400"}`}>
                            {isDragging && canEdit ? "Drop task here" : "No tasks"}
                        </div>
                    ) : null}
                </div>
            </SortableContext>
        </section>
    );
}

function TaskKanbanCard({ disabled, dragging, lookupMeta, onView, options, recentlyDragged, status, task }) {
    const {
        attributes,
        isDragging,
        listeners,
        setNodeRef,
        transform,
        transition,
    } = useSortable({
        id: taskDragId(task.id),
        data: { type: "task", status, taskId: Number(task.id) },
        disabled,
    });
    const style = {
        opacity: isDragging ? 0.35 : 1,
        transform: CSS.Transform.toString(transform),
        transition,
    };
    const openTask = () => {
        if (dragging || recentlyDragged) {
            return;
        }

        onView(task);
    };

    return (
        <article
            ref={setNodeRef}
            style={style}
            {...(!disabled ? listeners : {})}
            {...(!disabled ? attributes : {})}
            className={`group rounded-lg border border-slate-200 bg-white text-left shadow-sm transition hover:border-sky-200 hover:shadow-md ${disabled ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
            title={disabled ? "Open task details" : "Click to open. Drag to move and reorder."}
            onClick={openTask}
        >
            <TaskKanbanCardContent lookupMeta={lookupMeta} options={options} task={task} />
        </article>
    );
}

function TaskKanbanCardContent({ lookupMeta, options, task, variant = "default" }) {
    const stats = subtaskStats(task);
    const overlay = variant === "overlay";

    return (
        <div className={`rounded-lg bg-white p-3 ${overlay ? "w-80 border border-sky-200 shadow-2xl ring-4 ring-sky-100" : ""}`}>
            <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 flex-1 text-left text-sm font-semibold leading-5 text-slate-800 underline-offset-4 group-hover:text-sky-700 group-hover:underline">
                    {display(task.title)}
                </span>
                <div className="shrink-0">
                    <TaskPriorityBadge meta={lookupMeta} value={task.priority} />
                </div>
            </div>
            <RelatedRecord
                className="mt-2 text-xs text-slate-500"
                emptyText="General Task"
                linkable={false}
                record={task.related_record}
            />
            {stats.total > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{stats.completed}/{stats.total} subtasks</span>
                    {stats.blocked > 0 ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">{stats.blocked} blocked</span> : null}
                    {stats.overdue > 0 ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">{stats.overdue} overdue</span> : null}
                </div>
            ) : null}
            <div className="mt-3 grid gap-2 text-xs text-slate-500">
                <CardLine icon={UserRound} value={taskAssigneeSummary(task, options.assigned_to)} />
                <CardLine icon={CalendarClock} value={task.deadline_at ? formatDateTime(task.deadline_at) : "No due date"} />
            </div>
        </div>
    );
}

function CardLine({ icon: Icon, value }) {
    return (
        <div className="flex min-w-0 items-center gap-2">
            <Icon className="size-3.5 shrink-0" />
            <span className="truncate">{display(value)}</span>
        </div>
    );
}

function TaskDropIndicator({ label = "Drop here" }) {
    return (
        <div
            className="flex min-h-20 items-center justify-center rounded-lg border border-dashed border-sky-400 bg-sky-50/80 px-3 py-4 text-xs font-semibold text-sky-700 shadow-inner shadow-sky-100"
            aria-hidden="true"
        >
            {label}
        </div>
    );
}

function buildReorderPayload(rows) {
    return normalizeBoardRows(rows).map((task) => ({
        id: task.id,
        status: task.status || "todo",
        sort_order: task.sort_order || 0,
    }));
}

function columnDragId(status) {
    return `${COLUMN_PREFIX}${status}`;
}

function dragTargetFromOver(over, rows) {
    if (!over?.id) {
        return {};
    }

    const id = String(over.id);
    const data = over.data?.current || {};

    if (data.type === "column" || id.startsWith(COLUMN_PREFIX)) {
        return {
            status: data.status || id.replace(COLUMN_PREFIX, ""),
            overTaskId: null,
        };
    }

    const overTaskId = data.taskId || taskIdFromDragId(id);
    const overTask = rows.find((item) => Number(item.id) === Number(overTaskId));

    return {
        status: data.status || overTask?.status || "todo",
        overTaskId,
    };
}

function isDropTarget(dropIndicator, status, taskId, insertAfter) {
    return String(dropIndicator?.status || "") === String(status)
        && Number(dropIndicator?.overTaskId) === Number(taskId)
        && Boolean(dropIndicator?.insertAfter) === insertAfter;
}

function groupRowsByStatus(rows) {
    return normalizeBoardRows(rows).reduce((groups, task) => {
        const key = task.status || "todo";
        groups[key] = [...(groups[key] || []), task];
        return groups;
    }, {});
}

function moveTaskOnBoard(rows, taskId, nextStatus, overTaskId = null, insertAfter = false) {
    const activeId = Number(taskId);
    const activeTask = rows.find((item) => Number(item.id) === activeId);

    if (!activeTask) {
        return rows;
    }

    const sourceStatus = activeTask.status || "todo";
    const targetStatus = nextStatus || sourceStatus;
    const withoutActive = rows.filter((item) => Number(item.id) !== activeId);
    const grouped = groupRowsByStatus(withoutActive);
    const targetTasks = [...(grouped[targetStatus] || [])];
    const targetIndex = overTaskId
        ? targetTasks.findIndex((item) => Number(item.id) === Number(overTaskId))
        : targetTasks.length;
    const insertIndex = targetIndex >= 0
        ? targetIndex + (insertAfter ? 1 : 0)
        : targetTasks.length;

    targetTasks.splice(insertIndex, 0, {
        ...activeTask,
        status: targetStatus,
    });
    grouped[targetStatus] = targetTasks;

    return Object.entries(grouped).flatMap(([, tasks]) => tasks).map((task, index, allTasks) => ({
        ...task,
        sort_order: allTasks
            .filter((item) => String(item.status || "todo") === String(task.status || "todo"))
            .findIndex((item) => Number(item.id) === Number(task.id)),
    }));
}

function shouldInsertAfter(active, over) {
    const activeTop = active?.rect?.current?.translated?.top ?? active?.rect?.current?.initial?.top;
    const overTop = over?.rect?.top;
    const overHeight = over?.rect?.height || 0;

    if (!Number.isFinite(activeTop) || !Number.isFinite(overTop)) {
        return false;
    }

    return activeTop > overTop + (overHeight / 2);
}

function normalizeBoardRows(rows = []) {
    return [...rows].sort((first, second) => {
        const statusCompare = String(first.status || "todo").localeCompare(String(second.status || "todo"));

        if (statusCompare !== 0) {
            return statusCompare;
        }

        const orderCompare = Number(first.sort_order || 0) - Number(second.sort_order || 0);

        if (orderCompare !== 0) {
            return orderCompare;
        }

        return Number(second.id || 0) - Number(first.id || 0);
    });
}

function sameBoardOrder(previousRows, nextRows) {
    return previousRows.length === nextRows.length
        && previousRows.every((task, index) => {
            const nextTask = nextRows[index];

            return Number(task.id) === Number(nextTask?.id)
                && String(task.status || "todo") === String(nextTask?.status || "todo")
                && Number(task.sort_order || 0) === Number(nextTask?.sort_order || 0);
        });
}

function taskDragId(taskId) {
    return `${TASK_PREFIX}${taskId}`;
}

function taskIdFromDragId(id) {
    return Number(String(id || "").replace(TASK_PREFIX, "")) || null;
}
