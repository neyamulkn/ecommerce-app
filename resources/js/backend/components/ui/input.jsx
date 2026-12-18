import { cn } from "@backend/lib/utils";

import { Label } from "./label";

function Input({ className, type, label, required, id, icon, ...props }) {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
        <div className="group flex flex-col gap-1.5 w-full">
            {label && (
                <Label
                    htmlFor={inputId}
                    required={required}
                    className="group-focus-within:text-primary transition-colors duration-200"
                >
                    {label}
                </Label>
            )}

            <div className="relative w-full">
                {/* Left icon slot */}
                {icon && (
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/50 group-focus-within:text-primary transition-colors duration-200 pointer-events-none">
                        {icon}
                    </div>
                )}

                <input
                    id={inputId}
                    type={type}
                    required={required}
                    data-slot="input"
                    className={cn(
                        // Base layout
                        "w-full min-w-0  text-sm",
                        icon ? "pl-10 pr-4" : "px-4",
                        "py-2",

                        // Typography
                        "font-normal text-foreground",
                        "placeholder:text-muted-foreground/50",

                        // Background
                        "bg-background",

                        // Default border — grayscale
                        "border border-border",
                        "rounded-md",

                        // Default shadow — subtle
                        "shadow-xs",

                        // Smooth transitions
                        "transition-all duration-200 ease-in-out outline-none",

                        // Hover — primary tint border
                        "hover:border-primary/50",
                        "hover:shadow-[0_2px_8px_hsl(var(--primary)/0.08)]",

                        // Focus — deep primary with glow ring
                        "focus-visible:border-primary",

                        // File input
                        "file:text-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium",

                        // Disabled
                        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-muted",

                        // Invalid / error
                        "aria-invalid:border-destructive",
                        "aria-invalid:shadow-[0_0_0_3px_hsl(var(--destructive)/0.12)]",

                        className
                    )}
                    {...props}
                />

                {/* Bottom animated underline accent */}
            </div>
        </div>
    );
}

export { Input, Label };
