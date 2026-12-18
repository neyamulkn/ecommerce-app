import { ChevronDown, ChevronUp, Home, LockKeyhole, Loader2, Phone, User } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import api from "@backend/api/axios";
import LocationSelect from "@backend/components/input/LocationSelect";
import SearchableSelect from "@backend/components/input/SearchableSelect";
import StaffSelect from "@backend/components/input/StaffSelect";
import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@backend/components/ui/collapsible";
import { Label } from "@backend/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@backend/components/ui/sheet";
import { cn } from "@backend/lib/utils";
import { timezoneOptions } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

// ─── Shared input style helpers ───────────────────────────────────────────────
const inputCls = (err) =>
    cn(
        "w-full min-w-0 px-3.5 py-2 text-sm  border rounded-md shadow-xs",
        "transition-all duration-200 outline-none",
        "placeholder:text-muted-foreground/50 hover:border-primary/50 focus:border-primary",
        err ? "border-destructive" : "border-border"
    );

const selectCls = (err) =>
    cn(
        "w-full px-3.5 py-2 text-sm border rounded-md shadow-xs cursor-pointer",
        "transition-all duration-200 outline-none",
        "hover:border-primary/50 focus:border-primary",
        err ? "border-destructive" : "border-border"
    );

const textareaCls = () =>
    "w-full px-3.5 py-2 text-sm border border-border rounded-md shadow-xs resize-none outline-none transition-all hover:border-primary/50 focus:border-primary";

// ─── Convert empty-string location IDs to null before submission ─────────────
const LOCATION_ID_FIELDS = ["present_country_id"];

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function isValidWebsite(value) {
    try {
        return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
        return false;
    }
}

function preparePayload(data) {
    const payload = {
        ...data,
        customer_type: "individual",
        name: composeCustomerName(data.first_name, data.last_name),
        same_address: false,
    };
    LOCATION_ID_FIELDS.forEach((f) => {
        if (payload[f] === "" || payload[f] === undefined) payload[f] = null;
    });
    return payload;
}

function composeCustomerName(firstName, lastName) {
    return [firstName, lastName]
        .map((value) => String(value || "").trim())
        .filter(Boolean)
        .join(" ");
}

// ─── Blank form state ─────────────────────────────────────────────────────────
function blankForm() {
    return {
        first_name: "",
        last_name: "",
        company_name: "",
        // Shared contact
        email: "",
        phone: "",
        whatsapp_number: "",
        website: "",
        gender: "",
        date_of_birth: "",
        // Address
        present_country_id: "",
        present_country: "",
        present_state: "",
        present_district: "",
        present_city: "",
        present_area: "",
        present_postal_code: "",
        present_address: "",
        // Permanent address
        // Emergency contact
        emergency_contact_name: "",
        emergency_relationship: "",
        emergency_phone: "",
        emergency_whatsapp: "",
        emergency_address: "",
        emergency_notes: "",
        // Additional
        preferred_language: "",
        timezone: "",
        notes: "",
        // Meta
        status: "active",
        priority: "medium",
        assigned_to: "",
        // Customer login
        portal_enabled: false,
        portal_email: "",
        portal_password: "",
        portal_password_confirmation: "",
        send_set_password_email: true,
    };
}

