import { ArrowLeft, BadgeDollarSign, BriefcaseBusiness, ChevronDown, Home, LoaderCircle, MapPin, Phone, Plus, Trash2, User } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import api from "@backend/api/axios";
import WizardForm from "@backend/components/forms/wizard/WizardForm";
import LocationSelect from "@backend/components/input/LocationSelect";
import { PayoutMethodSelect } from "@backend/components/input/payment";
import StaffSelect from "@backend/components/input/StaffSelect";
import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@backend/components/ui/collapsible";
import { Input } from "@backend/components/ui/input";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../../services/hrmService";

const ADDRESS_SYNC_FIELDS = ["country_id", "country", "state", "city", "postal_code", "address"];

export default function HRMEmployeeForm() {
    const navigate = useNavigate();
    const { id } = useParams();
    const isEdit = Boolean(id);

    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [warning, setWarning] = useState(null);
    const [lookups, setLookups] = useState({ departments: [], designations: [], branches: [], employmentTypes: [], salaryGrades: [], shifts: [], roles: [] });
    const [employees, setEmployees] = useState([]);
    const [photoFile, setPhotoFile] = useState(null);
    const [photoPreview, setPhotoPreview] = useState(null);
    const [currentEmployee, setCurrentEmployee] = useState(null);
    const [form, setForm] = useState(defaultForm());

    useEffect(() => {
        Promise.all([
            hrmService.departments.list(),
            hrmService.designations.list(),
            hrmService.branches.list(),
            hrmService.employmentTypes.list(),
            hrmService.salaryGrades.list(),
            hrmService.shifts.list(),
            api.get("/staff/roles"),
            hrmService.employees.list({ per_page: 100 }),
            hrmService.settings.show(),
        ]).then(([departments, designations, branches, employmentTypes, salaryGrades, shifts, roles, employeeList, settingsRes]) => {
            setLookups({
                departments: departments.data?.data || [],
                designations: designations.data?.data || [],
                branches: branches.data?.data || [],
                employmentTypes: employmentTypes.data?.data || [],
                salaryGrades: salaryGrades.data?.data || [],
                shifts: shifts.data?.data || [],
                roles: roles.data || [],
            });
            setEmployees(employeeList.data?.data || []);

            const defaultBranchId = settingsRes.data?.data?.settings?.general?.default_branch_id;
            if (!isEdit && defaultBranchId) {
                setForm((current) => (current.branch_id ? current : { ...current, branch_id: defaultBranchId }));
            }
        }).catch(() => {});
    }, []);

    useEffect(() => {
        if (!isEdit) return;

        hrmService.employees.show(id).then((response) => {
            const employee = response.data?.data;
            setCurrentEmployee(employee);
            setForm(formFromEmployee(employee));
            setPhotoPreview(employee.photo_url || null);
        }).catch((error) => {
            toastNotify.error(error.response?.data?.message || "Failed to load employee");
        }).finally(() => setLoading(false));
    }, [id, isEdit]);

    const setValue = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    const setPersonalEmail = (personalEmail) => setForm((current) => ({
        ...current,
        personal_email: personalEmail,
        staff_email: current.staff_access_mode === "create"
            && (!current.staff_email || current.staff_email === current.personal_email)
            ? personalEmail
            : current.staff_email,
    }));

    const setStaffAccessMode = (staffAccessMode) => setForm((current) => ({
        ...current,
        staff_access_mode: staffAccessMode,
        staff_email: staffAccessMode === "create" && !current.staff_email
            ? current.personal_email
            : current.staff_email,
    }));

    const addAllowance = () => setForm((current) => ({ ...current, allowances: [...current.allowances, { name: "", amount: "", type: "fixed" }] }));
    const updateAllowance = (index, key, value) => setForm((current) => ({
        ...current,
        allowances: current.allowances.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    }));
    const removeAllowance = (index) => setForm((current) => ({ ...current, allowances: current.allowances.filter((_, i) => i !== index) }));

    const handlePhotoChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        setPhotoFile(file);
        setPhotoPreview(URL.createObjectURL(file));
    };

    const otherEmployeeOptions = useMemo(
        () => employees.filter((employee) => String(employee.id) !== String(id)),
        [employees, id]
    );
    const selectedEmploymentType = useMemo(
        () => lookups.employmentTypes.find((type) => String(type.id) === String(form.employment_type_id)) || null,
        [form.employment_type_id, lookups.employmentTypes]
    );

    const setEmploymentType = (employmentTypeId) => {
        const employmentType = lookups.employmentTypes.find((type) => String(type.id) === String(employmentTypeId));

        setForm((current) => ({
            ...current,
            employment_type_id: employmentTypeId,
            probation_end_date: employmentType?.has_probation_period ? current.probation_end_date : "",
            contract_end_date: employmentType?.has_contract_end_date ? current.contract_end_date : "",
        }));
    };

    const setAddressValue = (prefix, field, value) => {
        setForm((current) => {
            const next = { ...current, [`${prefix}_${field}`]: value };
            if (prefix === "present" && current.same_address) {
                next[`permanent_${field}`] = value;
            }
            return next;
        });
    };

    const setAddressCountry = (prefix, countryId, country) => {
        setForm((current) => {
            const next = {
                ...current,
                [`${prefix}_country_id`]: countryId || "",
                [`${prefix}_country`]: country?.name || "",
            };
            if (prefix === "present" && current.same_address) {
                next.permanent_country_id = next.present_country_id;
                next.permanent_country = next.present_country;
            }
            return next;
        });
    };

    const setSameAddress = (checked) => {
        setForm((current) => {
            const next = { ...current, same_address: Boolean(checked) };
            if (checked) {
                ADDRESS_SYNC_FIELDS.forEach((field) => {
                    next[`permanent_${field}`] = current[`present_${field}`];
                });
            }
            return next;
        });
    };

    const buildPayload = () => {
        const formData = new FormData();
        const append = (key, value) => {
            if (value === null || value === undefined || value === "") return;
            formData.append(key, value);
        };

        append("name", form.name);
        ["phone", "personal_email", "date_of_birth", "gender", "nationality", "blood_group", "marital_status"].forEach((key) => formData.append(key, form[key] ?? ""));

        ["department_id", "designation_id", "branch_id", "reporting_manager_id", "employment_type_id"].forEach((key) => formData.append(key, form[key] ?? ""));
        append("joining_date", form.joining_date);
        formData.append("probation_end_date", selectedEmploymentType?.has_probation_period ? form.probation_end_date : "");
        formData.append("contract_end_date", selectedEmploymentType?.has_contract_end_date ? form.contract_end_date : "");
        formData.append("shift_id", form.shift_id || "");
        formData.append("work_mode", form.work_mode);
        formData.append("status", isEdit ? form.status : (form.probation_end_date ? "probation" : "active"));

        ["present_address", "present_country_id", "present_country", "present_state", "present_city", "present_postal_code"].forEach((key) => formData.append(key, form[key] ?? ""));
        formData.append("same_address", form.same_address ? "1" : "0");
        ["permanent_address", "permanent_country_id", "permanent_country", "permanent_state", "permanent_city", "permanent_postal_code"].forEach((key) => formData.append(key, form[key] ?? ""));
        ["emergency_contact_name", "emergency_relationship", "emergency_phone", "emergency_whatsapp", "emergency_address", "emergency_notes"].forEach((key) => formData.append(key, form[key] ?? ""));

        formData.append("salary_grade_id", form.salary_grade_id || "");
        formData.append("basic_salary", form.basic_salary || 0);
        formData.append("gross_salary", form.gross_salary || 0);
        formData.append("payment_frequency", form.payment_frequency);
        formData.append("salary_payment_method", form.salary_payment_method || "");
        const salaryPaymentDetails = Object.entries(form.salary_payment_details || {}).filter(([, value]) => value !== null && value !== undefined && value !== "");
        if (!salaryPaymentDetails.length) {
            formData.append("salary_payment_details", "");
        }
        salaryPaymentDetails.forEach(([key, value]) => {
            if (value !== null && value !== undefined && value !== "") {
                formData.append(`salary_payment_details[${key}]`, value);
            }
        });

        formData.append("allowances_submitted", "1");
        form.allowances.filter((row) => row.name).forEach((row, index) => {
            formData.append(`allowances[${index}][name]`, row.name);
            formData.append(`allowances[${index}][amount]`, row.amount || 0);
            formData.append(`allowances[${index}][type]`, row.type);
        });

        formData.append("staff_access_mode", form.staff_access_mode);
        if (form.staff_access_mode === "link") {
            append("staff_user_id", form.staff_user_id);
        }
        if (form.staff_access_mode === "create") {
            append("staff_email", form.staff_email || form.personal_email);
            append("staff_password", form.staff_password);
            (form.staff_role_ids || []).forEach((roleId) => formData.append("staff_role_ids[]", roleId));
        }

        if (photoFile) {
            formData.append("photo", photoFile);
        }

        return formData;
    };

    const handleSubmit = async (event) => {
        event?.preventDefault?.();
        setSaving(true);
        setWarning(null);

        try {
            const payload = buildPayload();
            const response = isEdit
                ? await hrmService.employees.update(id, payload)
                : await hrmService.employees.create(payload);

            const data = response.data?.data;
            toastNotify.success(response.data?.message || "Employee saved.");

            if (data?.warning) {
                setWarning(data.warning);
                return;
            }

            navigate(`/admin/hrm/employees/${data?.employee?.id || id}`);
        } catch (error) {
            const errors = error.response?.data?.errors;
            if (errors) {
                toastNotify.error(Object.values(errors)[0]?.[0] || "Please fix the highlighted errors.");
            } else {
                toastNotify.error(error.response?.data?.message || "Failed to save employee.");
            }
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="flex min-h-72 items-center justify-center"><LoaderCircle className="animate-spin text-cPrimary600" /></div>;
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <Button type="button" variant="ghost" size="sm" className="mb-2 gap-1 px-0 text-slate-500" onClick={() => navigate("/admin/hrm/employees")}>
                        <ArrowLeft size={14} /> Back to Employees
                    </Button>
                    <h1 className="text-2xl font-semibold">{isEdit ? `Edit Employee${currentEmployee ? ` - ${currentEmployee.name}` : ""}` : "Add Employee"}</h1>
                    <p className="mt-1 text-sm text-slate-500">Keep employee information organized in three simple steps.</p>
                </div>
            </div>

            {warning && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{warning}</div>
            )}

            <WizardForm
                orientation="horizontal"
                previousLabel="Back"
                nextLabel="Continue"
                submitLabel={saving ? "Saving employee..." : isEdit ? "Update Employee" : "Create Employee"}
                cancelLabel="Cancel"
                actionsDisabled={saving}
                onCancel={() => navigate(isEdit ? `/admin/hrm/employees/${id}` : "/admin/hrm/employees")}
                onSubmit={handleSubmit}
            >
                    <section data-step="personal-contact" data-title="Personal & Contact" data-description="Basic information, address, and emergency contact." data-icon="UserRound">
                        <div className="mb-5 flex items-center gap-4">
                            <div className="flex size-16 items-center justify-center overflow-hidden rounded-full bg-slate-100">
                                {photoPreview ? <img src={photoPreview} alt="Employee" className="size-full object-cover" /> : <User className="text-slate-400" />}
                            </div>
                            <label className="text-sm">
                                <span className="mb-1 block font-medium text-slate-700">Employee Photo</span>
                                <input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={handlePhotoChange} className="text-xs" />
                            </label>
                        </div>
                        <Grid>
                            <Field label="Full Name" required><Input name="name" value={form.name} onChange={(e) => setValue("name", e.target.value)} required /></Field>
                            <Field label="Phone"><Input name="phone" value={form.phone} onChange={(e) => setValue("phone", e.target.value)} /></Field>
                            <Field label="Personal Email"><Input name="personal_email" type="email" value={form.personal_email} onChange={(e) => setPersonalEmail(e.target.value)} /></Field>
                            <Field label="Date of Birth"><Input type="date" value={form.date_of_birth} onChange={(e) => setValue("date_of_birth", e.target.value)} /></Field>
                            <Field label="Gender">
                                <Select value={form.gender} onChange={(v) => setValue("gender", v)} options={["male", "female", "other"]} />
                            </Field>
                            <Field label="Nationality"><Input value={form.nationality} onChange={(e) => setValue("nationality", e.target.value)} /></Field>
                            <Field label="Blood Group"><Input value={form.blood_group} onChange={(e) => setValue("blood_group", e.target.value)} placeholder="e.g. O+" /></Field>
                            <Field label="Marital Status">
                                <Select value={form.marital_status} onChange={(v) => setValue("marital_status", v)} options={["single", "married", "divorced", "widowed"]} />
                            </Field>
                        </Grid>

                        <div className="mt-6 space-y-5 border-t border-slate-100 pt-6">
                            <ContactCard icon={Home} title="Present Address" description="Where the employee currently lives.">
                                <AddressFields prefix="present" form={form} setAddressValue={setAddressValue} setAddressCountry={setAddressCountry} />
                            </ContactCard>

                            <ContactCard icon={MapPin} title="Permanent Address" description="The employee's permanent or family address.">
                                <div className="mb-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                                    <Checkbox id="employee_same_address" checked={form.same_address} onCheckedChange={setSameAddress} />
                                    <label htmlFor="employee_same_address" className="cursor-pointer text-sm font-medium text-slate-700">Same as Present Address</label>
                                </div>
                                {form.same_address ? (
                                    <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">Permanent address will use the same details as Present Address.</p>
                                ) : (
                                    <AddressFields prefix="permanent" form={form} setAddressValue={setAddressValue} setAddressCountry={setAddressCountry} />
                                )}
                            </ContactCard>

                            <ContactCard icon={Phone} title="Emergency Contact" description="Who HR should contact in an emergency.">
                                <Grid>
                                    <Field label="Contact Name"><Input value={form.emergency_contact_name} onChange={(e) => setValue("emergency_contact_name", e.target.value)} placeholder="Emergency contact name" /></Field>
                                    <Field label="Relationship"><Select value={form.emergency_relationship} onChange={(v) => setValue("emergency_relationship", v)} options={["spouse", "parent", "sibling", "child", "friend", "colleague", "other"]} /></Field>
                                    <Field label="Phone"><Input value={form.emergency_phone} onChange={(e) => setValue("emergency_phone", e.target.value)} placeholder="+880 1XXX-XXXXXX" /></Field>
                                    <Field label="WhatsApp"><Input value={form.emergency_whatsapp} onChange={(e) => setValue("emergency_whatsapp", e.target.value)} placeholder="+880 1XXX-XXXXXX" /></Field>
                                    <Field label="Address" full><Input value={form.emergency_address} onChange={(e) => setValue("emergency_address", e.target.value)} placeholder="Emergency contact address" /></Field>
                                    <Field label="Notes" full><Textarea value={form.emergency_notes} onChange={(e) => setValue("emergency_notes", e.target.value)} placeholder="Medical context or special instructions" /></Field>
                                </Grid>
                            </ContactCard>
                        </div>
                    </section>

                    <section data-step="job-salary" data-title="Job & Salary" data-description="Employment details, salary, allowances, and payment method." data-icon="BriefcaseBusiness">
                        <div className="space-y-4">
                            <EmployeeFormSection
                                icon={BriefcaseBusiness}
                                title="Job Details"
                                description="Role, reporting line, workplace, and important dates."
                                defaultOpen
                            >
                                <Grid>
                                    <Field label="Joining Date" required><Input name="joining_date" type="date" value={form.joining_date} onChange={(e) => setValue("joining_date", e.target.value)} required /></Field>
                                    <Field label="Work Mode"><Select value={form.work_mode} onChange={(v) => setValue("work_mode", v)} options={["on_site", "hybrid", "remote"]} /></Field>
                                    {shouldShowLookup(lookups.departments, form.department_id) && (
                                        <Field label="Department"><LookupSelect value={form.department_id} onChange={(v) => setValue("department_id", v)} options={lookups.departments} /></Field>
                                    )}
                                    {shouldShowLookup(lookups.designations, form.designation_id) && (
                                        <Field label="Designation"><LookupSelect value={form.designation_id} onChange={(v) => setValue("designation_id", v)} options={lookups.designations} /></Field>
                                    )}
                                    {shouldShowLookup(lookups.branches, form.branch_id) && (
                                        <Field label="Work Location"><LookupSelect value={form.branch_id} onChange={(v) => setValue("branch_id", v)} options={lookups.branches} /></Field>
                                    )}
                                    {shouldShowLookup(otherEmployeeOptions, form.reporting_manager_id) && (
                                        <Field label="Reporting Manager"><LookupSelect value={form.reporting_manager_id} onChange={(v) => setValue("reporting_manager_id", v)} options={otherEmployeeOptions} /></Field>
                                    )}
                                    {shouldShowLookup(lookups.employmentTypes, form.employment_type_id) && (
                                        <Field label="Employment Type">
                                            <LookupSelect value={form.employment_type_id} onChange={setEmploymentType} options={lookups.employmentTypes} />
                                        </Field>
                                    )}
                                    {shouldShowLookup(lookups.shifts, form.shift_id) && (
                                        <Field label="Shift"><LookupSelect value={form.shift_id} onChange={(v) => setValue("shift_id", v)} options={lookups.shifts} /></Field>
                                    )}
                                    {selectedEmploymentType?.has_probation_period && (
                                        <Field label="Probation End Date"><Input type="date" min={form.joining_date || undefined} value={form.probation_end_date} onChange={(e) => setValue("probation_end_date", e.target.value)} /></Field>
                                    )}
                                    {selectedEmploymentType?.has_contract_end_date && (
                                        <Field label="Employment End Date"><Input type="date" min={form.joining_date || undefined} value={form.contract_end_date} onChange={(e) => setValue("contract_end_date", e.target.value)} /></Field>
                                    )}
                                    {isEdit && (
                                        <Field label="Employee Status">
                                            <Select value={form.status} onChange={(v) => setValue("status", v)} options={["active", "probation", "on_notice", "resigned", "terminated", "inactive"]} />
                                        </Field>
                                    )}
                                </Grid>
                            </EmployeeFormSection>

                            <EmployeeFormSection
                                icon={BadgeDollarSign}
                                title="Salary & Payment"
                                description="Pay cycle, salary, allowances, and payout details."
                            >
                                <div className="space-y-5">
                                    <Grid>
                                        {shouldShowLookup(lookups.salaryGrades, form.salary_grade_id) && (
                                            <Field label="Salary Grade"><LookupSelect value={form.salary_grade_id} onChange={(v) => setValue("salary_grade_id", v)} options={lookups.salaryGrades} /></Field>
                                        )}
                                        <Field label="Basic Salary"><Input type="number" min="0" value={form.basic_salary} onChange={(e) => setValue("basic_salary", e.target.value)} /></Field>
                                        <Field label="Gross Salary"><Input type="number" min="0" value={form.gross_salary} onChange={(e) => setValue("gross_salary", e.target.value)} /></Field>
                                        <Field label="Payment Frequency"><Select value={form.payment_frequency} onChange={(v) => setValue("payment_frequency", v)} options={["monthly", "biweekly", "weekly"]} /></Field>
                                    </Grid>

                                    <PayoutMethodSelect
                                        type="salary"
                                        method={form.salary_payment_method}
                                        details={form.salary_payment_details}
                                        required={Number(form.basic_salary || 0) > 0 || Number(form.gross_salary || 0) > 0}
                                        methodName="salary_payment_method"
                                        detailsName="salary_payment_details"
                                        onMethodChange={(value) => setValue("salary_payment_method", value)}
                                        onDetailsChange={(value) => setValue("salary_payment_details", value)}
                                    />

                                    <div>
                                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-sm font-semibold text-slate-700">Allowances</span>
                                            <Button type="button" size="sm" variant="outline" onClick={addAllowance} className="gap-1"><Plus size={14} /> Add Allowance</Button>
                                        </div>
                                        <div className="space-y-2">
                                            {form.allowances.map((row, index) => (
                                                <div key={index} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:border-0 sm:p-0">
                                                    <Input placeholder="Name (e.g. Housing)" value={row.name} onChange={(e) => updateAllowance(index, "name", e.target.value)} />
                                                    <Input type="number" min="0" placeholder="Amount" value={row.amount} onChange={(e) => updateAllowance(index, "amount", e.target.value)} />
                                                    <Select value={row.type} onChange={(v) => updateAllowance(index, "type", v)} options={["fixed", "percentage"]} />
                                                    <Button type="button" variant="ghost" size="icon" title="Remove allowance" onClick={() => removeAllowance(index)}><Trash2 size={14} className="text-red-500" /></Button>
                                                </div>
                                            ))}
                                            {!form.allowances.length && <p className="rounded-lg border border-dashed border-slate-200 px-4 py-3 text-xs text-slate-500">No allowances added. Add one only when this employee receives an extra fixed or percentage-based amount.</p>}
                                        </div>
                                    </div>
                                </div>
                            </EmployeeFormSection>
                        </div>
                    </section>

                    <section data-step="access" data-title="Staff Access" data-description="Optional admin login access for this employee." data-icon="ShieldCheck" data-submit-label={isEdit ? "Update Employee" : "Create Employee"}>
                        <div className="space-y-4">
                        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                            Most employees do not need a login. Enable access only when they will use the admin system.
                        </div>
                        <div className="flex flex-wrap gap-3">
                            <RadioCard label="No Login Required" description="Just an HR profile (e.g. driver, cleaner)" checked={form.staff_access_mode === "none"} onClick={() => setStaffAccessMode("none")} />
                            <RadioCard label="Link Existing Staff" description="Attach an existing admin login" checked={form.staff_access_mode === "link"} onClick={() => setStaffAccessMode("link")} />
                            <RadioCard label="Create New Staff Account" description="Create a brand-new login for this employee" checked={form.staff_access_mode === "create"} onClick={() => setStaffAccessMode("create")} />
                        </div>

                        {form.staff_access_mode === "link" && (
                            <Field label="Select Staff" required>
                                <StaffSelect value={form.staff_user_id} initialStaff={currentEmployee?.user || null} onChange={(value) => setValue("staff_user_id", value)} />
                                <input type="hidden" name="staff_user_id" value={form.staff_user_id} required />
                            </Field>
                        )}

                        {form.staff_access_mode === "create" && (
                            <Grid>
                                <Field label="Staff Email" required>
                                    <Input name="staff_email" type="email" value={form.staff_email} onChange={(e) => setValue("staff_email", e.target.value)} required />
                                </Field>
                                <Field label="Staff Password" required><Input name="staff_password" type="password" value={form.staff_password} onChange={(e) => setValue("staff_password", e.target.value)} required /></Field>
                                <Field label="Assign Roles" full>
                                    <div className="flex flex-wrap gap-3 rounded-md border border-slate-200 p-2">
                                        <input type="hidden" name="staff_role_ids" value={form.staff_role_ids.join(",")} required />
                                        {lookups.roles.map((role) => (
                                            <label key={role.id} className="flex items-center gap-1.5 text-sm">
                                                <input
                                                    type="checkbox"
                                                    checked={form.staff_role_ids.includes(role.id)}
                                                    onChange={(e) => setValue("staff_role_ids", e.target.checked
                                                        ? [...form.staff_role_ids, role.id]
                                                        : form.staff_role_ids.filter((rid) => rid !== role.id))}
                                                />
                                                {role.name}
                                            </label>
                                        ))}
                                        {!lookups.roles.length && (
                                            <p className="text-sm text-amber-700">Create at least one staff role before creating a login account.</p>
                                        )}
                                    </div>
                                </Field>
                            </Grid>
                        )}
                        </div>
                    </section>
            </WizardForm>
        </div>
    );
}

