import { LoaderCircle } from "lucide-react";

import { cn } from "@backend/lib/utils";

export default function InboxLoadingState({ className, label }) {
    return (
        <div className={cn("grid flex-1 place-items-center p-8 text-sm text-slate-500", className)}>
            <span className="flex items-center gap-2"><LoaderCircle className="size-4 animate-spin" />{label}</span>
        </div>
    );
}
