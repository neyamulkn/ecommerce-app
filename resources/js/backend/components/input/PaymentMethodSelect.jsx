import { memo, useCallback, useMemo } from "react";

import { getPaymentReferenceConfig } from "./payment/paymentMethodConfig";
import PaymentMethodDetails from "./payment/PaymentMethodDetails";
import { usePaymentMethods } from "./payment/usePaymentMethods";

const EMPTY_OBJECT = Object.freeze({});
const EMPTY_ARRAY = Object.freeze([]);

function PaymentMethodSelect({
    value = "",
    onChange,
    options,
    usage = "receive",
    placeholder = "Select payment method",
    className = "",
    error = false,
    showDetails = true,
    detailsValue = EMPTY_OBJECT,
    onDetailsChange,
    referenceValue = "",
    onReferenceChange,
    detailsErrors = EMPTY_OBJECT,
    detailsContext = "payment",
    referenceError,
    detailsClassName = "mt-4",
    resetDetailsOnChange = true,
    excludedValues = EMPTY_ARRAY,
    ...props
}) {
    const { methods: configuredMethods } = usePaymentMethods(usage);
    const normalizedOptions = useMemo(() => {
        const excluded = new Set(excludedValues);
        const available = (Array.isArray(options) ? options : configuredMethods)
            .filter((option) => !excluded.has(option.value));
        if (!value || available.some((option) => option.value === value)) return available;

        return [{ value, label: `${value} (Unavailable)`, disabled: true }, ...available];
    }, [configuredMethods, excludedValues, options, value]);
    const selectedMethod = useMemo(
        () => normalizedOptions.find((option) => option.value === value),
        [normalizedOptions, value]
    );

    const changeMethod = useCallback((event) => {
        onChange?.(event.target.value);
        if (resetDetailsOnChange) {
            onDetailsChange?.({});
            onReferenceChange?.("");
        }
    }, [onChange, onDetailsChange, onReferenceChange, resetDetailsOnChange]);

    return (
        <>
            <select value={value} className={className} aria-invalid={Boolean(error)} onChange={changeMethod} {...props}>
                <option value="">{placeholder}</option>
                {normalizedOptions.map((option) => (
                    <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>
                ))}
            </select>
            {showDetails && value ? (
                <PaymentMethodDetails
                    method={value}
                    methodType={selectedMethod?.type}
                    context={detailsContext}
                    value={detailsValue}
                    errors={detailsErrors}
                    className={detailsClassName}
                    referenceValue={referenceValue}
                    referenceError={referenceError}
                    onChange={onDetailsChange}
                    onReferenceChange={onReferenceChange}
                />
            ) : null}
        </>
    );
}

export { getPaymentReferenceConfig };
export default memo(PaymentMethodSelect);
