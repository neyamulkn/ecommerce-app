import { Ban, CheckCircle2, Loader2, PackageCheck, Send, Truck, X, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceCourierService } from "../../services/ecommerceCourierService";
import { ecommerceOrderService } from "../../services/ecommerceOrderService";
import { formatOrderStatus } from "./orderStatus";
import ShipmentCourier from "./ShipmentCourier";

const humanize = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

const statusTone = {
    unfulfilled: "bg-slate-100 text-slate-700",
    processing: "bg-violet-100 text-violet-700",
    ready_to_ship: "bg-amber-100 text-amber-800",
    partially_shipped: "bg-sky-100 text-sky-700",
    shipped: "bg-cyan-100 text-cyan-700",
    delivered: "bg-emerald-100 text-emerald-700",
    completed: "bg-emerald-100 text-emerald-700",
    partially_returned: "bg-orange-100 text-orange-700",
    returned: "bg-slate-200 text-slate-700",
    cancelled: "bg-rose-100 text-rose-700",
};

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
    error.response?.data?.message ||
    "Unable to update fulfillment.";

export default function OrderFulfillmentPanel({ order, canEdit, canCancel, onChanged }) {
    const confirm = useConfirmAlertModalHook();
    const [saving, setSaving] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [showCancellation, setShowCancellation] = useState(false);
    const [status, setStatus] = useState("processing");
    const [courierName, setCourierName] = useState("");
    const [trackingNumber, setTrackingNumber] = useState("");
    const [selected, setSelected] = useState({});

    const remainingItems = useMemo(
        () => (order.items || []).filter((item) => Number(item.remaining_quantity) > 0),
        [order.items]
    );
    const singleItem = remainingItems.length === 1;
    const courier = (order.couriers || []).find(({ key }) => status === `courier:${key}`);

    // Sellers ship their own parcels, so the form starts with the items of one seller.
    useEffect(() => {
        const inParcel = (item) => !order.separate_parcels || item.seller_id === remainingItems[0].seller_id;
        setSelected(
            Object.fromEntries(
                remainingItems.map((item) => [item.id, inParcel(item) ? Number(item.remaining_quantity) : 0])
            )
        );
    }, [order.id, order.separate_parcels, order.shipments, remainingItems]);

    const createShipment = async () => {
        const items = remainingItems
            .filter((item) => Number(selected[item.id]) > 0)
            .map((item) => ({
                order_item_id: item.id,
                quantity: Number(selected[item.id]),
            }));
        if (!items.length) {
            toastNotify.error("Select at least one item to fulfill.");
            return;
        }

        setSaving(true);
        try {
            const { data } = await ecommerceOrderService.createShipment(order.id, {
                status: courier ? "ready_to_ship" : status,
                courier_name: courier ? null : courierName || null,
                tracking_number: courier ? null : trackingNumber || null,
                items,
            });
            let message = data.message;
            if (courier) {
                const known = (order.shipments || []).map(({ id }) => id);
                const created = data.data.shipments.find(({ id }) => !known.includes(id));
                try {
                    message = (await ecommerceCourierService.send(order.id, created.id, { courier: courier.key })).data.message;
                } catch (error) {
                    // The parcel is packed; it can be sent again from the list below.
                    toastNotify.error(errorMessage(error));
                    message = null;
                }
            }
            onChanged(data.data);
            setShowForm(false);
            setCourierName("");
            setTrackingNumber("");
            if (message) toastNotify.success(message);
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const updateShipment = async (shipment, nextStatus) => {
        if (nextStatus === "cancelled") {
            const back = shipment.status === "shipped";
            const booked = !back && shipment.courier_provider;
            const accepted = await confirm.configAlertModal({
                title: back ? "Parcel is back in the shop" : "Cancel shipment preparation",
                message: back
                    ? "Only confirm after you received the parcel. Its items can then be sent again or cancelled."
                    : `Release these items so they can be added to another shipment?${booked ? ` ${shipment.courier_name || "The courier"} still has this booking: cancel it in their dashboard too.` : ""}`,
                type: "danger",
                confirmText: back ? "I have the parcel" : "Cancel shipment",
                cancelText: back ? "Not yet" : "Keep shipment",
            });
            if (!accepted) return;
        }

        setSaving(true);
        try {
            const { data } = await ecommerceOrderService.updateShipment(
                order.id,
                shipment.id,
                nextStatus
            );
            onChanged(data.data);
            toastNotify.success(data.message || "Shipment updated.");
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setSaving(false);
            confirm.handleAlertClose();
        }
    };

    const canCreate =
        canEdit &&
        ["confirmed", "processing", "ready_to_ship", "partially_shipped"].includes(
            order.order_status
        ) &&
        remainingItems.length > 0;

    return (
        <section id="fulfillment" className="scroll-mt-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 md:p-5">
                <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-cyan-50 text-cyan-700">
                        <Truck className="size-5" />
                    </span>
                    <div>
                        <h2 className="font-bold text-slate-900">Fulfillment & shipments</h2>
                        <p className="text-xs text-slate-500">Ship the full order or selected items.</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <StatusBadge value={order.order_status} />
                    {canCancel && remainingItems.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setShowCancellation((value) => !value);
                                setShowForm(false);
                            }}
                            className="h-9 rounded-lg border border-rose-200 px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                        >
                            {showCancellation ? "Close" : "Cancel items"}
                        </button>
                    )}
                    {canCreate && (
                        <button
                            type="button"
                            title="Create a shipment"
                            onClick={() => {
                                setShowForm((value) => !value);
                                setShowCancellation(false);
                            }}
                            className="h-9 rounded-lg bg-blue-600 px-3 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                            {showForm ? "Close" : singleItem ? "Process order" : "Create shipment"}
                        </button>
                    )}
                </div>
            </header>

            {order.order_status === "pending" && (
                <p className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 md:m-5">
                    Confirm this order before preparing its shipment.
                </p>
            )}

            {showCancellation && canCancel && remainingItems.length > 0 && (
                <ItemCancellationForm
                    order={order}
                    items={remainingItems}
                    onClose={() => setShowCancellation(false)}
                    onChanged={onChanged}
                />
            )}

            {showForm && canCreate && (
                <div className="border-b border-slate-200 bg-slate-50/70 p-4 md:p-5">
                    <div className="grid gap-3 md:grid-cols-3">
                        <label className="text-sm font-semibold text-slate-700">
                            Shipment action
                            <select
                                value={status}
                                onChange={(event) => setStatus(event.target.value)}
                                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500"
                            >
                                <option value="processing">Start processing</option>
                                <option value="ready_to_ship">Mark ready to ship</option>
                                <option value="shipped">Ship now</option>
                                {(order.couriers || []).map(({ key, name }) => (
                                    <option key={key} value={`courier:${key}`}>Send with {name}</option>
                                ))}
                            </select>
                        </label>
                        {courier ? (
                            <p className="self-end text-sm leading-5 text-slate-500 md:col-span-2">
                                Books the parcel with {courier.name}. The tracking number and the cash to collect are filled in for you.
                            </p>
                        ) : (
                            <>
                                <Field label="Courier" value={courierName} onChange={setCourierName} placeholder="e.g. DHL" />
                                <Field label="Tracking number" value={trackingNumber} onChange={setTrackingNumber} placeholder="Optional" />
                            </>
                        )}
                    </div>

                    <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
                        {remainingItems.map((item) => {
                            const quantity = Number(selected[item.id] || 0);
                            return (
                                <label key={item.id} className="flex items-center gap-3 border-b border-slate-100 p-3 last:border-0">
                                    {!singleItem && (
                                        <input
                                            type="checkbox"
                                            checked={quantity > 0}
                                            onChange={(event) =>
                                                setSelected((current) => ({
                                                    ...current,
                                                    [item.id]: event.target.checked
                                                        ? Number(item.remaining_quantity)
                                                        : 0,
                                                }))
                                            }
                                            className="size-4 rounded text-blue-600"
                                        />
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-slate-800">{item.product_name}</p>
                                        <p className="text-xs text-slate-500">
                                            {item.seller ? `${item.seller} · ` : ""}
                                            {singleItem && Number(item.remaining_quantity) === 1
                                                ? "1 item will be included"
                                                : `${item.remaining_quantity} available`}
                                        </p>
                                    </div>
                                    {(!singleItem || Number(item.remaining_quantity) > 1) && (
                                        <input
                                            type="number"
                                            min="1"
                                            max={item.remaining_quantity}
                                            disabled={quantity === 0}
                                            value={quantity || ""}
                                            onChange={(event) =>
                                                setSelected((current) => ({
                                                    ...current,
                                                    [item.id]: Math.min(
                                                        Number(item.remaining_quantity),
                                                        Math.max(1, Number(event.target.value))
                                                    ),
                                                }))
                                            }
                                            aria-label={`Quantity for ${item.product_name}`}
                                            className="h-9 w-20 rounded-lg border border-slate-200 px-3 text-center outline-none focus:border-blue-500 disabled:bg-slate-100"
                                        />
                                    )}
                                </label>
                            );
                        })}
                    </div>
                    <div className="mt-4 flex justify-end">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={createShipment}
                            className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                        >
                            <Send className="size-4" />{" "}
                            {saving
                                ? "Saving..."
                                : courier
                                  ? `Send with ${courier.name}`
                                  : status === "shipped"
                                  ? singleItem
                                      ? "Ship order"
                                      : "Ship selected items"
                                  : status === "ready_to_ship"
                                    ? singleItem
                                        ? "Mark order ready"
                                        : "Mark selected items ready"
                                    : singleItem
                                      ? "Start processing"
                                      : "Start processing selected items"}
                        </button>
                    </div>
                </div>
            )}

            <div className="divide-y divide-slate-100">
                {(order.shipments || []).length ? (
                    order.shipments.map((shipment) => (
                        <article key={shipment.id} className="p-4 md:p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="font-bold text-slate-900">{shipment.shipment_number}</p>
                                        <StatusBadge value={shipment.status} />
                                    </div>
                                    <p className="mt-1 text-xs text-slate-500">
                                        {(shipment.items || []).map((item) => `${item.product_name || "Item"} × ${item.quantity}`).join(", ")}
                                    </p>
                                    {(shipment.courier_name || shipment.tracking_number) && (
                                        <p className="mt-2 text-sm text-slate-600">
                                            {shipment.courier_name || "Courier not set"}
                                            {shipment.tracking_number ? ` · ${shipment.tracking_number}` : ""}
                                        </p>
                                    )}
                                    <ShipmentCourier order={order} shipment={shipment} canEdit={canEdit} onChanged={onChanged} />
                                </div>
                                {canEdit && ["processing", "ready_to_ship"].includes(shipment.status) && (
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => updateShipment(shipment, "cancelled")}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                        >
                                            <XCircle className="size-3.5" /> Cancel
                                        </button>
                                        <ActionButton
                                            disabled={saving}
                                            onClick={() =>
                                                updateShipment(
                                                    shipment,
                                                    shipment.status === "processing"
                                                        ? "ready_to_ship"
                                                        : "shipped"
                                                )
                                            }
                                            icon={shipment.status === "processing" ? PackageCheck : Truck}
                                        >
                                            {shipment.status === "processing"
                                                ? "Mark ready"
                                                : "Mark shipped"}
                                        </ActionButton>
                                    </div>
                                )}
                                {canEdit && shipment.status === "shipped" && shipment.courier_state === "returned" && (
                                    <ActionButton disabled={saving} onClick={() => updateShipment(shipment, "cancelled")} icon={PackageCheck}>
                                        Parcel is back
                                    </ActionButton>
                                )}
                                {canEdit && shipment.status === "shipped" && shipment.courier_state !== "returned" && (
                                    <ActionButton disabled={saving} onClick={() => updateShipment(shipment, "delivered")} icon={CheckCircle2}>
                                        Mark delivered
                                    </ActionButton>
                                )}
                            </div>
                        </article>
                    ))
                ) : (
                    <div className="p-8 text-center">
                        <PackageCheck className="mx-auto size-8 text-slate-300" />
                        <p className="mt-2 text-sm font-semibold text-slate-700">No shipments yet</p>
                        <p className="mt-1 text-xs text-slate-500">Shipment history will appear here.</p>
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

function StatusBadge({ value }) {
    return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone[value] || statusTone.unfulfilled}`}>{formatOrderStatus(value)}</span>;
}

function Field({ label, value, onChange, placeholder }) {
    return (
        <label className="text-sm font-semibold text-slate-700">
            {label}
            <input
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500"
            />
        </label>
    );
}

/** Shows a spinner on the clicked button until its (async) action finishes, so it can't be sent twice. */
function ActionButton({ icon: Icon, children, onClick, disabled, ...props }) {
    const [pending, setPending] = useState(false);
    const click = async (event) => {
        if (pending) return;
        setPending(true);
        try {
            await onClick?.(event);
        } finally {
            setPending(false);
        }
    };

    return (
        <button
            type="button"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            disabled={disabled || pending}
            aria-busy={pending}
            onClick={click}
            {...props}
        >
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />} {children}
        </button>
    );
}

const cancellationReasons = [
    "Customer changed their mind",
    "Customer requested a quantity change",
    "Item is unavailable",
    "Pricing or order entry correction",
    "Other",
];

function ItemCancellationForm({ order, items, onClose, onChanged }) {
    const [selected, setSelected] = useState({});
    const [reason, setReason] = useState(cancellationReasons[0]);
    const [saving, setSaving] = useState(false);

    const selectedLines = items
        .filter((item) => Number(selected[item.id]) > 0)
        .map((item) => ({
            order_item_id: item.id,
            quantity: Number(selected[item.id]),
        }));
    const adjustment = items.reduce(
        (total, item) => total + Number(item.unit_price || 0) * Number(selected[item.id] || 0),
        0
    );

    const submit = async () => {
        if (!selectedLines.length) {
            toastNotify.error("Select at least one item to cancel.");
            return;
        }

        setSaving(true);
        try {
            const { data } = await ecommerceOrderService.cancelItems(order.id, {
                reason,
                items: selectedLines,
            });
            toastNotify.success(data.message || "Order items updated.");
            onClose();
            await onChanged?.(data.data);
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="border-b border-slate-200 bg-rose-50/40 p-4 md:p-5">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h3 className="flex items-center gap-2 font-bold text-slate-900">
                        <Ban className="size-4 text-rose-600" /> Cancel unfulfilled items
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                        Stock and balances update automatically. Shipped or allocated quantities cannot be selected.
                    </p>
                </div>
                <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-white" aria-label="Close item cancellation">
                    <X className="size-4" />
                </button>
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {items.map((item) => {
                    const quantity = Number(selected[item.id] || 0);
                    return (
                        <label key={item.id} className="flex items-center gap-3 border-b border-slate-100 p-3 last:border-0">
                            <input
                                type="checkbox"
                                checked={quantity > 0}
                                onChange={(event) => setSelected((current) => ({
                                    ...current,
                                    [item.id]: event.target.checked ? Number(item.remaining_quantity) : 0,
                                }))}
                                className="size-4 rounded text-rose-600"
                            />
                            <span className="min-w-0 flex-1">
                                <strong className="block truncate text-sm text-slate-800">{item.product_name}</strong>
                                <span className="text-xs text-slate-500">
                                    {item.remaining_quantity} available
                                    {Number(item.cancelled_quantity) > 0 ? ` · ${item.cancelled_quantity} already cancelled` : ""}
                                </span>
                            </span>
                            <input
                                type="number"
                                min="1"
                                max={item.remaining_quantity}
                                disabled={!quantity}
                                value={quantity || ""}
                                onChange={(event) => setSelected((current) => ({
                                    ...current,
                                    [item.id]: Math.min(
                                        Number(item.remaining_quantity),
                                        Math.max(1, Number(event.target.value))
                                    ),
                                }))}
                                aria-label={`Cancellation quantity for ${item.product_name}`}
                                className="h-9 w-20 rounded-lg border border-slate-200 px-2 text-center outline-none focus:border-rose-400 disabled:bg-slate-100"
                            />
                        </label>
                    );
                })}
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
                <label className="text-sm font-semibold text-slate-700">
                    Reason
                    <select value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal outline-none focus:border-rose-400">
                        {cancellationReasons.map((item) => <option key={item}>{item}</option>)}
                    </select>
                </label>
                <div className="flex flex-wrap items-center justify-end gap-3">
                    {adjustment > 0 && (
                        <p className="text-right text-xs text-slate-500">
                            Items adjustment<br />
                            <strong className="text-sm text-slate-900">
                                {formatCurrency(adjustment, order.currency)}
                            </strong>
                        </p>
                    )}
                    <button type="button" disabled={saving || !selectedLines.length} onClick={submit} className="h-10 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50">
                        {saving ? "Updating..." : "Apply adjustment"}
                    </button>
                </div>
            </div>
            {["paid", "partial"].includes(order.payment_status) && (
                <p className={`mt-3 rounded-lg border px-3 py-2 text-xs leading-5 ${order.has_refundable_gateway_payment ? "border-amber-200 bg-amber-50 text-amber-800" : "border-blue-100 bg-blue-50 text-blue-700"}`}>
                    {order.has_refundable_gateway_payment
                        ? "Online payment detected. If this adjustment creates a refund, refund it from the Payments tab first, then apply the adjustment. Provider refunds are never marked completed automatically."
                        : "If received payments exceed the new order total, the excess is recorded as a refund to the original payment method."}
                </p>
            )}
        </div>
    );
}
