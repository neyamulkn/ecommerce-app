import { ChevronDown, SlidersHorizontal, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import CustomerRecordPicker from "@backend/components/pickers/CustomerRecordPicker";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { customerAudienceService } from "@backend/services/customerAudienceService";
import { toastNotify } from "@backend/utils/toast";

const inputClass =
    "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50";

const cleanFilters = (filters) =>
    Object.fromEntries(
        Object.entries(filters).filter(([, value]) => {
            if (Array.isArray(value)) return value.length > 0;
            return value !== "" && value !== null && value !== undefined && value !== false;
        })
    );

export default function CustomerAudienceDialog({
    open,
    onOpenChange,
    audience,
    metadata,
    onSaved,
}) {
    const [form, setForm] = useState({
        name: "",
        description: "",
        type: "dynamic",
        is_active: true,
        filters: {},
        member_ids: [],
    });
    const [openGroups, setOpenGroups] = useState([]);
    const [preview, setPreview] = useState(null);
    const [previewing, setPreviewing] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        setForm({
            name: audience?.name || "",
            description: audience?.description || "",
            type: audience?.type || "dynamic",
            is_active: audience?.is_active ?? true,
            filters: audience?.filters || {},
            member_ids: audience?.member_ids || [],
        });
        setPreview(null);
        setOpenGroups(metadata.groups?.[0]?.key ? [metadata.groups[0].key] : []);
    }, [audience, metadata.groups, open]);

    const activeCount = useMemo(
        () => Object.keys(cleanFilters(form.filters)).length,
        [form.filters]
    );

    const setFilter = (key, value) => {
        setForm((current) => ({
            ...current,
            filters: { ...current.filters, [key]: value },
        }));
        setPreview(null);
    };

    const applyPreset = (event) => {
        const preset = metadata.presets?.find((item) => item.name === event.target.value);
        if (!preset) return;
        setForm((current) => ({ ...current, filters: preset.filters || {} }));
        setPreview(null);
    };

    const loadPreview = async (cursor = null, append = false) => {
        setPreviewing(true);
        try {
            const { data } = await customerAudienceService.preview(
                cleanFilters(form.filters),
                cursor,
                !append
            );
            const next = data.data;
            setPreview((current) =>
                append
                    ? {
                          ...next,
                          estimated_count: next.estimated_count ?? current?.estimated_count ?? 0,
                          recipients: [...(current?.recipients || []), ...(next.recipients || [])],
                      }
                    : next
            );
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to preview customers.");
        } finally {
            setPreviewing(false);
        }
    };

    const save = async () => {
        if (!form.name.trim()) {
            toastNotify.warning("Enter an audience name.");
            return;
        }

        setSaving(true);
        try {
            const payload = {
                ...form,
                name: form.name.trim(),
                filters: form.type === "dynamic" ? cleanFilters(form.filters) : {},
                member_ids: form.type === "static" ? form.member_ids : [],
            };
            const { data } = audience
                ? await customerAudienceService.update(audience.id, payload)
                : await customerAudienceService.create(payload);
            toastNotify.success(
                audience ? "Customer audience updated." : "Customer audience created."
            );
            onSaved(data.data);
            onOpenChange(false);
        } catch (error) {
            const errors = error.response?.data?.errors;
            toastNotify.error(
                errors
                    ? Object.values(errors).flat()[0]
                    : error.response?.data?.message || "Unable to save audience."
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[92vh] w-[calc(100vw-1rem)] max-w-6xl flex-col overflow-hidden p-0">
                <DialogHeader className="border-b border-slate-200 px-5 py-4 md:px-6">
                    <DialogTitle>
                        {audience ? "Edit Customer Audience" : "Create Customer Audience"}
                    </DialogTitle>
                    <p className="text-sm text-slate-500">
                        Save customer conditions once, then reuse them in coupons, campaigns and
                        promotions.
                    </p>
                </DialogHeader>

                <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_360px] lg:overflow-hidden">
                    <div className="space-y-5 p-5 lg:overflow-y-auto md:p-6">
                        <div className="grid gap-4 md:grid-cols-2">
                            <Field label="Audience name *">
                                <input
                                    autoFocus
                                    className={inputClass}
                                    value={form.name}
                                    maxLength={150}
                                    placeholder="e.g. Repeat buyers"
                                    onChange={(event) =>
                                        setForm((current) => ({
                                            ...current,
                                            name: event.target.value,
                                        }))
                                    }
                                />
                            </Field>
                            <Field label="Start from a preset">
                                <select
                                    className={inputClass}
                                    defaultValue=""
                                    onChange={applyPreset}
                                >
                                    <option value="">Custom conditions</option>
                                    {(metadata.presets || []).map((preset) => (
                                        <option key={preset.name} value={preset.name}>
                                            {preset.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>
                        <Field label="Description">
                            <textarea
                                className={`${inputClass} min-h-20 py-2`}
                                value={form.description}
                                maxLength={1000}
                                placeholder="Optional note for other admins"
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        description: event.target.value,
                                    }))
                                }
                            />
                        </Field>

                        <div>
                            <p className="mb-2 text-sm font-medium text-slate-700">Audience type</p>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <AudienceTypeButton
                                    active={form.type === "dynamic"}
                                    title="Dynamic audience"
                                    description="Customers enter or leave automatically when saved conditions change."
                                    onClick={() =>
                                        setForm((current) => ({ ...current, type: "dynamic" }))
                                    }
                                />
                                <AudienceTypeButton
                                    active={form.type === "static"}
                                    title="Selected customers"
                                    description="Keep an exact, manually selected customer list."
                                    onClick={() =>
                                        setForm((current) => ({ ...current, type: "static" }))
                                    }
                                />
                            </div>
                        </div>

                        {form.type === "dynamic" ? (
                            <>
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <SlidersHorizontal className="size-4 text-blue-600" />
                                        <h3 className="font-semibold text-slate-900">
                                            Customer conditions
                                        </h3>
                                    </div>
                                    <span className="text-xs font-medium text-slate-500">
                                        {activeCount} active
                                    </span>
                                </div>

                                <div className="space-y-3">
                                    {(metadata.groups || []).map((group) => {
                                        const expanded = openGroups.includes(group.key);
                                        const selected = group.fields.filter((field) =>
                                            Object.hasOwn(cleanFilters(form.filters), field.key)
                                        ).length;
                                        return (
                                            <section
                                                key={group.key}
                                                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                                            >
                                                <button
                                                    type="button"
                                                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
                                                    onClick={() =>
                                                        setOpenGroups((current) =>
                                                            current.includes(group.key)
                                                                ? current.filter(
                                                                      (key) => key !== group.key
                                                                  )
                                                                : [...current, group.key]
                                                        )
                                                    }
                                                >
                                                    <span>
                                                        <span className="block text-sm font-semibold text-slate-900">
                                                            {group.label}
                                                        </span>
                                                        <span className="mt-0.5 block text-xs text-slate-500">
                                                            {group.description}
                                                        </span>
                                                    </span>
                                                    <span className="flex items-center gap-2">
                                                        {selected ? (
                                                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                                                                {selected}
                                                            </span>
                                                        ) : null}
                                                        <ChevronDown
                                                            className={`size-4 text-slate-400 transition ${expanded ? "rotate-180" : ""}`}
                                                        />
                                                    </span>
                                                </button>
                                                {expanded ? (
                                                    <div className="grid gap-4 border-t border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2">
                                                        {group.fields.map((field) => (
                                                            <AudienceField
                                                                key={field.key}
                                                                field={field}
                                                                value={form.filters[field.key]}
                                                                onChange={(value) =>
                                                                    setFilter(field.key, value)
                                                                }
                                                            />
                                                        ))}
                                                    </div>
                                                ) : null}
                                            </section>
                                        );
                                    })}
                                </div>
                            </>
                        ) : (
                            <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                                <h3 className="font-semibold text-slate-900">Selected customers</h3>
                                <p className="mt-1 text-sm text-slate-500">
                                    Use search and filters to maintain a precise reusable audience.
                                </p>
                                <div className="mt-4">
                                    <CustomerRecordPicker
                                        value={form.member_ids}
                                        onChange={(memberIds) =>
                                            setForm((current) => ({
                                                ...current,
                                                member_ids: memberIds,
                                            }))
                                        }
                                    />
                                </div>
                            </section>
                        )}
                    </div>

                    <aside className="border-t border-slate-200 bg-slate-50 p-5 lg:overflow-y-auto lg:border-l lg:border-t-0">
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="flex items-center gap-2">
                                <Users className="size-4 text-blue-600" />
                                <h3 className="font-semibold text-slate-900">Matching customers</h3>
                            </div>
                            {form.type === "static" ? (
                                <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                                    <p className="text-2xl font-bold text-emerald-800">
                                        {form.member_ids.length.toLocaleString()}
                                    </p>
                                    <p className="mt-1 text-sm text-emerald-700">
                                        customers selected manually
                                    </p>
                                </div>
                            ) : !preview ? (
                                <div className="mt-4 rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                                    Preview runs only when requested, keeping the form fast.
                                </div>
                            ) : (
                                <div className="mt-4 space-y-3">
                                    <p className="text-2xl font-bold text-slate-900">
                                        {Number(preview.estimated_count || 0).toLocaleString()}
                                    </p>
                                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                                        {(preview.recipients || []).map((customer) => (
                                            <div key={customer.id} className="px-3 py-2.5">
                                                <p className="truncate text-sm font-medium text-slate-800">
                                                    {customer.name}
                                                </p>
                                                <p className="truncate text-xs text-slate-500">
                                                    {customer.email ||
                                                        customer.phone ||
                                                        "No contact details"}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                    {preview.pagination?.has_more ? (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="w-full"
                                            disabled={previewing}
                                            onClick={() =>
                                                loadPreview(preview.pagination.next_cursor, true)
                                            }
                                        >
                                            {previewing ? "Loading..." : "Load more"}
                                        </Button>
                                    ) : null}
                                </div>
                            )}
                            {form.type === "dynamic" ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="mt-4 w-full"
                                    disabled={previewing}
                                    onClick={() => loadPreview()}
                                >
                                    {previewing ? "Checking..." : "Preview customers"}
                                </Button>
                            ) : null}
                        </div>
                    </aside>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 md:px-6">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                        <input
                            type="checkbox"
                            checked={form.is_active}
                            onChange={(event) =>
                                setForm((current) => ({
                                    ...current,
                                    is_active: event.target.checked,
                                }))
                            }
                        />
                        Active and available for use
                    </label>
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="button" disabled={saving} onClick={save}>
                            {saving ? "Saving..." : "Save Audience"}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function Field({ label, children }) {
    return (
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
            <span>{label}</span>
            {children}
        </label>
    );
}

function AudienceTypeButton({ active, title, description, onClick }) {
    return (
        <button
            type="button"
            className={`rounded-xl border p-4 text-left transition ${
                active
                    ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                    : "border-slate-200 bg-white hover:border-slate-300"
            }`}
            onClick={onClick}
        >
            <span className="block text-sm font-semibold text-slate-900">{title}</span>
            <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
        </button>
    );
}

function AudienceField({ field, value, onChange }) {
    if (field.type === "boolean") {
        return (
            <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700">
                <input
                    type="checkbox"
                    checked={Boolean(value)}
                    onChange={(event) => onChange(event.target.checked)}
                />
                {field.label}
            </label>
        );
    }

    return (
        <Field label={field.label}>
            {field.type === "select" ? (
                <select
                    className={inputClass}
                    value={value || ""}
                    onChange={(event) => onChange(event.target.value)}
                >
                    <option value="">Any</option>
                    {(field.options || []).map((option) => (
                        <option key={option} value={option}>
                            {option}
                        </option>
                    ))}
                </select>
            ) : (
                <input
                    className={inputClass}
                    type={
                        field.type === "number" ? "number" : field.type === "date" ? "date" : "text"
                    }
                    min={field.min}
                    value={value ?? ""}
                    placeholder={field.placeholder || "Any"}
                    onChange={(event) =>
                        onChange(
                            field.type === "number" && event.target.value !== ""
                                ? Number(event.target.value)
                                : event.target.value
                        )
                    }
                />
            )}
        </Field>
    );
}
