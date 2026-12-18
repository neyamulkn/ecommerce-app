import { Check, Plus, X } from "lucide-react";
import { useState } from "react";

import StaffSelect from "@backend/components/input/StaffSelect";
import { cn } from "@backend/lib/utils";

export default function AssigneeManager({
    assignedStaff = [],
    asyncSearch = false,
    availableStaff = [],
    canEdit = false,
    onAdd,
    onOpenChange,
    onRemove,
    open = false,
    primaryId = "",
    saving = false,
    selectedStaffId = "",
}) {
    return (
        <div className="relative min-w-0" data-assignee-picker>
            {assignedStaff.length > 0 ? (
                <AvatarStack assignedStaff={assignedStaff} canEdit={canEdit} onAdd={() => onOpenChange?.(!open)} onRemove={onRemove} primaryId={primaryId} saving={saving} />
            ) : (
                <button type="button" title={canEdit ? "Assign staff" : "Assigned staff"} disabled={!canEdit || saving} onClick={() => onOpenChange?.(!open)} className={cn("inline-flex h-7 items-center gap-2 rounded-full border border-dashed border-slate-300 px-2.5 text-xs font-medium text-slate-500 transition disabled:cursor-not-allowed disabled:opacity-75", canEdit && !saving ? "hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700" : "cursor-default")}>
                    <span className="inline-flex size-5 items-center justify-center rounded-full border border-slate-300"><Plus size={11} /></span>
                    Add assignee
                </button>
            )}

            {open && canEdit ? (
                asyncSearch ? (
                    <AsyncAssigneePicker assignedStaff={assignedStaff} onAdd={onAdd} saving={saving} />
                ) : (
                    <AssigneePicker availableStaff={availableStaff} onAdd={onAdd} saving={saving} selectedStaffId={selectedStaffId} />
                )
            ) : null}
        </div>
    );
}

function AsyncAssigneePicker({ assignedStaff, onAdd, saving }) {
    const [value, setValue] = useState("");

    return (
        <div className="absolute left-0 top-9 z-50 w-[min(360px,calc(100vw-3rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-cDarkView">
            <p className="mb-2 text-xs font-semibold text-slate-500">Add assigned staff</p>
            <StaffSelect
                value={value}
                status="active"
                disabled={saving}
                placeholder="Search staff..."
                onChange={(nextValue, staff) => {
                    setValue("");
                    if (!nextValue || assignedStaff.some((item) => String(item.id) === String(nextValue))) return;
                    onAdd?.(String(nextValue), staff);
                }}
            />
        </div>
    );
}

function AssigneePicker({ availableStaff, onAdd, saving, selectedStaffId }) {
    const [search, setSearch] = useState("");
    const filteredStaff = availableStaff.filter((staff) => [staff.label, staff.name, staff.email, staff.description, staff.value].filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()));

    return (
        <div className="absolute left-0 top-9 z-50 w-[min(360px,calc(100vw-3rem))] overflow-hidden rounded-md border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 p-2"><input autoFocus className="h-10 w-full rounded-md border border-sky-500 px-3 text-sm text-slate-700 outline-none ring-2 ring-sky-100" placeholder="Search staff..." value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            <div className="max-h-52 overflow-y-auto py-1">
                {filteredStaff.map((staff) => (
                    <button key={staff.value} type="button" title={staff.email || staff.description || staff.label} disabled={saving} onClick={() => onAdd?.(String(staff.value), staff)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50">
                        <span className="min-w-0"><span className="block truncate font-medium">{staff.label}</span>{staff.email || staff.description ? <span className="mt-0.5 block truncate text-xs text-slate-400">{staff.email || staff.description}</span> : null}</span>
                        {String(selectedStaffId) === String(staff.value) ? <Check size={15} className="shrink-0 text-slate-500" /> : null}
                    </button>
                ))}
                {filteredStaff.length === 0 ? <p className="px-3 py-4 text-sm text-slate-400">{availableStaff.length === 0 ? "All staff are already assigned." : "No staff found."}</p> : null}
            </div>
        </div>
    );
}

function AvatarStack({ assignedStaff, canEdit, onAdd, onRemove, primaryId, saving }) {
    const [primaryStaff, ...otherStaff] = assignedStaff;

    return (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
            {primaryStaff ? <StaffPill staff={primaryStaff} /> : null}
            {otherStaff.length > 0 ? (
                <div className="flex -space-x-2">
                    {otherStaff.slice(0, 3).map((staff, index) => (
                        <span key={staff.id} title={staff.email || staff.name} className="group relative inline-flex size-7 items-center justify-center rounded-full border-2 border-white bg-pink-200 text-[10px] font-semibold text-pink-950 shadow-sm" style={{ zIndex: 10 - index }}>
                            {initials(staff.name || staff.email)}
                            {onRemove && String(staff.id) !== String(primaryId) ? <button type="button" title={`Remove ${staff.name}`} disabled={saving} onClick={() => onRemove(staff.id)} className="absolute -right-1 -top-1 hidden size-4 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm group-hover:flex hover:text-red-600 disabled:opacity-60"><X size={10} /></button> : null}
                        </span>
                    ))}
                    {otherStaff.length > 3 ? <span className="inline-flex size-7 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-[10px] font-semibold text-slate-600 shadow-sm">+{otherStaff.length - 3}</span> : null}
                </div>
            ) : null}
            {canEdit ? <button type="button" title="Manage assigned staff" disabled={saving} onClick={onAdd} className="inline-flex size-5 items-center justify-center rounded-full border border-slate-300 text-slate-700 shadow-sm hover:bg-sky-50 hover:text-sky-700"><Plus size={11} /></button> : null}
        </div>
    );
}

function StaffPill({ staff }) {
    return <span className="inline-flex min-w-0 max-w-full items-center gap-2"><span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-pink-200 text-[10px] font-semibold text-pink-950">{initials(staff.name || staff.email)}</span><span className="min-w-0 truncate text-sm font-medium text-slate-700">{staff.email || staff.name}</span></span>;
}

function initials(value) {
    return String(value || "S").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}