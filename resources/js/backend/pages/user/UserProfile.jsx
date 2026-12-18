import {
    Activity,
    ArrowLeft,
    ArrowUpRight,
    BarChart3,
    BriefcaseBusiness,
    CalendarClock,
    CheckCircle2,
    KeyRound,
    LogIn,
    Mail,
    MessageSquare,
    Monitor,
    Pencil,
    Phone,
    ShoppingBag,
    ShieldAlert,
    ShieldCheck,
    UserRound,
    UsersRound,
    Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import Avatar from "@/backend/components/common/Avatar";

import api from "@backend/api/axios";
import ActivityLogDetailsDialog from "@backend/components/activity/ActivityLogDetailsDialog";
import ActivityLogFeed from "@backend/components/activity/ActivityLogFeed";
import { activityDevice } from "@backend/components/activity/activityPresentation";
import TabsPage, { TabsContent } from "@backend/components/tab/TabsPage";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import {
    openStaffFormModal,
    openStaffPasswordResetModal,
} from "@backend/pages/user/staffFormModals";
import { formatDate, formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

const baseTabs = [
    { value: "overview", label: "Overview", icon: UserRound },
    { value: "activity", label: "Activity", icon: CalendarClock },
];

const EMPTY_ACTIVITY_META = {
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
    from: null,
    to: null,
};
const PERFORMANCE_DATE_OPTIONS = [
    { value: "today", label: "Today" },
    { value: "last_7_days", label: "Last 7 days" },
    { value: "last_30_days", label: "Last 30 days" },
    { value: "last_90_days", label: "Last 90 days" },
    { value: "this_month", label: "This month" },
    { value: "", label: "All time" },
    { value: "custom", label: "Custom range" },
];

export default function UserProfile({ self = false }) {
    const { id: routeUserId } = useParams();
    const { user: authenticatedUser } = useAuth();
    const can = useCan();
    const id = self ? authenticatedUser?.id : routeUserId;
    const canViewStaffList = can("user-list");
    const canEditStaff = can("user-edit") && can("user-assign-role");
    const canResetPassword = can("user-reset-password");
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("overview");
    const [staffMember, setStaffMember] = useState(null);
    const [roles, setRoles] = useState([]);
    const [security, setSecurity] = useState({});
    const [profileRefreshKey, setProfileRefreshKey] = useState(0);
    const [staffActivity, setStaffActivity] = useState([]);
    const [activityMeta, setActivityMeta] = useState(EMPTY_ACTIVITY_META);
    const [activityLoading, setActivityLoading] = useState(false);
    const [activityPage, setActivityPage] = useState(1);
    const [activityPerPage, setActivityPerPage] = useState(20);
    const [activityFilters, setActivityFilters] = useState({
        event_scope: "",
        date_from: "",
        date_to: "",
    });
    const [selectedActivity, setSelectedActivity] = useState(null);
    const [profileMeta, setProfileMeta] = useState({});
    const [taskManagement, setTaskManagement] = useState(null);
    const [performance, setPerformance] = useState(null);
    const [performanceLoading, setPerformanceLoading] = useState(false);
    const [performanceFilters, setPerformanceFilters] = useState({
        date_range: "last_30_days",
        from_date: "",
        to_date: "",
    });

    useEffect(() => {
        if (!id) return undefined;

        let active = true;

        setLoading(true);

        api.get(`/staff/${id}`)
            .then((response) => {
                if (!active) {
                    return;
                }

                setStaffMember(response.data?.data || null);
                setSecurity(response.data?.security || {});
                setProfileMeta(response.data?.meta || {});
                setTaskManagement(response.data?.task_management || null);
            })
            .catch((error) => {
                console.error(error);
                toastNotify.error(error.response?.data?.message || "Failed to load staff profile");
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [id, profileRefreshKey]);

    useEffect(() => {
        if (!canEditStaff) return undefined;

        api.get("/staff/roles")
            .then((response) => setRoles(response.data || []))
            .catch((error) => {
                console.error(error);
                toastNotify.error(error.response?.data?.message || "Failed to load staff roles");
            });
    }, [canEditStaff]);

    useEffect(() => {
        if (!id || activeTab !== "activity") return undefined;

        const controller = new AbortController();
        setActivityLoading(true);

        api.get(`/staff/${id}/activity`, {
            params: { page: activityPage, per_page: activityPerPage, ...activityFilters },
            signal: controller.signal,
        })
            .then((response) => {
                setStaffActivity(response.data?.data || []);
                setActivityMeta(response.data?.meta || EMPTY_ACTIVITY_META);
            })
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    toastNotify.error(
                        error.response?.data?.message || "Failed to load staff activity"
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setActivityLoading(false);
            });

        return () => controller.abort();
    }, [activeTab, activityFilters, activityPage, activityPerPage, id]);

    useEffect(() => {
        setActivityPage(1);
        setSelectedActivity(null);
    }, [activityFilters, activityPerPage, id]);

    const canViewAssignedTasks = Boolean(
        profileMeta?.task_management_enabled && profileMeta?.can_view_assigned_tasks
    );
    const canViewPerformance = Boolean(profileMeta?.can_view_performance);
    const tabItems = useMemo(
        () => [
            baseTabs[0],
            ...(canViewPerformance
                ? [{ value: "performance", label: "Work & Performance", icon: BarChart3 }]
                : []),
            baseTabs[1],
            ...(canViewAssignedTasks && !canViewPerformance
                ? [{ value: "assigned-tasks", label: "Assigned Tasks", icon: BriefcaseBusiness }]
                : []),
        ],
        [canViewAssignedTasks, canViewPerformance]
    );

    useEffect(() => {
        if (!id || activeTab !== "performance" || !canViewPerformance) return undefined;

        const controller = new AbortController();
        setPerformanceLoading(true);
        api.get(`/staff/${id}/performance`, {
            params: performanceFilters,
            signal: controller.signal,
        })
            .then((response) => setPerformance(response.data?.data || null))
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    toastNotify.error(
                        error.response?.data?.message || "Failed to load staff performance"
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setPerformanceLoading(false);
            });

        return () => controller.abort();
    }, [activeTab, canViewPerformance, id, performanceFilters]);

    const taskSummary = taskManagement?.assigned?.summary || {};
    const assignedTasks = taskManagement?.assigned?.assigned_tasks || [];
    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
                {!self && canViewStaffList ? (
                    <Button asChild variant="ghost" className="gap-2 px-0 text-slate-600">
                        <Link to={ROUTES.user.list} title="Back to staff list">
                            <ArrowLeft className="size-4" /> Back to Staff
                        </Link>
                    </Button>
                ) : (
                    <div />
                )}
                <div className="flex items-center gap-2">
                    {staffMember ? (
                        <>
                            {canResetPassword ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    title={`Reset password for ${staffMember.name}`}
                                    onClick={() => openStaffPasswordResetModal(staffMember)}
                                    className="gap-1.5"
                                >
                                    <KeyRound className="size-4" /> Reset Password
                                </Button>
                            ) : null}
                            {canEditStaff ? (
                                <Button
                                    type="button"
                                    size="sm"
                                    title={`Edit ${staffMember.name}`}
                                    onClick={() =>
                                        openStaffFormModal({
                                            staffMember,
                                            roles,
                                            onSaved: () =>
                                                setProfileRefreshKey((value) => value + 1),
                                        })
                                    }
                                    disabled={roles.length === 0}
                                    className="gap-1.5"
                                >
                                    <Pencil className="size-4" /> Edit Staff
                                </Button>
                            ) : null}
                        </>
                    ) : null}
                </div>
            </div>

            <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
                <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-4">
                    <div className="flex flex-col items-center text-center">
                        <Avatar
                            name={staffMember?.name || "Staff"}
                            imageUrl={staffMember?.photo_url}
                            size={112}
                            className="rounded-full border-4 border-white shadow-md ring-1 ring-slate-200"
                        />
                        <div className="mt-4 min-w-0 w-full">
                            <div className="flex flex-col items-center gap-2">
                                <h1 className="break-words text-xl font-semibold text-slate-950">
                                    {loading
                                        ? "Loading staff..."
                                        : staffMember?.name || "Staff profile"}
                                </h1>
                                {staffMember?.status ? (
                                    <span
                                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                                            staffMember.status === "active"
                                                ? "bg-emerald-50 text-emerald-700"
                                                : "bg-slate-100 text-slate-600"
                                        }`}
                                    >
                                        {titleCase(staffMember.status)}
                                    </span>
                                ) : null}
                            </div>
                        </div>
                    </div>

                    <div className="mt-5 divide-y divide-slate-100 border-y border-slate-100">
                        <SidebarInfo
                            icon={Mail}
                            label="Email"
                            value={staffMember?.email}
                            loading={loading}
                        />
                        <SidebarInfo
                            icon={Phone}
                            label="Phone"
                            value={staffMember?.phone}
                            loading={loading}
                        />
                        <SidebarInfo
                            icon={ShieldCheck}
                            label="Role"
                            value={(staffMember?.roles || []).map((role) => role.name)}
                            loading={loading}
                        />
                        <SidebarInfo
                            icon={CalendarClock}
                            label="Joined"
                            value={formatDate(staffMember?.created_at)}
                            loading={loading}
                        />
                    </div>

                    {profileMeta?.hrm_employee_id ? (
                        <Button asChild variant="outline" className="mt-5 w-full gap-2">
                            <Link
                                to={ROUTES.hrm.employees.details(profileMeta.hrm_employee_id)}
                                title="View linked employee HR profile"
                            >
                                <BriefcaseBusiness className="size-4" /> Employee HR Profile
                            </Link>
                        </Button>
                    ) : null}
                </aside>

                <TabsPage
                    tabs={tabItems}
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    urlParam="tab"
                    className="min-w-0"
                >
                    <TabsContent value="overview" className="mt-0 space-y-4">
                        {canViewAssignedTasks ? (
                            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                <OverviewStatCard
                                    label="Assigned Tasks"
                                    value={taskSummary.total}
                                    tone="slate"
                                />
                                <OverviewStatCard
                                    label="Open Tasks"
                                    value={taskSummary.open}
                                    tone="blue"
                                />
                                <OverviewStatCard
                                    label="Due Today"
                                    value={taskSummary.due_today}
                                    tone="amber"
                                />
                                <OverviewStatCard
                                    label="Overdue Tasks"
                                    value={taskSummary.overdue}
                                    tone="rose"
                                />
                            </section>
                        ) : null}
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <div>
                                <h2 className="text-base font-semibold text-slate-950">
                                    Profile Details
                                </h2>
                                <p className="mt-1 text-sm text-slate-500">
                                    Basic staff information for quick admin review.
                                </p>
                            </div>

                            <div className="mt-4 grid gap-4 md:grid-cols-2">
                                <ProfileField
                                    label="Full Name"
                                    value={loading ? "Loading..." : staffMember?.name || "-"}
                                />
                                <ProfileField
                                    label="Email Address"
                                    value={loading ? "Loading..." : staffMember?.email || "-"}
                                />
                                <ProfileField
                                    label="Phone Number"
                                    value={loading ? "Loading..." : staffMember?.phone || "-"}
                                />
                                <ProfileField
                                    label="Status"
                                    value={
                                        loading
                                            ? "Loading..."
                                            : titleCase(staffMember?.status || "-")
                                    }
                                />
                                <ProfileField
                                    label="Joined"
                                    value={
                                        loading ? "Loading..." : formatDate(staffMember?.created_at)
                                    }
                                />
                            </div>
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <div>
                                <h2 className="text-base font-semibold text-slate-950">
                                    Account Security
                                </h2>
                                <p className="mt-1 text-sm text-slate-500">
                                    Recent sign-in context for account review.
                                </p>
                            </div>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                <SecurityCard
                                    icon={LogIn}
                                    label="Last Login"
                                    value={formatDateTime(security.last_login_at)}
                                />
                                <SecurityCard
                                    icon={Monitor}
                                    label="Last Device"
                                    value={
                                        security.last_login_user_agent
                                            ? activityDevice(security.last_login_user_agent)
                                            : "Not recorded"
                                    }
                                />
                                <SecurityCard
                                    icon={ShieldCheck}
                                    label="Last IP Address"
                                    value={security.last_login_ip || "Not recorded"}
                                    mono
                                />
                                <SecurityCard
                                    icon={ShieldAlert}
                                    label="Failed Logins (30d)"
                                    value={Number(
                                        security.failed_logins_30_days || 0
                                    ).toLocaleString()}
                                    alert={Number(security.failed_logins_30_days || 0) > 0}
                                />
                            </div>
                        </section>
                    </TabsContent>

                    {canViewPerformance ? (
                        <TabsContent value="performance" className="mt-0 space-y-4">
                            <PerformancePanel
                                data={performance}
                                filters={performanceFilters}
                                loading={performanceLoading}
                                staffId={id}
                                onFilterChange={(name, value) =>
                                    setPerformanceFilters((current) => ({
                                        ...current,
                                        [name]: value,
                                        ...(name === "date_range" && value !== "custom"
                                            ? { from_date: "", to_date: "" }
                                            : {}),
                                    }))
                                }
                            />

                            {canViewAssignedTasks ? (
                                <AssignedTasksSection
                                    assignedTasks={assignedTasks}
                                    taskSummary={taskSummary}
                                />
                            ) : null}
                        </TabsContent>
                    ) : null}

                    <TabsContent value="activity" className="mt-0 space-y-4">
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
                                <div>
                                    <h2 className="text-base font-semibold text-slate-950">
                                        Staff Activity
                                    </h2>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Recent actions performed by this staff member and changes
                                        made to their account.
                                    </p>
                                </div>
                                <div className="grid gap-2 sm:grid-cols-2 xl:w-[720px] xl:grid-cols-[1fr_1fr_1fr_auto]">
                                    <label className="space-y-1.5">
                                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                            Activity type
                                        </span>
                                        <select
                                            value={activityFilters.event_scope}
                                            onChange={(event) =>
                                                setActivityFilters((current) => ({
                                                    ...current,
                                                    event_scope: event.target.value,
                                                }))
                                            }
                                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                                        >
                                            <option value="">All activity</option>
                                            <option value="login">Login</option>
                                            <option value="security">Security</option>
                                            <option value="created">Created</option>
                                            <option value="updated">Updated</option>
                                            <option value="deleted">Deleted</option>
                                        </select>
                                    </label>
                                    <PerformanceDateInput
                                        label="From"
                                        value={activityFilters.date_from}
                                        max={activityFilters.date_to || undefined}
                                        onChange={(value) =>
                                            setActivityFilters((current) => ({
                                                ...current,
                                                date_from: value,
                                            }))
                                        }
                                        compact
                                    />
                                    <PerformanceDateInput
                                        label="To"
                                        value={activityFilters.date_to}
                                        min={activityFilters.date_from || undefined}
                                        onChange={(value) =>
                                            setActivityFilters((current) => ({
                                                ...current,
                                                date_to: value,
                                            }))
                                        }
                                        compact
                                    />
                                    <div className="flex items-end">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-9 w-full xl:w-auto"
                                            disabled={!Object.values(activityFilters).some(Boolean)}
                                            onClick={() =>
                                                setActivityFilters({
                                                    event_scope: "",
                                                    date_from: "",
                                                    date_to: "",
                                                })
                                            }
                                        >
                                            Reset
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <div
                                className={`mt-4 transition-opacity ${activityLoading && staffActivity.length ? "opacity-60" : "opacity-100"}`}
                            >
                                {activityLoading && staffActivity.length === 0 ? (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm font-medium text-slate-500">
                                        Loading staff activity...
                                    </div>
                                ) : staffActivity.length ? (
                                    <div className="space-y-4">
                                        <ActivityLogFeed
                                            logs={staffActivity}
                                            onSelect={setSelectedActivity}
                                        />
                                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                            <DataTablePagination
                                                type="paginate"
                                                meta={activityMeta}
                                                page={activityPage}
                                                setPage={setActivityPage}
                                                loading={activityLoading}
                                                perPage={activityPerPage}
                                                onPerPageChange={setActivityPerPage}
                                                perPageOptions={[20, 50, 100]}
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <EmptyState
                                        title="No recorded activity"
                                        description="No audit events have been recorded for this staff member yet."
                                    />
                                )}
                            </div>
                        </section>
                    </TabsContent>

                    {canViewAssignedTasks ? (
                        <TabsContent value="assigned-tasks" className="mt-0 space-y-4">
                            <AssignedTasksSection
                                assignedTasks={assignedTasks}
                                taskSummary={taskSummary}
                            />
                        </TabsContent>
                    ) : null}
                </TabsPage>
            </div>
            <ActivityLogDetailsDialog
                log={selectedActivity}
                onClose={() => setSelectedActivity(null)}
            />
        </div>
    );
}

function PerformancePanel({ data, filters, loading, onFilterChange, staffId }) {
    const row = data?.item;
    const period = data?.period;
    const areaMap = new Map(
        (data?.areas || []).filter((area) => area.can_view).map((area) => [area.key, area])
    );

    const coreMetrics = row
        ? [
              areaMap.has("customers")
                  ? {
                        key: "customers",
                        label: "Assigned Customers",
                        value: row.customers,
                        icon: UsersRound,
                        url: staffFilterUrl("/admin/customers", staffId, period),
                    }
                  : null,
              areaMap.has("orders")
                  ? {
                        key: "orders",
                        label: "Completed Orders",
                        value: row.completed_orders,
                        note: `${row.orders} total orders`,
                        icon: ShoppingBag,
                        url: staffFilterUrl("/admin/ecommerce/orders", staffId, period),
                    }
                  : null,
              areaMap.has("orders")
                  ? {
                        key: "order-value",
                        label: "Order Value",
                        value: formatCurrency(row.order_value || 0),
                        icon: Wallet,
                        url: staffFilterUrl("/admin/ecommerce/orders", staffId, period),
                    }
                  : null,
              areaMap.has("proposals")
                  ? {
                        key: "proposals",
                        label: "Accepted Proposals",
                        value: row.proposals?.accepted || 0,
                        note: `${row.proposals?.assigned || 0} total proposals`,
                        icon: BriefcaseBusiness,
                        url: staffFilterUrl("/admin/proposals", staffId, period),
                    }
                  : null,
              areaMap.has("quotations")
                  ? {
                        key: "quotations",
                        label: "Converted Quotations",
                        value: row.quotations?.converted || 0,
                        note: `${row.quotations?.assigned || 0} total quotations`,
                        icon: CheckCircle2,
                        url: staffFilterUrl("/admin/quotations", staffId, period),
                    }
                  : null,
              areaMap.has("activity")
                  ? {
                        key: "activity",
                        label: "Recorded Activity",
                        value: row.activity,
                        icon: Activity,
                        url: staffFilterUrl("/admin/activity-logs", staffId, period, {}, "user_id"),
                    }
                  : null,
          ].filter(Boolean)
        : [];

    const moduleMetrics = row ? buildModuleMetrics(row, areaMap, staffId, period) : [];

    return (
        <>
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-slate-950">
                            Work &amp; Performance
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Operational workload and outcomes for the selected period.
                        </p>
                    </div>
                    <label className="w-full space-y-1.5 md:w-52">
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Date range
                        </span>
                        <select
                            value={filters.date_range}
                            onChange={(event) => onFilterChange("date_range", event.target.value)}
                            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                        >
                            {PERFORMANCE_DATE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                {filters.date_range === "custom" ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 md:ml-auto md:max-w-md">
                        <PerformanceDateInput
                            label="From"
                            value={filters.from_date}
                            max={filters.to_date || undefined}
                            onChange={(value) => onFilterChange("from_date", value)}
                        />
                        <PerformanceDateInput
                            label="To"
                            value={filters.to_date}
                            min={filters.from_date || undefined}
                            onChange={(value) => onFilterChange("to_date", value)}
                        />
                    </div>
                ) : null}
            </section>

            {loading && !row ? (
                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, index) => (
                        <div key={index} className="h-28 animate-pulse rounded-xl bg-slate-100" />
                    ))}
                </section>
            ) : row ? (
                <>
                    <section
                        className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-3 ${loading ? "opacity-60" : ""}`}
                    >
                        {coreMetrics.map((metric) => (
                            <PerformanceMetricCard key={metric.key} {...metric} />
                        ))}
                    </section>
                    {moduleMetrics.length ? (
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <h2 className="text-base font-semibold text-slate-950">
                                Other Work &amp; Results
                            </h2>
                            <p className="mt-1 text-sm text-slate-500">
                                Additional work and outcomes for the selected period.
                            </p>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {moduleMetrics.map((metric) => (
                                    <PerformanceMetricCard key={metric.key} {...metric} />
                                ))}
                            </div>
                        </section>
                    ) : null}
                </>
            ) : (
                <EmptyState
                    title="No performance data"
                    description="Performance data is not available for this staff member."
                />
            )}
        </>
    );
}

