import { useEffect, useState } from "react";
import {
    ArrowLeft,
    BarChart3,
    CircleAlert,
    CircleX,
    Eye,
    Mail,
    MessageCircle,
    MessageSquare,
    MousePointerClick,
    Send,
    UserMinus,
    Users,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@backend/components/ui/button";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";
import {
    LoadingBlock,
    MetricCard,
    PageHeader,
    Status,
} from "../components/MarketingComponents";
import { marketingService } from "../services/marketingService";

const channelMeta = {
    email: { label: "Email", icon: Mail, tone: "bg-violet-50 text-violet-700" },
    sms: { label: "SMS", icon: MessageSquare, tone: "bg-sky-50 text-sky-700" },
    whatsapp: {
        label: "WhatsApp",
        icon: MessageCircle,
        tone: "bg-emerald-50 text-emerald-700",
    },
};

const recipientStatuses = [
    ["pending", "Waiting"],
    ["batched", "Preparing"],
    ["queued", "Queued"],
    ["sent", "Sent"],
    ["failed", "Failed"],
    ["skipped", "Skipped"],
];

export default function MarketingReports() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const campaignId = params.get("campaign_id");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const queryKey = params.toString();

    useEffect(() => {
        let active = true;

        setLoading(true);
        setData(null);
        marketingService
            .reports(Object.fromEntries(params.entries()))
            .then((response) => {
                if (active) setData(response.data?.data || {});
            })
            .catch((error) => {
                if (active) {
                    toastNotify.error(
                        error.response?.data?.message || "Failed to load campaign reports",
                    );
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [queryKey]);

    const summary = data?.summary || {};
    const campaign = data?.selected_campaign || null;
    const statusCounts = data?.recipient_statuses || {};
    const issues = data?.recent_issues || [];
    const isEmail = campaign?.channel === "email";
    const tracksOpens = isEmail && campaign?.channel_configuration?.track_opens !== false;
    const hasTrackedLinks =
        Boolean(campaign?.has_links) && campaign?.channel_configuration?.track_clicks !== false;
    const metrics = [
        ...(!campaignId
            ? [{ label: "Campaigns", value: number(summary.campaigns), note: "Total campaigns created", icon: BarChart3 }]
            : []),
        { label: "Recipients", value: number(summary.recipients), note: "Customers and leads prepared", icon: Users },
        { label: "Sent", value: number(summary.sent), note: `${number(summary.delivery_rate)}% delivered`, icon: Send },
        { label: "Remaining", value: number(summary.remaining), note: "Waiting to be processed", icon: Users },
        { label: "Failed or skipped", value: number(summary.failed), note: `${number(summary.failure_rate)}% of processed recipients`, icon: CircleX },
    ];

    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <PageHeader
                title={campaign ? campaign.name : "Campaign Reports"}
                description={
                    campaign
                        ? "See delivery progress, customer engagement, and sending issues for this campaign."
                        : "See overall delivery, engagement, and sending issues across all campaigns."
                }
                icon={BarChart3}
            />

            {campaignId ? (
                <Button
                    variant="outline"
                    onClick={() => navigate("/admin/marketing/campaigns")}
                >
                    <ArrowLeft />
                    Back to campaigns
                </Button>
            ) : null}

            {loading && !data ? <LoadingBlock /> : null}

            {!loading && campaignId && !campaign ? (
                <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
                    This campaign report is unavailable or no longer exists.
                </section>
            ) : null}

            {data ? (
                <>
                    {campaign ? <CampaignOverview campaign={campaign} /> : null}

                    <div className={`grid gap-3 sm:grid-cols-2 ${campaignId ? "xl:grid-cols-4" : "xl:grid-cols-5"}`}>
                        {metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
                    </div>

                    <section className="grid gap-3 sm:grid-cols-3">
                        <EngagementCard
                            label="Email opens"
                            value={campaign && !isEmail ? "Not available" : campaign && !tracksOpens ? "Not tracked" : number(summary.opened)}
                            rate={campaign && !tracksOpens ? null : summary.open_rate}
                            icon={Eye}
                            note={campaign && !isEmail ? "Available for email campaigns only" : campaign && !tracksOpens ? "Open tracking was turned off" : "Unique recipients who opened tracked emails"}
                        />
                        <EngagementCard
                            label="Link clicks"
                            value={campaign && !campaign.has_links ? "No links" : campaign && !hasTrackedLinks ? "Not tracked" : number(summary.clicked)}
                            rate={campaign && !hasTrackedLinks ? null : summary.click_rate}
                            icon={MousePointerClick}
                            note={campaign && !campaign.has_links ? "This campaign has no links" : campaign && !hasTrackedLinks ? "Click tracking was turned off" : "Unique recipients who clicked a tracked link"}
                        />
                        <EngagementCard
                            label="Unsubscribed"
                            value={campaign && !isEmail ? "Not available" : number(summary.unsubscribed)}
                            icon={UserMinus}
                            note={campaign && !isEmail ? "Available for email campaigns only" : "Recipients who opted out from campaign emails"}
                        />
                    </section>

                    {campaign ? (
                        <CampaignDetails campaign={campaign} statusCounts={statusCounts} issues={issues} />
                    ) : (
                        <div className="grid gap-5 xl:grid-cols-[minmax(320px,0.8fr)_minmax(0,1.2fr)]">
                            <RecipientProgress statusCounts={statusCounts} />
                            <IssuesTable issues={issues} showCampaign />
                        </div>
                    )}
                </>
            ) : null}
        </div>
    );
}

function CampaignOverview({ campaign }) {
    const channel = channelMeta[campaign.channel] || channelMeta.email;
    const ChannelIcon = channel.icon;
    const processed = Number(campaign.sent_count || 0) + Number(campaign.failed_count || 0);
    const progress = campaign.recipient_count
        ? Math.min(100, (processed / Number(campaign.recipient_count)) * 100)
        : 0;
    const nextSendIsScheduled = campaign.status === "scheduled" && campaign.scheduled_at;

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Status value={campaign.status} />
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${channel.tone}`}>
                            <ChannelIcon className="size-3.5" />
                            {channel.label}
                        </span>
                    </div>
                    <p className="mt-3 text-sm text-slate-600">Audience: <strong className="text-slate-800">{campaign.audience?.name || "Unavailable"}</strong></p>
                    <p className="mt-1 text-sm text-slate-600">Goal: <strong className="text-slate-800">{labelize(campaign.objective)}</strong></p>
                    <p className="mt-1 text-sm text-slate-600">Send from: <strong className="text-slate-800">{campaign.sender}</strong></p>
                </div>
                <div className="grid gap-2 text-sm sm:grid-cols-3 lg:text-right">
                    <DateDetail
                        label={nextSendIsScheduled ? "Next sending time" : campaign.started_at ? "Started" : "Scheduled start"}
                        value={nextSendIsScheduled ? campaign.scheduled_at : campaign.started_at || campaign.scheduled_at}
                    />
                    <DateDetail label="Completed" value={campaign.completed_at} />
                    <DateDetail label="Last updated" value={campaign.updated_at} />
                </div>
            </div>
            <div className="mt-5">
                <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-600">Delivery progress</span>
                    <span className="font-semibold text-slate-800">{processed.toLocaleString()} of {Number(campaign.recipient_count || 0).toLocaleString()} processed</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-violet-600" style={{ width: `${progress}%` }} />
                </div>
            </div>
        </section>
    );
}

function CampaignDetails({ campaign, statusCounts, issues }) {
    const schedule = campaign.sending_schedule || {};
    const days = (schedule.operating_days || []).map(dayLabel).filter(Boolean).join(", ");
    const hours = schedule.sending_hours_enabled
        ? `${formatTime(schedule.sending_hours_start)} – ${formatTime(schedule.sending_hours_end)}`
        : "Any time on selected days";
    const openTracking = campaign.channel !== "email"
        ? "Not available"
        : campaign.channel_configuration?.track_opens === false ? "Off" : "On";
    const clickTracking = !campaign.has_links
        ? "No links in message"
        : campaign.channel_configuration?.track_clicks === false ? "Off" : "On";

    return (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
            <div className="space-y-5">
                <RecipientProgress statusCounts={statusCounts} />
                <IssuesTable issues={issues} />
            </div>
            <div className="space-y-5">
                <InfoSection title="Sending schedule" rows={[
                    ["Operating days", days || "No days selected"],
                    ["Daily hours", hours],
                    ["Daily limit", campaign.daily_recipient_limit ? number(campaign.daily_recipient_limit) : "No campaign limit"],
                    ["Hourly limit", campaign.hourly_recipient_limit ? number(campaign.hourly_recipient_limit) : "No campaign limit"],
                ]} />
                <InfoSection title="Tracking settings" rows={[
                    ["Email open tracking", openTracking],
                    ["Link click tracking", clickTracking],
                ]} />
            </div>
        </div>
    );
}

function EngagementCard({ label, value, rate, note, icon: Icon }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm text-slate-500">{label}</p>
                    <div className="mt-2 flex items-end gap-2">
                        <span className="text-2xl font-bold text-slate-950">{value}</span>
                        {rate !== undefined && rate !== null ? <span className="pb-0.5 text-sm font-semibold text-violet-700">{number(rate)}%</span> : null}
                    </div>
                </div>
                <span className="flex size-9 items-center justify-center rounded-lg bg-violet-50 text-violet-700"><Icon className="size-4" /></span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-400">{note}</p>
        </div>
    );
}

function RecipientProgress({ statusCounts }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Recipient progress</h2>
            <p className="mt-1 text-xs text-slate-500">Where recipients currently are in the sending process.</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {recipientStatuses.map(([key, label]) => (
                    <div key={key} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">{label}</p>
                        <p className="mt-1 text-xl font-semibold text-slate-900">{number(statusCounts[key])}</p>
                    </div>
                ))}
            </div>
        </section>
    );
}

function IssuesTable({ issues, showCampaign = false }) {
    return (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2"><CircleAlert className="size-4 text-amber-600" /><h2 className="font-semibold text-slate-900">Recent delivery issues</h2></div>
                <p className="mt-1 text-xs text-slate-500">Latest failed or skipped recipients and the reason.</p>
            </div>
            {issues.length ? (
                <div className="divide-y divide-slate-100">
                    {issues.map((issue) => (
                        <div key={issue.id} className="grid gap-1 px-5 py-3 text-sm sm:grid-cols-[minmax(150px,0.7fr)_minmax(0,1.3fr)_auto] sm:gap-4">
                            <div>
                                <p className="truncate font-medium text-slate-800">{issue.recipient}</p>
                                {showCampaign ? <p className="truncate text-xs text-slate-400">{issue.campaign}</p> : null}
                            </div>
                            <p className="text-xs leading-5 text-slate-600">{issue.reason}</p>
                            <div className="text-right"><Status value={issue.status} /><p className="mt-1 text-[11px] text-slate-400">{formatReportDate(issue.failed_at)}</p></div>
                        </div>
                    ))}
                </div>
            ) : <div className="p-8 text-center text-sm text-slate-500">No delivery issues recorded.</div>}
        </section>
    );
}

function InfoSection({ title, rows }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">{title}</h2>
            <dl className="mt-4 divide-y divide-slate-100">
                {rows.map(([label, value]) => (
                    <div key={label} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                        <dt className="text-sm text-slate-500">{label}</dt>
                        <dd className="text-right text-sm font-medium text-slate-800">{value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

function DateDetail({ label, value }) {
    return <div className="min-w-36"><p className="text-xs text-slate-400">{label}</p><p className="mt-1 font-medium text-slate-700">{formatReportDate(value)}</p></div>;
}

function formatReportDate(value) {
    return value ? formatDateTime(value) : "Not yet";
}

function formatTime(value) {
    const [hour, minute] = String(value || "").split(":").map(Number);
    if (!Number.isInteger(hour) || !Number.isInteger(minute)) return "Not set";
    return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

function dayLabel(day) {
    return { 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat", 7: "Sun" }[Number(day)];
}

function labelize(value) {
    const label = String(value || "").replaceAll("_", " ");
    return label ? label[0].toUpperCase() + label.slice(1) : "";
}

function number(value) {
    return Number(value || 0).toLocaleString();
}
