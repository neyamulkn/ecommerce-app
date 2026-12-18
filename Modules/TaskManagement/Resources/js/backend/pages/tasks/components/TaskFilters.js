import { toOptions } from "../../../utils/taskFormatters";

export function buildFilterFields(options) {
    return [
        { name: "search", type: "text", placeholder: "Search tasks...", showInToolbar: true },
        { name: "work_queue", type: "select", placeholder: "All Tasks", options: toOptions(workQueueOptions()), showInToolbar: true },
        { name: "status", type: "select", placeholder: "All Status", options: toOptions(options.task_status || []) },
        { name: "priority", type: "select", placeholder: "All Priorities", options: toOptions(options.priority || []) },
        { name: "tag_id", type: "select", placeholder: "All Tags", options: toOptions(options.task_tags || []) },
        { name: "assigned_to", type: "select", placeholder: "All Staff", options: toOptions(options.assigned_to || []) },
        { name: "date", type: "date", placeholder: "Due Date" },
    ];
}

export function workQueueOptions() {
    return [
        { value: "assigned_to_me", label: "My Tasks" },
        { value: "assigned_by_me", label: "Assigned by me" },
        { value: "due_today", label: "Due today" },
        { value: "upcoming", label: "Upcoming" },
        { value: "overdue", label: "Overdue" },
        { value: "watching", label: "Watching" },
        { value: "completed_recently", label: "Completed recently" },
        { value: "waiting_for_others", label: "Waiting for others" },
    ];
}

export function columns() {
    return [
        { label: "#", width: "50px" },
        { label: "Task", width: "260px" },
        { label: "Start Date", width: "165px" },
        { label: "Due Date", width: "165px" },
        { label: "Related Record", width: "180px" },
        { label: "Assigned To", width: "140px" },
        { label: "Priority", width: "100px" },
        { label: "Status", width: "150px" },
        { label: "Actions", width: "150px", className: "text-right" },
    ];
}