function PerformanceMetricCard({ icon: Icon, label, note, url, value }) {
    return (
        <Link
            to={url}
            title={`View ${label.toLowerCase()}`}
            className="group flex flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-sky-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-500">{label}</p>
                    <p className="mt-1.5 break-words text-2xl font-semibold tabular-nums text-slate-950">{value ?? 0}</p>
                </div>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                    <Icon className="size-4" aria-hidden="true" />
                </span>
            </div>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2.5 text-xs">
                {note ? <span className="text-slate-500">{note}</span> : null}
                <span className="ml-auto inline-flex items-center gap-1 font-medium text-sky-700 group-hover:underline">
                    View details <ArrowUpRight className="size-3" aria-hidden="true" />
                </span>
            </div>
        </Link>
    );
}

function buildModuleMetrics(row, areaMap, staffId, period) {
    const metrics = [];
    if (row.crm && areaMap.has("crm"))
        metrics.push({
            key: "crm",
            label: "Converted Leads",
            value: row.crm.converted,
            note: `${row.crm.assigned} total leads · ${row.crm.open} open`,
            icon: BarChart3,
            url: withPeriod(`/admin/crm/reports/staff-performance/${staffId}`, period),
        });
    if (row.tasks && areaMap.has("tasks"))
        metrics.push({
            key: "tasks",
            label: "Completed Tasks",
            value: row.tasks.completed,
            note: `${row.tasks.assigned} total tasks · ${row.tasks.overdue} overdue`,
            icon: BriefcaseBusiness,
            url: taskReportUrl(areaMap.get("tasks").url, staffId, period),
        });
    if (row.tickets && areaMap.has("tickets"))
        metrics.push({
            key: "tickets",
            label: "Resolved Tickets",
            value: row.tickets.resolved,
            note: `${row.tickets.assigned} total tickets · ${row.tickets.open} open`,
            icon: CheckCircle2,
            url: staffFilterUrl(areaMap.get("tickets").url, staffId, period),
        });
    if (row.conversations && areaMap.has("conversations"))
        metrics.push({
            key: "conversations",
            label: "Closed Conversations",
            value: row.conversations.closed,
            note: `${row.conversations.assigned} total conversations · ${row.conversations.open} open`,
            icon: MessageSquare,
            url: staffFilterUrl(areaMap.get("conversations").url, staffId, period),
        });
    if (row.attendance && areaMap.has("attendance"))
        metrics.push({
            key: "attendance",
            label: "Attendance Days",
            value: row.attendance.present_days,
            note: `${row.attendance.recorded_days} recorded days · includes late and half days`,
            icon: CalendarClock,
            url: hrmReportUrl(areaMap.get("attendance").url, row.attendance.employee_id, period),
        });
    return metrics;
}

