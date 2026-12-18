import { AlertCircle, Ban, X } from "lucide-react";
import { useState } from "react";

import { customerOrderService } from "../../services/customerOrderService";

const reasons = [
    "Ordered by mistake",
    "Need to change the order",
    "Delivery will take too long",
    "Found another option",
    "Other",
];

export default function CustomerCancellation({ order, onChanged }) {
    const [open, setOpen] = useState(false);
    const [scope, setScope] = useState("selected");
    const [selected, setSelected] = useState({});
    const [reason, setReason] = useState(reasons[0]);
    const [details, setDetails] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const cancellation = order.cancellation;
    const cancellableItems = (order.items || []).filter(
        (item) => item.is_cancellable && Number(item.active_quantity) > 0
    );
    const selectedItems = cancellableItems
        .filter((item) => Number(selected[item.id]) > 0)
        .map((item) => ({
            order_item_id: item.id,
            quantity: Number(selected[item.id]),
        }));

    if (!cancellation || order.order_status === "cancelled") return null;

    const submit = async () => {
        if (scope === "selected" && !selectedItems.length) {
            setError("Select at least one item to cancel.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            const cancellationReason = details.trim()
                ? `${reason}: ${details.trim()}`
                : reason;
            const response = scope === "selected"
                ? await customerOrderService.cancelItems(order.id, {
                    reason: cancellationReason,
                    items: selectedItems,
                })
                : await customerOrderService.cancel(order.id, cancellationReason);
            onChanged(response.data);
            setOpen(false);
            setSelected({});
        } catch (requestError) {
            setError(
                Object.values(requestError.response?.data?.errors || {})?.[0]?.[0] ||
                    requestError.response?.data?.message ||
                    "We could not cancel this order."
            );
        } finally {
            setSaving(false);
        }
    };

    if (!cancellation.can_cancel && !cancellation.can_cancel_items) {
        if (!["pending", "confirmed"].includes(order.order_status)) return null;

        return (
            <section className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                <AlertCircle className="mt-0.5 size-5 shrink-0" />
                <div>
                    <p className="text-sm font-bold">Need to change or cancel this order?</p>
                    <p className="mt-1 text-sm leading-6 text-amber-800">{cancellation.reason}</p>
                </div>
            </section>
        );
    }

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                    <h3 className="flex items-center gap-2 font-bold text-slate-900">
                        <Ban size={18} className="text-slate-500" /> Cancel items
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                        Available until preparation or shipping begins.
                    </p>
                </div>
                {!open && (
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className="h-9 rounded-lg border border-rose-200 px-3 text-sm font-bold text-rose-600 hover:bg-rose-50"
                    >
                        Cancel items
                    </button>
                )}
            </div>

            {open && (
                <div className="border-t border-slate-100 bg-slate-50/70 p-5">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <p className="font-bold text-slate-900">Why are you cancelling?</p>
                            <p className="mt-1 text-xs text-slate-500">
                                Select individual quantities or cancel the complete order.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-200"
                            aria-label="Close cancellation form"
                        >
                            <X size={17} />
                        </button>
                    </div>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm font-semibold">
                            <input
                                type="radio"
                                checked={scope === "selected"}
                                onChange={() => setScope("selected")}
                                disabled={!cancellation.can_cancel_items}
                            />
                            Selected items
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm font-semibold">
                            <input
                                type="radio"
                                checked={scope === "all"}
                                onChange={() => setScope("all")}
                                disabled={!cancellation.can_cancel}
                            />
                            Complete order
                        </label>
                    </div>
                    {scope === "selected" ? (
                        <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                            {cancellableItems.map((item) => {
                                const quantity = Number(selected[item.id] || 0);
                                return (
                                    <label key={item.id} className="flex items-center gap-3 p-3">
                                        <input
                                            type="checkbox"
                                            checked={quantity > 0}
                                            onChange={(event) => setSelected((current) => ({
                                                ...current,
                                                [item.id]: event.target.checked ? Number(item.active_quantity) : 0,
                                            }))}
                                            className="size-4 rounded text-rose-600"
                                        />
                                        <span className="min-w-0 flex-1">
                                            <strong className="block truncate text-sm text-slate-800">{item.product_name}</strong>
                                            <span className="text-xs text-slate-500">{item.active_quantity} available</span>
                                        </span>
                                        <input
                                            type="number"
                                            min="1"
                                            max={item.active_quantity}
                                            disabled={!quantity}
                                            value={quantity || ""}
                                            onChange={(event) => setSelected((current) => ({
                                                ...current,
                                                [item.id]: Math.min(
                                                    Number(item.active_quantity),
                                                    Math.max(1, Number(event.target.value) || 1)
                                                ),
                                            }))}
                                            className="h-9 w-20 rounded-lg border border-slate-200 px-2 text-center disabled:bg-slate-100"
                                            aria-label={`Cancel quantity for ${item.product_name}`}
                                        />
                                    </label>
                                );
                            })}
                        </div>
                    ) : null}
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <label className="text-sm font-bold text-slate-700">
                            Reason
                            <select
                                value={reason}
                                onChange={(event) => setReason(event.target.value)}
                                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500"
                            >
                                {reasons.map((item) => (
                                    <option key={item}>{item}</option>
                                ))}
                            </select>
                        </label>
                        <label className="text-sm font-bold text-slate-700">
                            Details <span className="font-normal text-slate-400">(optional)</span>
                            <input
                                value={details}
                                onChange={(event) => setDetails(event.target.value)}
                                maxLength={400}
                                placeholder="Add a short note"
                                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500"
                            />
                        </label>
                    </div>
                    {error && <p className="mt-3 text-sm font-semibold text-rose-600">{error}</p>}
                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-600"
                        >
                            Keep order
                        </button>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={submit}
                            className="h-10 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                            {saving ? "Cancelling..." : scope === "all" ? "Cancel order" : "Cancel selected"}
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
