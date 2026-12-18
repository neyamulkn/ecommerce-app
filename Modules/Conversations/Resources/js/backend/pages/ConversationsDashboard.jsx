import {
    AlertTriangle, ArrowRight, BriefcaseBusiness, Clock, Inbox, MessageCircle,
    Send, Timer, UserCheck, Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { channelMeta, conversationsService } from "../services/conversationsService";

const card = "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-cDarkView";

function KpiCard({ icon: Icon, label, value, sub, tone = "bg-blue-50 text-blue-600", to }) {
    const content = (
        <div className={`${card} p-5`}>
            <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={20} /></div>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-0.5 text-2xl font-bold text-slate-900 dark:text-white">{value ?? 0}</p>
            {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
        </div>
    );

    return to ? <Link to={to}>{content}</Link> : content;
}

const EMPTY = {
    total_conversations: 0, open_conversations: 0, pending_conversations: 0, closed_conversations: 0,
    unassigned_conversations: 0, unread_messages: 0, assigned_to_me: 0, total_contacts: 0,
    today_incoming: 0, today_outgoing: 0, failed_messages: 0, channels: [], accounts: [], staff: [],
    total_crm_leads: 0, average_first_response_seconds: 0,
};

function duration(seconds) {
    if (!seconds) return "—";
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
    return `${(seconds / 3600).toFixed(1)}h`;
}

export default function ConversationsDashboard() {
    const [data, setData] = useState(EMPTY);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        conversationsService.dashboard()
            .then((res) => setData({ ...EMPTY, ...(res.data?.data || {}) }))
            .finally(() => setLoading(false));
    }, []);

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Conversations</h1>
                    <p className="mt-1 text-sm text-slate-500">Live overview of your conversations and team workload.</p>
                </div>
                <Link to="/admin/conversations/inbox" className="flex items-center gap-2 rounded-lg bg-cPrimary600 px-4 py-2 text-sm font-semibold text-white hover:bg-cPrimary700">
                    <Inbox size={15} />Open Inbox
                </Link>
            </div>

            <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
                <KpiCard icon={Inbox} label="Total conversations" value={data.total_conversations} sub={`${data.open_conversations} open · ${data.pending_conversations} pending`} tone="bg-blue-50 text-blue-600" to="/admin/conversations/inbox" />
                <KpiCard icon={Users} label="Unassigned" value={data.unassigned_conversations} sub="Waiting for assignment" tone="bg-amber-50 text-amber-600" to="/admin/conversations/inbox?assigned=unassigned" />
                <KpiCard icon={MessageCircle} label="Unread messages" value={data.unread_messages} sub="Across all conversations" tone="bg-violet-50 text-violet-600" to="/admin/conversations/inbox?unread=1" />
                <KpiCard icon={UserCheck} label="Assigned to me" value={data.assigned_to_me} sub="Your active conversations" tone="bg-emerald-50 text-emerald-600" to="/admin/conversations/inbox?assigned=mine" />
            </div>

            <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
                <KpiCard icon={Users} label="Total contacts" value={data.total_contacts} tone="bg-slate-100 text-slate-600" to="/admin/conversations/contacts" />
                <KpiCard icon={Send} label="Today's incoming" value={data.today_incoming} tone="bg-sky-50 text-sky-600" />
                <KpiCard icon={Send} label="Today's outgoing" value={data.today_outgoing} tone="bg-teal-50 text-teal-600" />
                <KpiCard icon={AlertTriangle} label="Failed messages" value={data.failed_messages} tone="bg-red-50 text-red-600" to="/admin/conversations/inbox?message_status=failed" />
            </div>

            <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
                <KpiCard icon={BriefcaseBusiness} label="CRM leads" value={data.total_crm_leads} tone="bg-indigo-50 text-indigo-600" to="/admin/conversations/contacts?linked=lead" />
                <KpiCard icon={Timer} label="Average first response" value={duration(data.average_first_response_seconds)} sub="First inbound to first staff reply" tone="bg-cyan-50 text-cyan-600" />
                <KpiCard icon={Inbox} label="Open conversations" value={data.open_conversations} tone="bg-blue-50 text-blue-600" to="/admin/conversations/inbox?status=open" />
                <KpiCard icon={Clock} label="Pending conversations" value={data.pending_conversations} tone="bg-orange-50 text-orange-600" to="/admin/conversations/inbox?status=pending" />
            </div>

            <section className={card}>
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                    <div>
                        <h2 className="font-bold text-slate-900 dark:text-white">Channel-wise summary</h2>
                        <p className="text-xs text-slate-500">A channel sitting at zero usually means its webhook is not connected.</p>
                    </div>
                    <Link to="/admin/conversations/settings?tab=security" className="flex items-center gap-1 text-xs font-semibold text-cPrimary600 hover:underline">Webhook setup <ArrowRight size={13} /></Link>
                </div>
                <div className="grid gap-px bg-slate-100 sm:grid-cols-3 dark:bg-slate-800">
                    {(data.channels || []).map((channel) => (
                        <div key={channel.channel} className="bg-white p-5 dark:bg-cDarkView">
                            <div className="flex items-center justify-between gap-2">
                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${channelMeta(channel.channel).color}`}>{channel.label}</span>
                                <span className={`text-[11px] font-medium ${channel.accounts === 0 ? "text-slate-400" : channel.active_accounts === 0 ? "text-amber-600" : "text-emerald-600"}`}>
                                    {channel.accounts === 0 ? "Not connected" : `${channel.active_accounts}/${channel.accounts} active`}
                                </span>
                            </div>
                            <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">{channel.conversations}</p>
                            <p className="text-xs text-slate-400">conversations · {channel.active_conversations} active</p>
                            <div className="mt-3 space-y-0.5 text-xs text-slate-500">
                                <p>Today: {channel.today_incoming} in · {channel.today_outgoing} out</p>
                                <p className={channel.unread_messages > 0 ? "text-violet-600" : ""}>{channel.unread_messages} unread</p>
                                {channel.failed_messages > 0 && <p className="text-red-500">{channel.failed_messages} failed</p>}
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            <div className="grid gap-5 xl:grid-cols-2">
                <section className={card}>
                    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                        <h2 className="font-bold text-slate-900 dark:text-white">Account-wise summary</h2>
                        <Link to="/admin/conversations/settings?tab=accounts" className="flex items-center gap-1 text-xs font-semibold text-cPrimary600 hover:underline">Manage <ArrowRight size={13} /></Link>
                    </div>
                    <div className="divide-y divide-slate-50 dark:divide-slate-800">
                        {!loading && data.accounts.length === 0 && <p className="px-5 py-6 text-center text-sm text-slate-400">No accounts configured yet.</p>}
                        {data.accounts.map((account) => (
                            <div key={account.id} className="flex items-center justify-between px-5 py-3.5">
                                <div>
                                    <p className="text-sm font-semibold text-slate-800 dark:text-white">{account.label}</p>
                                    <p className="text-xs text-slate-400 capitalize">{channelMeta(account.channel).label} · {account.status}</p>
                                </div>
                                <div className="text-right text-xs text-slate-500">
                                    <p>{account.conversations} conversations</p>
                                    <p>{account.incoming} in · {account.outgoing} out</p>
                                    {account.failed > 0 && <p className="text-red-500">{account.failed} failed</p>}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <section className={card}>
                    <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                        <h2 className="font-bold text-slate-900 dark:text-white">Staff performance</h2>
                        <p className="text-xs text-slate-500">Conversations assigned per staff member</p>
                    </div>
                    <div className="divide-y divide-slate-50 dark:divide-slate-800">
                        {!loading && data.staff.length === 0 && <p className="px-5 py-6 text-center text-sm text-slate-400">No assignments yet.</p>}
                        {data.staff.map((row) => (
                            <div key={row.user_id} className="flex items-center justify-between px-5 py-3.5">
                                <div className="flex items-center gap-2.5">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800">
                                        {(row.name || "?").charAt(0).toUpperCase()}
                                    </span>
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{row.name || "Unknown"}</span>
                                </div>
                                <div className="text-right"><p className="text-sm font-bold text-slate-900 dark:text-white">{row.conversations} assigned</p><p className="text-xs text-slate-400">{row.replies} replies</p></div>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
}
