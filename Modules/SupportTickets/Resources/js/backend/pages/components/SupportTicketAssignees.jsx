import { useEffect, useRef, useState } from "react";

import AssigneeManager from "@backend/components/assignee/AssigneeManager";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { supportTicketService } from "../../services/supportTicketService";

export default function SupportTicketAssignees({ onChanged, ticket }) {
    const can = useCan();
    const canAssign = can("support-tickets-assign");
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const rootRef = useRef(null);
    const assignees = ticket.assignees?.length ? ticket.assignees : (ticket.assignee ? [ticket.assignee] : []);

    useEffect(() => {
        if (!open) return undefined;
        const close = (event) => {
            if (event.target?.closest?.("[data-searchable-select-dropdown]")) return;
            if (!rootRef.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, [open]);

    const save = async (nextAssignees, successMessage) => {
        setSaving(true);
        try {
            const response = await supportTicketService.assign(ticket.id, nextAssignees.map((staff) => staff.id));
            onChanged?.(response.data?.data);
            setOpen(false);
            toastNotify.success(successMessage);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not update assigned staff.");
        } finally {
            setSaving(false);
        }
    };

    const add = (value, staff) => {
        if (!value || !staff || assignees.some((item) => String(item.id) === String(value))) return;
        save([...assignees, staff], "Assignee added.");
    };

    const remove = (staffId) => save(
        assignees.filter((staff) => String(staff.id) !== String(staffId)),
        "Assignee removed.",
    );

    return (
        <div ref={rootRef}>
            <AssigneeManager
                assignedStaff={assignees}
                asyncSearch
                canEdit={canAssign}
                onAdd={add}
                onOpenChange={setOpen}
                onRemove={remove}
                open={open}
                primaryId={ticket.assigned_to || assignees[0]?.id || ""}
                saving={saving}
            />
        </div>
    );
}