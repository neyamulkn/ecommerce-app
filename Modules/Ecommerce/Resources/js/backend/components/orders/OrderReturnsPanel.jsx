import {
    CheckCircle2,
    ClipboardCheck,
    PackageCheck,
    RotateCcw,
    Send,
    XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";

import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceOrderService } from "../../services/ecommerceOrderService";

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

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
    error.response?.data?.message ||
    "Unable to update this return.";

export default function OrderReturnsPanel({ order, canManage, canRefund, onChanged }) {
    const confirm = useConfirmAlertModalHook();
    const [saving, setSaving] = useState(false);
    const [showCreate, setShowCreate] = useState(false);
    const [reason, setReason] = useState(reasons[0]);
    const [note, setNote] = useState("");
    const [refundDestination, setRefundDestination] = useState(
        order.returns?.default_refund_destination || "original_payment"
    );
    const [selected, setSelected] = useState({});
    const [inspection, setInspection] = useState(null);
    const [rejection, setRejection] = useState(null);
    const returns = order.returns?.items || [];
    const returnable = order.returns?.returnable_quantities || {};
    const availableItems = useMemo(
        () =>
            (order.items || []).filter(
                (item) => Number(returnable[item.id] || returnable[String(item.id)] || 0) > 0
            ),
        [order.items, returnable]
    );

    if (!returns.length && !availableItems.length) return null;

    const openCreate = () => {
        setSelected(
            Object.fromEntries(
                availableItems.map((item) => [
                    item.id,
                    Number(returnable[item.id] || returnable[String(item.id)]),
                ])
            )
        );
        setShowCreate(true);
    };

    const createReturn = async () => {
        const items = availableItems
            .filter((item) => Number(selected[item.id]) > 0)
            .map((item) => ({ order_item_id: item.id, quantity: Number(selected[item.id]) }));
        if (!items.length) {
            toastNotify.error("Select at least one delivered item.");
            return;
        }

        await run(async () => {
            const { data } = await ecommerceOrderService.createReturn(order.id, {
                reason,
                note: note || null,
                refund_destination: refundDestination,
                items,
            });
            onChanged(data.data);
            setShowCreate(false);
            setNote("");
            toastNotify.success(data.message || "Return created.");
        });
    };

    const transition = async (returnRequest, status, items = undefined, adminNote = undefined) => {
        await run(async () => {
            const { data } = await ecommerceOrderService.updateReturn(
                order.id,
                returnRequest.id,
                { status, items, admin_note: adminNote }
            );
            onChanged(data.data);
            setInspection(null);
            setRejection(null);
            toastNotify.success(data.message || "Return updated.");
        });
    };

    const complete = async (returnRequest, refund) => {
        const accepted = await confirm.configAlertModal({
            title: refund ? "Refund and complete return" : "Complete without refund",
            message: refund
                ? `Record ${formatCurrency(returnRequest.requested_refund_amount, order.currency)} as a refund to ${returnRequest.refund_destination === "store_credit" ? "customer Store Credit" : "the original payment method"}?`
                : "Complete this return without creating a payment refund? Use this only when the refund was handled separately or no payment was collected.",
            type: refund ? "success" : "warning",
            confirmText: refund ? "Refund & complete" : "Complete return",
            cancelText: "Keep open",
        });
        if (!accepted) return;

        await run(async () => {
            const { data } = await ecommerceOrderService.completeReturn(
                order.id,
                returnRequest.id,
                refund
            );
            onChanged(data.data);
            toastNotify.success(data.message);
        });
        confirm.handleAlertClose();
    };

    const run = async (action) => {
        setSaving(true);
        try {
            await action();
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <section id="returns" className="scroll-mt-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 md:p-5">
                <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700">
                        <RotateCcw className="size-5" />
                    </span>
                    <div>
                        <h2 className="font-bold text-slate-900">Returns & refunds</h2>
                        <p className="text-xs text-slate-500">Inspect goods before restocking or refunding.</p>
                    </div>
                </div>
                {canManage && availableItems.length > 0 && !showCreate && (
                    <button
                        type="button"
                        onClick={openCreate}
                        className="h-9 rounded-lg bg-blue-600 px-3 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                        Create return
                    </button>
                )}
            </header>

            {showCreate && (
                <div className="border-b border-slate-200 bg-slate-50/70 p-4 md:p-5">
                    <div className="grid gap-3 md:grid-cols-2">
                        <label className="text-sm font-semibold text-slate-700">
                            Return reason
                            <select
                                value={reason}
                                onChange={(event) => setReason(event.target.value)}
                                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500"
                            >
                                {reasons.map((item) => <option key={item}>{item}</option>)}
                            </select>
                        </label>
                        <label className="text-sm font-semibold text-slate-700">
                            Note <span className="font-normal text-slate-400">(optional)</span>
                            <input
                                value={note}
                                onChange={(event) => setNote(event.target.value)}
                                placeholder="Add useful details"
                                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500"
                            />
                        </label>
                    </div>
                    <ItemSelector
                        items={availableItems}
                        quantities={returnable}
                        selected={selected}
                        setSelected={setSelected}
                    />
                    {order.returns?.store_credit_refund_available ? (
                        <div className="mt-4 grid gap-2 md:grid-cols-2">
                            <RefundChoice selected={refundDestination === "original_payment"} title="Original payment method" note="Use the original provider or payout method." onClick={() => setRefundDestination("original_payment")} />
                            <RefundChoice selected={refundDestination === "store_credit"} title="Store Credit" note="Add the approved refund to this customer's account." onClick={() => setRefundDestination("store_credit")} />
                        </div>
                    ) : null}
                    <div className="mt-4 flex justify-end gap-2">
                        <button type="button" onClick={() => setShowCreate(false)} className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600">
                            Cancel
                        </button>
                        <button type="button" disabled={saving} onClick={createReturn} className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-60">
                            <Send className="size-4" /> Submit return
                        </button>
                    </div>
                </div>
            )}

            <div className="divide-y divide-slate-100">
                {returns.length ? returns.map((item) => (
                    <article key={item.id} className="p-4 md:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <strong className="text-slate-900">{item.return_number}</strong>
                                    <StatusBadge status={item.status} />
                                </div>
                                <p className="mt-1 text-sm text-slate-600">{item.reason}</p>
                                <p className="mt-1 text-xs text-slate-500">
                                    {item.items.map((line) => `${line.product_name} × ${line.quantity}`).join(", ")}
                                </p>
                                <p className="mt-2 text-sm font-semibold text-slate-800">
                                    Expected refund: {formatCurrency(item.requested_refund_amount, order.currency)}
                                </p>
                                {item.admin_note && <p className="mt-2 text-xs text-slate-500">Note: {item.admin_note}</p>}
                            </div>
                            {canManage && <ReturnActions item={item} saving={saving} canRefund={canRefund} requiresExternalRefund={order.has_refundable_gateway_payment && item.refund_destination !== "store_credit"} onTransition={transition} onInspect={setInspection} onReject={setRejection} onComplete={complete} />}
                        </div>
                        {item.status === "received" && canRefund && order.has_refundable_gateway_payment && item.refund_destination !== "store_credit" && (
                            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                                This order was paid through an online gateway. Complete the required provider refund from the Payments tab, then choose <strong>Complete without refund</strong> here to avoid recording it twice.
                            </p>
                        )}
                        {inspection?.id === item.id && (
                            <InspectionForm
                                item={item}
                                saving={saving}
                                onCancel={() => setInspection(null)}
                                onSubmit={(items) => transition(item, "received", items)}
                            />
                        )}
                        {rejection?.id === item.id && (
                            <RejectForm
                                saving={saving}
                                onCancel={() => setRejection(null)}
                                onSubmit={(adminNote) => transition(item, "rejected", undefined, adminNote)}
                            />
                        )}
                    </article>
                )) : (
                    <div className="p-8 text-center">
                        <RotateCcw className="mx-auto size-8 text-slate-300" />
                        <p className="mt-2 text-sm font-semibold text-slate-700">No returns yet</p>
                        <p className="mt-1 text-xs text-slate-500">Customer and admin return requests will appear here.</p>
                    </div>
                )}
            </div>

            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </section>
    );
}

function RefundChoice({ selected, title, note, onClick }) {
    return <button type="button" onClick={onClick} className={`rounded-xl border p-3 text-left ${selected ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-white"}`}><strong className="block text-sm text-slate-900">{title}</strong><span className="mt-1 block text-xs text-slate-500">{note}</span></button>;
}

function ItemSelector({ items, quantities, selected, setSelected }) {
    return (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {items.map((item) => {
                const maximum = Number(quantities[item.id] || quantities[String(item.id)] || 0);
                const quantity = Number(selected[item.id] || 0);
                return (
                    <label key={item.id} className="flex items-center gap-3 border-b border-slate-100 p-3 last:border-0">
                        <input type="checkbox" checked={quantity > 0} onChange={(event) => setSelected((current) => ({ ...current, [item.id]: event.target.checked ? maximum : 0 }))} className="size-4 rounded text-blue-600" />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-800">{item.product_name}</p>
                            <p className="text-xs text-slate-500">{maximum} delivered unit(s) available</p>
                        </div>
                        <input type="number" min="1" max={maximum} disabled={!quantity} value={quantity || ""} onChange={(event) => setSelected((current) => ({ ...current, [item.id]: Math.min(maximum, Math.max(1, Number(event.target.value))) }))} className="h-9 w-20 rounded-lg border border-slate-200 px-3 text-center outline-none disabled:bg-slate-100" />
                    </label>
                );
            })}
        </div>
    );
}

function ReturnActions({ item, saving, canRefund, requiresExternalRefund, onTransition, onInspect, onReject, onComplete }) {
    if (item.status === "requested") return (
        <div className="flex gap-2">
            <SmallButton danger icon={XCircle} disabled={saving} onClick={() => onReject(item)}>Reject</SmallButton>
            <SmallButton icon={CheckCircle2} disabled={saving} onClick={() => onTransition(item, "approved")}>Approve</SmallButton>
        </div>
    );
    if (item.status === "approved") return <SmallButton icon={ClipboardCheck} disabled={saving} onClick={() => onInspect(item)}>Receive & inspect</SmallButton>;
    if (item.status === "received") return (
        <div className="flex flex-wrap gap-2">
            <SmallButton muted icon={CheckCircle2} disabled={saving} onClick={() => onComplete(item, false)}>Close without refund</SmallButton>
            {canRefund && !requiresExternalRefund && <SmallButton icon={RotateCcw} disabled={saving} onClick={() => onComplete(item, true)}>Refund & complete</SmallButton>}
        </div>
    );
    return null;
}

function InspectionForm({ item, saving, onCancel, onSubmit }) {
    const [lines, setLines] = useState(() => Object.fromEntries(item.items.map((line) => [line.id, { condition: "sellable", restock: true }])));
    const update = (id, values) => setLines((current) => ({ ...current, [id]: { ...current[id], ...values } }));
    return (
        <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/50 p-4">
            <p className="text-sm font-bold text-slate-900">Inspect every returned item</p>
            <div className="mt-3 space-y-2">
                {item.items.map((line) => (
                    <div key={line.id} className="grid gap-2 rounded-lg bg-white p-3 sm:grid-cols-[1fr_150px_120px] sm:items-center">
                        <span className="text-sm font-semibold text-slate-800">{line.product_name} × {line.quantity}</span>
                        <select value={lines[line.id].condition} onChange={(event) => update(line.id, { condition: event.target.value, restock: event.target.value === "sellable" && lines[line.id].restock })} className="h-9 rounded-lg border border-slate-200 px-2 text-sm">
                            <option value="sellable">Sellable</option>
                            <option value="damaged">Damaged</option>
                        </select>
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                            <input type="checkbox" disabled={lines[line.id].condition === "damaged"} checked={lines[line.id].restock} onChange={(event) => update(line.id, { restock: event.target.checked })} /> Restock
                        </label>
                    </div>
                ))}
            </div>
            <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={onCancel} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold">Cancel</button>
                <button type="button" disabled={saving} onClick={() => onSubmit(item.items.map((line) => ({ return_item_id: line.id, ...lines[line.id] })))} className="inline-flex h-9 items-center gap-2 rounded-lg bg-violet-600 px-3 text-sm font-semibold text-white disabled:opacity-60"><PackageCheck className="size-4" /> Mark received</button>
            </div>
        </div>
    );
}

function RejectForm({ saving, onCancel, onSubmit }) {
    const [note, setNote] = useState("");

    return (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/60 p-4">
            <label className="text-sm font-bold text-rose-900">
                Reason customer can understand
                <textarea
                    rows={3}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Explain why this return is not eligible."
                    className="mt-2 w-full rounded-lg border border-rose-200 bg-white p-3 font-normal text-slate-700 outline-none focus:border-rose-400"
                />
            </label>
            <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={onCancel} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold">
                    Cancel
                </button>
                <button type="button" disabled={saving || !note.trim()} onClick={() => onSubmit(note.trim())} className="h-9 rounded-lg bg-rose-600 px-3 text-sm font-semibold text-white disabled:opacity-50">
                    Reject return
                </button>
            </div>
        </div>
    );
}

function SmallButton({ icon: Icon, danger, muted, children, ...props }) {
    const tone = danger ? "border-rose-200 text-rose-700 hover:bg-rose-50" : muted ? "border-slate-200 text-slate-700 hover:bg-slate-50" : "border-blue-600 bg-blue-600 text-white hover:bg-blue-700";
    return <button type="button" className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold disabled:opacity-60 ${tone}`} {...props}><Icon className="size-3.5" /> {children}</button>;
}

function StatusBadge({ status }) {
    return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tones[status] || "bg-slate-100 text-slate-700"}`}>{humanize(status)}</span>;
}
