import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";
import { crmService } from "../../../../services/crmService";
import { initialFormData, normalizePayload } from "../../../../utils/crmFormHelpers";
import { toDatetimeLocal, toOptions } from "../../../../utils/crmFormatters";
import LeadManageTab from "./LeadManageTab";
import { isPlainObject, minEditableDatetime, normalizeList, permissionsFor, selectOptions, uniqueIds } from "./leadDetailHelpers.jsx";

const DEFAULT_TASK_STATUS = "pending";
const COMPLETED_TASK_STATUS = "completed";

const config = {
    title: "Task",
    entity: "tasks",
    columns: ["title", "priority", "status", "deadline_at", "assigned_to"],
    optionGroups: { status: "task_statuses" },
    previewActionLabel: "View",
};

export default function LeadTasksTab({ lead, rows = [], meta, options = {}, onChanged, autoOpenCreate }) {
    const navigate = useNavigate();
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [localRows, setLocalRows] = useState(rows);
    const permissions = permissionsFor(can, "tasks", "task-management");

    useEffect(() => {
        setLocalRows(rows);
    }, [rows]);

    useEffect(() => {
        if (autoOpenCreate) {
            openForm();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoOpenCreate]);

    const openForm = (row = null) => {
        const editing = Boolean(row);
        const fields = taskFormFields(options, row);

        openFormModal({
            mode: editing ? "edit" : "create",
            title: `${editing ? "Edit" : "Add"} Task`,
            buttonName: editing ? "Save Changes" : "Create",
            maxWidth: "w-[min(560px,calc(100vw-2rem))]",
            formColumns: 2,
            initialData: taskInitialData(fields, row || {}),
            fields,
            onSubmit: async ({ inputValues }) => {
                const payload = taskPayload(inputValues, lead, row);
                const response = editing
                    ? await crmService.updateTask(row.id, payload)
                    : await crmService.createTask(payload);

                toastNotify.success(response.data?.message || "Task saved.");
                onChanged?.();
                return response;
            },
        });
    };

    return (
        <>
            <LeadManageTab
                config={{ ...config, permissions }}
                meta={meta}
                rows={localRows}
                onAdd={() => openForm()}
                onEdit={openForm}
                onDelete={removeTask}
                onPreview={openTaskDetails}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );

    function openTaskDetails(row) {
        navigate(`/admin/task-management/tasks?task=${row.id}`);
    }

    async function removeTask(row) {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Task",
            message: "This task will be deleted from Task Management.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return false;

        try {
            await crmService.removeTask(row.id);
            setLocalRows((current) => current.filter((item) => item.id !== row.id));
            toastNotify.success("Task deleted.");
            onChanged?.();
            return true;
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete task");
            return false;
        } finally {
            confirmModal.handleAlertClose();
        }
    }
}

function taskFormFields(options = {}, row = null) {
    const editing = Boolean(row);
    const minStartAt = editing ? minEditableDatetime(row.start_at, toDatetimeLocal) : "now";
    const minDeadlineAt = editing ? minEditableDatetime(row.deadline_at, toDatetimeLocal) : "now";

    return [
        { name: "title", label: "Task Title", type: "text", required: true, placeholder: "Example: Send bulk order quotation", colSpan: "full" },
        { name: "description", label: "Work Notes", type: "textarea", placeholder: "Add task details, customer request, or next action.", rows: 2, colSpan: "full" },
        { name: "priority", label: "Priority", type: "select", options: selectOptions(options.priority) },
        { name: "collaborators", label: "Assigned To", type: "multi-select", options: toOptions(options.assigned_to), placeholder: "Select assigned staff", searchPlaceholder: "Search staff..." },
        { name: "start_at", label: "Start Date", type: "datetime-local", min: minStartAt, placeholder: "When work should start" },
        { name: "deadline_at", label: "Deadline", type: "datetime-local", min: minDeadlineAt, placeholder: "When the task is due" },
        ...(editing ? [{ name: "status", label: "Status", type: "select", options: selectOptions(options.task_status) }] : []),
    ];
}

function taskInitialData(fields, row = {}) {
    const values = initialFormData(fields, row);

    values.collaborators = uniqueIds([row.assigned_to, ...taskCollaboratorIds(row)]);

    return values;
}

function taskPayload(inputValues, lead, row = null) {
    const values = {
        ...inputValues,
        related_entity: "lead",
        related_id: lead.id,
    };
    const assignees = uniqueIds(values.collaborators || []);
    const ownerId = assignees[0] || "";

    values.assigned_to = ownerId;
    values.status = values.status || DEFAULT_TASK_STATUS;
    values.metadata = {
        ...(isPlainObject(row?.metadata) ? row.metadata : {}),
        ...(isPlainObject(values.metadata) ? values.metadata : {}),
        collaborators: assignees.filter((id) => id !== ownerId),
    };

    if (values.status === COMPLETED_TASK_STATUS && !row?.completed_at) {
        values.completed_at = new Date().toISOString();
    } else if (values.status !== COMPLETED_TASK_STATUS && row?.completed_at) {
        values.completed_at = null;
    }

    delete values.collaborators;
    delete values.remind_at;

    return normalizePayload("tasks", values);
}

function taskCollaboratorIds(row = {}) {
    return uniqueIds(normalizeList(row.metadata?.collaborators).map((value) => isPlainObject(value) ? value.id : value));
}