function defaultForm() {
    return {
        name: "", phone: "", personal_email: "", date_of_birth: "", gender: "", nationality: "", blood_group: "", marital_status: "",
        department_id: "", designation_id: "", branch_id: "", reporting_manager_id: "", employment_type_id: "",
        joining_date: "", probation_end_date: "", contract_end_date: "", shift_id: "", work_mode: "on_site", status: "active",
        present_country_id: "", present_country: "", present_state: "", present_city: "", present_postal_code: "", present_address: "",
        same_address: true,
        permanent_country_id: "", permanent_country: "", permanent_state: "", permanent_city: "", permanent_postal_code: "", permanent_address: "",
        emergency_contact_name: "", emergency_relationship: "", emergency_phone: "", emergency_whatsapp: "", emergency_address: "", emergency_notes: "",
        salary_grade_id: "", basic_salary: "", gross_salary: "", payment_frequency: "monthly",
        salary_payment_method: "", salary_payment_details: {}, allowances: [],
        staff_access_mode: "none", staff_user_id: "", staff_email: "", staff_password: "", staff_role_ids: [],
    };
}

function formFromEmployee(employee) {
    return {
        ...defaultForm(),
        name: employee.name || "",
        phone: employee.phone || "",
        personal_email: employee.personal_email || "",
        date_of_birth: employee.date_of_birth || "",
        gender: employee.gender || "",
        nationality: employee.nationality || "",
        blood_group: employee.blood_group || "",
        marital_status: employee.marital_status || "",
        department_id: employee.department_id || "",
        designation_id: employee.designation_id || "",
        branch_id: employee.branch_id || "",
        reporting_manager_id: employee.reporting_manager_id || "",
        employment_type_id: employee.employment_type_id || "",
        joining_date: employee.joining_date || "",
        probation_end_date: employee.probation_end_date || "",
        contract_end_date: employee.contract_end_date || "",
        shift_id: employee.shift_id || "",
        work_mode: employee.work_mode || "on_site",
        status: employee.status || "active",
        present_country_id: employee.present_country_id || "",
        present_country: employee.present_country || "",
        present_state: employee.present_state || "",
        present_city: employee.present_city || "",
        present_postal_code: employee.present_postal_code || "",
        present_address: employee.present_address || "",
        same_address: employee.same_address ?? false,
        permanent_country_id: employee.permanent_country_id || "",
        permanent_country: employee.permanent_country || "",
        permanent_state: employee.permanent_state || "",
        permanent_city: employee.permanent_city || "",
        permanent_postal_code: employee.permanent_postal_code || "",
        permanent_address: employee.permanent_address || "",
        emergency_contact_name: employee.emergency_contact_name || "",
        emergency_relationship: employee.emergency_relationship || "",
        emergency_phone: employee.emergency_phone || "",
        emergency_whatsapp: employee.emergency_whatsapp || "",
        emergency_address: employee.emergency_address || "",
        emergency_notes: employee.emergency_notes || "",
        salary_grade_id: employee.salary_grade_id || "",
        basic_salary: employee.basic_salary || "",
        gross_salary: employee.gross_salary || "",
        payment_frequency: employee.payment_frequency || "monthly",
        salary_payment_method: employee.salary_payment_method || "",
        salary_payment_details: employee.salary_payment_details || {},
        allowances: employee.allowances || [],
        staff_access_mode: employee.user_id ? "link" : "none",
        staff_user_id: employee.user_id || "",
    };
}

