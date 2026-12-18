import { ArrowLeft } from "lucide-react";

import { cn } from "@backend/lib/utils";

import { sourceLabel, timeAgo } from "./inboxFormatters";

export default function InboxConversationHeader({ actions, activeSource, className, item, onBack, showBack = true }) {
    if (!item) return null;
    return (
        <header className={cn("shrink-0 border-b border-slate-200 px-5 py-4 dark:border-slate-800", className)}>
            {showBack && onBack ? <button type="button" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-cPrimary600 lg:hidden" onClick={onBack}><ArrowLeft size={13} />Back to inbox</button> : null}
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-cPrimary600">{sourceLabel(activeSource?.channel || activeSource?.provider)}</p><h2 className="mt-1 truncate text-lg font-semibold text-slate-950 dark:text-white">{item.subject}</h2><p className="mt-1 truncate text-xs text-slate-500">{item.contact?.name || item.contact?.email || "Unknown customer"} <span aria-hidden="true">&middot;</span> opened {timeAgo(item.created_at)}</p></div><div className="flex shrink-0 items-center gap-2"><span className="rounded-full bg-cPrimary50 px-2.5 py-1 text-xs font-semibold capitalize text-cPrimary700">{sourceLabel(item.status)}</span>{actions}</div></div>
        </header>
    );
}
