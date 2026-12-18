import { toOptions } from "../../../utils/taskFormatters";
import {
    minEditableDatetime,
    selectOptions,
} from "../../../utils/taskPageHelpers";

export function taskFields(options, row = null, permissions = {}) {
    const editing = Boolean(row);
    const minStartAt = editing ? minEditableDatetime(row.start_at) : "now";
    const minDeadlineAt = editing ? minEditableDatetime(row.deadline_at) : "now";
    const canAssign = permissions.canAssign ?? true;
    const canTags = permissions.canTags ?? true;

    return [
        { name: "title", label: "Task Subject", type: "text", required: true, placeholder: "Example: Send bulk order quotation", colSpan: "full" },
        {
            name: "related_entity",
            label: "Related Record",
            type: "module-record-select",
            recordIdField: "related_id",
            placeholder: "Select record source",
            recordPlaceholder: "Select related record",
            recordSearchPlaceholder: "Search related record...",
            emptyMessage: "No related records found.",
            colSpan: "full",
        },
        { name: "priority", label: "Priority", type: "select", options: selectOptions(options.priority) },
        ...(canTags ? [{ name: "tag_ids", label: "Tags", type: "multi-select", options: toOptions(options.task_tags), placeholder: "Select tags", searchPlaceholder: "Search tags..."}] : []),
        ...(canAssign ? [{ name: "collaborators", label: "Assigned To", type: "multi-select", options: toOptions(options.assigned_to), placeholder: "Select assigned staff", searchPlaceholder: "Search staff...", colSpan: "full" }] : []),
        { name: "start_at", label: "Start Date", type: "datetime-local", min: minStartAt, placeholder: "When work should start" },
        { name: "deadline_at", label: "Deadline", type: "datetime-local", min: minDeadlineAt, placeholder: "When the task is due" },
        ...(editing ? [{ name: "status", label: "Status", type: "select", options: selectOptions(options.task_status), colSpan: "full" }] : []),
        { name: "description", label: "Task Description", type: "textarea", colSpan: "full", placeholder: "Add task details, customer request, or next action.", rows: 2 },
    ];
}
