import { Field, FieldContent, FieldDescription, FieldLabel } from "@backend/components/ui/field";
import { cn } from "@backend/lib/utils";

export default function FormGroup({
    label,
    description,
    required = false,
    labelIcon,
    rightSlot,
    error,
    className,
    children,
}) {
    return (
        <Field className={cn("gap-2.5", className)}>
            <div className="flex items-center justify-between gap-2">
                {label ? (
                    <FieldLabel className="flex items-center gap-2 text-[13px] font-semibold text-settings-ink">
                        {labelIcon ? (
                            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-settings-surface-muted text-settings-subtle">
                                {labelIcon}
                            </span>
                        ) : null}
                        <span>{label}</span>
                        {required ? (
                            <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-destructive">
                                Required
                            </span>
                        ) : null}
                    </FieldLabel>
                ) : (
                    <span />
                )}
                {rightSlot ? <div className="text-xs text-settings-subtle">{rightSlot}</div> : null}
            </div>
            <FieldContent className="gap-1.5">
                {children}
                {description ? (
                    <FieldDescription className="text-xs leading-relaxed text-settings-subtle">
                        {description}
                    </FieldDescription>
                ) : null}
                {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
            </FieldContent>
        </Field>
    );
}
