import { useState } from "react";

import { inboxService } from "@backend/services/inboxService";
import { toastNotify } from "@backend/utils/toast";

export default function InboxEnquiryWorkflow({ item, onChanged }) {
    const [saving, setSaving] = useState(false);

    const update = async (status) => {
        if (saving || item.status === status) return;
        setSaving(true);
        try {
            const response = await inboxService.updateStatus(item.id, status);
            const updated = response.data?.data;
            if (updated) {
                updated.sources = (updated.sources || []).map((source) => ({
                    ...source,
                    ...(item.sources || []).find((current) => String(current.id) === String(source.id)),
                }));
            }
            onChanged?.(updated);
            toastNotify.success("Enquiry status updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not update enquiry status.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div>
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Status</span>
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
                {[{ value: "open", label: "Open" }, { value: "resolved", label: "Resolved" }].map((option) => (
                    <button key={option.value} type="button" disabled={saving} onClick={() => update(option.value)} className={`rounded-md px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${item.status === option.value ? "bg-white text-cPrimary700 shadow-sm dark:bg-slate-800" : "text-slate-500 hover:text-slate-800"}`}>{option.label}</button>
                ))}
            </div>
        </div>
    );
}
