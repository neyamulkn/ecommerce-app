import { Building2 } from "lucide-react";
import { useEffect, useState } from "react";

import CustomerSelect from "@backend/components/input/CustomerSelect";
import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";

const inputClass =
    "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";

function emptyForm(options) {
    return {
        customer_id: "",
        company_name: "",
        customer_group_id: String(options.groups?.[0]?.id || ""),
        payment_term_id: "",
        status: "active",
        credit_limit: "0",
        notes: "",
    };
}

export default function B2BCustomerFormModal({
    open,
    profile = null,
    options = {},
    saving = false,
    onClose,
    onSubmit,
}) {
    const [form, setForm] = useState(() => emptyForm(options));
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [errors, setErrors] = useState({});
    const editing = Boolean(profile);

    useEffect(() => {
        if (!open) return;
        setErrors({});
        setSelectedCustomer(profile?.customer || null);
        setForm(
            profile
                ? {
                      customer_id: String(profile.customer_id),
                      company_name: profile.customer?.company_name || "",
                      customer_group_id: String(profile.customer_group?.id || ""),
                      payment_term_id: String(profile.payment_term?.id || ""),
                      status: profile.status || "active",
                      credit_limit: String(profile.credit_limit ?? 0),
                      notes: profile.notes || "",
                  }
                : emptyForm(options)
        );
    }, [open, profile, options]);

    const update = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: "" }));
    };

    const selectCustomer = (customerId, customer) => {
        setSelectedCustomer(customer);
        setForm((current) => ({
            ...current,
            customer_id: customerId,
            company_name: customer?.company_name || current.company_name,
        }));
        setErrors((current) => ({ ...current, customer_id: "" }));
    };

    const save = async () => {
        const nextErrors = {};
        if (!form.customer_id) nextErrors.customer_id = "Select an existing customer.";
        if (!form.company_name.trim()) nextErrors.company_name = "Company name is required.";
        if (!form.customer_group_id) nextErrors.customer_group_id = "Select a customer group.";
        if (Object.keys(nextErrors).length) return setErrors(nextErrors);

        try {
            await onSubmit?.({
                ...form,
                customer_id: Number(form.customer_id),
                customer_group_id: Number(form.customer_group_id),
                payment_term_id: form.payment_term_id ? Number(form.payment_term_id) : null,
                credit_limit: Number(form.credit_limit || 0),
            });
        } catch (error) {
            const validationErrors = error.response?.data?.errors || {};
            setErrors(
                Object.fromEntries(
                    Object.entries(validationErrors).map(([field, messages]) => [
                        field,
                        Array.isArray(messages) ? messages[0] : messages,
                    ])
                )
            );
        }
    };

    const footer = (
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
                type="button"
                variant="outline"
                className="min-h-10"
                disabled={saving}
                onClick={onClose}
            >
                Cancel
            </Button>
            <Button type="button" className="min-h-10" disabled={saving} onClick={save}>
                {saving ? "Saving..." : editing ? "Save changes" : "Add B2B customer"}
            </Button>
        </div>
    );

    return (
        <AppModal
            openModal={open}
            onClose={onClose}
            title={editing ? "Edit B2B customer" : "Add B2B customer"}
            subTitle="Select a customer already created in Customer Management."
            maxWidth="sm:max-w-[760px]"
            footer={footer}
        >
            <div className="space-y-5 py-1">
                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <Field label="Select Customer" required error={errors.customer_id}>
                        <CustomerSelect
                            value={form.customer_id}
                            initialCustomer={selectedCustomer}
                            disabled={editing}
                            triggerClassName={
                                errors.customer_id
                                    ? "h-10 rounded-lg border-red-400"
                                    : "h-10 rounded-lg border-slate-200"
                            }
                            onChange={selectCustomer}
                        />
                    </Field>
                </section>

                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <div className="mb-4 flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Building2 size={16} />
                        </span>
                        <div>
                            <h3 className="text-sm font-semibold">Business access</h3>
                            <p className="text-xs text-slate-500">
                                Portal login is optional; phone and manual orders are also
                                supported.
                            </p>
                        </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Company name" required error={errors.company_name}>
                            <input
                                className={`${inputClass} ${errors.company_name ? "border-red-400" : ""}`}
                                value={form.company_name}
                                onChange={(event) => update("company_name", event.target.value)}
                                placeholder="Business or shop name"
                            />
                        </Field>
                        <Field label="Customer group" required error={errors.customer_group_id}>
                            <select
                                className={inputClass}
                                value={form.customer_group_id}
                                onChange={(event) =>
                                    update("customer_group_id", event.target.value)
                                }
                            >
                                {(options.groups || []).map((group) => (
                                    <option key={group.id} value={group.id}>
                                        {group.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Account status">
                            <select
                                className={inputClass}
                                value={form.status}
                                onChange={(event) => update("status", event.target.value)}
                            >
                                {(options.statuses || []).map((status) => (
                                    <option key={status.value} value={status.value}>
                                        {status.label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Internal notes" className="sm:col-span-2">
                            <textarea
                                rows={2}
                                className={`${inputClass} py-2`}
                                value={form.notes}
                                onChange={(event) => update("notes", event.target.value)}
                                placeholder="Optional note for staff"
                            />
                        </Field>
                    </div>
                </section>
            </div>
        </AppModal>
    );
}

function Field({ label, required = false, error, className = "", children }) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-sm font-semibold">
                {label}
                {required ? <span className="text-red-500"> *</span> : null}
            </span>
            {children}
            {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
        </label>
    );
}
