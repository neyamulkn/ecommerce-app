import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

import { supplierTypeSelectOptions, useSupplierTypes } from "./supplierTypeOptions";

const emptySupplier = (defaultPaymentTermsDays = 15) => ({
    name: "",
    type: "",
    contact_person: "",
    phone: "",
    email: "",
    address: "",
    tax_no: "",
    currency: getDefaultCurrencyCode(),
    payment_terms_days: defaultPaymentTermsDays,
    bank_details: "",
    note: "",
    status: "active",
});

function supplierForm(supplier, defaultPaymentTermsDays) {
    return supplier ? { ...emptySupplier(defaultPaymentTermsDays), ...supplier } : emptySupplier(defaultPaymentTermsDays);
}

const inputClass = (error) => `mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/20 ${
    error ? "border-rose-300" : "border-slate-200"
}`;

function Field({ label, error, children, className = "" }) {
    return (
        <label className={`block text-sm font-medium text-slate-700 ${className}`}>
            <span>{label}</span>
            {children}
            {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
        </label>
    );
}

export default function SupplierFormModal({ open, supplier = null, saving = false, errors = {}, onClose, onSubmit }) {
    const defaultPaymentTermsDays = Number(useSiteSetting("finance_settings.supplier_payment_terms_days", 15));
    const [form, setForm] = useState(() => supplierForm(supplier, defaultPaymentTermsDays));
    const editing = Boolean(supplier?.id);
    const { types, loading: loadingTypes } = useSupplierTypes();
    const typeOptions = useMemo(
        () => supplierTypeSelectOptions(types).filter((type) => type.is_active || type.value === form.type),
        [form.type, types],
    );

    useEffect(() => {
        if (open) setForm(supplierForm(supplier, defaultPaymentTermsDays));
    }, [defaultPaymentTermsDays, open, supplier]);

    useEffect(() => {
        if (!open || editing || loadingTypes || typeOptions.some((type) => type.value === form.type)) {
            return;
        }

        const firstType = typeOptions[0];
        if (firstType) {
            setForm((current) => ({ ...current, type: firstType.value }));
        }
    }, [editing, form.type, loadingTypes, open, typeOptions]);

    const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
    const submit = (event) => {
        event.preventDefault();
        const { currency: _currency, ...payload } = form;
        onSubmit?.(payload);
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className="max-h-[90vh] w-[min(760px,calc(100vw-2rem))] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{editing ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
                </DialogHeader>

                <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
                    <Field label="Supplier Name *" error={errors.name}>
                        <input required maxLength={190} value={form.name} className={inputClass(errors.name)} placeholder="Supplier or company name" onChange={(event) => set("name", event.target.value)} />
                    </Field>
                    <Field label="Supplier Type *" error={errors.type}>
                        <select required disabled={loadingTypes} value={form.type} className={inputClass(errors.type)} onChange={(event) => set("type", event.target.value)}>
                            {loadingTypes ? <option value="">Loading supplier types...</option> : null}
                            {typeOptions.map((type) => <option key={type.value} value={type.value}>{type.label}{!type.is_active ? " (Inactive)" : ""}</option>)}
                        </select>
                    </Field>
                    <Field label="Contact Person" error={errors.contact_person}>
                        <input maxLength={190} value={form.contact_person} className={inputClass(errors.contact_person)} placeholder="Primary contact" onChange={(event) => set("contact_person", event.target.value)} />
                    </Field>
                    <Field label="Phone" error={errors.phone}>
                        <input maxLength={50} value={form.phone} className={inputClass(errors.phone)} placeholder="Phone number" onChange={(event) => set("phone", event.target.value)} />
                    </Field>
                    <Field label="Email" error={errors.email}>
                        <input type="email" maxLength={190} value={form.email} className={inputClass(errors.email)} placeholder="accounts@supplier.com" onChange={(event) => set("email", event.target.value)} />
                    </Field>
                    <Field label="Tax / VAT Number" error={errors.tax_no}>
                        <input maxLength={120} value={form.tax_no} className={inputClass(errors.tax_no)} placeholder="Optional registration number" onChange={(event) => set("tax_no", event.target.value)} />
                    </Field>
                    <Field label="Currency">
                        <div className="mt-1 flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700">
                            {form.currency}
                        </div>
                    </Field>
                    <Field label="Payment Terms (Days) *" error={errors.payment_terms_days}>
                        <input type="number" min="0" max="365" required value={form.payment_terms_days} className={inputClass(errors.payment_terms_days)} onChange={(event) => set("payment_terms_days", Number(event.target.value))} />
                    </Field>
                    <Field label="Address" error={errors.address} className="sm:col-span-2">
                        <textarea rows={2} maxLength={1000} value={form.address} className={inputClass(errors.address)} placeholder="Supplier billing address" onChange={(event) => set("address", event.target.value)} />
                    </Field>
                    <Field label="Bank / Payment Information" error={errors.bank_details} className="sm:col-span-2">
                        <textarea rows={2} maxLength={2000} value={form.bank_details} className={inputClass(errors.bank_details)} placeholder="Account name, bank and account details" onChange={(event) => set("bank_details", event.target.value)} />
                    </Field>
                    <Field label="Internal Note" error={errors.note} className="sm:col-span-2">
                        <textarea rows={2} maxLength={2000} value={form.note} className={inputClass(errors.note)} onChange={(event) => set("note", event.target.value)} />
                    </Field>
                    {editing ? (
                        <Field label="Status" error={errors.status}>
                            <select value={form.status} className={inputClass(errors.status)} onChange={(event) => set("status", event.target.value)}>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                        </Field>
                    ) : null}

                    <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2">
                        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={saving}>{saving ? "Saving..." : editing ? "Update Supplier" : "Add Supplier"}</Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