function AssignedTasksSection({ assignedTasks, taskSummary }) {
    return (
        <>
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-950">Current Tasks</h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">All time</span>
                </div>
                <p className="mt-1 text-sm text-slate-500">Current workload across all dates.</p>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    <MetricCard label="Total Assigned" value={taskSummary.total} tone="slate" />
                    <MetricCard label="Open" value={taskSummary.open} tone="blue" />
                    <MetricCard label="Due Today" value={taskSummary.due_today} tone="amber" />
                    <MetricCard label="Overdue" value={taskSummary.overdue} tone="rose" />
                    <MetricCard label="Completed" value={taskSummary.completed} tone="emerald" />
                </div>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-base font-semibold text-slate-950">Assigned Tasks</h2>
                <p className="mt-1 text-sm text-slate-500">
                    Current work assigned to this staff member.
                </p>
                <div className="mt-4 space-y-3">
                    {assignedTasks.length ? (
                        assignedTasks.map((task) => <TaskRow key={task.id} task={task} />)
                    ) : (
                        <EmptyState
                            title="No assigned tasks"
                            description="This staff member does not have assigned tasks right now."
                        />
                    )}
                </div>
            </section>
        </>
    );
}

function PerformanceDateInput({ compact = false, label, max, min, onChange, value }) {
    return (
        <label className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
            </span>
            <input
                type="date"
                value={value || ""}
                min={min}
                max={max}
                onChange={(event) => onChange(event.target.value)}
                className={`${compact ? "h-9" : "h-10"} w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100`}
            />
        </label>
    );
}

