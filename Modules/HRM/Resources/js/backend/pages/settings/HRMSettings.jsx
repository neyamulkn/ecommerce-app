import { Bell, Briefcase, BriefcaseBusiness, Building2, CalendarCheck, ClipboardList, LoaderCircle, Save, Settings, Users, Wallet, WalletCards } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import { Button } from "@backend/components/ui/button";
import { Input } from "@backend/components/ui/input";
import useCan from "@backend/hooks/useCan";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

import MasterDataManager from "../../components/MasterDataManager";
import { PageHeader } from "../../components/PageChrome";
import { hrmService } from "../../services/hrmService";
import BranchesTab from "./tabs/BranchesTab";
import DepartmentsTab from "./tabs/DepartmentsTab";
import DesignationsTab from "./tabs/DesignationsTab";
import EmploymentTypesTab from "./tabs/EmploymentTypesTab";
import SalaryGradesTab from "./tabs/SalaryGradesTab";

const SECTIONS = [
    { value: "general", label: "General", icon: Settings },
    { value: "branches", label: "Branches", icon: Building2 },
    { value: "departments", label: "Departments", icon: Users },
    { value: "designations", label: "Designations", icon: Briefcase },
    { value: "employment-types", label: "Employment Types", icon: BriefcaseBusiness },
    { value: "salary-grades", label: "Salary Grades", icon: WalletCards },
    { value: "attendance", label: "Attendance & Shifts", icon: CalendarCheck },
    { value: "leave", label: "Leave & Leave Types", icon: ClipboardList },
];

const GENERAL_TABS = [
    { value: "basic", label: "Basic Settings", icon: Settings },
    { value: "payroll", label: "Payroll Settings", icon: Wallet },
    { value: "reminders", label: "Employee Reminders", icon: Bell },
];

const WEEKEND_OPTIONS = [
    { value: "mon", label: "Mon" }, { value: "tue", label: "Tue" }, { value: "wed", label: "Wed" },
    { value: "thu", label: "Thu" }, { value: "fri", label: "Fri" }, { value: "sat", label: "Sat" }, { value: "sun", label: "Sun" },
];

export default function HRMSettings() {
    const can = useCan();
    const canEdit = can("hrm-settings-edit");
    const [active, setActive] = useState("general");
    const [settings, setSettings] = useState(null);
    const [branches, setBranches] = useState([]);
    const [hrApprovers, setHrApprovers] = useState([]);
    const [managerCoverage, setManagerCoverage] = useState({ with_manager: 0, total: 0 });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        hrmService.settings.show()
            .then((response) => {
                const data = response.data?.data || {};
                setSettings(data.settings || data.defaults || {});
                setBranches(data.branches || []);
                setHrApprovers(data.hr_approvers || []);
                setManagerCoverage(data.manager_coverage || { with_manager: 0, total: 0 });
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load HRM settings."))
            .finally(() => setLoading(false));
    }, []);

    const setValue = (section, key, value) => {
        setSettings((current) => ({ ...current, [section]: { ...(current?.[section] || {}), [key]: value } }));
    };

    const persistSettings = async (nextSettings) => {
        setSaving(true);
        try {
            const response = await hrmService.settings.update(nextSettings);
            setSettings(response.data?.data?.settings || nextSettings);
            toastNotify.success(response.data?.message || "HRM settings saved.");
            return response;
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save HRM settings.");
            throw error;
        } finally {
            setSaving(false);
        }
    };

    const save = () => persistSettings(settings);
    const saveSection = (section, values) => {
        const nextSettings = {
            ...settings,
            [section]: { ...(settings?.[section] || {}), ...values },
        };

        setSettings(nextSettings);
        return persistSettings(nextSettings);
    };

    if (loading) return <div className="flex min-h-72 items-center justify-center"><LoaderCircle className="animate-spin text-cPrimary600" /></div>;
    if (!settings) return <div className="rounded-lg border border-dashed p-8 text-center text-sm text-slate-500">Settings are unavailable.</div>;

    return (
        <div className="space-y-5">
            <PageHeader
                title="HRM Settings"
                description="Configure master data and behavior rules for the HRM module."
            />

            <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
                <TabsPage
                    tabs={SECTIONS}
                    activeTab={active}
                    setActiveTab={setActive}
                    orientation="vertical"
                    urlParam="tab"
                    contentClassName="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                    <TabsContent value="general">
                        <GeneralTab
                            data={settings.general}
                            branches={branches}
                            setValue={(key, value) => setValue("general", key, value)}
                            employeeData={settings.employee}
                            setEmployeeValue={(key, value) => setValue("employee", key, value)}
                            payrollData={settings.payroll}
                            setPayrollValue={(key, value) => setValue("payroll", key, value)}
                            notificationData={settings.notifications}
                            setNotificationValue={(key, value) => setValue("notifications", key, value)}
                            canEdit={canEdit}
                            saving={saving}
                            onSave={save}
                        />
                    </TabsContent>

                    <TabsContent value="branches">
                        <BranchesTab />
                    </TabsContent>
                    <TabsContent value="departments">
                        <DepartmentsTab />
                    </TabsContent>
                    <TabsContent value="designations">
                        <DesignationsTab />
                    </TabsContent>
                    <TabsContent value="employment-types">
                        <EmploymentTypesTab />
                    </TabsContent>
                    <TabsContent value="salary-grades">
                        <SalaryGradesTab />
                    </TabsContent>

                    <TabsContent value="attendance">
                        <AttendanceSettingsTab data={settings.attendance} canEdit={canEdit} onSave={(values) => saveSection("attendance", values)} />
                    </TabsContent>
                    <TabsContent value="leave">
                        <LeaveSettingsTab data={settings.leave} canEdit={canEdit} onSave={(values) => saveSection("leave", values)} hrApprovers={hrApprovers} managerCoverage={managerCoverage} />
                    </TabsContent>
                </TabsPage>
            </div>
        </div>
    );
}

