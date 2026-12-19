import { useEffect, useState } from "react";
import { Truck } from "lucide-react";

import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";

const fields = [
    ["base_charge", "Charge"],
    ["included_weight", "Up to (kg)"],
    ["extra_charge", "Each extra kg"],
    ["free_over", "Free from"],
    ["min_days", "Earliest (days)"],
    ["max_days", "Latest (days)"],
];
const optional = ["free_over", "min_days", "max_days"];

const messageFrom = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Could not save your delivery rates.";

const toRows = (zones) =>
    zones.map((zone) => ({
        zone_id: zone.id,
        use_store_rate: !zone.own_rate,
        ...(zone.own_rate || zone.store_rate),
    }));

/** The delivery charges of this shop's parcels, per store zone. Hidden when they do not apply. */
export default function SellerDeliveryRates() {
    const editable = useSellerCan()("seller-settings-manage");
    const [data, setData] = useState(null);
    const [rows, setRows] = useState([]);
    const [saving, setSaving] = useState(false);
    const [status, setStatus] = useState(null);

    const show = (next) => {
        setRows(toRows(next.zones));
        setData(next);
    };
    useEffect(() => {
        sellerApi
            .deliveryRates()
            .then((response) => show(response.data.data))
            .catch(() => {});
    }, []);
    if (!data?.zones.length || !data.separate_parcels) return null;

    const canSet = editable && data.can_set_rates;
    const change = (zoneId, key, value) =>
        setRows((current) =>
            current.map((row) => (row.zone_id === zoneId ? { ...row, [key]: value } : row))
        );
    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setStatus(null);
        try {
            const response = await sellerApi.saveDeliveryRates(
                rows.map((row) => ({
                    ...row,
                    ...Object.fromEntries(
                        optional.map((key) => [key, row[key] === "" ? null : row[key]])
                    ),
                }))
            );
            show(response.data.data);
            setStatus({ text: response.data.message });
        } catch (error) {
            setStatus({ text: messageFrom(error), error: true });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form
            onSubmit={submit}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
            <div className="flex items-start gap-3 border-b border-slate-100 pb-5">
                <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
                    <Truck size={20} />
                </span>
                <div>
                    <h2 className="font-semibold text-slate-900">Delivery charges</h2>
                    <p className="mt-1 text-sm text-slate-500">
                        {data.can_set_rates
                            ? "Use the store's rate or set your own for each zone. "
                            : "The marketplace sets the delivery charges. "}
                        {data.receives_charges
                            ? "Delivery charges are added to your earnings once the parcel is delivered."
                            : "The marketplace keeps the delivery charge."}
                    </p>
                </div>
            </div>
            <div className="divide-y divide-slate-100">
                {data.zones.map((zone, index) => (
                    <ZoneRate
                        key={zone.id}
                        zone={zone}
                        row={rows[index]}
                        canChoose={data.can_set_rates}
                        disabled={!canSet}
                        onChange={(key, value) => change(zone.id, key, value)}
                    />
                ))}
            </div>
            {status ? (
                <p
                    role="status"
                    className={`text-sm ${status.error ? "text-red-600" : "text-emerald-700"}`}
                >
                    {status.text}
                </p>
            ) : null}
            {canSet ? (
                <div className="mt-2 flex justify-end border-t border-slate-100 pt-5">
                    <button
                        type="submit"
                        disabled={saving}
                        className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {saving ? "Saving..." : "Save delivery rates"}
                    </button>
                </div>
            ) : null}
        </form>
    );
}

function ZoneRate({ zone, row, canChoose, disabled, onChange }) {
    const { store_rate: storeRate } = zone;

    return (
        <fieldset disabled={disabled} className="py-4">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900">{zone.name}</h3>
                    <p className="line-clamp-1 text-xs text-slate-500">
                        {[...zone.areas, ...(zone.is_fallback ? ["Everywhere else"] : [])].join(", ")}
                    </p>
                </div>
                {canChoose ? (
                    <label className="flex shrink-0 items-center gap-2 text-sm font-medium text-slate-700">
                        <input
                            type="checkbox"
                            checked={!row.use_store_rate}
                            onChange={(event) => onChange("use_store_rate", !event.target.checked)}
                            className="size-5 rounded text-blue-600"
                        />
                        My own rate
                    </label>
                ) : null}
            </div>
            {row.use_store_rate || !canChoose ? (
                <p className="mt-2 text-sm text-slate-600">
                    {formatCurrency(storeRate.base_charge)} up to {Number(storeRate.included_weight)}{" "}
                    kg, then {formatCurrency(storeRate.extra_charge)} per kg
                </p>
            ) : (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {fields.map(([key, label]) => (
                        <label key={key} className="text-xs font-medium text-slate-600">
                            {label}
                            <input
                                type="number"
                                min="0"
                                step={key.endsWith("days") ? 1 : 0.01}
                                required={!optional.includes(key)}
                                value={row[key] ?? ""}
                                onChange={(event) => onChange(key, event.target.value)}
                                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-500"
                            />
                        </label>
                    ))}
                </div>
            )}
        </fieldset>
    );
}
