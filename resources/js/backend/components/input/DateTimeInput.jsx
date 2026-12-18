import { forwardRef, memo } from "react";

import { getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";

import InputLabel from "./InputLabel";

/**
 * A styled datetime-local field.
 *
 * API UTC values are displayed in the business timezone. Values emitted by the
 * field remain local wall-clock values for backend UTC normalization.
 */
const DateTimeInput = forwardRef(function DateTimeInput(
    {
        label,
        name,
        value = "",
        onChange,
        required = false,
        disabled = false,
        noLabel = false,
        min,
        max,
        step = 60,
        error = false,
        errorMessage = "",
        className = "",
        wrapperClassName = "",
        ...inputProps
    },
    ref,
) {
    const hasError = Boolean(error || errorMessage);
    const message = errorMessage || (typeof error === "string" ? error : "");
    const errorId = name && message ? `${name}-error` : undefined;
    const inputValue = toDateTimeInputValue(value);

    return (
        <div className={`w-full ${wrapperClassName}`.trim()}>
            {!noLabel && <InputLabel label={label} required={required} />}

            <input
                ref={ref}
                type="datetime-local"
                name={name}
                value={inputValue}
                required={required}
                disabled={disabled}
                min={toDateTimeInputValue(min)}
                max={toDateTimeInputValue(max)}
                step={step}
                aria-invalid={hasError || undefined}
                aria-describedby={errorId}
                data-error={required && label ? `${label} is required` : undefined}
                className={`common-input-text common-input-height common-input-border w-full rounded-lg px-2 outline-none focus:outline-none md:px-3 dark:bg-slate-900 dark:text-white ${
                    hasError ? "require-filed-border" : ""
                } ${disabled ? "cursor-not-allowed bg-cGray50 opacity-60" : ""} ${className}`.trim()}
                onChange={(event) => onChange?.(event.target.value, event)}
                {...inputProps}
            />

            {message && (
                <p id={errorId} className="mt-1 text-sm text-[#DA3E33]">
                    {message}
                </p>
            )}
        </div>
    );
});

function toDateTimeInputValue(value) {
    if (!value) {
        return "";
    }

    const stringValue = String(value);

    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(stringValue)) {
        return stringValue;
    }

    return getDateTimeInputValue(value);
}

export default memo(DateTimeInput);
