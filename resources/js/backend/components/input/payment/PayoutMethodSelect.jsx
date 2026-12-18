import { WalletCards } from "lucide-react";
import { memo, useCallback, useMemo } from "react";

import { getPayoutContext, getPayoutMethodFields } from "./paymentMethodConfig";
import { usePaymentMethods } from "./usePaymentMethods";

const defaultInputClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";
const EMPTY_OBJECT = Object.freeze({});

function PayoutMethodSelect({
    type = "default",
    method = "",
    details = EMPTY_OBJECT,
    required = false,
    methods,
    methodName = "payout_method",
    detailsName = "payout_details",
    methodError,
    detailsErrors = EMPTY_OBJECT,
    inputClassName = defaultInputClass,
    className = "",
    resetDetailsOnChange = true,
    onMethodChange,
    onDetailsChange,
}) {
    const { methods: configuredMethods } = usePaymentMethods("payout_profile");
    const availableMethods = useMemo(() => {
        const available = Array.isArray(methods) ? methods : configuredMethods;
        if (!method || available.some((option) => option.value === method)) return available;

        return [{ value: method, label: `${method} (Unavailable)`, type: "other", disabled: true }, ...available];
    }, [configuredMethods, method, methods]);
    const copy = useMemo(() => getPayoutContext(type), [type]);
    const selectedMethod = useMemo(
        () => availableMethods.find((option) => option.value === method) || null,
        [availableMethods, method]
    );
    const fields = useMemo(() => getPayoutMethodFields(selectedMethod?.type || method), [method, selectedMethod?.type]);

    const changeMethod = useCallback((nextMethod) => {
        onMethodChange?.(nextMethod);
        if (resetDetailsOnChange) onDetailsChange?.({});
    }, [onDetailsChange, onMethodChange, resetDetailsOnChange]);

    const setDetail = useCallback((name, value) => {
        onDetailsChange?.({ ...details, [name]: value });
    }, [details, onDetailsChange]);

    return (
        <div className={`rounded-xl border border-slate-200 bg-slate-50/60 p-4 ${className}`}>
            <div className="mb-4 flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-cPrimary600 shadow-sm ring-1 ring-slate-200">
                    <WalletCards size={17} />
                </span>
                <div>
                    <h3 className="text-sm font-semibold text-slate-900">{copy.title}</h3>
                    <p className="text-xs text-slate-500">{copy.description}</p>
                </div>
            </div>

            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                <span>Method{required ? <span className="text-red-500"> *</span> : null}</span>
                <select
                    name={methodName}
                    required={required}
                    value={method}
                    aria-invalid={Boolean(methodError)}
                    className={`${inputClassName} ${methodError ? "border-red-400" : ""}`}
                    onChange={(event) => changeMethod(event.target.value)}
                >
                    <option value="">{copy.placeholder}</option>
                    {availableMethods.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
                </select>
                <FieldError error={methodError} />
                {selectedMethod ? <span className="text-xs font-normal text-slate-500">{selectedMethod.description}</span> : null}
            </label>

            {fields.length ? (
                <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 md:grid-cols-2">
                    {fields.map((field) => {
                        const error = detailError(detailsErrors, detailsName, field.name);

                        return (
                            <label key={field.name} className="grid gap-1.5 text-sm font-medium text-slate-700">
                                <span>{field.label}{field.required ? <span className="text-red-500"> *</span> : null}</span>
                                <input
                                    name={`${detailsName}[${field.name}]`}
                                    required={field.required}
                                    value={details[field.name] || ""}
                                    maxLength={field.name === "secondary_info" ? 1000 : 500}
                                    placeholder={field.placeholder}
                                    aria-invalid={Boolean(error)}
                                    className={`${inputClassName} ${error ? "border-red-400" : ""}`}
                                    onChange={(event) => setDetail(field.name, event.target.value)}
                                />
                                <FieldError error={error} />
                            </label>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
}

function detailError(errors, detailsName, field) {
    const error = errors?.[field]
        ?? errors?.[`${detailsName}.${field}`];

    return Array.isArray(error) ? error[0] : error;
}

function FieldError({ error }) {
    const message = Array.isArray(error) ? error[0] : error;
    return message ? <span className="text-xs font-medium text-red-600">{message}</span> : null;
}

export default memo(PayoutMethodSelect);
