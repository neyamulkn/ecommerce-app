import { cn } from "@backend/lib/utils";

export default function RequiredMark({ className }) {
    return (
        <span aria-hidden="true" className={cn("ml-1 text-cRed600", className)}>
            *
        </span>
    );
}
