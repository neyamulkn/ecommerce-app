import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { Check, X } from "lucide-react";

import { cn } from "@backend/lib/utils";
import { display } from "../../../../utils/taskFormatters";
import { avatarInitials, formatTaskInfoDate, staffOption, uniqueIds } from "../../../../utils/taskPageHelpers";

const TaskWatchersSection = forwardRef(function TaskWatchersSection({
    assignedStaffIds = [],
    canAssign = false,
    onSyncWatchers,
    saving = false,
    setSaving,
    staffOptions = [],
    task,
    watchers = [],
}, ref) {
    const [selectedWatcherId, setSelectedWatcherId] = useState("");
    const [showPicker, setShowPicker] = useState(false);
    const watcherIds = uniqueIds(watchers.map((watcher) => watcher.user_id || watcher.user?.id || watcher.id));
    const availableWatchers = staffOptions.filter((staff) => !watcherIds.includes(String(staff.value)) && !assignedStaffIds.includes(String(staff.value)));
    const watcherStaff = watchers.map((watcher) => {
        const id = watcher.user_id || watcher.user?.id || watcher.id;
        const option = staffOption(staffOptions, id);

        return {
            id,
            email: watcher.user?.email || option?.email || option?.description || "",
            lastSeenAt: watcher.last_seen_at || watcher.seen_at || watcher.watched_at || null,
            mutedAt: watcher.muted_at || null,
            name: watcher.user?.name || option?.name || option?.label || display(id),
            notifyLevel: watcher.notify_level || "all",
        };
    }).filter((watcher) => watcher.id);

    useImperativeHandle(ref, () => ({
        openPicker: () => {
            if (canAssign) {
                setShowPicker(true);
            }
        },
    }), [canAssign]);

    useEffect(() => {
        setSelectedWatcherId("");
        setShowPicker(false);
    }, [task?.id]);

    useEffect(() => {
        if (!showPicker) {
            return undefined;
        }

        const closePicker = (event) => {
            if (event.target.closest("[data-watcher-picker]")) {
                return;
            }

            setShowPicker(false);
        };

        document.addEventListener("mousedown", closePicker);

        return () => document.removeEventListener("mousedown", closePicker);
    }, [showPicker]);

    const watcherPayload = (rows = watchers) => rows
        .map((watcher) => ({
            user_id: Number(watcher.user_id || watcher.user?.id || watcher.id),
            notify_level: watcher.notify_level || "all",
            watched_at: watcher.watched_at || null,
            seen_at: watcher.seen_at || null,
            last_seen_at: watcher.last_seen_at || null,
        }))
        .filter((watcher) => watcher.user_id > 0);

    const saveWatchers = async (nextWatchers) => {
        if (!onSyncWatchers || !task) return;

        setSaving?.(true);
        try {
            await onSyncWatchers(task, nextWatchers);
            setShowPicker(false);
        } finally {
            setSaving?.(false);
        }
    };

    const addWatcher = async (selectedId = selectedWatcherId) => {
        if (!selectedId) return;

        setSelectedWatcherId("");
        await saveWatchers([
            ...watcherPayload(),
            {
                user_id: Number(selectedId),
                notify_level: "all",
                watched_at: null,
                seen_at: null,
                last_seen_at: null,
            },
        ]);
    };

    const removeWatcher = async (id) => {
        await saveWatchers(
            watcherPayload().filter((watcher) => String(watcher.user_id) !== String(id))
        );
    };

    const changeNotifyLevel = async (id, notifyLevel) => {
        await saveWatchers(
            watcherPayload().map((watcher) => String(watcher.user_id) === String(id)
                ? { ...watcher, notify_level: notifyLevel }
                : watcher)
        );
    };

    return (
        <div className="relative min-w-0" data-watcher-picker>
            <WatcherStack
                canAssign={canAssign}
                onAdd={() => setShowPicker((current) => !current)}
                onNotifyChange={changeNotifyLevel}
                onRemove={removeWatcher}
                saving={saving}
                watchers={watcherStaff}
            />

            {showPicker && canAssign ? (
                <WatcherPicker
                    availableStaff={availableWatchers}
                    onAddWatcher={addWatcher}
                    onSelectedWatcherChange={setSelectedWatcherId}
                    saving={saving}
                    selectedWatcherId={selectedWatcherId}
                />
            ) : null}
        </div>
    );
});

export default TaskWatchersSection;

