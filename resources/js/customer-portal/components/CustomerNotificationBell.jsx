import { Bell, CheckCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { formatDateTime } from "@frontend/utils/frontendDateTimeFormat";

import { customerNotificationService, NOTIFICATIONS_CHANGED_EVENT } from "../services/customerNotificationService";

export default function CustomerNotificationBell() {
    const navigate = useNavigate();
    const root = useRef(null);
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState([]);
    const [unread, setUnread] = useState(0);

    const refresh = useCallback(async (includeList = false) => {
        try {
            const count = await customerNotificationService.unreadCount();
            setUnread(count);
            if (includeList) setItems(await customerNotificationService.list());
        } catch {
            // A notification failure must never block the customer portal.
        }
    }, []);

    useEffect(() => {
        refresh();
        const timer = window.setInterval(
            () => document.visibilityState === "visible" && refresh(),
            60000
        );
        // A page that marked notifications as read (opening a conversation) asks for a fresh count right away.
        const changed = () => refresh();
        window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, changed);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, changed);
        };
    }, [refresh]);

    useEffect(() => {
        const close = (event) => !root.current?.contains(event.target) && setOpen(false);
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, []);

    const toggle = () => {
        const next = !open;
        setOpen(next);
        if (next) refresh(true);
    };

    const view = (item) => {
        setOpen(false);
        if (!item.read_at) {
            setUnread((count) => Math.max(0, count - 1));
            setItems((current) => current.map((entry) => (
                entry.id === item.id ? { ...entry, read_at: new Date().toISOString() } : entry
            )));
            customerNotificationService.markRead(item.id).catch(() => refresh(true));
        }

        const data = item.notification?.data || {};
        const destination = data.route || data.url || data.action_url;
        if (destination) {
            const target = new URL(destination, window.location.origin);
            navigate(`${target.pathname}${target.search}${target.hash}`);
        }
    };

    const markAllRead = async () => {
        await customerNotificationService.markAllRead();
        setUnread(0);
        setItems((current) =>
            current.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() }))
        );
    };

    return (
        <div ref={root} className="relative">
            <button
                type="button"
                onClick={toggle}
                title="Notifications"
                className="relative grid size-9 place-items-center rounded-full text-slate-700 transition hover:bg-slate-100 active:bg-slate-200 sm:size-10 sm:rounded-xl sm:border sm:border-[var(--theme-border)] sm:bg-[var(--theme-surface)] sm:text-[var(--theme-text)] sm:hover:border-blue-200 sm:hover:bg-blue-50 sm:hover:text-blue-700"
            >
                <Bell size={19} />
                {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-rose-500 px-1 text-center text-[10px] font-bold leading-5 text-white">
                        {Math.min(unread, 99)}
                    </span>
                )}
            </button>
            {open && (
                // Phones: across the screen under the site header, wherever the bell sits in it.
                <div className="fixed inset-x-3 top-[calc(var(--sticky-header-height,4rem)+0.5rem)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[360px]">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                        <div>
                            <p className="font-bold text-slate-900">Notifications</p>
                            <p className="text-xs text-slate-500">Order and account updates</p>
                        </div>
                        {unread > 0 && (
                            <button
                                type="button"
                                onClick={markAllRead}
                                className="flex items-center gap-1 text-xs font-bold text-blue-600"
                            >
                                <CheckCheck size={15} /> Mark all read
                            </button>
                        )}
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                        {items.length ? (
                            items.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => view(item)}
                                    className={`block w-full border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${item.read_at ? "" : "bg-blue-50/50"}`}
                                >
                                    <p className="text-sm font-semibold text-slate-900">
                                        {item.notification?.title || "Update"}
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-slate-600">
                                        {item.notification?.message}
                                    </p>
                                    <p className="mt-1 text-[11px] text-slate-400">
                                        {formatDateTime(item.notification?.created_at)}
                                    </p>
                                </button>
                            ))
                        ) : (
                            <p className="p-8 text-center text-sm text-slate-500">
                                No notifications yet.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
