function Field({ label, required = false, error, className = "", children }) {
    return (
        <label className={`block text-sm font-medium text-slate-700 ${className}`}>
            <span>
                {label}
                {required ? (
                    <span className="text-rose-500" aria-hidden="true">
                        {" "}
                        *
                    </span>
                ) : null}
            </span>
            <div className="mt-1">{children}</div>
            {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
        </label>
    );
}

function inputClass(error) {
    return `w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none transition focus:ring-2 disabled:bg-slate-100 disabled:text-slate-500 ${error ? "border-rose-300 focus:ring-rose-500/20" : "border-slate-200 focus:border-cPrimary500 focus:ring-cPrimary500/20"}`;
}

export default function CustomerBillingCard({
    billing,
    errors = {},
    disabled = false,
    variant = "billing",
    onChange,
}) {
    const set = (field, value) => onChange?.({ ...billing, [field]: value });
    const error = (name) => (Array.isArray(errors[name]) ? errors[name][0] : errors[name]);
    const recipient = variant === "recipient";

    return (
        <div className="mt-2 border-t border-slate-200 pt-2">
            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    label={recipient ? "Recipient Name" : "Billing Name"}
                    required
                    error={error("billing_name")}
                    className="sm:col-span-2"
                >
                    <input
                        name="billing_name"
                        required
                        maxLength={255}
                        value={billing.billing_name || ""}
                        className={inputClass(error("billing_name"))}
                        disabled={disabled}
                        placeholder={
                            recipient ? "Customer, contact or company name" : "Customer name"
                        }
                        onChange={(event) => set("billing_name", event.target.value)}
                    />
                </Field>
                <Field label={recipient ? "Phone" : "Billing Phone"} error={error("billing_phone")}>
                    <input
                        name="billing_phone"
                        maxLength={50}
                        value={billing.billing_phone || ""}
                        className={inputClass(error("billing_phone"))}
                        disabled={disabled}
                        placeholder="Phone number"
                        onChange={(event) => set("billing_phone", event.target.value)}
                    />
                </Field>
                <Field label={recipient ? "Email" : "Billing Email"} error={error("billing_email")}>
                    <input
                        type="email"
                        name="billing_email"
                        maxLength={255}
                        value={billing.billing_email || ""}
                        className={inputClass(error("billing_email"))}
                        disabled={disabled}
                        placeholder="Email address"
                        onChange={(event) => set("billing_email", event.target.value)}
                    />
                </Field>
                <Field
                    label={recipient ? "Address" : "Billing Address"}
                    error={error("billing_address")}
                    className="sm:col-span-2"
                >
                    <textarea
                        name="billing_address"
                        maxLength={2000}
                        value={billing.billing_address || ""}
                        rows={2}
                        className={`${inputClass(error("billing_address"))} resize-y`}
                        disabled={disabled}
                        placeholder="Street address, city, state, postal code and country"
                        onChange={(event) => set("billing_address", event.target.value)}
                    />
                </Field>
            </div>
        </div>
    );
}
