import { Inbox } from "lucide-react";

import { cn } from "@backend/lib/utils";

export default function InboxEmptyState({ className, label }) {
    return (
        <div className={cn("grid flex-1 place-items-center p-8 text-center text-sm text-slate-400", className)}>
            <div><Inbox className="mx-auto mb-3 size-9 opacity-40" /><p>{label}</p></div>
        </div>
    );
}