function staffFilterUrl(path, staffId, period, extra = {}, staffKey = "assigned_to") {
    const params = new URLSearchParams({ [staffKey]: String(staffId), ...extra });
    if (period?.from) params.set("date_from", period.from);
    if (period?.to) params.set("date_to", period.to);
    return `${path}?${params.toString()}`;
}

function taskReportUrl(path, staffId, period) {
    const params = new URLSearchParams({ assigned_to: String(staffId) });
    if (period?.from || period?.to) params.set("date_range", "custom");
    if (period?.from) params.set("from_date", period.from);
    if (period?.to) params.set("to_date", period.to);
    return `${path}?${params.toString()}`;
}

function hrmReportUrl(path, employeeId, period) {
    const params = new URLSearchParams({
        type: "attendance_details",
        employee_id: String(employeeId),
    });
    if (period?.from) params.set("date_from", period.from);
    if (period?.to) params.set("date_to", period.to);
    return `${path}?${params.toString()}`;
}

function withPeriod(path, period) {
    const params = new URLSearchParams();
    if (period?.from) params.set("date_from", period.from);
    if (period?.to) params.set("date_to", period.to);
    return params.size ? `${path}?${params.toString()}` : path;
}

function ProfileField({ label, value }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
            </div>
            <div className="mt-1.5 text-sm font-semibold text-slate-900">{value}</div>
        </div>
    );
}

