import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Eye, Mail, Megaphone, MessageCircle, MessageSquare, Pause, Play, Search, Send, Users } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";
import CampaignActionsMenu from "../components/CampaignActionsMenu";
import { fieldClass, LoadingBlock, MetricCard, PageHeader, Status } from "../components/MarketingComponents";
import { marketingService } from "../services/marketingService";
import { trackableLinks } from "../utils/campaignLinks";

const channelMeta = {
    email: { icon: Mail, label: "Email", tone: "bg-violet-50 text-violet-700" },
    sms: { icon: MessageSquare, label: "SMS", tone: "bg-sky-50 text-sky-700" },
    whatsapp: { icon: MessageCircle, label: "WhatsApp", tone: "bg-emerald-50 text-emerald-700" },
};

export default function MarketingCampaigns() {
    const can = useCan();
    const location = useLocation();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const confirmModal = useConfirmAlertModalHook();
    const [rows, setRows] = useState([]);
    const [summary, setSummary] = useState({});
    const [loading, setLoading] = useState(true);
    const [workingId, setWorkingId] = useState(null);
    const [filters, setFilters] = useState({ search: "", status: "", channel: "", sort: "updated_desc" });
    const [query, setQuery] = useState("");

    useEffect(() => {
        const notification = location.state?.notification;

        if (!notification) return;

        const notify = toastNotify[notification.type] || toastNotify.info;
        notify(notification.message);
        navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }, [location.pathname, location.search, location.state, navigate]);

    useEffect(() => {
        if (params.get("create") === "1" && can("marketing-campaigns-create")) navigate("/admin/marketing/campaigns/new", { replace: true });
    }, [can, navigate, params]);

    useEffect(() => {
        const timer = window.setTimeout(() => setFilters((current) => ({ ...current, search: query })), 350);
        return () => window.clearTimeout(timer);
    }, [query]);

    const reload = useCallback(async () => {
        setLoading(true);
        try {
            const [campaigns, totals] = await Promise.all([
                marketingService.campaigns({ ...filters, per_page: 50 }),
                marketingService.campaignSummary(),
            ]);
            setRows(campaigns.data?.data?.items || []);
            setSummary(totals.data?.data || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load campaigns");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => { reload(); }, [reload]);

    const perform = async (row, action, successMessage) => {
        setWorkingId(row.id);
        try {
            await action(row.id);
            toastNotify.success(successMessage);
            await reload();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Campaign action failed");
        } finally {
            setWorkingId(null);
        }
    };

    const remove = async (row) => {
        const confirmed = await confirmModal.configAlertModal({ title: "Delete Campaign", message: `Delete “${row.name}”? This only works for drafts or paused campaigns.`, type: "danger", confirmText: "Delete", cancelText: "Cancel" });
        if (!confirmed) return;
        try { await perform(row, marketingService.deleteCampaign, "Campaign deleted."); } finally { confirmModal.handleAlertClose(); }
    };

    const cards = useMemo(() => [
        { label: "Total campaigns", value: summary.total_campaigns, note: `${summary.active_campaigns || 0} currently active`, icon: Megaphone },
        { label: "Planned reach", value: Number(summary.planned_reach || 0).toLocaleString(), note: "Snapshotted CRM recipients", icon: Users },
        { label: "Recipients sent", value: Number(summary.recipients_sent || 0).toLocaleString(), note: "Across all campaigns", icon: Send },
        { label: "Email opens", value: Number(summary.email_opens || 0).toLocaleString(), note: "Unique campaign recipients", icon: Eye },
    ], [summary]);

    return <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
        <PageHeader title="Campaigns" description="Create, schedule and monitor Email, SMS and WhatsApp campaigns from one place." action={can("marketing-campaigns-create") ? () => navigate("/admin/marketing/campaigns/new") : null} actionLabel="New campaign" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => <MetricCard key={card.label} {...card} />)}</div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="grid gap-3 border-b border-slate-100 p-4 lg:grid-cols-[minmax(260px,1fr)_170px_170px_180px]">
                <label className="relative"><Search className="absolute left-3 top-3 size-4 text-slate-400" /><input className={`${fieldClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search campaigns..." /></label>
                <select className={fieldClass} value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option>{["draft", "scheduled", "queued", "processing", "paused", "completed", "failed"].map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select>
                <select className={fieldClass} value={filters.channel} onChange={(event) => setFilters({ ...filters, channel: event.target.value })}><option value="">All channels</option><option value="email">Email</option><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select>
                <select className={fieldClass} value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value })}><option value="updated_desc">Last updated</option><option value="scheduled">Next scheduled</option><option value="name">Campaign name</option><option value="oldest">Oldest first</option></select>
            </div>

            {loading ? <LoadingBlock /> : <div className="divide-y divide-slate-100">{rows.map((row) => <CampaignRow key={row.id} row={row} can={can} busy={workingId === row.id} onEdit={() => navigate(`/admin/marketing/campaigns/${row.id}/edit`)} onReport={() => navigate(`/admin/marketing/reports?campaign_id=${row.id}`)} onLaunch={() => perform(row, marketingService.launchCampaign, row.status === "paused" ? "Campaign resumed." : "Campaign queued.")} onPause={() => perform(row, marketingService.pauseCampaign, "Campaign paused.")} onDuplicate={() => perform(row, marketingService.duplicateCampaign, "Campaign copy saved as a draft.")} onDelete={() => remove(row)} />)}{!rows.length ? <div className="p-12 text-center"><Megaphone className="mx-auto size-9 text-slate-300" /><h3 className="mt-3 font-semibold text-slate-800">No campaigns found</h3><p className="mt-1 text-sm text-slate-500">Create a campaign or change the current filters.</p></div> : null}</div>}
        </section>
        <ConfirmAlertModal alertModalContent={confirmModal.alertModalContent} handleAlertConfirm={confirmModal.handleAlertConfirm} handleAlertClose={confirmModal.handleAlertClose} />
    </div>;
}

function CampaignRow({ row, can, busy, onEdit, onReport, onLaunch, onPause, onDuplicate, onDelete }) {
    const channel = row.channels?.[0] || null;
    const recipientsSnapshotted = Boolean(row.started_at);
    const reach = recipientsSnapshotted
        ? Number(row.recipient_count || 0)
        : Number(row.audience?.estimated_count || 0);
    const sent = Number(row.sent_count || 0);
    const remaining = recipientsSnapshotted ? Number(row.remaining_count || 0) : reach;
    const hasTrackableLinks = trackableLinks(channel).length > 0;
    const clicked = !hasTrackableLinks
        ? "No links"
        : channel?.configuration?.track_clicks === true
          ? Number(row.clicked_count || 0)
          : "Not tracked";
    const tracksOpens =
        channel?.channel === "email" && channel?.configuration?.track_opens !== false;
    const opened =
        channel?.channel !== "email"
            ? "Not available"
            : tracksOpens
              ? Number(row.opened_count || 0)
              : "Not tracked";
    const metrics = [
        { label: "Sent", value: sent },
        { label: "Remaining", value: remaining },
        { label: "Opened", value: opened },
        { label: "Clicked", value: clicked },
    ];
    const editable = ["draft", "paused"].includes(row.status);
    const active = ["scheduled", "queued", "processing"].includes(row.status);

    return <article className="grid gap-4 px-4 py-4 transition-colors hover:bg-slate-50/60 lg:grid-cols-[minmax(280px,1.4fr)_minmax(360px,1fr)_auto] lg:items-center">
        {row.tracking?.sender_error ? <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 lg:col-span-3">Sending paused because the sender is unavailable. Edit the campaign to choose a sender.</p> : null}
        <div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><Megaphone className="size-4" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate font-semibold text-slate-900">{row.name}</h3><Status value={row.status} /></div><p className="mt-1 truncate text-xs text-slate-500">{row.audience?.name || "Audience unavailable"} · <span className="capitalize">{String(row.objective).replaceAll("_", " ")}</span></p><div className="mt-2 flex flex-wrap gap-1.5">{(row.channels || []).map(({ channel }) => { const meta = channelMeta[channel] || channelMeta.email; const Icon = meta.icon; return <span key={channel} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${meta.tone}`}><Icon className="size-3" />{meta.label}</span>; })}</div></div></div>
        <div className="grid grid-flow-col auto-cols-fr gap-2 text-center text-xs">{metrics.map((metric) => <Stat key={metric.label} {...metric} />)}</div>
        <div className="flex items-center justify-end gap-1">
            {active && can("marketing-campaigns-launch") ? <Button size="icon" variant="outline" title="Pause campaign" disabled={busy} onClick={onPause}><Pause /></Button> : null}
            {editable && can("marketing-campaigns-launch") ? <Button size="icon" variant="outline" title={row.status === "paused" ? "Resume campaign" : "Launch campaign"} disabled={busy} onClick={onLaunch}><Play /></Button> : null}
            <Button size="icon" variant="ghost" title="View campaign report" onClick={onReport}><BarChart3 /></Button>
            <CampaignActionsMenu
                busy={busy}
                canEdit={editable && can("marketing-campaigns-edit")}
                canDuplicate={can("marketing-campaigns-create")}
                canDelete={editable && can("marketing-campaigns-delete")}
                onEdit={onEdit}
                onDuplicate={onDuplicate}
                onDelete={onDelete}
            />
        </div>
    </article>;
}

function Stat({ label, value }) { return <div><p className="font-semibold tabular-nums text-slate-800">{typeof value === "number" ? value.toLocaleString() : value}</p><p className="mt-0.5 text-[11px] text-slate-400">{label}</p></div>; }
