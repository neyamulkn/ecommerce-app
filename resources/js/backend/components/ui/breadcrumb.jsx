import { Slot } from "@radix-ui/react-slot";
import { ChevronRight, MoreHorizontal } from "lucide-react";

import { cn } from "@backend/lib/utils";

function Breadcrumb({ ...props }) {
    return <nav aria-label="breadcrumb" data-slot="breadcrumb" {...props} />;
}

function BreadcrumbList({ className, ...props }) {
    return (
        <ol
            data-slot="breadcrumb-list"
            className={cn("flex flex-wrap items-center gap-1 text-sm wrap-break-word", className)}
            {...props}
        />
    );
}

function BreadcrumbItem({ className, ...props }) {
    return (
        <li
            data-slot="breadcrumb-item"
            className={cn("inline-flex items-center gap-1", className)}
            {...props}
        />
    );
}

function BreadcrumbLink({ asChild, className, ...props }) {
    const Comp = asChild ? Slot : "a";

    return (
        <Comp
            data-slot="breadcrumb-link"
            className={cn(
                "relative inline-flex items-center gap-1",
                "text-muted-foreground/70 font-medium text-sm",
                "px-2.5 py-1 rounded-lg",
                "transition-all duration-200 ease-in-out",
                // Hover state
                "hover:text-primary",
                "hover:bg-primary/8",
                // Active press
                "active:scale-95",
                // Underline on hover
                "after:absolute after:bottom-0.5 after:left-2.5 after:right-2.5",
                "after:h-[1.5px] after:rounded-full after:bg-primary",
                "after:scale-x-0 after:origin-left",
                "after:transition-transform after:duration-200",
                "hover:after:scale-x-100",
                className
            )}
            {...props}
        />
    );
}

function BreadcrumbPage({ className, ...props }) {
    return (
        <span
            data-slot="breadcrumb-page"
            role="link"
            aria-disabled="true"
            aria-current="page"
            className={cn(
                "inline-flex items-center gap-1",
                "text-primary font-semibold text-sm",
                "px-2.5 py-1 rounded-lg",
                "bg-primary/10 border border-primary/20",
                "shadow-[inset_0_1px_0_hsl(var(--primary)/0.12)]",
                className
            )}
            {...props}
        />
    );
}

function BreadcrumbSeparator({ children, className, ...props }) {
    return (
        <li
            data-slot="breadcrumb-separator"
            role="presentation"
            aria-hidden="true"
            className={cn(
                "flex items-center text-border",
                "[&>svg]:size-3.5 [&>svg]:stroke-[2.5]",
                className
            )}
            {...props}
        >
            {children ?? <ChevronRight className="text-muted-foreground/40" />}
        </li>
    );
}

function BreadcrumbEllipsis({ className, ...props }) {
    return (
        <span
            data-slot="breadcrumb-ellipsis"
            role="presentation"
            aria-hidden="true"
            className={cn(
                "inline-flex size-7 items-center justify-center rounded-lg",
                "text-muted-foreground/60",
                "border border-border/60",
                "bg-muted/40",
                "hover:bg-primary/8 hover:text-primary hover:border-primary/20",
                "transition-all duration-200 cursor-pointer",
                "active:scale-95",
                className
            )}
            {...props}
        >
            <MoreHorizontal className="size-3.5" />
            <span className="sr-only">More</span>
        </span>
    );
}

export {
    Breadcrumb,
    BreadcrumbEllipsis,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
};
