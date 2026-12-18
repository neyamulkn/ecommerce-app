import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";
import { taskManagementService } from "../services/taskManagementService";
import {
    COMPLETED_STATUS,
    DEFAULT_STATUS,
    ENTITY,
    initialRelatedData,
    normalizeRelatedPayload,
} from "../utils/taskPageHelpers";
import { defaultOptionValue } from "../utils/taskFormHelpers";
import { taskFields } from "../pages/tasks/components/TaskFormFields";

export default function useTaskActions({
    confirmModal,
    filters,
    load,
    options,
    page,
    rows,
    setDetailTask,
    setPage,
    setRows,
    canAssign = true,
    canTags = true,
}) {
    const openTaskModal = (row = null) => {
        const editing = Boolean(row);
        const fields = taskFields(options, row, { canAssign, canTags });

        openFormModal({
            mode: editing ? "edit" : "create",
            title: editing ? "Edit Task" : "Add Task",
            buttonName: editing ? "Save Changes" : "Create",
            maxWidth: "w-[min(560px,calc(100vw-2rem))]",
            formColumns: 2,
            initialData: initialRelatedData(fields, row || { priority: defaultOptionValue(options.priority), related_entity: "" }),
            fields,
            onSubmit: async ({ inputValues }) => {
                const payload = normalizeRelatedPayload(ENTITY, inputValues, row);
                if (!editing) {
                    payload.status = DEFAULT_STATUS;
                }

                const response = editing
                    ? await taskManagementService.update(ENTITY, row.id, payload)
                    : await taskManagementService.create(ENTITY, payload);
                const saved = response.data?.data;

                if (editing) {
                    setRows((current) => current.map((item) => item.id === row.id ? (saved || item) : item));
                    setDetailTask((current) => current?.id === row.id ? (saved || current) : current);
                } else {
                    setPage(1);
                    load(1, filters);
                }

                toastNotify.success(response.data?.message || `Task ${editing ? "updated" : "created"}.`);
                return response;
            },
        });
    };

    const markComplete = async (row) => {
        try {
            const response = await taskManagementService.completeTask(row.id);
            const updated = response.data?.data;

            setRows((current) => current.map((item) => item.id === row.id ? (updated || item) : item));
            setDetailTask((current) => current?.id === row.id ? (updated || current) : current);
            toastNotify.success(response.data?.message || "Task marked as completed.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to complete task");
        }
    };

    const updateTask = async (row, payload, successMessage = "Task updated.") => {
        const nextPayload = { ...payload };

        if (Object.prototype.hasOwnProperty.call(nextPayload, "status")) {
            const nextStatus = String(nextPayload.status || "").toLowerCase();

            if (nextStatus === COMPLETED_STATUS && !row?.completed_at) {
                nextPayload.completed_at = new Date().toISOString();
            } else if (nextStatus !== COMPLETED_STATUS && row?.completed_at) {
                nextPayload.completed_at = null;
            }
        }

        const response = await taskManagementService.update(ENTITY, row.id, {
            title: row.title,
            ...nextPayload,
        });
        const updated = response.data?.data || { ...row, ...nextPayload };

        setRows((current) => current.map((item) => item.id === row.id ? updated : item));
        setDetailTask((current) => current?.id === row.id ? updated : current);
        toastNotify.success(response.data?.message || successMessage);

        return updated;
    };

    const updateTaskFromResponse = (row, response, fallbackMessage) => {
        const updated = response.data?.data || row;

        setRows((current) => current.map((item) => item.id === row.id ? updated : item));
        setDetailTask((current) => current?.id === row.id ? updated : current);
        toastNotify.success(response.data?.message || fallbackMessage);

        return updated;
    };

    const reorderTasks = async (orderedTasks) => {
        const response = await taskManagementService.reorderTasks(orderedTasks);
        const updatedTasks = response.data?.data || [];

        if (Array.isArray(updatedTasks) && updatedTasks.length > 0) {
            setRows((current) => {
                const updatedById = new Map(updatedTasks.map((task) => [Number(task.id), task]));

                return current.map((item) => updatedById.get(Number(item.id)) || item);
            });
            setDetailTask((current) => current ? (updatedTasks.find((item) => Number(item.id) === Number(current.id)) || current) : current);
        }

        return updatedTasks;
    };

    const createSubtask = async (row, payload) => {
        try {
            const response = await taskManagementService.createSubtask(row.id, payload);

            return updateTaskFromResponse(row, response, "Subtask created.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to create subtask");
            throw error;
        }
    };

    const updateSubtask = async (row, subtask, payload) => {
        try {
            const response = await taskManagementService.updateSubtask(row.id, subtask.id, payload);

            return updateTaskFromResponse(row, response, "Subtask updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update subtask");
            throw error;
        }
    };

    const removeSubtask = async (row, subtask) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Subtask",
            message: "This subtask will be removed from the task.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return row;

        try {
            const response = await taskManagementService.removeSubtask(row.id, subtask.id);

            return updateTaskFromResponse(row, response, "Subtask deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete subtask");
            return row;
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const toggleWatch = async (row, watching) => {
        try {
            const response = watching
                ? await taskManagementService.unwatchTask(row.id)
                : await taskManagementService.watchTask(row.id);
            const updated = response.data?.data || row;

            setRows((current) => current.map((item) => item.id === row.id ? updated : item));
            setDetailTask((current) => current?.id === row.id ? updated : current);
            toastNotify.success(response.data?.message || (watching ? "Task unwatched." : "Task watched."));

            return updated;
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update watch status");
            return row;
        }
    };

    const syncWatchers = async (row, watchers) => {
        try {
            const response = await taskManagementService.syncTaskWatchers(row.id, watchers);
            const updated = response.data?.data || row;

            setRows((current) => current.map((item) => item.id === row.id ? updated : item));
            setDetailTask((current) => current?.id === row.id ? updated : current);
            toastNotify.success(response.data?.message || "Task watchers updated.");

            return updated;
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update task watchers");
            return row;
        }
    };


    const remove = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Task",
            message: "This task will be deleted from Task Management.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return false;

        try {
            const nextPage = rows.length === 1 && page > 1 ? page - 1 : page;
            await taskManagementService.remove(ENTITY, row.id);
            load(nextPage, filters);
            if (nextPage !== page) setPage(nextPage);
            toastNotify.success("Task deleted.");
            return true;
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete task");
            return false;
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return {
        markComplete,
        openCreateModal: () => openTaskModal(),
        openEditModal: openTaskModal,
        remove,
        createSubtask,
        removeSubtask,
        reorderTasks,
        syncWatchers,
        toggleWatch,
        updateSubtask,
        updateTask,
    };
}