function WatcherPicker({
    availableStaff = [],
    onAddWatcher,
    onSelectedWatcherChange,
    saving = false,
    selectedWatcherId = "",
}) {
    const [search, setSearch] = useState("");
    const filteredStaff = availableStaff.filter((staff) => {
        const haystack = [
            staff.label,
            staff.name,
            staff.email,
            staff.description,
            staff.value,
        ].filter(Boolean).join(" ").toLowerCase();

        return haystack.includes(search.trim().toLowerCase());
    });

    const selectStaff = (staff) => {
        if (saving) return;

        onSelectedWatcherChange?.(String(staff.value));
        onAddWatcher?.(String(staff.value));
    };

    return (
        <div className="absolute left-0 top-9 z-50 w-[min(360px,calc(100vw-3rem))] overflow-hidden rounded-md border border-slate-200 bg-white shadow-xl">
            <div className="border-b border-slate-100 p-2">
                <input
                    autoFocus
                    className="h-10 w-full rounded-md border border-sky-500 px-3 text-sm text-slate-700 outline-none ring-2 ring-sky-100"
                    placeholder="Search watchers..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                />
            </div>
            <div className="max-h-52 overflow-y-auto py-1">
                {filteredStaff.map((staff) => (
                    <button
                        key={staff.value}
                        type="button"
                        title={staff.email || staff.description || staff.label}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={saving}
                        onClick={() => selectStaff(staff)}
                    >
                        <span className="min-w-0">
                            <span className="block truncate font-medium">{staff.label}</span>
                            {staff.email || staff.description ? (
                                <span className="mt-0.5 block truncate text-xs text-slate-400">{staff.email || staff.description}</span>
                            ) : null}
                        </span>
                        {String(selectedWatcherId) === String(staff.value) ? <Check size={15} className="shrink-0 text-slate-500" /> : null}
                    </button>
                ))}
                {filteredStaff.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-slate-400">
                        {availableStaff.length === 0 ? "All staff are already watching." : "No staff found."}
                    </p>
                ) : null}
            </div>
        </div>
    );
}

function WatcherStack({ canAssign = false, onAdd, onNotifyChange, onRemove, saving = false, watchers = [] }) {
    if (watchers.length === 0) {
        return canAssign ? (
            <button
                type="button"
                title="Add watcher"
                className="inline-flex h-7 items-center gap-2 rounded-full border border-dashed border-slate-300 px-2.5 text-xs font-medium text-slate-500 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={saving}
                onClick={onAdd}
            >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-slate-300">+</span>
                Add watcher
            </button>
        ) : (
            <span className="text-sm text-slate-400">No watchers</span>
        );
    }

    return (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
            {watchers.map((watcher) => (
                <span key={watcher.id} title={watcher.lastSeenAt ? `Last seen ${formatTaskInfoDate(watcher.lastSeenAt)}` : watcher.name || watcher.email} className="inline-flex min-w-0 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-2 text-xs text-slate-700">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[10px] font-semibold text-sky-800">
                        {avatarInitials(watcher.name || watcher.email)}
                    </span>
                    <span className="max-w-36 text-xs truncate font-medium">{watcher.name || watcher.email}</span>
                    <select
                        title="Watcher notification level"
                        className={cn(
                            "h-6 w-22 rounded border border-slate-200 bg-white px-1 text-[11px] text-slate-600 outline-none disabled:opacity-70",
                            canAssign && !saving ? "cursor-pointer" : "cursor-default"
                        )}
                        disabled={!canAssign || saving}
                        value={watcher.mutedAt ? "muted" : watcher.notifyLevel}
                        onChange={(event) => onNotifyChange?.(watcher.id, event.target.value)}
                    >
                        <option value="all">All</option>
                        <option value="important">Important</option>
                        <option value="muted">Muted</option>
                    </select>
                    {canAssign ? (
                        <button
                            type="button"
                            title={`Remove ${watcher.name || watcher.email}`}
                            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-white hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={saving}
                            onClick={() => onRemove?.(watcher.id)}
                        >
                            <X size={12} />
                        </button>
                    ) : null}
                </span>
            ))}
            {canAssign ? (
                <button
                    type="button"
                    title="Add watcher"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-300 bg-white text-base leading-none text-slate-600 shadow-sm transition hover:border-sky-300 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={saving}
                    onClick={onAdd}
                >
                    +
                </button>
            ) : null}
        </div>
    );
}
