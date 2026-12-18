import {
    AlertTriangle,
    CalendarClock,
    CheckCircle2,
    TrendingUp,
    UserRoundPlus,
    XCircle,
    RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import useCan from "@backend/hooks/useCan";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import CRMDashboardSkeleton from "../components/dashboard/CRMDashboardSkeleton";
import {
    AnalyticsTable,
    CalendarWidget,
    formatValue,
    LeadSourcePerformanceChart,
    MetricCard,
    PipelineOverviewChart,
    MiniDashboard,
    Timeline,
} from "../components/dashboard/DashboardWidgets";
import FollowUpOverviewChart from "../components/dashboard/FollowUpOverviewChart";
import TodayWorkPanel from "../components/dashboard/TodayWorkPanel";
import { crmService } from "../services/crmService";

const summaryCards = [
    { key: "leads", label: "Total Leads", icon: UserRoundPlus, href: "/admin/crm/leads", tone: "border-indigo-100 bg-indigo-50 text-indigo-700" },
    { key: "new_leads", label: "New Leads", icon: TrendingUp, href: "/admin/crm/leads?lead_scope=active&status=new", tone: "border-blue-100 bg-blue-50 text-blue-700" },
    { key: "today_follow_ups", label: "Today's Follow-ups", icon: CalendarClock, href: "/admin/crm/follow-ups?follow_up_scope=today", tone: "border-amber-100 bg-amber-50 text-amber-700" },
    { key: "overdue_follow_ups", label: "Overdue Follow-ups", icon: AlertTriangle, href: "/admin/crm/follow-ups?follow_up_scope=overdue", tone: "border-red-100 bg-red-50 text-red-700" },
    { key: "lost_leads", label: "Lost Leads", icon: XCircle, href: "/admin/crm/leads?lead_scope=lost", tone: "border-rose-100 bg-rose-50 text-rose-700" },
    { key: "converted_leads", label: "Converted Leads", icon: CheckCircle2, href: "/admin/crm/leads?lead_scope=converted", tone: "border-teal-100 bg-teal-50 text-teal-700" },
];

const workQueueLinks = [
    { label: "Today", href: "/admin/crm/follow-ups?follow_up_scope=today", permission: "crm-follow-ups" },
    { label: "Overdue", href: "/admin/crm/follow-ups?follow_up_scope=overdue", permission: "crm-follow-ups" },
    { label: "Upcoming", href: "/admin/crm/follow-ups?follow_up_scope=upcoming", permission: "crm-follow-ups" },
    { label: "No Follow-up", href: "/admin/crm/leads?lead_scope=active&follow_up_timing=no_follow_up", permission: "crm-leads" },
    { label: "No Contact in 7 Days", href: "/admin/crm/leads?lead_scope=active&follow_up_timing=not_contacted", permission: "crm-leads" },
    { label: "Staff Performance", href: "/admin/crm/reports/staff-performance", permission: "crm-reports" },
];

export default function CRMDashboard() {
    const can = useCan();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [retryKey, setRetryKey] = useState(0);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        setError("");
        crmService.overview()
            .then((response) => { if (alive) setData(response.data?.data || {}); })
            .catch((requestError) => {
                if (!alive) return;
                const message = requestError.response?.data?.message || "Failed to load CRM dashboard.";
                setError(message);
                toastNotify.error(message);
            })
            .finally(() => { if (alive) setLoading(false); });
        return () => { alive = false; };
    }, [retryKey]);

    if (loading && !data) {
        return <CRMDashboardSkeleton />;
    }

    const totals = data?.totals || {};
    const widgets = data?.widgets || {};
    const visibleCards = summaryCards.filter((card) => card.key.includes("follow_ups") ? widgets.follow_ups : widgets.leads);
    const visibleWorkLinks = workQueueLinks.filter((link) => can(link.permission));

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                <h1 className="text-2xl font-semibold text-foreground">CRM Dashboard</h1>
                <p className="mt-1 text-sm text-muted-foreground">See your leads, follow-ups, and upcoming work at a glance.</p>
                {data?.meta?.generated_at ? <p className="mt-1 text-xs text-muted-foreground">Updated {formatDateTime(data.meta.generated_at)} · Showing records you can access.</p> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {can("crm-follow-ups") ? <Link to="/admin/crm/follow-ups" title="View and manage follow-ups" className="rounded-lg border common-border-color px-3 py-2 text-sm font-medium text-foreground hover:bg-muted">View Follow-ups</Link> : null}
                    {can("crm-calendar") ? <Link to="/admin/crm/calendar" title="Open CRM calendar" className="rounded-lg border common-border-color px-3 py-2 text-sm font-medium text-foreground hover:bg-muted">Calendar</Link> : null}
                    <button type="button" title="Refresh CRM dashboard" disabled={loading} onClick={() => setRetryKey((value) => value + 1)} className="inline-flex items-center gap-2 rounded-lg border common-border-color px-3 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50"><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />Refresh</button>
                </div>
            </div>

            {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"><p>{error} {data ? "The previous snapshot is still shown." : ""}</p><button type="button" title="Retry loading CRM dashboard" disabled={loading} className="mt-2 font-medium underline" onClick={() => setRetryKey((value) => value + 1)}>Try Again</button></div> : null}

            {data ? <>

            {can("crm-leads") || can("crm-follow-ups") ? <TodayWorkPanel /> : null}

            {visibleWorkLinks.length > 0 ? <nav aria-label="More work lists" className="flex flex-wrap items-center gap-2 rounded-lg border common-border-color bg-white p-3 dark:bg-cDarkView">
                <span className="mr-2 text-sm font-semibold text-foreground">More Lists</span>
                {visibleWorkLinks.map(({ label, href }) => <Link key={href} to={href} title={`View ${label.toLowerCase()}`} className="rounded-md border common-border-color px-3 py-2 text-sm text-foreground hover:border-primary/40 hover:bg-muted">{label}</Link>)}
            </nav> : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                {visibleCards.map((card) => (
                    <MetricCard
                        key={card.key}
                        label={card.key === "new_leads" && data.meta?.default_lead_status !== "new" ? "Initial Stage Leads" : card.label}
                        value={formatValue(totals[card.key], card.key)}
                        icon={card.icon}
                        href={card.key === "new_leads" ? `/admin/crm/leads?lead_scope=active&status=${encodeURIComponent(data.meta?.default_lead_status || "new")}` : card.href}
                        tone={card.tone}
                        muted={!totals[card.key]}
                    />
                ))}
            </div>

            {widgets.leads ? <div className="grid gap-4 xl:grid-cols-2">
                <PipelineOverviewChart stages={data?.pipeline || []} />
                <LeadSourcePerformanceChart rows={data?.lead_source_analytics || []} showRevenue={Boolean(widgets.billing)} />
            </div> : null}

            <div className="grid gap-4 xl:grid-cols-2">
                {widgets.follow_ups ? <FollowUpOverviewChart report={data?.follow_up_dashboard} /> : null}
                {widgets.customers ? <MiniDashboard title="Customer Overview" description="Visible customers. New means added in the last 30 days; these groups may overlap." data={data?.customer_insights} items={[
                    ["total_customers", "Total Customers"],
                    ["new_customers", "New (30 days)"],
                    ["vip_customers", "VIP Customers"],
                    ["inactive_customers", "Inactive Customers"],
                ]} /> : null}
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <Timeline rows={data?.recent_activities || []} />
                {widgets.follow_ups ? <CalendarWidget data={data?.calendar_widget || {}} /> : null}
            </div>

            {widgets.billing ? (
                <div className="grid gap-4 xl:grid-cols-2">
                    <AnalyticsTable title="Payments Overview" rows={[data?.revenue_analytics || {}]} columns={["today_revenue", "monthly_revenue", "pending_payments"]} />
                    <AnalyticsTable title="Top Customers (All Time)" rows={data?.revenue_analytics?.top_customers || []} columns={["customer_name", "customer_email", "orders", "value"]} />
                </div>
            ) : null}

            {data?.ticket_summary?.enabled ? (
                <div className="grid gap-4 xl:grid-cols-2">
                    <MiniDashboard title="Support Tickets" description="Visible unresolved tickets. Urgent is a subset of open tickets." data={data.ticket_summary} items={[
                        ["open_tickets", "Open Tickets"],
                        ["urgent_tickets", "Urgent Tickets"],
                    ]} />
                </div>
            ) : null}
            </> : null}
        </div>
    );
}
