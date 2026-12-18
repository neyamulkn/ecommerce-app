
import { Bell, CreditCard, Mail, Package, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@backend/contexts/AuthContext";
import { notificationService, resolveNotificationDestination, resolveNotificationRoute } from "@backend/services/notificationService";
import { subscribeToDatabaseNotifications } from "@backend/services/realtimeNotificationService";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

const POLL_INTERVAL_MS = 30000;

export default function NotificationDropdown() {
    const [items, setItems] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [open, setOpen] = useState(false);
    const dropdownRef = useRef(null);
    const unreadCountRef = useRef(0);
    const isRefreshingRef = useRef(false);

    const [tab, setTab] = useState("all");

    const filtered = tab === "unread" ? items.filter((i) => !i.read_at) : items;
    const navigate = useNavigate();
    const { user } = useAuth();

    const notificationItemsFromResponse = (response) => {
        const payload = response?.data?.data;

        if (Array.isArray(payload)) {
            return payload;
        }

        if (Array.isArray(payload?.items)) {
            return payload.items;
        }

        if (Array.isArray(payload?.data)) {
            return payload.data;
        }

        return [];
    };

    const fetchNotifications = useCallback(async () => {
        const res = await notificationService.list();
        setItems(notificationItemsFromResponse(res));
    }, []);

    const fetchUnreadCount = useCallback(async () => {
        const res = await notificationService.unreadCount();
        const count = res.data?.data?.count ?? res.data?.count ?? 0;

        unreadCountRef.current = count;
        setUnreadCount(count);

        return count;
    }, []);

    const refreshNotifications = useCallback(async ({ forceList = false } = {}) => {
        if (isRefreshingRef.current) {
            return;
        }

        isRefreshingRef.current = true;

        try {
            const previousUnreadCount = unreadCountRef.current;
            const nextUnreadCount = await fetchUnreadCount();

            if (forceList || open || nextUnreadCount !== previousUnreadCount) {
                await fetchNotifications();
            }
        } finally {
            isRefreshingRef.current = false;
        }
    }, [fetchNotifications, fetchUnreadCount, open]);

    useEffect(() => {
        refreshNotifications({ forceList: true });
    }, [refreshNotifications]);

    const handleRealtimeNotification = useCallback((event) => {
        if (event?.panel && event.panel !== "admin") {
            return;
        }

        const recipient = event?.recipient;

        if (!recipient?.id) {
            refreshNotifications({ forceList: true });
            return;
        }

        setItems((current) => {
            const withoutDuplicate = current.filter((item) => item.id !== recipient.id);
            return [recipient, ...withoutDuplicate].slice(0, 20);
        });

        if (!recipient.read_at) {
            unreadCountRef.current += 1;
            setUnreadCount(unreadCountRef.current);
        }
    }, [refreshNotifications]);

    useEffect(() => {
        if (!user?.id) {
            return undefined;
        }

        let unsubscribe = () => {};
        let cancelled = false;

        subscribeToDatabaseNotifications(user.id, handleRealtimeNotification)
            .then((cleanup) => {
                if (cancelled) {
                    cleanup();
                    return;
                }

                unsubscribe = cleanup;
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [handleRealtimeNotification, user?.id]);

    useEffect(() => {
        const intervalId = window.setInterval(() => {
            if (document.visibilityState === "visible") {
                refreshNotifications();
            }
        }, POLL_INTERVAL_MS);

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                refreshNotifications({ forceList: true });
            }
        };

        window.addEventListener("focus", handleVisibilityChange);
        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
            window.clearInterval(intervalId);
            window.removeEventListener("focus", handleVisibilityChange);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
    }, [refreshNotifications]);

    const MarkAllRead = async () => {
        await notificationService.markAllRead();
        refreshNotifications({ forceList: true });
    };

    const viewDetails = (item) => {
        const destination = resolveNotificationDestination(item);
        const wasUnread = !item.read_at;

        setOpen(false);
        if (wasUnread) {
            setItems((current) => current.map((entry) => (
                entry.id === item.id ? { ...entry, read_at: new Date().toISOString(), is_read: true } : entry
            )));
            unreadCountRef.current = Math.max(0, unreadCountRef.current - 1);
            setUnreadCount(unreadCountRef.current);
            notificationService.markRead(item.id).catch(() => {
                refreshNotifications({ forceList: true });
            });
        }

        if (destination) navigate(destination);
    };
    // close outside click
    useEffect(() => {
        const handler = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const tabs = [
        { key: "all", label: "All", count: items.length },
        { key: "unread", label: "Unread", count: unreadCount },
    ];

    return (
        <div className="md:relative" ref={dropdownRef}>
            <button
                type="button"
                title="Notifications"
                aria-label="Notifications"
                aria-expanded={open}
                onClick={() => {
                    refreshNotifications({ forceList: true });
                    setOpen(!open);
                }}
                className="relative flex size-10 shrink-0 items-center justify-center rounded-full border bg-card text-gray-600 transition hover:bg-background hover:text-gray-900"
            >
                <Bell size={18} strokeWidth={1.7} />

                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-card bg-red-500 px-1 text-[10px] leading-none font-semibold text-white">
                        {unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div className="absolute right-3 z-50 mt-3 w-[380px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border bg-card shadow-[0_20px_48px_rgb(16_16_16/0.14)] animate-in fade-in zoom-in-95 duration-200 md:right-0">
                    <div className="flex items-center justify-between gap-3 px-5 pt-4">
                        <h3 className="text-base font-semibold tracking-tight">Notifications</h3>
                        <button
                            type="button"
                            title="Mark all notifications as read"
                            onClick={MarkAllRead}
                            disabled={unreadCount === 0}
                            className="text-[13px] font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
                        >
                            Mark all as read
                        </button>
                    </div>

                    <div className="px-5 pt-3 pb-3">
                        <div className="inline-flex rounded-full bg-muted p-1">
                            {tabs.map(({ key, label, count }) => (
                                <button
                                    key={key}
                                    type="button"
                                    title={`Show ${label.toLowerCase()} notifications`}
                                    aria-pressed={tab === key}
                                    onClick={() => setTab(key)}
                                    className={`flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-300 ${tab === key ? "bg-card text-foreground shadow-[0_1px_3px_rgb(16_16_16/0.1)]" : "text-muted-foreground hover:text-foreground"}`}
                                >
                                    {label}
                                    <span className="text-xs font-medium text-muted-foreground tabular-nums">{count}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="max-h-[360px] overflow-y-auto border-t">
                        {filtered.length === 0 && (
                            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                                <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                                    <Bell size={20} strokeWidth={1.7} />
                                </span>
                                <p className="text-sm font-medium">
                                    {tab === "unread" ? "You're all caught up" : "No notifications yet"}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {tab === "unread" ? "Nothing new is waiting for you." : "New activity will show up here."}
                                </p>
                            </div>
                        )}

                        {filtered.map((item) => {
                            const unread = !item.read_at;
                            const notification = item.notification || {};

                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    title={resolveNotificationDestination(item) ? "Open notification details" : "Mark notification as read"}
                                    onClick={() => viewDetails(item)}
                                    className={`grid w-full grid-cols-[40px_minmax(0,1fr)_8px] items-start gap-3 border-b px-5 py-3 text-left transition-colors last:border-b-0 hover:bg-muted/60 ${unread ? "bg-primary/[0.04]" : ""}`}
                                >
                                    <NotificationImage notification={notification} />
                                    <div className="min-w-0">
                                        <p className={`truncate text-sm ${unread ? "font-semibold" : "font-medium"}`}>
                                            {notification.title || notification.creator?.name || "Notification"}
                                        </p>
                                        {notification.message ? (
                                            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted-foreground">
                                                {notification.message}
                                            </p>
                                        ) : null}
                                        <p className="mt-1 text-xs text-muted-foreground/80">
                                            {formatDateTime(notification.created_at)}
                                        </p>
                                    </div>
                                    {unread ? (
                                        <span className="mt-1.5 size-2 rounded-full bg-primary" aria-label="Unread" />
                                    ) : (
                                        <span />
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {filtered.length > 5 && (
                        <button
                            type="button"
                            title="View all notifications"
                            onClick={() => {
                                setOpen(false);
                                navigate(resolveNotificationRoute("/notifications"));
                            }}
                            className="w-full cursor-pointer border-t py-3 text-center text-[13px] font-medium text-primary hover:bg-muted/60"
                        >
                            View all notifications
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

/* What a notification is about decides its picture: an icon on a soft tile. */
const notificationLooks = [
    { match: /payment|invoice|refund|wallet|expense/, icon: CreditCard, tone: "bg-[#d9f7c4]" },
    { match: /order|shipment|delivery|return|transport/, icon: Package, tone: "bg-[#ffeba2]" },
    { match: /contact|enquir|inquir|message|inbox|conversation/, icon: Mail, tone: "bg-[#fde2ea]" },
    { match: /customer|user|agent|lead/, icon: UserRound, tone: "bg-[#e9eaff]" },
];

/** The sender's photo when a team member caused the notification; otherwise an icon for its subject. */
function NotificationImage({ notification }) {
    const [photoFailed, setPhotoFailed] = useState(false);
    const creator = notification.creator || {};

    if (creator.avatar && !photoFailed) {
        return (
            <img
                src={creator.avatar}
                alt=""
                onError={() => setPhotoFailed(true)}
                className="size-10 rounded-full object-cover"
            />
        );
    }

    if (creator.name) {
        const initials = creator.name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase();

        return (
            <span className="font-admin-heading flex size-10 items-center justify-center rounded-full bg-[#949cf6] text-[13px] font-semibold text-[#101010]">
                {initials}
            </span>
        );
    }

    const subject = `${notification.data?.module || ""} ${notification.type || ""}`.toLowerCase();
    const look = notificationLooks.find(({ match }) => match.test(subject));
    const Icon = look?.icon || Bell;

    return (
        <span className={`flex size-10 items-center justify-center rounded-xl text-[#101010] ${look?.tone || "bg-[#f0f0f0]"}`}>
            <Icon size={18} strokeWidth={1.7} />
        </span>
    );
}
