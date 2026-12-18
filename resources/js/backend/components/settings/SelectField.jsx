import InputSelect from "@backend/components/input/InputSelect";

import FormGroup from "./FormGroup";

export default function SelectField({
    label,
    description,
    required,
    labelIcon,
    rightSlot,
    error,
    value,
    onValueChange,
    placeholder,
    disabled = false,
    options = [],
    className,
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
            <InputSelect
                value={value}
                onChange={onValueChange}
                disabled={disabled}
                placeholder={placeholder}
                options={options}
                triggerClassName="h-11 rounded-xl border-border/80 bg-settings-surface-muted px-4 text-settings-ink shadow-none"
            />
        </FormGroup>
    );
}
