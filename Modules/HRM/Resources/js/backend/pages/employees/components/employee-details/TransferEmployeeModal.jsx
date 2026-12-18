import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../../../services/hrmService";

const inputClass = (error) => `w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/15 ${error ? "border-rose-300" : "border-slate-200 focus:border-cPrimary400"}`;

function initialForm(employee) {
    return {
        type: "transfer",
        to_department_id: employee.department_id ? String(employee.department_id) : "",
        to_designation_id: employee.designation_id ? String(employee.designation_id) : "",
        effective_date: getAdminDateInputValue(),
        reason: "",
    };
}

export default function TransferEmployeeModal({ employee, open, onClose, onSaved }) {
    const [form, setForm] = useState(() => initialForm(employee));
    const [lookups, setLookups] = useState({ departments: [], designations: [] });
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [errors, setErrors] = useState({});

    const loadLookups = async () => {
        setLoading(true);
        setLoadError("");
        try {
            const [departments, designations] = await Promise.all([
                hrmService.departments.list(),
                hrmService.designations.list(),
            ]);
            setLookups({
                departments: departments.data?.data || [],
                designations: designations.data?.data || [],
            });
        } catch (error) {
            setLoadError(error.response?.data?.message || "Could not load departments and designations.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!open) return;
        setForm(initialForm(employee));
        setErrors({});
        loadLookups();
        // Employee changes close and reset this modal through the parent.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, employee.id]);

    const designations = useMemo(() => lookups.designations.filter((designation) => {
        if (!designation.department_id) return true;
        return form.to_department_id && String(designation.department_id) === form.to_department_id;
    }), [form.to_department_id, lookups.designations]);

    const set = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: undefined }));
    };

    const changeDepartment = (value) => {
        const selectedDesignation = lookups.designations.find((item) => String(item.id) === form.to_designation_id);
        const designationMatches = !selectedDesignation?.department_id || String(selectedDesignation.department_id) === value;

        setForm((current) => ({
            ...current,
            to_department_id: value,
            to_designation_id: designationMatches ? current.to_designation_id : "",
        }));
        setErrors((current) => ({ ...current, to_department_id: undefined, to_designation_id: undefined }));
    };

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setErrors({});

        try {
            const response = await hrmService.employees.transfer(employee.id, {
                type: form.type,
                to_department_id: form.to_department_id || null,
                to_designation_id: form.to_designation_id || null,
                effective_date: form.effective_date,
                reason: form.reason || null,
            });
            toastNotify.success(response.data?.message || "Employee record updated.");
            onClose();
            await onSaved?.();
        } catch (error) {
            const validationErrors = error.response?.data?.errors || {};
            setErrors(Object.fromEntries(Object.entries(validationErrors).map(([key, messages]) => [key, Array.isArray(messages) ? messages[0] : messages])));
            toastNotify.error(error.response?.data?.message || "Failed to save transfer or promotion.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
            <DialogContent className="w-[min(560px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle>Transfer / Promote Employee</DialogTitle>
                    <DialogDescription>Record an effective-dated department or designation change for {employee.name}.</DialogDescription>
                </DialogHeader>

                {loading ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Loading employment options...</p> : null}
                {loadError ? (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                        <p>{loadError}</p>
                        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={loadLookups}>Try Again</Button>
                    </div>
                ) : null}

                {!loading && !loadError ? (
                    <form className="space-y-4" onSubmit={submit}>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Action Type" required error={errors.type}>
                                <select value={form.type} className={inputClass(errors.type)} onChange={(event) => set("type", event.target.value)}>
                                    <option value="transfer">Transfer</option>
                                    <option value="promotion">Promotion</option>
                                </select>
                            </Field>
                            <Field label="Effective Date" required error={errors.effective_date}>
                                <input type="date" required value={form.effective_date} className={inputClass(errors.effective_date)} onChange={(event) => set("effective_date", event.target.value)} />
                            </Field>
                            <Field label="Target Department" error={errors.to_department_id}>
                                <select value={form.to_department_id} className={inputClass(errors.to_department_id)} onChange={(event) => changeDepartment(event.target.value)}>
                                    <option value="">No department</option>
                                    {lookups.departments.map((department) => <option key={department.id} value={String(department.id)}>{department.name}</option>)}
                                </select>
                            </Field>
                            <Field label="Target Designation" error={errors.to_designation_id}>
                                <select value={form.to_designation_id} className={inputClass(errors.to_designation_id)} onChange={(event) => set("to_designation_id", event.target.value)}>
                                    <option value="">No designation</option>
                                    {designations.map((designation) => <option key={designation.id} value={String(designation.id)}>{designation.name}</option>)}
                                </select>
                                <span className="mt-1 block text-xs font-normal text-slate-400">Options are filtered by the target department.</span>
                            </Field>
                            <Field label="Reason" error={errors.reason} className="sm:col-span-2">
                                <textarea rows={3} value={form.reason} className={inputClass(errors.reason)} onChange={(event) => set("reason", event.target.value)} />
                            </Field>
                        </div>

                        <DialogFooter className="border-t pt-4">
                            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
                            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Change"}</Button>
                        </DialogFooter>
                    </form>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

function Field({ label, required = false, error, className = "", children }) {
    return (
        <label className={`block text-sm font-medium text-slate-700 ${className}`}>
            <span>{label}{required ? <span className="text-rose-500"> *</span> : null}</span>
            <div className="mt-1">{children}</div>
            {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
        </label>
    );
}
