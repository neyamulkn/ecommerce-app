import { Activity, ArrowLeft, Inbox, LoaderCircle, MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import ActivityLogDetailsDialog from "@backend/components/activity/ActivityLogDetailsDialog";
import ActivityLogFeed from "@backend/components/activity/ActivityLogFeed";
import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

import { supportTicketService } from "../services/supportTicketService";

const PAGE_SIZE = 25;

export default function SupportTicketActivity() {
    const { id } = useParams();
    const [ticket, setTicket] = useState(null);
    const [logs, setLogs] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [selectedActivity, setSelectedActivity] = useState(null);

    useEffect(() => {
        setLoading(true);
        Promise.all([
            supportTicketService.show(id),
            supportTicketService.activity(id, { page: 1, per_page: PAGE_SIZE }),
        ])
            .then(([ticketResponse, activityResponse]) => {
                const payload = activityResponse.data?.data || {};
                setTicket(ticketResponse.data?.data || null);
                setLogs(payload.items || []);
                setMeta(payload.meta || { current_page: 1, last_page: 1, total: 0 });
            })
            .catch((error) => {
                setTicket(null);
                setLogs([]);
                toastNotify.error(error.response?.data?.message || "Could not load ticket activity.");
            })
            .finally(() => setLoading(false));
    }, [id]);

    const loadMore = async () => {
        if (loadingMore || meta.current_page >= meta.last_page) return;
        setLoadingMore(true);
        try {
            const response = await supportTicketService.activity(id, {
                page: meta.current_page + 1,
                per_page: PAGE_SIZE,
            });
            const payload = response.data?.data || {};
            setLogs((current) => [...current, ...(payload.items || [])]);
            setMeta(payload.meta || meta);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not load more activity.");
        } finally {
            setLoadingMore(false);
        }
    };

    if (loading) {
        return <div className="grid min-h-[420px] place-items-center"><LoaderCircle className="animate-spin text-cPrimary600" size={30} /></div>;
    }

    if (!ticket) {
        return <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Ticket activity is unavailable.</div>;
    }

    return (
        <div className="mx-auto max-w-screen-lg space-y-5">
            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-cDarkView sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                    <Button asChild variant="outline" size="icon" title="Back to ticket conversation">
                        <Link to={`/admin/support-tickets/tickets/${ticket.id}`}><ArrowLeft size={16} /></Link>
                    </Button>
                    <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-cPrimary600">{ticket.ticket_number}</p>
                        <h1 className="mt-1 truncate text-xl font-semibold text-slate-950 dark:text-white">Activity & automation</h1>
                        <p className="mt-1 truncate text-sm text-slate-500">{ticket.subject}</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" className="gap-2"><Link to={`/admin/support-tickets/inbox?ticket=${ticket.id}`}><Inbox size={15} />Inbox</Link></Button>
                    <Button asChild className="gap-2"><Link to={`/admin/support-tickets/tickets/${ticket.id}`}><MessageSquare size={15} />Conversation</Link></Button>
                </div>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm dark:border-slate-800 dark:bg-cDarkView">
                <div className="mb-5 flex items-center justify-between gap-3">
                    <div>
                        <h2 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white"><Activity size={17} />Ticket timeline</h2>
                        <p className="mt-1 text-xs text-slate-500">Staff actions, replies, SLA events, assignments, and automated changes.</p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500 shadow-sm dark:bg-slate-900">{meta.total || 0} events</span>
                </div>

                {logs.length > 0 ? (
                    <ActivityLogFeed logs={logs} onSelect={setSelectedActivity} />
                ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900">Activity will appear as staff work on this ticket.</div>
                )}

                {meta.current_page < meta.last_page ? (
                    <div className="mt-5 flex justify-center">
                        <Button type="button" variant="outline" disabled={loadingMore} onClick={loadMore} className="gap-2">
                            {loadingMore ? <LoaderCircle size={15} className="animate-spin" /> : null}
                            {loadingMore ? "Loading..." : "Load older activity"}
                        </Button>
                    </div>
                ) : null}
            </section>

            <ActivityLogDetailsDialog log={selectedActivity} onClose={() => setSelectedActivity(null)} />
        </div>
    );
}