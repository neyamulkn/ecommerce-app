import { ExternalLink, RefreshCw, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@backend/components/ui/sheet";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceOrderService } from "../../services/ecommerceOrderService";
import QuickOrderContent from "./quick-order/QuickOrderContent";
import OrderCancellationDialog from "../../pages/orders/details/OrderCancellationDialog";

const workflowStatuses = [
    { value: "pending", label: "Pending" },
    { value: "confirmed", label: "Confirmed" },
    { value: "completed", label: "Delivered" },
];

function availableStatuses(order, canEdit, canCancel) {
    const current = workflowStatuses.find((status) => status.value === order.order_status) || {
        value: order.order_status,
        label: order.order_status.replaceAll("_", " "),
    };
    const options = [current];

    if (canEdit && order.order_status === "pending") {
        options.push({ value: "confirmed", label: "Confirmed" });
    }
    if (
        canCancel &&
        !["paid", "partial"].includes(order.payment_status) &&
        !["partially_shipped", "shipped", "completed", "partially_returned", "returned", "cancelled"].includes(
            order.order_status
        )
    ) {
        options.push({ value: "cancelled", label: "Cancelled" });
    }

    return options;
}

export default function QuickOrderDrawer({
    open,
    orderId,
    canEdit,
    canCancel,
    onClose,
    onStatusChange,
    onViewFull,
}) {
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [cancellationOpen, setCancellationOpen] = useState(false);

    useEffect(() => {
        if (!open || !orderId) return;
        let active = true;
        setLoading(true);
        setOrder(null);
        ecommerceOrderService
            .quickShow(orderId)
            .then(({ data }) => active && setOrder(data.data))
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Unable to load this order.")
            )
            .finally(() => active && setLoading(false));

        return () => {
            active = false;
        };
    }, [open, orderId]);

    const changeStatus = async (status, note = null) => {
        if (!order || updating) return;
        if (status === "cancelled" && !note) {
            setCancellationOpen(true);
            return;
        }
        setUpdating(true);
        try {
            const updated = await onStatusChange(order, status, note);
            if (updated) {
                setOrder(updated);
                setCancellationOpen(false);
            }
        } finally {
            setUpdating(false);
        }
    };

    return (
        <>
        <Sheet open={open} onOpenChange={(value) => !value && onClose()}>
            <SheetContent
                side="right"
                className="h-screen w-[min(680px,100vw)] max-w-full gap-0 overflow-hidden p-0 sm:max-w-none"
                onOpenAutoFocus={(event) => event.preventDefault()}
            >
                <SheetHeader className="shrink-0 border-b border-slate-200 bg-white px-5 py-4 pr-12">
                    <SheetTitle className="sr-only">Quick order review</SheetTitle>
                    <div className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                            <ShoppingBag size={19} />
                        </span>
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Quick order review
                            </p>
                            <p className="truncate font-bold text-slate-900">
                                {order?.order_number || "Loading order..."}
                            </p>
                        </div>
                    </div>
                </SheetHeader>

                <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-5">
                    {loading ? (
                        <DrawerSkeleton />
                    ) : order ? (
                        <QuickOrderContent order={order} />
                    ) : (
                        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
                            Order details could not be loaded.
                        </div>
                    )}
                </div>

                {order && (
                    <DrawerActions
                        order={order}
                        canEdit={canEdit}
                        canCancel={canCancel}
                        updating={updating}
                        onClose={onClose}
                        onChangeStatus={changeStatus}
                        onViewFull={onViewFull}
                    />
                )}
            </SheetContent>
        </Sheet>
        <OrderCancellationDialog
            open={cancellationOpen}
            orderNumber={order?.order_number}
            saving={updating}
            onClose={() => setCancellationOpen(false)}
            onConfirm={(reason) => changeStatus("cancelled", reason)}
        />
        </>
    );
}

function DrawerActions({
    order,
    canEdit,
    canCancel,
    updating,
    onClose,
    onChangeStatus,
    onViewFull,
}) {
    const statusOptions = availableStatuses(order, canEdit, canCancel);
    const canChangeStatus = statusOptions.length > 1;

    return (
        <footer className="shrink-0 border-t border-slate-200 bg-white p-4 sm:p-5">
            {canChangeStatus && (
                <label className="mb-3 block">
                    <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Order status</span>
                        {updating && (
                            <span className="flex items-center gap-1 text-blue-600">
                                <RefreshCw className="size-3 animate-spin" /> Updating...
                            </span>
                        )}
                    </span>
                    <select
                        value={order.order_status}
                        disabled={updating}
                        onChange={(event) => onChangeStatus(event.target.value)}
                        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                    >
                        {statusOptions.map((status) => (
                            <option key={status.value} value={status.value}>
                                {status.label}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            <div className="grid grid-cols-2 gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                    Close
                </button>
                <button
                    type="button"
                    onClick={() => onViewFull(order.id)}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                >
                    <ExternalLink size={16} /> View full order
                </button>
            </div>
        </footer>
    );
}

function DrawerSkeleton() {
    return (
        <div className="space-y-4">
            {[150, 110, 260, 140].map((height) => (
                <div
                    key={height}
                    style={{ height }}
                    className="animate-pulse rounded-2xl bg-slate-200/70"
                />
            ))}
        </div>
    );
}
