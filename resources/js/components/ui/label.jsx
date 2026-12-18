import * as LabelPrimitive from "@radix-ui/react-label";

import { cn } from "@/backend/lib/utils";

function Label({ className, required, ...props }) {
    return (
        <LabelPrimitive.Root
            data-slot="label"
            className={cn(
                "flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] select-none",
                "text-amber-800/80 dark:text-amber-300/80",
                "group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50",
                "peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
                className
            )}
            {...props}
        >
            {props.children}
            {required && (
                <span className="text-rose-500 text-sm leading-none" aria-hidden="true">
                    *
                </span>
            )}
        </LabelPrimitive.Root>
    );
}

export { Label };