function SecurityCard({ icon: Icon, label, value, mono = false, alert = false }) {
    return (
        <div
            className={`rounded-lg border p-3 ${alert ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50/70"}`}
        >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Icon className={`size-4 ${alert ? "text-amber-600" : "text-slate-400"}`} /> {label}
            </div>
            <p
                className={`mt-2 break-words text-sm font-semibold text-slate-900 ${mono ? "font-mono" : ""}`}
            >
                {value || "Not recorded"}
            </p>
        </div>
    );
}

function SidebarInfo({ icon: Icon, label, value, loading }) {
    return (
        <div className="flex items-start gap-3 py-3 text-left">
            <Icon className="mt-0.5 size-4 shrink-0 text-slate-400" />
            <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className="mt-0.5 break-words text-sm font-semibold text-slate-800">
                    {loading ? "Loading..." : value || "-"}
                </p>
            </div>
        </div>
    );
}

function MetricCard({ label, value, tone = "slate" }) {
    const tones = {
        slate: "bg-slate-50 text-slate-700",
        blue: "bg-blue-50 text-blue-700",
        amber: "bg-amber-50 text-amber-700",
        rose: "bg-rose-50 text-rose-700",
        emerald: "bg-emerald-50 text-emerald-700",
    };

    return (
        <div className={`rounded-lg p-3 ${tones[tone] || tones.slate}`}>
            <p className="text-xs font-medium">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{Number(value || 0)}</p>
        </div>
    );
}