function GeneralTab({
    data,
    branches,
    setValue,
    employeeData,
    setEmployeeValue,
    payrollData,
    setPayrollValue,
    notificationData,
    setNotificationValue,
    canEdit,
    saving,
    onSave,
}) {
    const [generalTab, setGeneralTab] = useState(GENERAL_TABS[0].value);
    const weekDayOptions = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
    const toggleWeekendDay = (day) => {
        const current = data.weekend_days || [];
        setValue("weekend_days", current.includes(day) ? current.filter((d) => d !== day) : [...current, day]);
    };

    return (
        <TabsPage tabs={GENERAL_TABS} activeTab={generalTab} setActiveTab={setGeneralTab} urlParam="generalTab">
            <TabsContent value="basic">
                <SettingsSection title="Basic Settings" description="Basic defaults used when creating employees and attendance records." icon={Settings}>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Field label="Employee ID Prefix"><Input value={data.employee_id_prefix} onChange={(e) => setValue("employee_id_prefix", e.target.value)} /></Field>
                        <Field label="Default Branch">
                            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={data.default_branch_id || ""} onChange={(e) => setValue("default_branch_id", e.target.value ? Number(e.target.value) : null)}>
                                <option value="">None</option>
                                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Default Probation Period (days)"><Input type="number" value={employeeData.default_probation_days} onChange={(e) => setEmployeeValue("default_probation_days", Number(e.target.value))} /></Field>
                        <Field label="Default Notice Period (days)"><Input type="number" value={employeeData.default_notice_days} onChange={(e) => setEmployeeValue("default_notice_days", Number(e.target.value))} /></Field>
                        <Field label="Default Weekend Days" full>
                            <p className="mb-1 -mt-1 text-xs font-normal text-slate-400">Used when an employee has no assigned shift or the assigned shift has no weekend days. These dates show as "Week Off" on attendance.</p>
                            <div className="flex flex-wrap gap-2">
                                {weekDayOptions.map((day) => {
                                    const checked = (data.weekend_days || []).includes(day);
                                    return (
                                        <button key={day} type="button" onClick={() => toggleWeekendDay(day)} className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${checked ? "bg-cPrimary600 text-white" : "bg-slate-100 text-slate-600"}`}>
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>
                        </Field>
                    </div>
                </SettingsSection>
                <SettingsSaveButton canEdit={canEdit} saving={saving} onSave={onSave} label="Save Basic Settings" />
            </TabsContent>

            <TabsContent value="payroll">
                <SettingsSection title="Payroll Settings" description="Rules used when calculating and paying employee payroll." icon={Wallet}>
                    <PayrollSettingsTab data={payrollData} setValue={setPayrollValue} />
                </SettingsSection>
                <SettingsSaveButton canEdit={canEdit} saving={saving} onSave={onSave} label="Save Payroll Settings" />
            </TabsContent>

            <TabsContent value="reminders">
                <SettingsSection title="Employee Reminders" description="Choose how early upcoming employee deadlines appear on the HRM Dashboard." icon={Bell}>
                    <NotificationsSettingsTab data={notificationData} setValue={setNotificationValue} />
                </SettingsSection>
                <SettingsSaveButton canEdit={canEdit} saving={saving} onSave={onSave} label="Save Employee Reminders" />
            </TabsContent>
        </TabsPage>
    );
}

function SettingsSection({ title, description, icon: Icon, children }) {
    return (
        <section className="rounded-xl border border-slate-200 p-4">
            <div className="mb-4 flex items-start gap-3 border-b border-slate-100 pb-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cPrimary50 text-cPrimary600">
                    <Icon size={16} />
                </span>
                <div>
                    <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{description}</p>
                </div>
            </div>
            {children}
        </section>
    );
}

function SettingsSaveButton({ canEdit, saving, onSave, label = "Save Settings" }) {
    if (!canEdit) return null;

    return (
        <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button type="button" className="gap-2" disabled={saving} onClick={onSave}>
                {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
                {label}
            </Button>
        </div>
    );
}

function AttendanceSettingsTab({ data, canEdit, onSave }) {
    const openSettings = () => {
        openFormModal({
            mode: "edit",
            title: "Attendance Settings",
            buttonName: "Save Settings",
            maxWidth: "sm:max-w-lg",
            formColumns: 2,
            initialData: {
                grace_minutes: String(data.grace_minutes ?? 0),
                half_day_hours: data.half_day_hours == null ? "" : String(data.half_day_hours),
                overtime_enabled: data.overtime_enabled ? "yes" : "no",
            },
            fields: [
                { name: "grace_minutes", label: "Default Grace Period (minutes)", type: "number", required: true, min: 0, max: 120, helpText: "Used when an assigned shift has no Shift Grace Period." },
                { name: "half_day_hours", label: "Default Half-Day Threshold (hours)", type: "number", min: 0, max: 12, step: 0.5, placeholder: "Auto: 50% of shift", helpText: "Leave blank to use 50% of net shift hours." },
                { name: "overtime_enabled", label: "Overtime", type: "select", options: [{ value: "yes", label: "Enabled" }, { value: "no", label: "Disabled" }] },
            ],
            onSubmit: ({ inputValues }) => onSave({
                grace_minutes: Number(inputValues.grace_minutes),
                half_day_hours: inputValues.half_day_hours === "" ? null : Number(inputValues.half_day_hours),
                overtime_enabled: inputValues.overtime_enabled === "yes",
            }),
        });
    };

    return (
        <div className="space-y-5">
            {canEdit ? (
                <div className="flex justify-end">
                    <Button type="button" variant="outline" className="gap-2" onClick={openSettings}>
                        <Settings size={15} /> Attendance Settings
                    </Button>
                </div>
            ) : null}

            <ShiftTemplatesManager />
        </div>
    );
}

function ShiftTemplatesManager() {
    return (
        <MasterDataManager
            title="Shifts"
            description="Create reusable work schedules here. Assign them to departments or employees from Attendance > Shift Assignments."
            icon={CalendarCheck}
            service={hrmService.shifts}
            columns={[
                { key: "name", label: "Shift" },
                { key: "hours", label: "Hours", render: (item) => `${item.start_time?.slice(0, 5)} - ${item.end_time?.slice(0, 5)}` },
                { key: "rules", label: "Rules", render: (item) => `Grace ${item.grace_minutes == null ? "Default" : `${item.grace_minutes}m`} / Break ${item.break_minutes}m / Half Day ${item.half_day_threshold_minutes ? `${formatMinutesAsHours(item.half_day_threshold_minutes)}h` : "Default"}` },
                { key: "weekends", label: "Weekend", render: (item) => (item.weekend_days || []).join(", ").toUpperCase() || "-" },
                { key: "employees_count", label: "Assigned" },
                { key: "status", label: "Status", render: (item) => item.is_active ? "Active" : "Inactive" },
            ]}
            buildInitialData={(item) => ({
                name: item?.name || "",
                start_time: item?.start_time?.slice(0, 5) || "09:00",
                end_time: item?.end_time?.slice(0, 5) || "18:00",
                grace_minutes: item?.grace_minutes == null ? "" : String(item.grace_minutes),
                break_minutes: item?.break_minutes ?? 60,
                half_day_threshold_hours: item?.half_day_threshold_minutes ? formatMinutesAsHours(item.half_day_threshold_minutes) : "",
                weekend_days: item?.weekend_days || ["sat", "sun"],
                overtime_eligible: item?.overtime_eligible === false ? "no" : "yes",
                is_active: item?.is_active === false ? "inactive" : "active",
            })}
            fields={[
                { name: "name", label: "Shift Name", type: "text", required: true, colSpan: 2, placeholder: "e.g. General, Morning, Night" },
                { name: "start_time", label: "Start Time", type: "time", required: true },
                { name: "end_time", label: "End Time", type: "time", required: true },
                { name: "grace_minutes", label: "Shift Grace Period (optional)", type: "number", min: 0, max: 120, placeholder: "Use attendance default", helpText: "Leave blank to use the Default Grace Period from Attendance Settings." },
                { name: "break_minutes", label: "Break Duration (minutes)", type: "number", required: true },
                { name: "weekend_days", label: "Shift Weekend Days", type: "checkbox", options: WEEKEND_OPTIONS, colSpan: 2, helpText: "Overrides the Default Weekend Days for employees assigned to this shift. Leave empty to use the company default." },
                { name: "half_day_threshold_hours", label: "Half Day Hours", type: "number", min: 0.5, max: 12, step: 0.5, placeholder: "e.g. 4" },
                { name: "overtime_eligible", label: "Overtime", type: "select", options: [{ value: "yes", label: "Allowed" }, { value: "no", label: "Not Allowed" }] },
                { name: "is_active", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
            transformSubmit={(values) => ({
                name: values.name,
                start_time: values.start_time,
                end_time: values.end_time,
                grace_minutes: values.grace_minutes === "" || values.grace_minutes == null ? null : Number(values.grace_minutes),
                break_minutes: Number(values.break_minutes),
                half_day_threshold_minutes: values.half_day_threshold_hours !== "" && values.half_day_threshold_hours != null
                    ? Math.round(Number(values.half_day_threshold_hours) * 60)
                    : null,
                weekend_days: values.weekend_days || [],
                overtime_eligible: values.overtime_eligible === "yes",
                is_active: values.is_active === "active",
            })}
        />
    );
}

function LeaveSettingsTab({ data, canEdit, onSave, hrApprovers = [], managerCoverage = { with_manager: 0, total: 0 } }) {
    const managerHelp = managerCoverage.total > 0
        ? `${managerCoverage.with_manager} of ${managerCoverage.total} active employees have a Reporting Manager. Employees without one skip the manager step and go to HR.`
        : "A manager means the Reporting Manager selected on an employee's profile.";
    const hrHelp = hrApprovers.length > 0
        ? `${hrApprovers.length} staff user${hrApprovers.length === 1 ? "" : "s"} currently ${hrApprovers.length === 1 ? "has" : "have"} permission to approve leave as HR.`
        : "No staff user currently has permission to approve leave as HR.";

    const openSettings = () => {
        openFormModal({
            mode: "edit",
            title: "Leave Settings",
            buttonName: "Save Settings",
            maxWidth: "sm:max-w-lg",
            initialData: {
                approval_flow: data.approval_flow,
                require_attachment_after_days: String(data.require_attachment_after_days ?? 0),
            },
            fields: [
                {
                    name: "approval_flow",
                    label: "Approval Flow",
                    type: "select",
                    required: true,
                    options: [
                        { value: "manager_only", label: "Manager only" },
                        { value: "hr_only", label: "HR only" },
                        { value: "manager_then_hr", label: "Manager, then HR" },
                    ],
                    helpText: `${managerHelp} ${hrHelp}`,
                },
                {
                    name: "require_attachment_after_days",
                    label: "Require Attachment After (days)",
                    type: "number",
                    required: true,
                    min: 0,
                    max: 30,
                    helpText: "Enter 0 to require an attachment for every leave request.",
                },
            ],
            onSubmit: ({ inputValues }) => onSave({
                approval_flow: inputValues.approval_flow,
                require_attachment_after_days: Number(inputValues.require_attachment_after_days),
            }),
        });
    };

    return (
        <div className="space-y-5">
            {canEdit ? (
                <div className="flex justify-end">
                    <Button type="button" variant="outline" className="gap-2" onClick={openSettings}>
                        <Settings size={15} /> Leave Settings
                    </Button>
                </div>
            ) : null}

            <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Leave Types</h3>
                <LeaveTypesManager />
            </div>
        </div>
    );
}

function LeaveTypesManager() {
    return (
        <MasterDataManager
            title="Leave Types"
            description="Set each leave type's yearly allowance and whether unused days can move to the next year."
            icon={ClipboardList}
            service={hrmService.leaveTypes}
            columns={[
                { key: "name", label: "Name" },
                { key: "is_paid", label: "Paid", render: (item) => (item.is_paid ? "Yes" : "No") },
                { key: "annual_days", label: "Yearly Leave Days" },
                { key: "carry_forward_max", label: "Unused Days for Next Year" },
                { key: "is_active", label: "Status", render: (item) => (item.is_active ? "Active" : "Inactive") },
            ]}
            buildInitialData={(item) => ({
                name: item?.name || "",
                is_paid: item?.is_paid === false ? "no" : "yes",
                annual_days: item?.annual_days || 0,
                carry_forward_max: item?.carry_forward_max || 0,
                is_active: item?.is_active === false ? "inactive" : "active",
            })}
            fields={[
                { name: "name", label: "Leave Type Name", type: "text", required: true },
                { name: "is_paid", label: "Paid Leave", type: "select", options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] },
                { name: "annual_days", label: "Yearly Leave Days", type: "number", required: true, helperText: "Leave days each employee receives every year." },
                { name: "carry_forward_max", label: "Unused Days for Next Year", type: "number", helperText: "Maximum unused days employees can use next year. Enter 0 if unused days expire." },
                { name: "is_active", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
            ]}
            transformSubmit={(v) => ({ ...v, is_paid: v.is_paid === "yes", is_active: v.is_active === "active" })}
        />
    );
}

function PayrollSettingsTab({ data, setValue }) {
    return (
        <div className="grid gap-4 md:grid-cols-2">
            <p className="text-xs text-slate-400 md:col-span-2">
                Pay cycle (Monthly / Weekly / Biweekly) is set per employee, not company-wide — see an employee's{" "}
                <Link to="/admin/hrm/employees" className="text-cPrimary600 hover:underline">Job &amp; Salary</Link> section. This lets salaried monthly staff and hourly weekly staff be paid correctly in the same company.
            </p>
            <Field label="Default Pay Cycle">
                <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={data.default_frequency || "monthly"} onChange={(e) => setValue("default_frequency", e.target.value)}>
                    <option value="monthly">Monthly</option>
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Biweekly</option>
                </select>
            </Field>
            <Field label="Overtime Rate Multiplier"><Input type="number" step="0.1" value={data.overtime_rate_multiplier} onChange={(e) => setValue("overtime_rate_multiplier", Number(e.target.value))} /></Field>
            <Field label="Half-Day Attendance Deduction">
                <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={data.deduct_half_days === false ? "no" : "yes"} onChange={(e) => setValue("deduct_half_days", e.target.value === "yes")}>
                    <option value="yes">Deduct 0.5 day</option>
                    <option value="no">No automatic deduction</option>
                </select>
            </Field>
            <Field label="Auto-create Accounts Expense on Payment">
                <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={data.auto_create_expense ? "yes" : "no"} onChange={(e) => setValue("auto_create_expense", e.target.value === "yes")}>
                    <option value="yes">Enabled</option>
                    <option value="no">Disabled</option>
                </select>
            </Field>
            <p className="text-xs text-slate-400 md:col-span-2">When enabled, marking a payroll run as Paid automatically creates a matching expense in Accounts &amp; Finance so payroll shows up in company-wide reports.</p>

            <Field label="Auto-generate Payroll Drafts">
                <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={data.auto_generate_drafts ? "yes" : "no"} onChange={(e) => setValue("auto_generate_drafts", e.target.value === "yes")}>
                    <option value="no">Disabled — generate manually</option>
                    <option value="yes">Enabled</option>
                </select>
            </Field>
            <p className="text-xs text-slate-400 md:col-span-2">When enabled, a daily background job automatically generates the next payroll draft for each pay frequency once its period has fully ended — you only need to review, adjust, and approve it. Nothing is ever auto-approved or auto-paid. The first run of each frequency (Monthly/Weekly/Biweekly) must still be generated manually once, to start the cadence.</p>
        </div>
    );
}

function NotificationsSettingsTab({ data, setValue }) {
    return (
        <div className="grid gap-4 md:grid-cols-3">
            <Field label="Probation Expiry Alert (days before)"><Input type="number" value={data.probation_expiry_days_before} onChange={(e) => setValue("probation_expiry_days_before", Number(e.target.value))} /></Field>
            <Field label="Contract Expiry Alert (days before)"><Input type="number" value={data.contract_expiry_days_before} onChange={(e) => setValue("contract_expiry_days_before", Number(e.target.value))} /></Field>
            <Field label="Document Expiry Alert (days before)"><Input type="number" value={data.document_expiry_days_before} onChange={(e) => setValue("document_expiry_days_before", Number(e.target.value))} /></Field>
            <p className="text-xs text-slate-400 md:col-span-3">These thresholds control when items show up under "Action Required" on the HRM Dashboard.</p>
        </div>
    );
}

function Field({ label, full, children }) {
    return <label className={`grid gap-1.5 text-sm font-medium text-slate-700 ${full ? "md:col-span-2" : ""}`}><span>{label}</span>{children}</label>;
}

function formatMinutesAsHours(minutes) {
    return Number((Number(minutes) / 60).toFixed(2));
}
