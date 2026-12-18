import { CheckCircle2, Clock3, Flag, UserRound } from "lucide-react";

import { cn } from "@backend/lib/utils";

import InboxAssignees from "./InboxAssignees";
import InboxEnquiryDetails from "./InboxEnquiryDetails";
import InboxEnquiryWorkflow from "./InboxEnquiryWorkflow";
import { formatDateTime, sourceLabel } from "./inboxFormatters";

export default function InboxDetailsPanel({
    assignees,
    children,
    className,
    display,
    item,
    onItemChange,
    source,
}) {
    if (!item) return null;
    const view = {
        access: true, assignees: true, contact: true, created: true,
        customer: true, priority: true, title: true,
        ...(display || {}),
    };

    return (
        <aside className={cn("min-h-0 overflow-y-auto p-5", className)}>
            <div className="space-y-6">
                <div>
                    {view.title ? <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Conversation details</p> : null}
                    <div className={cn("space-y-4", view.title && "mt-4")}>
                        {view.customer ? <Detail icon={UserRound} label="Customer" value={item.contact?.name || item.contact?.email} /> : null}
                        {view.assignees ? <div><span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Assignees</span>{assignees || <InboxAssignees item={item} source={source} onChanged={onItemChange} />}</div> : null}
                        {view.priority ? <Detail icon={Flag} label="Priority" value={sourceLabel(item.priority)} /> : null}
                        {view.created ? <Detail icon={Clock3} label="Created" value={formatDateTime(item.created_at)} /> : null}
                        {view.access ? <Detail icon={CheckCircle2} label="Your access" value={source?.can_reply ? "Can reply" : source?.supports_internal ? "Internal notes only" : "Read only"} /> : null}
                        {source?.provider === "enquiries" ? <InboxEnquiryWorkflow item={item} onChanged={onItemChange} /> : null}
                    </div>
                </div>
                {view.contact ? <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Contact</p>
                    <p className="break-words text-sm text-slate-600 dark:text-slate-300">{item.contact?.email || "No email"}</p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.contact?.phone || "No phone"}</p>
                </div> : null}
                {source?.provider === "enquiries" ? <InboxEnquiryDetails details={item.enquiry_details} /> : null}
                {children}
            </div>
        </aside>
    );
}

function Detail({ icon: Icon, label, value }) {
    return <div className="flex items-start gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Icon size={15} /></span><span className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</span><span className="mt-0.5 block break-words text-sm font-medium text-slate-700 dark:text-slate-200">{value || "Not set"}</span></span></div>;
}