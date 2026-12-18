import { CheckCircle2, Clock3, Package, RotateCcw, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { formatDate } from "@frontend/utils/frontendDateTimeFormat";

import { formatVariant } from "../../../formatVariant";
import { responsiveImageProps } from "@/shared/responsiveImage";
import { customerOrderService } from "../../services/customerOrderService";

const reasons = [
    "Damaged or defective",
    "Wrong item received",
    "Not as described",
    "Size or fit issue",
    "No longer needed",
    "Other",
];

const tones = {
    requested: "bg-amber-100 text-amber-800",
    approved: "bg-blue-100 text-blue-700",
    rejected: "bg-rose-100 text-rose-700",
    received: "bg-violet-100 text-violet-700",
    completed: "bg-emerald-100 text-emerald-700",
};

const humanize = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function CustomerReturns({ order, onChanged }) {
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState(reasons[0]);
    const [note, setNote] = useState("");
    const [refundDestination, setRefundDestination] = useState(
        order.returns?.default_refund_destination || "original_payment"
    );
    const [selected, setSelected] = useState({});
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const returns = order.returns?.items || [];
    const quantities = order.returns?.returnable_quantities || {};
    const availableItems = useMemo(
        () =>
            (order.items || []).filter(
                (item) => Number(quantities[item.id] || quantities[String(item.id)] || 0) > 0
            ),
        [order.items, quantities]
    );

    const openForm = () => {
        setSelected(
            Object.fromEntries(
                availableItems.map((item) => [
                    item.id,
                    Number(quantities[item.id] || quantities[String(item.id)]),
                ])
            )
        );
        setError("");
        setOpen(true);
    };

    const submit = async () => {
        const items = availableItems
            .filter((item) => Number(selected[item.id]) > 0)
            .map((item) => ({ order_item_id: item.id, quantity: Number(selected[item.id]) }));
        if (!items.length) {
            setError("Select at least one item to return.");
            return;
        }

        setSaving(true);
        setError("");
        try {
            const response = await customerOrderService.createReturn(order.id, {
                reason,
                note: note || null,
                refund_destination: refundDestination,
                items,
            });
            onChanged(response.data);
            setOpen(false);
            setNote("");
        } catch (requestError) {
            setError(
                Object.values(requestError.response?.data?.errors || {})?.[0]?.[0] ||
                    requestError.response?.data?.message ||
                    "We could not submit your return request."
            );
        } finally {
            setSaving(false);
        }
    };

    if (!returns.length && !order.returns?.customer_can_request) return null;

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                    <h3 className="flex items-center gap-2 font-bold text-slate-900">
                        <RotateCcw size={19} className="text-amber-600" /> Returns
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                        Eligible delivered items can be requested here.
                    </p>
                </div>
                {order.returns?.customer_can_request && !open && (
                    <button type="button" onClick={openForm} className="h-9 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white hover:bg-blue-700">
                        Request return
                    </button>
                )}
            </header>

            {open && (
                <div className="border-b border-slate-100 bg-slate-50/70 p-5">
                    {order.returns?.instructions && (
                        <p className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm leading-6 text-blue-800">
                            {order.returns.instructions}
                        </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-sm font-bold text-slate-700">
                            Reason
                            <select value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500">
                                {reasons.map((item) => <option key={item}>{item}</option>)}
                            </select>
                        </label>
                        <label className="text-sm font-bold text-slate-700">
                            Details <span className="font-normal text-slate-400">(optional)</span>
                            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Tell us what happened" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500" />
                        </label>
                    </div>
                    <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
                        {availableItems.map((item) => {
                            const maximum = Number(quantities[item.id] || quantities[String(item.id)] || 0);
                            const quantity = Number(selected[item.id] || 0);
                            const policy = order.returns?.item_policies?.[item.id] ||
                                order.returns?.item_policies?.[String(item.id)];
                            return (
                                <label key={item.id} className="flex items-center gap-3 border-b border-slate-100 p-3 last:border-0">
                                    <input type="checkbox" checked={quantity > 0} onChange={(event) => { setError(""); setSelected((current) => ({ ...current, [item.id]: event.target.checked ? maximum : 0 })); }} className="size-4 shrink-0 rounded text-blue-600" />
                                    {item.image ? (
                                        <img alt="" loading="lazy" {...responsiveImageProps(item.image, { sizes: "48px", widths: [320] })} className="size-12 shrink-0 rounded-lg border border-slate-100 object-cover" />
                                    ) : (
                                        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400"><Package size={18} /></span>
                                    )}
                                    <span className="min-w-0 flex-1">
                                        <strong className="line-clamp-2 text-sm leading-snug text-slate-800">{item.product_name}</strong>
                                        {formatVariant(item.variant, { includeLabels: true }) ? (
                                            <span className="block text-xs text-slate-500">{formatVariant(item.variant, { includeLabels: true })}</span>
                                        ) : null}
                                        <span className="text-xs text-slate-500">
                                            Up to {maximum} unit(s)
                                            {policy?.deadline
                                                ? ` · Return by ${formatDate(policy.deadline)}`
                                                : ""}
                                        </span>
                                    </span>
                                    <input type="number" min="1" max={maximum} disabled={!quantity} value={quantity || ""} aria-label={`Return quantity for ${item.product_name}`} onChange={(event) => setSelected((current) => ({ ...current, [item.id]: Math.min(maximum, Math.max(1, Number(event.target.value))) }))} className="h-9 w-14 shrink-0 rounded-lg border border-slate-200 px-1 text-center disabled:bg-slate-100 sm:w-20" />
                                </label>
                            );
                        })}
                    </div>
                    {order.returns?.store_credit_refund_available ? (
                        <div className="mt-4">
                            <p className="text-sm font-bold text-slate-700">Preferred refund method</p>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                <RefundChoice selected={refundDestination === "original_payment"} title="Original payment method" note="Refund processing time depends on the provider." onClick={() => setRefundDestination("original_payment")} />
                                <RefundChoice selected={refundDestination === "store_credit"} title="Store Credit" note="Available immediately after the return is completed." onClick={() => setRefundDestination("store_credit")} />
                            </div>
                        </div>
                    ) : null}
                    {error && <p className="mt-3 text-sm font-semibold text-rose-600">{error}</p>}
                    <div className="mt-4 flex justify-end gap-2">
                        <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-600">Cancel</button>
                        <button type="button" disabled={saving} onClick={submit} className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white disabled:opacity-60"><Send size={16} /> {saving ? "Submitting..." : "Submit request"}</button>
                    </div>
                </div>
            )}

            {returns.length > 0 && (
                <div className="divide-y divide-slate-100">
                    {returns.map((item) => (
                        <article key={item.id} className="flex items-start gap-3 p-5">
                            <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${item.status === "completed" ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}>
                                {item.status === "completed" ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <strong className="text-sm text-slate-900">{item.return_number}</strong>
                                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tones[item.status] || "bg-slate-100 text-slate-700"}`}>{humanize(item.status)}</span>
                                </div>
                                <p className="mt-1 text-sm text-slate-600">{item.reason}</p>
                                <p className="mt-1 text-xs text-slate-500">{item.items.map((line) => `${line.product_name} × ${line.quantity}`).join(", ")}</p>
                                {item.admin_note && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Store update: {item.admin_note}</p>}
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}

function RefundChoice({ selected, title, note, onClick }) {
    return <button type="button" onClick={onClick} className={`rounded-xl border p-3 text-left ${selected ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}><strong className="block text-sm text-slate-900">{title}</strong><span className="mt-1 block text-xs text-slate-500">{note}</span></button>;
}
