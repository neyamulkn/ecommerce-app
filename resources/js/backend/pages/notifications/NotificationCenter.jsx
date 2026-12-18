import { Bell, CheckCheck, Inbox, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { notificationService, resolveNotificationDestination } from "@backend/services/notificationService";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

const filters = [
    { value: "all", label: "All" },
    { value: "unread", label: "Unread" },
];

export default function NotificationCenter() {
    const navigate = useNavigate();
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({});
    const [page, setPage] = useState(1);
    const [filter, setFilter] = useState("all");
    const [loading, setLoading] = useState(true);
    const [markingAll, setMarkingAll] = useState(false);

    const loadNotifications = useCallback(async () => {
        setLoading(true);

        try {
            const response = await notificationService.list({ page });
            const payload = response.data?.data || {};
            setItems(Array.isArray(payload.items) ? payload.items : []);
            setMeta(payload.meta || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load notifications.");
        } finally {
            setLoading(false);
        }
    }, [page]);

    useEffect(() => {
        loadNotifications();
    }, [loadNotifications]);

    const visibleItems = useMemo(() => (
        filter === "unread" ? items.filter((item) => !item.read_at) : items
    ), [filter, items]);

    const unreadCount = useMemo(
        () => items.filter((item) => !item.read_at).length,
        [items],
    );

    const openNotification = (item) => {
        const destination = resolveNotificationDestination(item);

        if (!item.read_at) {
            setItems((current) => current.map((entry) => (
                entry.id === item.id ? { ...entry, read_at: new Date().toISOString(), is_read: true } : entry
            )));
            notificationService.markRead(item.id).catch(() => {
                toastNotify.error("Unable to mark the notification as read.");
                loadNotifications();
            });
        }

        if (destination) navigate(destination);
    };

    const markAllRead = async () => {
        setMarkingAll(true);

        try {
            await notificationService.markAllRead();
            setItems((current) => current.map((item) => ({
                ...item,
                read_at: item.read_at || new Date().toISOString(),
                is_read: true,
            })));
            toastNotify.success("All notifications marked as read.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update notifications.");
        } finally {
            setMarkingAll(false);
        }
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <Bell className="size-5" />
                        </span>
                        <div>
                            <h1 className="text-2xl font-semibold text-slate-950">Notifications</h1>
                            <p className="mt-1 text-sm text-slate-500">Updates that need your attention across the admin panel.</p>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Button type="button" onClick={markAllRead} disabled={markingAll || unreadCount === 0} title="Mark all visible notifications as read">
                        {markingAll ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <CheckCheck className="mr-2 size-4" />}
                        Mark all read
                    </Button>
                </div>
            </div>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                    <div className="flex rounded-lg bg-slate-100 p-1">
                        {filters.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => setFilter(option.value)}
                                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${filter === option.value ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                            >
                                {option.label}{option.value === "unread" && unreadCount ? ` (${unreadCount})` : ""}
                            </button>
                        ))}
                    </div>
                    <span className="text-sm text-slate-500">{meta.total ?? items.length} notifications</span>
                </div>

                {loading ? (
                    <div className="flex min-h-64 items-center justify-center text-slate-500">
                        <LoaderCircle className="mr-2 size-5 animate-spin" /> Loading notifications...
                    </div>
                ) : visibleItems.length === 0 ? (
                    <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
                        <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                            <Inbox className="size-6" />
                        </span>
                        <p className="font-medium text-slate-800">No {filter === "unread" ? "unread " : ""}notifications</p>
                        <p className="mt-1 text-sm text-slate-500">New updates will appear here automatically.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {visibleItems.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                title={resolveNotificationDestination(item) ? "Open notification details" : "Mark notification as read"}
                                onClick={() => openNotification(item)}
                                className={`flex w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-slate-50 ${item.read_at ? "" : "bg-primary/[0.035]"}`}
                            >
                                <span className={`mt-1 size-2.5 shrink-0 rounded-full ${item.read_at ? "bg-slate-200" : "bg-primary"}`} />
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold text-slate-900">{item.notification?.title || "Notification"}</span>
                                    <span className="mt-1 block text-sm leading-6 text-slate-600">{item.notification?.message || "You have a new update."}</span>
                                    <span className="mt-2 block text-xs text-slate-400">{formatDateTime(item.created_at)}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                )}

                <DataTablePagination
                    type="paginate"
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    totalLabel="Notifications"
                />
            </section>
        </div>
    );
}
