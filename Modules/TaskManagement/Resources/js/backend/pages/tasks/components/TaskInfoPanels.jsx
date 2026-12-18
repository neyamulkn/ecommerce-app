import {
    Bell,
    Calendar,
    CalendarCheck2,
    CheckCircle2,
    CircleHelp,
    Plus,
    Star,
    Users,
    X,
    Zap,
} from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";
import {
    avatarInitials,
    DEFAULT_STATUS,
    formatTaskInfoDate,
    optionLabel,
    staffOption,
} from "../../../utils/taskPageHelpers";
import { display } from "../../../utils/taskFormatters";

export function TaskInfoPanel({ options = {}, task = {} }) {
    const assignedStaff = task.assigned_staff?.name || (task.assigned_to ? optionLabel(options.assigned_to || [], task.assigned_to) : "-");
    const rows = [
        { icon: Users, label: "Assigned To", value: assignedStaff },
        { icon: Star, label: "Status", value: optionLabel(options.task_status || [], task.status || DEFAULT_STATUS) },
        { icon: Calendar, label: "Start Date", value: formatTaskInfoDate(task.start_at) },
        { icon: CalendarCheck2, label: "Deadline", value: formatTaskInfoDate(task.deadline_at) },
        { icon: Zap, label: "Priority", value: task.priority ? optionLabel(options.priority || [], task.priority) : "-" },
        { icon: Bell, label: "Reminder", value: formatTaskInfoDate(task.remind_at) },
        task.completed_at ? { icon: CheckCircle2, label: "Completed", value: formatTaskInfoDate(task.completed_at), valueClassName: "font-medium text-emerald-600" } : null,
    ].filter(Boolean);

    return (
        <section>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                <CircleHelp size={17} className="text-slate-500" />
                Task Info
            </h3>
            <div className="space-y-3">
                {rows.map((row) => (
                    <TaskInfoItem key={row.label} {...row} />
                ))}
            </div>
        </section>
    );
}

function TaskInfoItem({ icon: Icon, label, value, valueClassName }) {
    return (
        <div className="flex min-w-0 items-center gap-3 text-sm">
            <Icon size={17} className="shrink-0 text-slate-400" />
            <div className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2">
                <span className="text-slate-500">{label}:</span>
                <span className={cn("min-w-0 truncate text-slate-700", valueClassName)}>
                    {value || "-"}
                </span>
            </div>
        </div>
    );
}

export function AssignedToPanel({
    assignedIds = [],
    availableStaff = [],
    canEdit = false,
    onAdd,
    onRemove,
    onSelectedStaffChange,
    primaryId = "",
    saving = false,
    selectedStaffId = "",
    staffOptions = [],
}) {
    const assignedStaff = assignedIds.map((id) => {
        const option = staffOption(staffOptions, id);

        return {
            id,
            email: option?.email || option?.description || "",
            isPrimary: primaryId && String(id) === String(primaryId),
            name: option?.name || option?.label || display(id),
        };
    });
    const canAdd = canEdit && availableStaff.length > 0;

    return (
        <section className="border-t pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <Users size={16} />
                    Assigned To
                </h3>
                {assignedStaff.length > 0 ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                        {assignedStaff.length}
                    </span>
                ) : null}
            </div>

            <div className="space-y-3">
                {assignedStaff.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                        {assignedStaff.map((staff) => (
                            <AssignedStaffChip
                                key={staff.id}
                                canRemove={canEdit && !staff.isPrimary}
                                email={staff.email}
                                isPrimary={staff.isPrimary}
                                name={staff.name}
                                onRemove={() => onRemove(staff.id)}
                                saving={saving}
                            />
                        ))}
                    </div>
                ) : (
                    <p className="rounded-md border border-dashed border-slate-200 bg-white px-3 py-3 text-sm text-slate-400">
                        No staff assigned.
                    </p>
                )}

                {canAdd ? (
                    <div className="flex gap-2">
                        <select
                            className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 py-2 text-sm text-slate-700"
                            title="Select staff to assign"
                            value={selectedStaffId}
                            onChange={(event) => onSelectedStaffChange(event.target.value)}
                        >
                            <option value="">Add assignee</option>
                            {availableStaff.map((staff) => <option key={staff.value} value={staff.value}>{staff.label}</option>)}
                        </select>
                        <Button type="button" title="Add assignee" disabled={saving || !selectedStaffId} onClick={onAdd}>
                            <Plus size={15} />
                            Add
                        </Button>
                    </div>
                ) : null}
            </div>
        </section>
    );
}

function AssignedStaffChip({ canRemove = false, email = "", isPrimary = false, name, onRemove, saving = false }) {
    return (
        <div className={cn(
            "group flex max-w-full items-center gap-2 rounded-md border px-2.5 py-2 text-sm",
            isPrimary ? "border-sky-100 bg-sky-50 text-sky-800" : "border-slate-200 bg-white text-slate-700",
        )}>
            <span className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold uppercase",
                isPrimary ? "bg-sky-100 text-sky-700" : "bg-slate-100 text-slate-600",
            )}>
                {avatarInitials(name)}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate font-medium leading-4">{name}</span>
                {email ? <span className="mt-0.5 block truncate text-xs leading-4 text-slate-500">{email}</span> : null}
            </span>
            {isPrimary ? <span className="shrink-0 rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">Primary</span> : null}
            {canRemove ? (
                <button
                    type="button"
                    title={`Remove ${name}`}
                    className="ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    disabled={saving}
                    onClick={onRemove}
                >
                    <X size={13} />
                </button>
            ) : null}
        </div>
    );
}
