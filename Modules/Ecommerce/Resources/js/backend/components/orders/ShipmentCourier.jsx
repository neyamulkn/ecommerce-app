import { ExternalLink, Loader2, RefreshCw, Send } from "lucide-react";
import { useState } from "react";

import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceCourierService } from "../../services/ecommerceCourierService";
import CourierStateBadge from "./CourierStateBadge";

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
    error.response?.data?.message ||
    "The courier could not be reached.";

/** Sends one shipment to a courier add-on, then shows what the courier says about it. */
export default function ShipmentCourier({ order, shipment, canEdit, onChanged }) {
    const couriers = order.couriers || [];
    const [courier, setCourier] = useState(shipment.courier_provider || couriers[0]?.key || "");
    const [cash, setCash] = useState(String(shipment.cash_to_collect ?? ""));
    const [busy, setBusy] = useState(false);
    const canSend = canEdit && shipment.can_send && couriers.length > 0;

    const run = async (request) => {
        setBusy(true);
        try {
            const { data } = await request();
            toastNotify.success(data.message);
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setBusy(false);
            // Also after a failure: the courier's reason is saved on the shipment.
            await onChanged();
        }
    };

    if (!shipment.courier_provider && !canSend && !shipment.courier_error) return null;

    return (
        <div className="mt-3 space-y-2 text-sm">
            {shipment.courier_state ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
                    <CourierStateBadge state={shipment.courier_state} status={shipment.courier_status} />
                    {Number(shipment.cod_amount) > 0 && shipment.courier_state !== "returned" ? (
                        <span>
                            {shipment.cod_received_at ? "Cash received" : "Cash to collect"}:{" "}
                            <strong>{formatCurrency(shipment.cod_amount, order.currency)}</strong>
                        </span>
                    ) : null}
                    {shipment.tracking_url ? (
                        <a href={shipment.tracking_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline">
                            Track <ExternalLink className="size-3.5" />
                        </a>
                    ) : null}
                    {canEdit && couriers.some(({ key }) => key === shipment.courier_provider) ? (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(() => ecommerceCourierService.refresh(order.id, shipment.id))}
                            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline disabled:opacity-60"
                        >
                            <RefreshCw className={`size-3.5 ${busy ? "animate-spin" : ""}`} /> Check status
                        </button>
                    ) : null}
                    {shipment.courier_checked_at ? (
                        <span className="text-xs text-slate-400">Checked {formatDateTime(shipment.courier_checked_at)}</span>
                    ) : null}
                </div>
            ) : null}
            {shipment.courier_error ? <p className="text-xs text-rose-600">{shipment.courier_error}</p> : null}
            {canSend ? (
                <div className="flex flex-wrap items-end gap-2">
                    {couriers.length > 1 ? (
                        <label className="text-xs font-semibold text-slate-600">
                            Courier
                            <select
                                value={courier}
                                onChange={(event) => setCourier(event.target.value)}
                                className="mt-1 block h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-normal"
                            >
                                {couriers.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
                            </select>
                        </label>
                    ) : null}
                    <label className="text-xs font-semibold text-slate-600">
                        Cash to collect ({order.currency})
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={cash}
                            onChange={(event) => setCash(event.target.value)}
                            className="mt-1 block h-9 w-36 rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-blue-500"
                        />
                    </label>
                    <button
                        type="button"
                        disabled={busy || !courier}
                        onClick={() =>
                            run(() =>
                                ecommerceCourierService.send(order.id, shipment.id, {
                                    courier,
                                    cod_amount: cash === "" ? null : Number(cash),
                                })
                            )
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Send to{" "}
                        {couriers.find(({ key }) => key === courier)?.name || "courier"}
                    </button>
                </div>
            ) : null}
        </div>
    );
}
