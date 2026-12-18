import { Building2, Loader2, Mail, MapPin, Phone, Save, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import CustomerSelect from "@backend/components/input/CustomerSelect";
import RelatedRecordSelect from "@backend/components/input/RelatedRecordSelect";
import StaffSelect from "@backend/components/input/StaffSelect";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { PRIORITIES, STATUSES, supportTicketService } from "../services/supportTicketService";

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errClass = "mt-1 block text-xs text-red-600";
const labelClass = "mb-1.5 block text-fs14 font-medium text-cGray700 dark:text-cGray300";

const BLANK = {
    subject: "",
    description: "",
    category_id: "",
    priority: "medium",
    module: "",
    order_ref: "",
    customer_id: "",
    customer_name: "",
    customer_email: "",
    customer_phone: "",
    customer_address: "",
    assigned_to: "",
    assignee_ids: [],
    due_at: "",
    status: "open",
    source: "manual",
};

function dateInputValue(value) {
    return value ? getAdminDateInputValue(value) : "";
}

function customerAddressValue(customer) {
    if (!customer) return "";

    return [
        customer.present_address || customer.address || customer.permanent_address,
        customer.present_area,
        customer.present_city || customer.city,
        customer.present_district,
        customer.present_state || customer.state,
        customer.present_postal_code || customer.zip_code,
        customer.present_country || customer.country,
    ]
        .filter((part, index, parts) => part && parts.indexOf(part) === index)
        .join(", ");
}
export default function SupportTicketFormModal({ open, ticket, categories = [], onClose }) {
    const isEdit = Boolean(ticket?.id);
    const formRef = useRef(null);
    const [form, setForm] = useState({ ...BLANK });
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [selectedAssignees, setSelectedAssignees] = useState([]);
    const [staffPickerValue, setStaffPickerValue] = useState("");
    const [customerMode, setCustomerMode] = useState("existing");
    const [defaultPriority, setDefaultPriority] = useState("medium");
    const [settingsReady, setSettingsReady] = useState(false);
    const [saving, setSaving] = useState(false);
    const { errors, setErrors, validateAllInputs, clearErrors } = useValidatorHook(formRef, [open]);

    useEffect(() => {
        let active = true;

        supportTicketService.formOptions()
            .then((response) => {
                const configured = response.data?.data?.default_priority;
                if (active && PRIORITIES.some((priority) => priority.value === configured)) {
                    setDefaultPriority(configured);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (active) setSettingsReady(true);
            });

        return () => {
            active = false;
        };
    }, []);
    useEffect(() => {
        if (!open) return;

        clearErrors?.();
        const initialAssignees = ticket?.assignees?.length
            ? ticket.assignees
            : (ticket?.assignee ? [ticket.assignee] : []);
        setSelectedCustomer(ticket?.customer || null);
        setSelectedAssignees(initialAssignees);
        setStaffPickerValue("");
        setCustomerMode(ticket && !ticket.customer_id ? "walk_in" : "existing");
        setForm(ticket
            ? { ...BLANK, ...ticket, assignee_ids: initialAssignees.map((staff) => staff.id), due_at: dateInputValue(ticket.due_at) }
            : { ...BLANK, priority: defaultPriority });
    }, [open, ticket, defaultPriority]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const error = (name) => errors[name]?.[0] || errors[name] || null;

    const addAssignee = (value, staff) => {
        if (!value || !staff || selectedAssignees.some((item) => String(item.id) === String(value))) {
            setStaffPickerValue("");
            return;
        }

        const next = [...selectedAssignees, staff];
        setSelectedAssignees(next);
        setForm((current) => ({ ...current, assignee_ids: next.map((item) => item.id), assigned_to: next[0]?.id || "" }));
        setStaffPickerValue("");
    };

    const removeAssignee = (staffId) => {
        const next = selectedAssignees.filter((staff) => String(staff.id) !== String(staffId));
        setSelectedAssignees(next);
        setForm((current) => ({ ...current, assignee_ids: next.map((item) => item.id), assigned_to: next[0]?.id || "" }));
    };

    const selectCustomer = (customerId, customer) => {
        setSelectedCustomer(customer);

        setForm((current) => ({
            ...current,
            customer_id: customerId || "",
            customer_name: customer?.name || "",
            customer_email: customer?.email || "",
            customer_phone: customer?.phone || "",
            customer_address: customerAddressValue(customer),
        }));
    };

    const changeCustomerMode = (mode) => {
        if (mode === customerMode) return;

        setCustomerMode(mode);
        setSelectedCustomer(null);
        clearErrors?.(["customer_id", "customer_name", "customer_email", "customer_phone", "customer_address"]);
        setForm((current) => ({
            ...current,
            customer_id: "",
            customer_name: "",
            customer_email: "",
            customer_phone: "",
            customer_address: "",
        }));
    };
    const handleSubmit = async (event) => {
        event.preventDefault();

        const clientErrors = validateAllInputs();
        if (customerMode === "walk_in" && !form.customer_email.trim() && !form.customer_phone.trim()) {
            clientErrors.customer_email = ["Email or phone is required for a walk-in customer"];
            clientErrors.customer_phone = ["Phone or email is required for a walk-in customer"];
            setErrors(clientErrors);
        }
        if (!PRIORITIES.some((priority) => priority.value === form.priority)) {
            clientErrors.priority = ["Select a valid priority"];
            setErrors(clientErrors);
        }
        if (!STATUSES.some((status) => status.value === form.status)) {
            clientErrors.status = ["Select a valid status"];
            setErrors(clientErrors);
        }
        if (Object.keys(clientErrors).length > 0) {
            toastNotify.error("Please fix the highlighted fields.");
            return;
        }

        setSaving(true);
        try {
            const response = isEdit
                ? await supportTicketService.update(ticket.id, form)
                : await supportTicketService.create(form);
            toastNotify.success(response.data?.message || `Ticket ${isEdit ? "updated" : "created"} successfully.`);
            onClose(true);
        } catch (requestError) {
            if (requestError.response?.status === 422) {
                setErrors(requestError.response.data.errors || {});
            }
            toastNotify.error(requestError.response?.data?.message || "Failed to save ticket.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !saving) onClose(false); }}>
            <DialogContent className="max-w-2xl gap-0 p-0">
                <DialogHeader className="border-b border-cGray100 px-6 py-4 dark:border-cDarkCharcoal">
                    <DialogTitle className="text-base font-semibold">
                        {isEdit ? "Edit Ticket" : "New Support Ticket"}
                    </DialogTitle>
                    {!isEdit && (
                        <p className="mt-0.5 text-xs text-cTextLightGray">
                            Customer, related record, assignment, and SLA are resolved from live system data.
                        </p>
                    )}
                </DialogHeader>

                <form ref={formRef} id="ticket-form" onSubmit={handleSubmit} noValidate className="max-h-[72vh] overflow-y-auto px-6 py-5">
                    <div className="space-y-5">
                        <div>
                            <label className={labelClass}>Subject <span className="text-red-500">*</span></label>
                            <input name="subject" required minLength={5} maxLength={255} data-label="Subject" data-error="Subject is required" value={form.subject} onChange={(event) => set("subject", event.target.value)} placeholder="Brief description of the issue" className={inputClass} />
                            {error("subject") && <span className={errClass}>{error("subject")}</span>}
                        </div>

                        <div>
                            <label className={labelClass}>Description <span className="text-red-500">*</span></label>
                            <textarea name="description" required minLength={10} maxLength={10000} data-label="Description" data-error="Description is required" rows={4} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="Provide full details about the issue..." className={inputClass} />
                            {error("description") && <span className={errClass}>{error("description")}</span>}
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Priority</label>
                                <select name="priority" required value={form.priority} onChange={(event) => set("priority", event.target.value)} disabled={!isEdit && !settingsReady} className={inputClass}>
                                    {PRIORITIES.map((priority) => <option key={priority.value} value={priority.value}>{priority.label}</option>)}
                                </select>
                                {error("priority") && <span className={errClass}>{error("priority")}</span>}
                            </div>
                            <div>
                                <label className={labelClass}>Category</label>
                                <select name="category_id" value={form.category_id} onChange={(event) => set("category_id", event.target.value)} className={inputClass}>
                                    <option value="">Select category</option>
                                    {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                                </select>
                                {error("category_id") && <span className={errClass}>{error("category_id")}</span>}
                            </div>
                        </div>

                        <div className="rounded-br8 border border-cGray200 p-4 dark:border-cDarkCharcoal">
                            <p className="mb-3 text-xs font-bold uppercase tracking-wide text-cGray400">Related record</p>
                            <RelatedRecordSelect
                                className="grid-cols-1 sm:grid-cols-2"
                                showSourceSelect
                                sourceKey={form.related_type}
                                value={form.order_ref}
                                initialOptions={form.order_ref ? [{ value: form.order_ref, label: form.order_ref }] : []}
                                sourcePlaceholder="Select record type"
                                recordPlaceholder="Select related order or record"
                                portal
                                onSourceChange={(value, source) => setForm((current) => ({ ...current, related_type: value, module: source?.module_key || "", order_ref: "" }))}
                                onChange={(value) => set("order_ref", value)}
                            />
                            {error("module") && <span className={errClass}>{error("module")}</span>}
                            {error("order_ref") && <span className={errClass}>{error("order_ref")}</span>}
                        </div>

                        <div className="rounded-br8 border border-cGray200 p-4 dark:border-cDarkCharcoal">
                            <p className="mb-3 text-xs font-bold uppercase tracking-wide text-cGray400">Customer details</p>
                            <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-cDarkView">
                                {[
                                    { value: "existing", label: "Existing Customer", icon: Building2 },
                                    { value: "walk_in", label: "Walk-in Customer", icon: UserRound },
                                ].map((mode) => {
                                    const Icon = mode.icon;
                                    const active = customerMode === mode.value;

                                    return (
                                        <button
                                            key={mode.value}
                                            type="button"
                                            title={"Use " + mode.label}
                                            disabled={saving}
                                            onClick={() => changeCustomerMode(mode.value)}
                                            className={active
                                                ? "flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-white px-2 py-2 text-sm font-semibold text-cPrimary600 shadow-sm ring-1 ring-slate-200 transition disabled:opacity-60 dark:bg-cDarkCharcoal"
                                                : "flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-sm font-semibold text-slate-500 transition hover:text-slate-800 disabled:opacity-60 dark:hover:text-white"}
                                        >
                                            <Icon size={15} />
                                            {mode.label}
                                        </button>
                                    );
                                })}
                            </div>

                            {customerMode === "existing" ? (
                                <div className="space-y-3">
                                    <CustomerSelect
                                        value={form.customer_id}
                                        initialCustomer={selectedCustomer}
                                        status=""
                                        clearable
                                        portal
                                        onChange={selectCustomer}
                                    />
                                    <input type="hidden" name="customer_id" value={form.customer_id} required data-error="Please select an existing customer" readOnly />
                                    {error("customer_id") && <span className={errClass}>{error("customer_id")}</span>}

                                    {form.customer_id ? (
                                        <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView sm:grid-cols-3">
                                            <div className="min-w-0">
                                                <p className="text-xs text-cTextLightGray">Name</p>
                                                <p className="truncate font-medium text-cGray800 dark:text-white">{form.customer_name || "—"}</p>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="flex items-center gap-1 text-xs text-cTextLightGray"><Mail size={12} />Email</p>
                                                <p className="truncate text-cGray700 dark:text-cGray300">{form.customer_email || "—"}</p>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="flex items-center gap-1 text-xs text-cTextLightGray"><Phone size={12} />Phone</p>
                                                <p className="truncate text-cGray700 dark:text-cGray300">{form.customer_phone || "—"}</p>
                                            </div>
                                            <div className="min-w-0 sm:col-span-3">
                                                <p className="flex items-center gap-1 text-xs text-cTextLightGray"><MapPin size={12} />Address</p>
                                                <p className="break-words text-cGray700 dark:text-cGray300">{form.customer_address || "—"}</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <p className="text-xs text-cTextLightGray">Select a saved customer to attach their current contact snapshot.</p>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <p className="text-xs text-cTextLightGray">Enter one-time contact details. This will not create a customer account.</p>
                                    <div>
                                        <label className={labelClass}>Name <span className="text-red-500">*</span></label>
                                        <input name="customer_name" required minLength={2} maxLength={150} data-label="Customer name" data-error="Customer name is required" value={form.customer_name} onChange={(event) => set("customer_name", event.target.value)} placeholder="Customer, contact or company name" className={inputClass} />
                                        {error("customer_name") && <span className={errClass}>{error("customer_name")}</span>}
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <div>
                                            <label className={labelClass}>Phone</label>
                                            <input name="customer_phone" minLength={6} maxLength={30} pattern="^\\+?[0-9()\\-\\s.]{6,30}$" data-label="Phone" value={form.customer_phone} onChange={(event) => set("customer_phone", event.target.value)} placeholder="Phone number" className={inputClass} />
                                            {error("customer_phone") && <span className={errClass}>{error("customer_phone")}</span>}
                                        </div>
                                        <div>
                                            <label className={labelClass}>Email</label>
                                            <input name="customer_email" type="email" maxLength={190} data-label="Email" value={form.customer_email} onChange={(event) => set("customer_email", event.target.value)} placeholder="Email address" className={inputClass} />
                                            {error("customer_email") && <span className={errClass}>{error("customer_email")}</span>}
                                        </div>
                                    </div>
                                    <div>
                                        <label className={labelClass}>Address</label>
                                        <textarea name="customer_address" maxLength={1000} rows={2} value={form.customer_address} onChange={(event) => set("customer_address", event.target.value)} placeholder="Street address, city, state, postal code and country" className={inputClass} />
                                        {error("customer_address") && <span className={errClass}>{error("customer_address")}</span>}
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="rounded-br8 border border-cGray200 p-4 dark:border-cDarkCharcoal">
                            <p className="mb-3 text-xs font-bold uppercase tracking-wide text-cGray400">Assignment and SLA</p>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <label className={labelClass}>Assign staff <span className="font-normal text-cTextLightGray">(up to 10)</span></label>
                                    <StaffSelect
                                        value={staffPickerValue}
                                        status="active"
                                        clearable
                                        portal
                                        placeholder="Search and add staff"
                                        onChange={addAssignee}
                                    />
                                    {selectedAssignees.length > 0 ? (
                                        <div className="mt-2 flex flex-wrap gap-2">
                                            {selectedAssignees.map((staff, index) => (
                                                <span key={staff.id} className="inline-flex items-center gap-1.5 rounded-full border border-cPrimary200 bg-cPrimary50 px-2.5 py-1 text-xs font-semibold text-cPrimary700">
                                                    {staff.name || staff.email}
                                                    {index === 0 ? <span className="text-[9px] font-bold uppercase text-cPrimary500">Primary</span> : null}
                                                    <button type="button" title={`Remove ${staff.name || "staff"}`} onClick={() => removeAssignee(staff.id)} className="rounded-full p-0.5 hover:bg-cPrimary100"><X size={11} /></button>
                                                </span>
                                            ))}
                                        </div>
                                    ) : null}
                                    <p className="mt-1 text-xs text-cTextLightGray">Only assigned staff with reply permission can message. Leave empty for automatic assignment.</p>
                                    {error("assignee_ids") && <span className={errClass}>{error("assignee_ids")}</span>}
                                </div>
                                <div>
                                    <label className={labelClass}>Due date <span className="font-normal text-cTextLightGray">(optional)</span></label>
                                    <input name="due_at" type="date" value={form.due_at} onChange={(event) => set("due_at", event.target.value)} className={inputClass} />
                                    <p className="mt-1 text-xs text-cTextLightGray">Leave empty to calculate from the priority SLA.</p>
                                    {error("due_at") && <span className={errClass}>{error("due_at")}</span>}
                                </div>
                            </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelClass}>Source</label>
                                <select name="source" required value={form.source} onChange={(event) => set("source", event.target.value)} className={inputClass}>
                                    {["manual", "phone", "email", "whatsapp", "portal"].map((source) => <option key={source} value={source}>{source.replace("_", " ").replace(/^./, (character) => character.toUpperCase())}</option>)}
                                </select>
                                {error("source") && <span className={errClass}>{error("source")}</span>}
                            </div>
                            <div>
                                <label className={labelClass}>Status</label>
                                <select name="status" required value={form.status} onChange={(event) => set("status", event.target.value)} className={inputClass}>
                                    {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                                </select>
                                {error("status") && <span className={errClass}>{error("status")}</span>}
                            </div>
                        </div>
                    </div>
                </form>

                <DialogFooter className="border-t border-cGray100 px-6 py-4 dark:border-cDarkCharcoal">
                    <Button type="button" variant="outline" onClick={() => onClose(false)} disabled={saving}>Cancel</Button>
                    <Button type="submit" form="ticket-form" disabled={saving || (!isEdit && !settingsReady)} className="gap-2">
                        {saving ? <><Loader2 size={15} className="animate-spin" />Saving...</> : <><Save size={15} />{isEdit ? "Save Changes" : "Create Ticket"}</>}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