function OverviewStatCard({ label, value, tone = "slate" }) {
    const tones = {
        slate: "bg-slate-100 text-slate-700",
        blue: "bg-blue-50 text-blue-700",
        amber: "bg-amber-50 text-amber-700",
        rose: "bg-rose-50 text-rose-700",
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-slate-500">{label}</p>
                <span className={`size-2.5 rounded-full ${tones[tone] || tones.slate}`} />
            </div>
            <p className="mt-2 text-2xl font-semibold text-slate-950">{Number(value || 0)}</p>
        </div>
    );
}

function TaskRow({ task }) {
    return (
        <Link
            to={`${ROUTES.dashboard.replace(/\/$/, "")}/task-management/tasks?task=${task.id}`}
            className="block rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-sky-50/40"
            title={task.title || "Open task"}
        >
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-slate-900">
                            {task.title || "Untitled task"}
                        </h3>
                        <TaskStatusBadge value={task.status} />
                        <PriorityBadge value={task.priority} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                            <CalendarClock className="size-3.5" />
                            {task.deadline_at ? formatDate(task.deadline_at) : "No due date"}
                        </span>
                        <span>Updated {timeAgo(task.updated_at)}</span>
                        {task.related_type ? <span>{titleCase(task.related_type)}</span> : null}
                    </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700">
                    View Task
                </span>
            </div>
        </Link>
    );
}