function EmployeeFormSection({ icon: Icon, title, description, defaultOpen = false, children }) {
    return (
        <Collapsible defaultOpen={defaultOpen} className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <CollapsibleTrigger type="button" className="flex w-full items-center justify-between gap-4 bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100">
                <span className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-cPrimary600 shadow-sm ring-1 ring-slate-200">
                        <Icon size={17} />
                    </span>
                    <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900">{title}</span>
                        <span className="block text-xs font-normal text-slate-500">{description}</span>
                    </span>
                </span>
                <ChevronDown size={18} className="shrink-0 text-slate-500 transition-transform group-data-[state=open]:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent forceMount className="border-t border-slate-100 p-4 data-[state=closed]:hidden md:p-5">
                {children}
            </CollapsibleContent>
        </Collapsible>
    );
}

function ContactCard({ icon: Icon, title, description, children }) {
    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-cPrimary600 shadow-sm ring-1 ring-slate-200"><Icon size={17} /></span>
                <div><h3 className="text-sm font-semibold text-slate-900">{title}</h3><p className="text-xs text-slate-500">{description}</p></div>
            </div>
            <div className="p-4">{children}</div>
        </div>
    );
}

function AddressFields({ prefix, form, setAddressValue, setAddressCountry }) {
    const field = (name) => `${prefix}_${name}`;

    return (
        <div className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-1.5 text-sm font-medium text-slate-700">
                <span>Country</span>
                <LocationSelect
                    type="country"
                    valueMode="id"
                    value={form[field("country_id")]}
                    initialLocation={form[field("country_id")] ? { id: form[field("country_id")], name: form[field("country")] } : null}
                    onChange={(id, location) => setAddressCountry(prefix, id, location)}
                    clearable
                />
            </div>
            <Field label="State / Province / Region"><Input value={form[field("state")]} onChange={(e) => setAddressValue(prefix, "state", e.target.value)} placeholder="e.g. Dhaka" /></Field>
            <Field label="City"><Input value={form[field("city")]} onChange={(e) => setAddressValue(prefix, "city", e.target.value)} placeholder="e.g. Dhaka" /></Field>
            <Field label="Postal Code"><Input value={form[field("postal_code")]} onChange={(e) => setAddressValue(prefix, "postal_code", e.target.value)} placeholder="e.g. 1216" /></Field>
            <Field label="Street Address" full><Textarea value={form[field("address")]} onChange={(e) => setAddressValue(prefix, "address", e.target.value)} placeholder="Street, building, floor..." /></Field>
        </div>
    );
}

