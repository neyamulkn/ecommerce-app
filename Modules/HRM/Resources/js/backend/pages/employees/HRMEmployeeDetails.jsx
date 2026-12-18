import {
    ArrowLeft,
    Briefcase,
    Building2,
    CalendarCheck,
    CalendarClock,
    CalendarMinus,
    ClipboardList,
    Edit,
    FileText,
    History,
    LoaderCircle,
    Mail,
    MoreHorizontal,
    Phone,
    RefreshCcw,
    ShieldCheck,
    User,
    UserX,
    Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Avatar from "@backend/components/common/Avatar";
import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal } from "@backend/modal/ConfirmAlertModal";
import { formatDate } from "@backend/utils/adminDateTimeFormat";

import { employeeStatusStyle, EMPLOYEE_STATUSES, hrmService } from "../../services/hrmService";
import ActivityTab from "./components/employee-details/ActivityTab";
import AttendanceTab from "./components/employee-details/AttendanceTab";
import DocumentsTab from "./components/employee-details/DocumentsTab";
import JobTab from "./components/employee-details/JobTab";
import LeaveTab from "./components/employee-details/LeaveTab";
import OverviewTab from "./components/employee-details/OverviewTab";
import PayrollTab from "./components/employee-details/PayrollTab";
import QualificationsTab from "./components/employee-details/QualificationsTab";
import useEmployeeLifecycleActions from "./components/useEmployeeLifecycleActions";

const TAB_ITEMS = [
    { value: "overview", label: "Overview", icon: User },
    { value: "job", label: "Job", icon: Briefcase },
    { value: "attendance", label: "Attendance", icon: CalendarCheck, permission: "hrm-attendance" },
    { value: "leave", label: "Leave", icon: CalendarMinus, permission: "hrm-leave" },
    { value: "payroll", label: "Payroll", icon: Wallet, permission: "hrm-payroll" },
    { value: "documents", label: "Documents", icon: FileText },
    { value: "qualifications", label: "Qualifications", icon: ClipboardList },
    { value: "activity", label: "Activity", icon: History },
];

