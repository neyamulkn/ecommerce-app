import * as LabelPrimitive from "@radix-ui/react-label";

import { cn } from "@backend/lib/utils";

function Label({ className, required, children, ...props }) {
    return (
        <LabelPrimitive.Root
            data-slot="label"
            className={cn(
                "flex items-center gap-1 text-sm font-medium select-none",
                "text-foreground/70",
                "transition-colors duration-200",
                "group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50",
                "peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
                className
            )}
            {...props}
        >
            {children}
            {required && (
                <span
                    className="text-destructive text-sm leading-none font-semibold"
                    aria-hidden="true"
                >
                    *
                </span>
            )}
        </LabelPrimitive.Root>
    );
}

export { Label };
