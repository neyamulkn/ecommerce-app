import { cn } from "@backend/lib/utils";

import FormGroup from "./FormGroup";
import { Input } from "../ui/input";

export default function InputField({
    label,
    description,
    required,
    labelIcon,
    rightSlot,
    error,
    className,
    inputClassName,
    ...inputProps
}) {
    return (
        <FormGroup
            label={label}
            description={description}
            required={required}
            labelIcon={labelIcon}
            rightSlot={rightSlot}
            error={error}
            className={className}
        >
            <Input
                {...inputProps}
                className={cn(
                    "h-11 rounded-xl border-border/80 bg-settings-surface-muted px-4 text-sm text-settings-ink shadow-none placeholder:text-settings-subtle/80 focus-visible:border-[color:var(--settings-brand)] focus-visible:ring-[color:var(--settings-focus)]",
                    inputClassName
                )}
            />
        </FormGroup>
    );
}