// ─── Field wrapper ────────────────────────────────────────────────────────────
function Field({ label, required, error, className, children }) {
    return (
        <div
            data-field-error={error ? "true" : undefined}
            className={cn("flex flex-col gap-1.5 scroll-mt-4", className)}
        >
            {label && <Label required={required}>{label}</Label>}
            {children}
            {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
    );
}
// ─── Collapsible section ──────────────────────────────────────────────────────
function Section({ title, icon: Icon, open, onToggle, badge, children }) {
    return (
        <Collapsible open={open} onOpenChange={onToggle}>
            <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-100 px-4 py-3 text-left transition-colors hover:bg-slate-100">
                <div className="flex items-center gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white shadow-sm">
                        <Icon className="size-3.5 text-slate-500" />
                    </span>
                    <span className="text-sm font-semibold text-slate-700">{title}</span>
                    {badge && (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-600">
                            {badge}
                        </span>
                    )}
                </div>
                {open ? (
                    <ChevronUp className="size-4 shrink-0 text-slate-400" />
                ) : (
                    <ChevronDown className="size-4 shrink-0 text-slate-400" />
                )}
            </CollapsibleTrigger>
            <CollapsibleContent className="overflow-hidden">
                <div className="pb-2 pt-4">{children}</div>
            </CollapsibleContent>
        </Collapsible>
    );
}

// ─── Main drawer ──────────────────────────────────────────────────────────────
// Address sub-form: country is selected from locations; the rest is free text.
function AddressFields({ prefix, formData, errors, handleChange, onLocationChange }) {
    const f = (name) => `${prefix}_${name}`;
    const countryId = formData[f("country_id")];
    const countryName = formData[f("country")];
    const lc = (_, raw) => onLocationChange(prefix, raw?.id || "", raw?.name);

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Country">
                <LocationSelect
                    type="country"
                    valueMode={countryId ? "id" : "name"}
                    value={countryId || countryName}
                    initialLocation={countryName ? { id: countryId, name: countryName } : null}
                    onChange={lc}
                    clearable
                />
            </Field>
            <Field label="State / Province / Region" error={errors?.[f("state")]}>
                <input
                    type="text"
                    value={formData[f("state")]}
                    onChange={(e) => handleChange(f("state"), e.target.value)}
                    placeholder="e.g. Dhaka"
                    className={inputCls(errors?.[f("state")])}
                />
            </Field>

            <Field label="City" error={errors?.[f("city")]}>
                <input
                    type="text"
                    value={formData[f("city")]}
                    onChange={(e) => handleChange(f("city"), e.target.value)}
                    placeholder="e.g. Dhaka"
                    className={inputCls(errors?.[f("city")])}
                />
            </Field>
            <Field label="Postal Code" error={errors?.[f("postal_code")]}>
                <input
                    type="text"
                    value={formData[f("postal_code")]}
                    onChange={(e) => handleChange(f("postal_code"), e.target.value)}
                    placeholder="e.g. 1216"
                    className={inputCls(errors?.[f("postal_code")])}
                />
            </Field>
            <Field label="Address" className="sm:col-span-2">
                <textarea
                    value={formData[f("address")]}
                    onChange={(e) => handleChange(f("address"), e.target.value)}
                    placeholder="Street address, building, floor..."
                    rows={1}
                    className={textareaCls()}
                />
            </Field>
        </div>
    );
}

