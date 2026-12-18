import { memo } from "react";

import { getPaymentReferenceConfig } from "./paymentMethodConfig";

const inputClass = "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

function PaymentMethodDetails({
    method = "",
    methodType,
    context = "payment",
    value = {},
    onChange,
    errors = {},
    className = "",
    referenceValue = "",
    onReferenceChange,
    referenceError,
    // Off when the form shows the reference itself (e.g. next to the amount); the method info still shows here.
    showReference = true,
}) {
    const type = methodType || "other";
    const info = getMethodInfoConfig(type, context);

    if (!method) return null;

    return (
        <div className={`grid gap-4 sm:grid-cols-2 ${className}`}>
            <MethodInfoField
                config={info}
                value={value.method_info || ""}
                error={detailError(errors, "method_info")}
                onChange={(method_info) => onChange?.({ method_info })}
            />
            {showReference ? (
                <ReferenceField method={method} methodType={type} value={referenceValue} error={referenceError} onChange={onReferenceChange} />
            ) : null}
        </div>
    );
}

function MethodInfoField({ config, value, error, onChange }) {
    return (
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
            <span>{config.label}{config.required ? " *" : ""}</span>
            <input
                name="payment.meta.payment_details.method_info"
                value={value}
                required={config.required}
                maxLength={500}
                placeholder={config.placeholder}
                className={`${inputClass} ${error ? "border-red-400 focus:border-red-500" : ""}`}
                onChange={(event) => onChange(event.target.value)}
            />
            <FieldError error={error} />
        </label>
    );
}

function ReferenceField({ method, methodType, value, error, onChange }) {
    const config = getPaymentReferenceConfig(method, methodType);
    if (!config.show) return null;

    return (
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
            <span>{config.label}{config.required ? " *" : ""}</span>
            <input
                name="payment.reference_no"
                value={value}
                required={config.required}
                placeholder={config.placeholder}
                className={`${inputClass} ${error ? "border-red-400 focus:border-red-500" : ""}`}
                onChange={(event) => onChange?.(event.target.value)}
            />
            <FieldError error={error} />
        </label>
    );
}

function FieldError({ error }) {
    return error ? <p className="text-xs font-medium text-red-600">{error}</p> : null;
}

function detailError(errors, field) {
    const error = errors?.[field]
        ?? errors?.[`payment_details.${field}`]
        ?? errors?.[`meta.payment_details.${field}`]
        ?? errors?.[`payment.meta.payment_details.${field}`];

    return Array.isArray(error) ? error[0] : error;
}

function getMethodInfoConfig(type, context) {
    if (context === "refund") {
        if (type === "cash") {
            return { label: "Cash Refund Details", placeholder: "e.g. Returned to customer at counter; signed voucher received", required: true };
        }

        if (type === "bank") {
            return { label: "Refund Destination Bank", placeholder: "e.g. Customer bank and account ending 7821", required: true };
        }

        if (type === "mobile_wallet") {
            return { label: "Mobile Wallet Info", placeholder: "e.g. Provider and mobile number ending 7821", required: true };
        }

        if (type === "card") {
            return { label: "Card Refund Details", placeholder: "e.g. Refunded to original card ending 4242", required: true };
        }

        if (type === "cheque") {
            return { label: "Refund Cheque Details", placeholder: "e.g. Payee name, bank and branch", required: true };
        }

        return { label: "Refund Destination Details", placeholder: "Describe exactly where and how the customer received the refund", required: true };
    }

    if (type === "cash") {
        return { label: "Cash Received Info", placeholder: "e.g. Received at the counter", required: false };
    }

    if (type === "bank") {
        return { label: "Bank / Account Info", placeholder: "e.g. Sender bank or account name", required: true };
    }

    if (type === "mobile_wallet") {
        return { label: "Mobile Wallet Info", placeholder: "e.g. Provider and sender mobile number", required: true };
    }

    if (type === "card") {
        return { label: "Card Info", placeholder: "e.g. Card type and last 4 digits only", required: true };
    }

    if (type === "cheque") {
        return { label: "Bank / Cheque Info", placeholder: "e.g. Bank name, branch or payee", required: true };
    }

    return { label: "Payment / Provider Info", placeholder: "Describe how the payment was received", required: true };
}

export default memo(PaymentMethodDetails);
