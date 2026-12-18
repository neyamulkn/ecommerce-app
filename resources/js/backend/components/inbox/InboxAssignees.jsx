import { useEffect, useRef, useState } from "react";

import AssigneeManager from "@backend/components/assignee/AssigneeManager";
import { inboxService } from "@backend/services/inboxService";
import { toastNotify } from "@backend/utils/toast";

export default function InboxAssignees({ item, onChanged, service = inboxService, source }) {
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const rootRef = useRef(null);
    const assignees = item.assignees?.length ? item.assignees : (item.assignee ? [item.assignee] : []);

    useEffect(() => {
        if (!open) return undefined;
        const close = (event) => {
            if (event.target?.closest?.("[data-searchable-select-dropdown]")) return;
            if (!rootRef.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, [open]);

    const save = async (nextAssignees, message) => {
        setSaving(true);
        try {
            const response = await service.assign(item.id, {
                source_id: source.id,
                user_ids: nextAssignees.map((staff) => Number(staff.id)),
            });
            const updated = response.data?.data;
            if (updated) {
                updated.sources = (updated.sources || []).map((entry) => ({
                    ...entry,
                    ...(item.sources || []).find((current) => String(current.id) === String(entry.id)),
                }));
            }
            onChanged?.(updated);
            setOpen(false);
            toastNotify.success(message);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not update assigned staff.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div ref={rootRef}>
            <AssigneeManager
                assignedStaff={assignees}
                asyncSearch
                canEdit={Boolean(source?.can_assign)}
                onAdd={(value, staff) => {
                    if (!value || !staff || assignees.some((entry) => String(entry.id) === String(value))) return;
                    save([...assignees, staff], "Assignee added.");
                }}
                onOpenChange={setOpen}
                onRemove={(staffId) => save(assignees.filter((staff) => String(staff.id) !== String(staffId)), "Assignee removed.")}
                open={open}
                primaryId={item.assignee?.id || assignees[0]?.id || ""}
                saving={saving}
            />
        </div>
    );
}