function Grid({ children }) {
    return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}

function Field({ label, required, full, children }) {
    return (
        <label className={`grid gap-1.5 text-sm font-medium text-slate-700 ${full ? "md:col-span-2" : ""}`}>
            <span>{label}{required && <span className="text-red-500"> *</span>}</span>
            {children}
        </label>
    );
}

function Textarea({ value, onChange, placeholder }) {
    return <textarea className="min-h-24 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]" value={value} onChange={onChange} placeholder={placeholder} />;
}

function Select({ value, onChange, options }) {
    return (
        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]" value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Select...</option>
            {options.map((option) => <option key={option} value={option}>{titleCase(option)}</option>)}
        </select>
    );
}

function LookupSelect({ name, value, onChange, options, required = false }) {
    const hasSelectedOption = options.some((option) => String(option.id) === String(value));

    return (
        <select name={name} required={required} className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]" value={value || ""} onChange={(e) => onChange(e.target.value)}>
            <option value="">Select...</option>
            {value && !hasSelectedOption ? <option value={value}>Current selection</option> : null}
            {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
    );
}

function shouldShowLookup(options, currentValue) {
    return options.length > 0 || Boolean(currentValue);
}

function RadioCard({ label, description, checked, onClick }) {
    return (
        <button type="button" onClick={onClick} className={`flex-1 min-w-56 rounded-lg border p-3 text-left transition ${checked ? "border-cPrimary500 bg-cPrimary50/60 ring-1 ring-cPrimary500" : "border-slate-200 hover:border-slate-300"}`}>
            <div className="text-sm font-semibold text-slate-900">{label}</div>
            <div className="mt-0.5 text-xs text-slate-500">{description}</div>
        </button>
    );
}

function titleCase(value) {
    return String(value || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