export default function HRMEmployeeDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const can = useCan();
    const [employee, setEmployee] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [activeTab, setActiveTab] = useState("overview");
    const tabItems = useMemo(() => TAB_ITEMS.filter((tab) => !tab.permission || can(tab.permission)), [can]);

    const load = () => {
        setLoading(true);
        setLoadError("");
        hrmService.employees.show(id)
            .then((response) => setEmployee(response.data?.data || null))
            .catch((error) => {
                setEmployee(null);
                setLoadError(error.response?.data?.message || "Failed to load employee profile.");
            })
            .finally(() => setLoading(false));
    };

    const lifecycle = useEmployeeLifecycleActions({ onChanged: load });

    useEffect(() => {
        load();
    }, [id]);

    if (loading) {
        return <div className="flex min-h-72 items-center justify-center"><LoaderCircle className="animate-spin text-cPrimary600" /></div>;
    }

    if (loadError) {
        return (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-8 text-center">
                <p className="text-sm font-medium text-rose-700">{loadError}</p>
                <Button type="button" variant="outline" size="sm" className="mt-3" onClick={load}>Try Again</Button>
            </div>
        );
    }

    if (!employee) {
        return <div className="rounded-lg border border-dashed p-8 text-center text-sm text-slate-500">Employee not found.</div>;
    }

    const isExited = ["resigned", "terminated"].includes(employee.status);
    const canEdit = can("hrm-employees-edit");
    const canLifecycle = isExited ? canEdit : can("hrm-employees-resign");
    const canViewStaff = can("user-list");
    const completion = getProfileCompletion(employee);

    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <div className="flex items-center justify-between gap-3">
                <Button type="button" variant="ghost" className="gap-2 px-0 text-slate-600" onClick={() => navigate(ROUTES.hrm.employees.list)}>
                    <ArrowLeft className="size-4" /> Back to Employees
                </Button>
                <p className="hidden text-sm font-medium text-slate-500 sm:block">Employee Profile</p>
            </div>

            <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
                <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-4">
                    <div className="flex flex-col items-center text-center">
                        <Avatar name={employee.name} imageUrl={employee.photo_url} size={112} className="rounded-full border-4 border-white shadow-md ring-1 ring-slate-200" />
                        <h1 className="mt-4 break-words text-xl font-semibold text-slate-950">{employee.name}</h1>
                        <p className="mt-1 text-sm text-slate-500">
                            {employee.designation?.name || "Employee"}{employee.employment_type?.name ? ` - ${employee.employment_type.name}` : ""}
                        </p>
                        <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${employeeStatusStyle(employee.status)}`}>
                            {EMPLOYEE_STATUSES.find((status) => status.value === employee.status)?.label || employee.status}
                        </span>
                    </div>

                    <ProfileCompleteness completion={completion} />

                    <div className="mt-5 divide-y divide-slate-100 border-y border-slate-100">
                        <SidebarInfo icon={User} label="Employee ID" value={employee.employee_number} />
                        <SidebarInfo icon={Mail} label="Email" value={employee.user?.email || employee.personal_email} />
                        <SidebarInfo icon={Phone} label="Phone" value={employee.phone || employee.user?.phone} />
                        <SidebarInfo icon={CalendarClock} label="Date of Birth" value={formatDate(employee.date_of_birth)} />
                        <SidebarInfo icon={CalendarCheck} label="Joined" value={formatDate(employee.joining_date)} />
                        {employee.department?.name ? <SidebarInfo icon={Briefcase} label="Department" value={employee.department.name} /> : null}
                        {employee.branch?.name ? <SidebarInfo icon={Building2} label="Branch" value={employee.branch.name} /> : null}
                    </div>

                    {(canEdit || canLifecycle || (employee.user_id && canViewStaff)) ? (
                        <div className="mt-5 grid grid-cols-2 gap-2">
                            {employee.user_id && canViewStaff ? (
                                <Button asChild variant="outline" className={`w-full gap-2 ${canEdit ? "" : "col-span-2"}`}>
                                    <Link to={ROUTES.user.profile(employee.user_id)}><ShieldCheck className="size-4" /> Staff Account</Link>
                                </Button>
                            ) : null}
                            {canEdit ? (
                                <Button type="button" variant="outline" className={`w-full gap-2 ${employee.user_id && canViewStaff ? "" : "col-span-2"}`} onClick={() => navigate(ROUTES.hrm.employees.edit(id))}>
                                    <Edit className="size-4" /> Edit
                                </Button>
                            ) : null}
                            {canLifecycle ? (
                                <div className="col-span-2">
                                    <DropdownMenu modal={false}>
                                        <DropdownMenuTrigger asChild>
                                            <Button type="button" variant="outline" className="w-full gap-2"><MoreHorizontal className="size-4" /> More Actions</Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="min-w-48">
                                            {isExited ? (
                                                <DropdownMenuItem onClick={() => lifecycle.reactivate(employee)}><RefreshCcw className="size-4" /> Reactivate Employee</DropdownMenuItem>
                                            ) : (
                                                <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => lifecycle.openEndEmployment(employee)}><UserX className="size-4 text-red-600" /> End Employment</DropdownMenuItem>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </aside>

                <TabsPage tabs={tabItems} activeTab={activeTab} setActiveTab={setActiveTab} urlParam="tab" className="min-w-0">
                    <TabsContent value="overview" className="mt-0"><OverviewTab employee={employee} /></TabsContent>
                    <TabsContent value="job" className="mt-0"><JobTab employee={employee} onTransferred={load} /></TabsContent>
                    {can("hrm-attendance") ? <TabsContent value="attendance" className="mt-0"><AttendanceTab employee={employee} /></TabsContent> : null}
                    {can("hrm-leave") ? <TabsContent value="leave" className="mt-0"><LeaveTab employee={employee} /></TabsContent> : null}
                    {can("hrm-payroll") ? <TabsContent value="payroll" className="mt-0"><PayrollTab employee={employee} /></TabsContent> : null}
                    <TabsContent value="documents" className="mt-0"><DocumentsTab employee={employee} onChanged={load} /></TabsContent>
                    <TabsContent value="qualifications" className="mt-0"><QualificationsTab employee={employee} onChanged={load} /></TabsContent>
                    <TabsContent value="activity" className="mt-0"><ActivityTab employee={employee} /></TabsContent>
                </TabsPage>
            </div>

            <ConfirmAlertModal {...lifecycle.confirmModalProps} />
        </div>
    );
}

function SidebarInfo({ icon: Icon, label, value }) {
    return (
        <div className="flex items-start gap-3 py-3 text-left">
            <Icon className="mt-0.5 size-4 shrink-0 text-slate-400" />
            <div className="min-w-0"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-0.5 break-words text-sm font-semibold text-slate-800">{value || "-"}</p></div>
        </div>
    );
}

function ProfileCompleteness({ completion }) {
    const summary = completion.missing.length
        ? `${completion.missing.slice(0, 2).join(", ")}${completion.missing.length > 2 ? ` +${completion.missing.length - 2} more` : ""}`
        : "Essential profile information is complete";

    return (
        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left">
            <div className="flex justify-between gap-3 text-xs font-semibold"><span className="text-slate-600">Profile completeness</span><span className={completion.percent === 100 ? "text-emerald-600" : "text-amber-600"}>{completion.percent}%</span></div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${completion.percent === 100 ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${completion.percent}%` }} /></div>
            <p className="mt-2 text-xs leading-5 text-slate-500">{summary}</p>
        </div>
    );
}

function getProfileCompletion(employee) {
    const fields = [
        ["phone", employee.phone || employee.user?.phone],
        ["email", employee.personal_email || employee.user?.email],
        ["date of birth", employee.date_of_birth],
        ["joining date", employee.joining_date],
        ["employment type", employee.employment_type_id || employee.employment_type?.id],
        ["present address", employee.present_address],
        ["emergency contact", employee.emergency_contact_name],
        ["emergency phone", employee.emergency_phone],
    ];
    const missing = fields.filter(([, value]) => !value).map(([label]) => label);

    return { missing, percent: Math.round(((fields.length - missing.length) / fields.length) * 100) };
}
