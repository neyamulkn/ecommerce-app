import { Label } from "@backend/components/ui/label";
import { cn } from "@backend/lib/utils";

export default function FormField({
    label,
    htmlFor,
    description,
    required = false,
    error,
    rightSlot,
    className,
    children,
}) {
    return (
        <div className={cn("space-y-2.5", className)}>
            {label ? (
                <div className="flex items-center justify-between gap-2">
                    <Label
                        htmlFor={htmlFor}
                        className="text-[13px] font-semibold tracking-[0.01em] text-settings-ink"
                    >
                        {label}
                        {required ? (
                            <span className="ml-1.5 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-destructive">
                                Required
                            </span>
                        ) : null}
                    </Label>
                    {rightSlot ? (
                        <span className="text-xs text-settings-subtle">{rightSlot}</span>
                    ) : null}
                </div>
            ) : null}
            {children}
            {description ? (
                <p className="text-xs leading-relaxed text-settings-subtle/95">{description}</p>
            ) : null}
            {error ? <p className="text-xs font-semibold text-destructive">{error}</p> : null}
        </div>
    );
}