function TaskStatusBadge({ value }) {
    const status = String(value || "todo").toLowerCase();
    const tones = {
        completed: "bg-emerald-50 text-emerald-700",
        in_progress: "bg-blue-50 text-blue-700",
        pending: "bg-amber-50 text-amber-700",
        todo: "bg-slate-100 text-slate-700",
        cancelled: "bg-rose-50 text-rose-700",
    };

    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tones[status] || tones.todo}`}
        >
            {titleCase(status)}
        </span>
    );
}

function PriorityBadge({ value }) {
    const priority = String(value || "medium").toLowerCase();
    const tones = {
        low: "bg-slate-100 text-slate-700",
        medium: "bg-amber-50 text-amber-700",
        high: "bg-orange-50 text-orange-700",
        urgent: "bg-rose-50 text-rose-700",
    };

    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tones[priority] || tones.medium}`}
        >
            {titleCase(priority)}
        </span>
    );
}

function EmptyState({ title, description }) {
    return (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm">
                <CheckCircle2 className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
    );
}

function timeAgo(value) {
    if (!value) {
        return "recently";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "recently";
    }

    const diffMs = Date.now() - date.getTime();
    const diffHours = Math.max(1, Math.round(diffMs / (1000 * 60 * 60)));

    if (diffHours < 24) {
        return `${diffHours}h ago`;
    }

    const diffDays = Math.round(diffHours / 24);

    return `${diffDays}d ago`;
}

function titleCase(value) {
    if (!value || value === "-") {
        return value;
    }

    return String(value)
        .replace(/_/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
}
