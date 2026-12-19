import { useEffect, useState } from "react";
import BundleItemSummary from "../../../../Ecommerce/Resources/js/components/bundles/BundleItemSummary";

import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";
import useSellerDateTime from "./useSellerDateTime";

const emptyFilters = { search: "", status: "", payment_status: "", date_from: "", date_to: "" };
const statusOptions = [
    "pending",
    "confirmed",
    "processing",
    "ready_to_ship",
    "shipped",
    "completed",
    "cancelled",
].map((value) => ({
    value,
    label: value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
}));
const paymentOptions = ["unpaid", "partial", "paid", "refunded"].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
}));

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Unable to load orders.";

const money = (value, currency = null) => formatCurrency(value, currency);

function StatusBadge({ value }) {
    const color =
        value === "completed" || value === "paid"
            ? "bg-emerald-50 text-emerald-700"
            : value === "cancelled" || value === "refunded"
              ? "bg-red-50 text-red-700"
              : value === "unpaid"
                ? "bg-amber-50 text-amber-700"
                : "bg-blue-50 text-blue-700";

    return (
        <span
            className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold capitalize ${color}`}
        >
            {String(value || "—").replaceAll("_", " ")}
        </span>
    );
}

const nextShipmentStatus = {
    processing: "ready_to_ship",
    ready_to_ship: "shipped",
    shipped: "delivered",
};

function FulfillmentPanel({ order, canManage, saving, error, onCreate, onAdvance }) {
    const [form, setForm] = useState({
        status: "processing",
        courier_name: "",
        tracking_number: "",
        tracking_url: "",
        note: "",
    });
    const shipment = order.shipments?.[0];

    if (shipment) {
        const nextStatus = nextShipmentStatus[shipment.status];
        const canUpdate = order.can_manage_fulfillment && canManage;
        return (
            <section className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h3 className="font-semibold text-slate-900">Delivery package</h3>
                        <p className="mt-1 text-sm text-slate-600">
                            {shipment.shipment_number} ·{" "}
                            {shipment.courier_name || "Courier not set"}
                        </p>
                        {shipment.tracking_number ? (
                            <p className="mt-1 text-xs text-slate-500">
                                Tracking: {shipment.tracking_number}
                            </p>
                        ) : null}
                    </div>
                    <StatusBadge value={shipment.status} />
                </div>
                {nextStatus && canUpdate ? (
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => onAdvance(shipment.id, nextStatus)}
                        className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    >
                        {saving ? "Updating..." : `Mark as ${nextStatus.replaceAll("_", " ")}`}
                    </button>
                ) : null}
                {!canUpdate ? (
                    <p className="mt-3 text-xs text-slate-500">
                        {order.can_manage_fulfillment
                            ? "Your role can view this package but cannot update it."
                            : "Delivery is managed by the store admin."}
                    </p>
                ) : null}
                {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
            </section>
        );
    }

    if (!order.can_manage_fulfillment) {
        return (
            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-semibold text-slate-900">Delivery</h3>
                <p className="mt-1 text-sm text-slate-500">
                    Delivery is managed by the store admin.
                </p>
            </section>
        );
    }

    if (!canManage) {
        return (
            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-semibold text-slate-900">Delivery</h3>
                <p className="mt-1 text-sm text-slate-500">
                    You can view delivery progress, but your role cannot update it.
                </p>
            </section>
        );
    }

    return (
        <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-900">Prepare delivery</h3>
            <p className="mt-1 text-sm text-slate-500">
                One package will include all available items from your store.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                    Courier
                    <input
                        value={form.courier_name}
                        onChange={(event) =>
                            setForm((current) => ({ ...current, courier_name: event.target.value }))
                        }
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                        placeholder="e.g. Pathao"
                    />
                </label>
                <label className="text-sm font-medium text-slate-700">
                    Tracking number
                    <input
                        value={form.tracking_number}
                        onChange={(event) =>
                            setForm((current) => ({
                                ...current,
                                tracking_number: event.target.value,
                            }))
                        }
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-blue-500"
                    />
                </label>
            </div>
            <button
                type="button"
                disabled={saving}
                onClick={() => onCreate(form)}
                className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
                {saving ? "Preparing..." : "Prepare package"}
            </button>
            {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        </section>
    );
}

function ItemCancellationPanel({ order, canManage, saving, error, onCancel }) {
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState("Item is unavailable");
    const [selected, setSelected] = useState({});
    const items = (order.items || []).filter((item) => Number(item.active_quantity) > 0);
    const lines = items
        .filter((item) => Number(selected[item.id]) > 0)
        .map((item) => ({ order_item_id: item.id, quantity: Number(selected[item.id]) }));

    if (
        !canManage ||
        !items.length ||
        order.status === "cancelled" ||
        order.shipments?.some((shipment) => shipment.status !== "cancelled")
    ) {
        return null;
    }

    const submit = async () => {
        if (!lines.length) return;
        const succeeded = await onCancel({ reason, items: lines });
        if (!succeeded) return;
        setSelected({});
        setOpen(false);
    };

    return (
        <section className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-semibold text-slate-900">Unavailable items</h3>
                    <p className="mt-1 text-xs text-slate-500">
                        Cancel only products from your store before delivery preparation.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setOpen((current) => !current)}
                    className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-semibold text-rose-700"
                >
                    {open ? "Close" : "Cancel items"}
                </button>
            </div>
            {open ? (
                <div className="mt-4 space-y-3">
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                        {items.map((item) => {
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
                                        <strong className="block truncate text-sm">{item.product_name}</strong>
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
                    <label className="block text-sm font-medium text-slate-700">
                        Reason
                        <input
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                            maxLength={500}
                            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"
                        />
                    </label>
                    {error ? <p className="text-sm text-red-700">{error}</p> : null}
                    <button
                        type="button"
                        disabled={saving || !lines.length || reason.trim().length < 3}
                        onClick={submit}
                        className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    >
                        {saving ? "Cancelling..." : "Cancel selected"}
                    </button>
                </div>
            ) : null}
        </section>
    );
}

function OrderDetails({
    order,
    loading,
    saving,
    fulfillmentError,
    canManage,
    onCreateShipment,
    onAdvanceShipment,
    cancellationSaving,
    cancellationError,
    onCancelItems,
    onClose,
}) {
    return (
        <CommonModal
            isOpen={Boolean(order) || loading}
            onClose={onClose}
            title={order ? `Order ${order.order_number}` : "Order details"}
            width="max-w-4xl"
            height="max-h-[82vh]"
            footer={
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold"
                >
                    Close
                </button>
            }
        >
            {loading ? (
                <p className="py-10 text-center text-sm text-slate-500">Loading order...</p>
            ) : null}
            {order && !loading ? (
                <div className="space-y-5 pt-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Seller order</p>
                            <p className="mt-1 font-semibold">{order.seller_order_number}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Status</p>
                            <div className="mt-1">
                                <StatusBadge value={order.status} />
                            </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Payment</p>
                            <div className="mt-1">
                                <StatusBadge value={order.payment_status} />
                            </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Your total</p>
                            <p className="mt-1 font-semibold">
                                {money(order.grand_total, order.currency)}
                            </p>
                            {Number(order.shipping_earning) > 0 ? (
                                <p className="text-xs text-slate-500">
                                    + {money(order.shipping_earning, order.currency)} delivery
                                </p>
                            ) : null}
                        </div>
                    </div>
                    <section className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
                        <div>
                            <h3 className="font-semibold text-slate-900">Customer</h3>
                            <p className="mt-2 text-sm">{order.customer?.name || "—"}</p>
                            <p className="text-sm text-slate-500">{order.customer?.email || "—"}</p>
                            <p className="text-sm text-slate-500">{order.customer?.phone || "—"}</p>
                        </div>
                        <div>
                            <h3 className="font-semibold text-slate-900">Shipping address</h3>
                            <p className="mt-2 text-sm text-slate-600">
                                {Object.values(order.customer?.shipping_address || {})
                                    .filter(Boolean)
                                    .join(", ") || "No shipping address"}
                            </p>
                        </div>
                    </section>
                    <FulfillmentPanel
                        order={order}
                        canManage={canManage}
                        saving={saving}
                        error={fulfillmentError}
                        onCreate={onCreateShipment}
                        onAdvance={onAdvanceShipment}
                    />
                    <ItemCancellationPanel
                        order={order}
                        canManage={canManage}
                        saving={cancellationSaving}
                        error={cancellationError}
                        onCancel={onCancelItems}
                    />
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="min-w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Product</th>
                                    <th className="px-4 py-3">Qty</th>
                                    <th className="px-4 py-3">Unit price</th>
                                    <th className="px-4 py-3 text-right">Total</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {(order.items || []).map((item) => (
                                    <tr key={item.id}>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-3">
                                                {item.image ? (
                                                    <img
                                                        src={item.image}
                                                        alt=""
                                                        className="size-10 rounded-lg object-cover"
                                                    />
                                                ) : (
                                                    <span className="size-10 rounded-lg bg-slate-100" />
                                                )}
                                                <div>
                                                    <p className="font-semibold text-slate-900">
                                                        {item.product_name}
                                                    </p>
                                                    <BundleItemSummary bundle={item.pricing_snapshot?.bundle} />
                                                    <p className="text-xs text-slate-500">
                                                        {item.sku || "No SKU"}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            {item.active_quantity}
                                            {Number(item.cancelled_quantity) > 0 ? (
                                                <span className="block text-xs text-rose-600">
                                                    {item.cancelled_quantity} cancelled
                                                </span>
                                            ) : null}
                                        </td>
                                        <td className="px-4 py-3">
                                            {money(item.unit_price, order.currency)}
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold">
                                            {money(item.active_line_total, order.currency)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : null}
        </CommonModal>
    );
}

export default function SellerOrders() {
    const can = useSellerCan();
    const { formatDateTime } = useSellerDateTime();
    const dateTime = (value) => (value ? formatDateTime(value) : "—");
    const [filters, setFilters] = useState(emptyFilters);
    const [query, setQuery] = useState(emptyFilters);
    const [cursor, setCursor] = useState(null);
    const [orders, setOrders] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selected, setSelected] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [fulfillmentSaving, setFulfillmentSaving] = useState(false);
    const [fulfillmentError, setFulfillmentError] = useState("");
    const [cancellationSaving, setCancellationSaving] = useState(false);
    const [cancellationError, setCancellationError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerApi
            .orders({ ...query, cursor, per_page: 20 })
            .then(({ data }) => {
                if (!active) return;
                setOrders(data.data || []);
                setMeta(data.meta || {});
            })
            .catch((requestError) => active && setError(errorMessage(requestError)))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [query, cursor]);

    const show = async (order) => {
        setSelected(order);
        setDetailsLoading(true);
        try {
            const { data } = await sellerApi.order(order.id);
            setSelected(data.data);
        } catch (requestError) {
            setError(errorMessage(requestError));
            setSelected(null);
        } finally {
            setDetailsLoading(false);
        }
    };

    const replaceOrder = (updated) => {
        setSelected(updated);
        setOrders((current) =>
            current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
        );
    };

    const createShipment = async (form) => {
        setFulfillmentSaving(true);
        setFulfillmentError("");
        try {
            const { data } = await sellerApi.createOrderShipment(selected.id, form);
            replaceOrder(data.data);
        } catch (requestError) {
            setFulfillmentError(errorMessage(requestError));
        } finally {
            setFulfillmentSaving(false);
        }
    };

    const advanceShipment = async (shipmentId, status) => {
        setFulfillmentSaving(true);
        setFulfillmentError("");
        try {
            const { data } = await sellerApi.updateOrderShipment(selected.id, shipmentId, status);
            replaceOrder(data.data);
        } catch (requestError) {
            setFulfillmentError(errorMessage(requestError));
        } finally {
            setFulfillmentSaving(false);
        }
    };

    const cancelItems = async (payload) => {
        setCancellationSaving(true);
        setCancellationError("");
        try {
            const { data } = await sellerApi.cancelOrderItems(selected.id, payload);
            replaceOrder(data.data);
            return true;
        } catch (requestError) {
            setCancellationError(errorMessage(requestError));
            return false;
        } finally {
            setCancellationSaving(false);
        }
    };

    return (
        <section className="space-y-5">
            <div>
                <h1 className="text-2xl font-bold text-slate-950">Orders</h1>
                <p className="mt-1 text-sm text-slate-500">
                    View only the products and totals belonging to your store.
                </p>
            </div>
            <DataTableFilters
                variant="dropdown"
                title="Order list"
                filters={filters}
                setFilters={setFilters}
                onSearch={() => {
                    setCursor(null);
                    setQuery({ ...filters });
                }}
                onReset={() => {
                    setFilters(emptyFilters);
                    setQuery(emptyFilters);
                    setCursor(null);
                }}
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: "Search order or customer",
                        showInToolbar: true,
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Order status",
                        options: statusOptions,
                    },
                    {
                        name: "payment_status",
                        type: "select",
                        label: "Payment status",
                        options: paymentOptions,
                    },
                    { name: "date_from", type: "date", label: "From" },
                    { name: "date_to", type: "date", label: "To" },
                ]}
            />
            {error ? (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </p>
            ) : null}
            <div className="data-table-shell overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Order</th>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Items</th>
                            <th className="px-4 py-3">Your total</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Payment</th>
                            <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {orders.map((order) => (
                            <tr key={order.id}>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-900">
                                        {order.order_number}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {dateTime(order.placed_at)}
                                    </p>
                                </td>
                                <td className="px-4 py-3">{order.customer?.name || "Guest"}</td>
                                <td className="px-4 py-3">
                                    {order.item_count} lines / {order.quantity_total} units
                                </td>
                                <td className="px-4 py-3 font-semibold">
                                    {money(order.grand_total, order.currency)}
                                </td>
                                <td className="px-4 py-3">
                                    <StatusBadge value={order.status} />
                                </td>
                                <td className="px-4 py-3">
                                    <StatusBadge value={order.payment_status} />
                                </td>
                                <td className="px-4 py-3 text-right">
                                    <button
                                        type="button"
                                        onClick={() => show(order)}
                                        className="font-semibold text-blue-700 hover:underline"
                                    >
                                        View
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!orders.length && !loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                        No seller orders found.
                    </p>
                ) : null}
                <DataTablePagination
                    meta={meta}
                    cursor={cursor}
                    setCursor={setCursor}
                    loading={loading}
                />
            </div>
            {loading ? <p className="text-sm text-slate-500">Loading orders...</p> : null}
            <OrderDetails
                order={selected}
                loading={detailsLoading}
                saving={fulfillmentSaving}
                fulfillmentError={fulfillmentError}
                canManage={can("seller-orders-manage")}
                onCreateShipment={createShipment}
                onAdvanceShipment={advanceShipment}
                cancellationSaving={cancellationSaving}
                cancellationError={cancellationError}
                onCancelItems={cancelItems}
                onClose={() => {
                    setSelected(null);
                    setDetailsLoading(false);
                    setFulfillmentError("");
                    setCancellationError("");
                }}
            />
        </section>
    );
}
