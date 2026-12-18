import { Input } from "@backend/components/ui/input";
import { cn } from "@backend/lib/utils";

import FormField from "./FormField";

export default function InputField({
    label,
    htmlFor,
    description,
    required,
    error,
    rightSlot,
    className,
    inputClassName,
    ...inputProps
}) {
    return (
        <FormField
            label={label}
            htmlFor={htmlFor}
            description={description}
            required={required}
            error={error}
            rightSlot={rightSlot}
            className={className}
        >
            <Input
                id={htmlFor}
                className={cn(
                    "h-11 rounded-xl border-border/80 bg-settings-surface-muted/85 px-4 text-sm text-settings-ink",
                    "shadow-none placeholder:text-settings-subtle/75",
                    "focus-visible:border-settings-brand focus-visible:ring-settings-focus",
                    "disabled:cursor-not-allowed disabled:opacity-60",
                    inputClassName
                )}
                {...inputProps}
            />
        </FormField>
    );
}
