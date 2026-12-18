import { cn } from "@backend/lib/utils";

export default function ActivityEventBadge({ className, label, tone = "border-slate-200 bg-slate-50 text-slate-700" }) {
    return (
        <span className={cn("inline-flex min-h-6 items-center rounded-md border px-2 py-0.5 text-[11px] font-medium", tone, className)}>
            {label}
        </span>
    );
}