export default function CustomerFormDrawer({ open, onClose, customer = null, onSuccess }) {
    const isEdit = !!customer;
    const [formData, setFormData] = useState(blankForm());
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const bodyRef = useRef(null);
    const [errorFocusRequest, setErrorFocusRequest] = useState(0);

    useEffect(() => {
        if (!open || !errorFocusRequest) return;

        const frame = requestAnimationFrame(() => {
            const field = bodyRef.current?.querySelector('[data-field-error="true"]');
            if (!field) return;

            field.scrollIntoView({ behavior: "smooth", block: "center" });
            field
                .querySelector(
                    'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)'
                )
                ?.focus({ preventScroll: true });
        });

        return () => cancelAnimationFrame(frame);
    }, [open, errorFocusRequest]);
    const [sections, setSections] = useState({
        basic: true,
        portal: false,
        present: true,
        emergency: false,
    });

    // ── Reset / populate form when drawer opens ──────────────────────────────
    useEffect(() => {
        if (!open) return;
        setErrors({});
        setSections({
            basic: true,
            portal: false,
            present: true,
            emergency: false,
        });

        if (isEdit && customer) {
            setFormData({
                ...blankForm(),
                first_name: customer.first_name || "",
                last_name: customer.last_name || "",
                company_name: customer.company_name || "",
                email: customer.email || "",
                phone: customer.phone || "",
                whatsapp_number: customer.whatsapp_number || "",
                website: customer.website || "",
                gender: customer.gender || "",
                date_of_birth: customer.date_of_birth || "",
                // Address
                present_country_id: customer.present_country_id || "",
                present_country: customer.present_country || customer.country || "",
                present_state: customer.present_state || customer.state || "",
                present_district: customer.present_district || "",
                present_city: customer.present_city || customer.city || "",
                present_area: customer.present_area || "",
                present_postal_code: customer.present_postal_code || customer.zip_code || "",
                present_address: customer.present_address || customer.address || "",
                // Emergency
                emergency_contact_name: customer.emergency_contact_name || "",
                emergency_relationship: customer.emergency_relationship || "",
                emergency_phone: customer.emergency_phone || "",
                emergency_whatsapp: customer.emergency_whatsapp || "",
                emergency_address: customer.emergency_address || "",
                emergency_notes: customer.emergency_notes || "",
                // Additional
                preferred_language: customer.preferred_language || "",
                timezone: customer.timezone || "",
                notes: customer.notes || "",
                status: customer.status || "active",
                priority: customer.priority || "medium",
                assigned_to: customer.assigned_to || "",
                portal_enabled: Boolean(customer.portal_enabled),
                portal_email: customer.portal_user?.email || customer.email || "",
                portal_password: "",
                portal_password_confirmation: "",
                send_set_password_email: false,
            });
        } else {
            setFormData(blankForm());
        }
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Plain-text field change ───────────────────────────────────────────────
    const handleChange = useCallback((field, value) => {
        setFormData((prev) => {
            const next = { ...prev, [field]: value };
            if (field === "email" && (!prev.portal_email || prev.portal_email === prev.email)) {
                next.portal_email = value;
            }
            if (field === "portal_enabled" && value && !prev.portal_email) {
                next.portal_email = prev.email || "";
            }
            return next;
        });
        setErrors((prev) => {
            if (!prev[field] && !(field === "first_name" || field === "last_name") && !prev.name)
                return prev;
            const next = { ...prev, [field]: "" };
            if (field === "first_name" || field === "last_name") next.name = "";
            return next;
        });
    }, []);

    // Country selection keeps the stable country ID and its printable name.
    const handleLocationChange = useCallback((prefix, id, name) => {
        setFormData((prev) => {
            const next = {
                ...prev,
                [`${prefix}_country_id`]: id || "",
                [`${prefix}_country`]: name || "",
            };

            return next;
        });
    }, []);

    // ── Validation ────────────────────────────────────────────────────────────
    const validate = () => {
        const errs = {};
        if (!formData.first_name?.trim()) errs.first_name = "First name is required";
        if (!formData.phone?.trim()) errs.phone = "Phone is required";
        if (formData.email?.trim() && !isValidEmail(formData.email.trim()))
            errs.email = "Enter a valid email address";
        if (formData.website?.trim() && !isValidWebsite(formData.website.trim()))
            errs.website = "Enter a valid website URL starting with http:// or https://";
        if (formData.portal_enabled) {
            if (!formData.portal_email?.trim())
                errs.portal_email = "Portal login email is required";
            else if (!isValidEmail(formData.portal_email.trim()))
                errs.portal_email = "Enter a valid portal login email";
            if (!formData.send_set_password_email && !formData.portal_password)
                errs.portal_password = "Password is required when setup email is not sent";
            if (formData.portal_password && formData.portal_password.length < 8)
                errs.portal_password = "Password must be at least 8 characters";
            if (formData.portal_password !== formData.portal_password_confirmation)
                errs.portal_password_confirmation = "Passwords do not match";
        }
        setErrors(errs);
        if (Object.keys(errs).length > 0)
            setSections((prev) => ({
                ...prev,
                basic: true,
                portal: prev.portal || Object.keys(errs).some((key) => key.startsWith("portal_")),
            }));
        return Object.keys(errs).length === 0;
    };

    // ── Submit ────────────────────────────────────────────────────────────────
    const handleSubmit = async () => {
        if (!validate()) {
            toastNotify.error("Please complete the required fields highlighted below.");
            setErrorFocusRequest((request) => request + 1);
            return;
        }
        setSubmitting(true);
        try {
            const payload = preparePayload(formData);
            const res = isEdit
                ? await api.put(`/customers/update/${customer.id}`, payload)
                : await api.post("/customers/store", payload);
            if (res.data?.status) {
                toastNotify.success(
                    res.data?.message || (isEdit ? "Customer updated" : "Customer created")
                );
                onSuccess?.(res.data?.data || customer);
                onClose();
            } else {
                toastNotify.error(res.data?.message || "Save failed");
            }
        } catch (err) {
            if (err.response?.status === 422 && err.response?.data?.errors) {
                const backendErrors = {};
                Object.entries(err.response.data.errors).forEach(([field, msgs]) => {
                    backendErrors[field] = Array.isArray(msgs) ? msgs[0] : msgs;
                });
                setErrors(backendErrors);
                const keys = Object.keys(backendErrors);
                setSections((prev) => ({
                    ...prev,
                    basic:
                        prev.basic ||
                        keys.some((k) =>
                            [
                                "name",
                                "first_name",
                                "last_name",
                                "company_name",
                                "phone",
                                "email",
                                "website",
                                "gender",
                                "date_of_birth",
                                "preferred_language",
                                "timezone",
                                "notes",
                                "status",
                                "assigned_to",
                            ].includes(k)
                        ),
                    portal:
                        prev.portal ||
                        keys.some(
                            (k) => k.startsWith("portal_") || k === "send_set_password_email"
                        ),
                    present: prev.present || keys.some((k) => k.startsWith("present_")),
                    emergency: prev.emergency || keys.some((k) => k.startsWith("emergency_")),
                }));
                toastNotify.error("Please fix the highlighted errors");
                setErrorFocusRequest((request) => request + 1);
            } else {
                toastNotify.error(err.response?.data?.message || "Save failed");
            }
        } finally {
            setSubmitting(false);
        }
    };

    const toggle = (key) => setSections((prev) => ({ ...prev, [key]: !prev[key] }));

    // ─────────────────────────────────────────────────────────────────────────
    return (
        <Sheet open={open} onOpenChange={onClose}>
            <SheetContent
                side="right"
                className="flex flex-col gap-0 p-0 bg-white"
                style={{ width: "100%", maxWidth: "760px" }}
            >
                {/* Header */}
                <SheetHeader className="shrink-0 border-b px-6 py-4">
                    <SheetTitle className="text-base font-bold text-slate-900">
                        {isEdit ? "Edit Customer" : "Add New Customer"}
                    </SheetTitle>
                    <p className="text-xs text-slate-500">
                        {isEdit
                            ? "Update the customer information below"
                            : "Fill in the details to create a new customer record"}
                    </p>
                </SheetHeader>

                {/* Scrollable body */}
                <div ref={bodyRef} className="flex-1 space-y-3 overflow-y-auto px-6 py-5">
                    {/* ── 1. Basic Information ── */}
                    <Section
                        title="Basic Information"
                        icon={User}
                        badge="Required"
                        open={sections.basic}
                        onToggle={() => toggle("basic")}
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field
                                label="First Name"
                                required
                                error={errors.first_name || errors.name}
                            >
                                <input
                                    type="text"
                                    value={formData.first_name}
                                    onChange={(e) => handleChange("first_name", e.target.value)}
                                    placeholder="Enter first name"
                                    className={inputCls(errors.first_name || errors.name)}
                                />
                            </Field>
                            <Field label="Last Name" error={errors.last_name}>
                                <input
                                    type="text"
                                    value={formData.last_name}
                                    onChange={(e) => handleChange("last_name", e.target.value)}
                                    placeholder="Enter last name"
                                    className={inputCls(errors.last_name)}
                                />
                            </Field>
                            <Field label="Company Name" error={errors.company_name}>
                                <input
                                    type="text"
                                    value={formData.company_name}
                                    onChange={(e) => handleChange("company_name", e.target.value)}
                                    placeholder="Enter company name (optional)"
                                    className={inputCls(errors.company_name)}
                                />
                            </Field>

                            {/* Phone */}
                            <Field label="Phone" required error={errors.phone}>
                                <input
                                    type="text"
                                    value={formData.phone}
                                    onChange={(e) => handleChange("phone", e.target.value)}
                                    placeholder="+880 1XXX-XXXXXX"
                                    className={inputCls(errors.phone)}
                                />
                            </Field>

                            {/* Email */}
                            <Field label="Email" error={errors.email}>
                                <input
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => handleChange("email", e.target.value)}
                                    placeholder="email@example.com"
                                    className={inputCls(errors.email)}
                                />
                            </Field>

                            {/* WhatsApp */}
                            <Field label="WhatsApp">
                                <input
                                    type="text"
                                    value={formData.whatsapp_number}
                                    onChange={(e) =>
                                        handleChange("whatsapp_number", e.target.value)
                                    }
                                    placeholder="+880 1XXX-XXXXXX"
                                    className={inputCls(false)}
                                />
                            </Field>

                            <Field label="Website" error={errors.website}>
                                <input
                                    type="url"
                                    value={formData.website}
                                    onChange={(e) => handleChange("website", e.target.value)}
                                    placeholder="https://example.com"
                                    maxLength={255}
                                    className={inputCls(errors.website)}
                                />
                            </Field>

                            <Field label="Gender">
                                <select
                                    value={formData.gender}
                                    onChange={(e) => handleChange("gender", e.target.value)}
                                    className={selectCls(false)}
                                >
                                    <option value="">Select gender</option>
                                    <option value="male">Male</option>
                                    <option value="female">Female</option>
                                    <option value="other">Other</option>
                                </select>
                            </Field>
                            <Field label="Date of Birth">
                                <input
                                    type="date"
                                    value={formData.date_of_birth}
                                    onChange={(e) => handleChange("date_of_birth", e.target.value)}
                                    className={inputCls(false)}
                                />
                            </Field>
                            <Field label="Preferred Language">
                                <input
                                    type="text"
                                    value={formData.preferred_language}
                                    onChange={(e) =>
                                        handleChange("preferred_language", e.target.value)
                                    }
                                    placeholder="e.g. English, Bangla"
                                    className={inputCls(false)}
                                />
                            </Field>
                            <Field label="Timezone" error={errors.timezone}>
                                <SearchableSelect
                                    value={formData.timezone}
                                    options={timezoneOptions}
                                    onChange={(value) => handleChange("timezone", value)}
                                    placeholder="Use browser or business timezone"
                                    searchPlaceholder="Search timezone..."
                                    emptyText="No timezone found"
                                    className={cn(
                                        "px-3.5 py-2 shadow-xs hover:border-primary/50",
                                        errors.timezone ? "border-destructive" : "border-border"
                                    )}
                                />
                            </Field>
                            <Field label="Assigned To" error={errors.assigned_to}>
                                <StaffSelect
                                    endpoint="/customers/staff-options"
                                    value={formData.assigned_to}
                                    initialStaff={customer?.assignee}
                                    disabled={submitting}
                                    placeholder="Assign a staff member (optional)"
                                    onChange={(value) => handleChange("assigned_to", value)}
                                />
                            </Field>
                            {/* Status — edit only */}
                            {isEdit && (
                                <Field label="Status">
                                    <select
                                        value={formData.status}
                                        onChange={(e) => handleChange("status", e.target.value)}
                                        className={selectCls(false)}
                                    >
                                        <option value="active">Active</option>
                                        <option value="pending">Pending approval</option>
                                        <option value="inactive">Inactive</option>
                                        <option value="blocked">Blocked</option>
                                    </select>
                                </Field>
                            )}
                            <Field label="Notes" className="sm:col-span-2">
                                <textarea
                                    value={formData.notes}
                                    onChange={(e) => handleChange("notes", e.target.value)}
                                    placeholder="Any additional notes…"
                                    rows={3}
                                    className={textareaCls()}
                                />
                            </Field>
                        </div>
                    </Section>

                    {/* ── 3. Address ── */}
                    <Section
                        title="Address"
                        icon={Home}
                        open={sections.present}
                        onToggle={() => toggle("present")}
                    >
                        <AddressFields
                            prefix="present"
                            formData={formData}
                            errors={errors}
                            handleChange={handleChange}
                            onLocationChange={handleLocationChange}
                        />
                    </Section>

                    {/* ── 4. Emergency Contact ── */}
                    <Section
                        title="Emergency Contact"
                        icon={Phone}
                        open={sections.emergency}
                        onToggle={() => toggle("emergency")}
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field label="Contact Name">
                                <input
                                    type="text"
                                    value={formData.emergency_contact_name}
                                    onChange={(e) =>
                                        handleChange("emergency_contact_name", e.target.value)
                                    }
                                    placeholder="Emergency contact name"
                                    className={inputCls(false)}
                                />
                            </Field>
                            <Field label="Relationship">
                                <select
                                    value={formData.emergency_relationship}
                                    onChange={(e) =>
                                        handleChange("emergency_relationship", e.target.value)
                                    }
                                    className={selectCls(false)}
                                >
                                    <option value="">Select relationship</option>
                                    <option value="spouse">Spouse</option>
                                    <option value="parent">Parent</option>
                                    <option value="sibling">Sibling</option>
                                    <option value="child">Child</option>
                                    <option value="friend">Friend</option>
                                    <option value="colleague">Colleague</option>
                                    <option value="other">Other</option>
                                </select>
                            </Field>
                            <Field label="Phone">
                                <input
                                    type="text"
                                    value={formData.emergency_phone}
                                    onChange={(e) =>
                                        handleChange("emergency_phone", e.target.value)
                                    }
                                    placeholder="+880 1XXX-XXXXXX"
                                    className={inputCls(false)}
                                />
                            </Field>
                            <Field label="WhatsApp">
                                <input
                                    type="text"
                                    value={formData.emergency_whatsapp}
                                    onChange={(e) =>
                                        handleChange("emergency_whatsapp", e.target.value)
                                    }
                                    placeholder="+880 1XXX-XXXXXX"
                                    className={inputCls(false)}
                                />
                            </Field>
                            <Field label="Address" className="sm:col-span-2">
                                <input
                                    type="text"
                                    value={formData.emergency_address}
                                    onChange={(e) =>
                                        handleChange("emergency_address", e.target.value)
                                    }
                                    placeholder="Emergency contact address"
                                    className={inputCls(false)}
                                />
                            </Field>
                            <Field label="Notes" className="sm:col-span-2">
                                <textarea
                                    value={formData.emergency_notes}
                                    onChange={(e) =>
                                        handleChange("emergency_notes", e.target.value)
                                    }
                                    placeholder="Additional notes…"
                                    rows={2}
                                    className={textareaCls()}
                                />
                            </Field>
                        </div>
                    </Section>

                    {/* ── 5. Customer Login ── */}
                    <Section
                        title="Customer Login Access"
                        icon={LockKeyhole}
                        badge={formData.portal_enabled ? "Enabled" : null}
                        open={sections.portal}
                        onToggle={() => toggle("portal")}
                    >
                        <div className="space-y-4">
                            <div>
                                <Label>Portal Access</Label>
                                <div className="mt-2 flex flex-wrap gap-5 rounded-md border border-slate-200 px-4 py-3">
                                    {[
                                        { value: true, label: "Yes" },
                                        { value: false, label: "No" },
                                    ].map((option) => (
                                        <label
                                            key={String(option.value)}
                                            className="flex cursor-pointer items-center gap-2 text-sm"
                                        >
                                            <input
                                                type="radio"
                                                name="portal_enabled"
                                                checked={formData.portal_enabled === option.value}
                                                onChange={() =>
                                                    handleChange("portal_enabled", option.value)
                                                }
                                                className="size-4 accent-blue-600"
                                            />
                                            {option.label}
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {formData.portal_enabled ? (
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Field
                                        label="Portal Login Email"
                                        required
                                        error={errors.portal_email}
                                    >
                                        <input
                                            type="email"
                                            value={formData.portal_email}
                                            onChange={(e) =>
                                                handleChange("portal_email", e.target.value)
                                            }
                                            placeholder="customer@example.com"
                                            className={inputCls(errors.portal_email)}
                                        />
                                    </Field>
                                    <div className="hidden sm:block" />
                                    <Field label="Password" error={errors.portal_password}>
                                        <input
                                            type="password"
                                            value={formData.portal_password}
                                            onChange={(e) =>
                                                handleChange("portal_password", e.target.value)
                                            }
                                            placeholder="Leave blank to let customer set password"
                                            className={inputCls(errors.portal_password)}
                                        />
                                    </Field>
                                    <Field
                                        label="Confirm Password"
                                        error={errors.portal_password_confirmation}
                                    >
                                        <input
                                            type="password"
                                            value={formData.portal_password_confirmation}
                                            onChange={(e) =>
                                                handleChange(
                                                    "portal_password_confirmation",
                                                    e.target.value
                                                )
                                            }
                                            placeholder="Confirm password"
                                            className={inputCls(
                                                errors.portal_password_confirmation
                                            )}
                                        />
                                    </Field>
                                    <div className="sm:col-span-2">
                                        <Label>Send Set Password Email</Label>
                                        <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-md border border-slate-200 px-4 py-3">
                                            <Checkbox
                                                checked={formData.send_set_password_email}
                                                onCheckedChange={(checked) =>
                                                    handleChange(
                                                        "send_set_password_email",
                                                        Boolean(checked)
                                                    )
                                                }
                                            />
                                            <span className="text-sm">
                                                {isEdit
                                                    ? "Send a new setup email to customer"
                                                    : "Send setup email to customer"}
                                            </span>
                                        </label>
                                        <p className="mt-1 text-xs text-slate-500">
                                            When checked, the customer receives a secure link and
                                            creates their own password.
                                        </p>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    </Section>
                </div>

                {/* Footer */}
                <div className="flex shrink-0 items-center justify-end gap-3 border-t bg-white px-6 py-4">
                    <Button variant="outline" onClick={onClose} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={submitting}
                        className="min-w-[140px] bg-blue-600 text-white hover:bg-blue-700"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="mr-2 size-4 animate-spin" /> Saving…
                            </>
                        ) : isEdit ? (
                            "Update Customer"
                        ) : (
                            "Create Customer"
                        )}
                    </Button>
                </div>
            </SheetContent>
        </Sheet>
    );
}
