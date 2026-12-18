import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { CrmOptionBadge } from "./CrmBadges";
import CrmStaffPerformanceLink from "./CrmStaffPerformanceLink";
import FollowUpContactCard from "./FollowUpContactCard";
import { display } from "../../utils/crmFormatters";

export default function FollowUpResultModal({ followUp, onClose, onUpdate, details = false, meta = {}, relatedRecord, hideRelatedRecord = false }) {
    const status = followUp ? <CrmOptionBadge value={followUp.status} group="follow_up_statuses" meta={meta} /> : null;
    const offset = Number(followUp?.reminder_offset_minutes || 0);
    const reminderUnit = offset % 1440 === 0 ? "day" : offset % 60 === 0 ? "hour" : "minute";
    const reminderAmount = reminderUnit === "day" ? offset / 1440 : reminderUnit === "hour" ? offset / 60 : offset;
    const reminder = followUp?.remind_at
        ? (offset ? `${reminderAmount} ${reminderUnit}${reminderAmount === 1 ? "" : "s"} before` : formatDateTime(followUp.remind_at))
        : "No reminder";
    const detailFields = followUp ? [
        ["Type", <CrmOptionBadge value={followUp.follow_up_type} group="follow_up_types" meta={meta} />],
        ["Status", status],
        ...(!hideRelatedRecord ? [["Related Record", relatedRecord || "-"]] : []),
        ["Assigned To", <CrmStaffPerformanceLink staffId={followUp.assigned_to} name={followUp.assigned_staff?.name || followUp.assignedStaff?.name || display(followUp.assigned_to)} />],
        ["Follow-up Date", formatDateTime(followUp.follow_up_at)],
        ["Reminder", reminder],
        ["Purpose", display(followUp.description), true],
        ["Remarks", display(followUp.result), true],
        ...(followUp.completed_at ? [["Completed At", formatDateTime(followUp.completed_at)]] : []),
        ...(followUp.next_follow_up_at ? [["Next Follow-up Time", formatDateTime(followUp.next_follow_up_at)]] : []),
        ...(followUp.remind_at && followUp.reminder_channels?.length
            ? [["Additional Reminder Channels", followUp.reminder_channels.join(", "), true]] : []),
    ] : [];
    const resultFields = followUp ? [
        ["Contact Outcome", status],
        ["Completed At", followUp.completed_at ? formatDateTime(followUp.completed_at) : "-"],
        ["Remarks", display(followUp.result), true],
        detailFields.find(([label]) => label === "Type"),
        detailFields.find(([label]) => label === "Assigned To"),
        ...(!hideRelatedRecord ? [["Related Record", relatedRecord || "-", true]] : []),
        detailFields.find(([label]) => label === "Follow-up Date"),
        detailFields.find(([label]) => label === "Reminder"),
        detailFields.find(([label]) => label === "Purpose"),
        ...(followUp.next_follow_up_at ? [["Next Follow-up Time", formatDateTime(followUp.next_follow_up_at), true]] : []),
        ...detailFields.filter(([label]) => label === "Additional Reminder Channels"),
    ] : [];
    const fields = details ? detailFields : resultFields;

    return (
        <Dialog open={Boolean(followUp)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] w-[min(680px,calc(100vw-2rem))] overflow-y-auto">
                <DialogHeader><DialogTitle>Follow-up Details</DialogTitle></DialogHeader>
                <FollowUpContactCard followUp={followUp} horizontal />
                {followUp ? (
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                        {fields.map(([label, value, fullWidth]) => (
                            <div key={label} className={fullWidth ? "sm:col-span-2" : undefined}>
                                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                                <dd className="mt-1 whitespace-pre-wrap break-words">{value}</dd>
                            </div>
                        ))}
                    </dl>
                ) : null}
                <DialogFooter>
                    <Button variant="outline" title="Close follow-up" onClick={onClose}>Close</Button>
                    {onUpdate && <Button title="Update follow-up" onClick={() => onUpdate(followUp)}>Update Follow-up</Button>}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
