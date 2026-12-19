import { MapPinned, PackageCheck, Pencil, Plus, Trash2, Truck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@backend/components/ui/alert-dialog";
import useCan from "@backend/hooks/useCan";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceShippingService } from "../../services/ecommerceShippingService";
import ShippingOptions from "./components/ShippingOptions";
import ShippingZoneDialog from "./components/ShippingZoneDialog";

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Something went wrong. Please try again.";

const deliveryDays = ({ min_days: min, max_days: max }) => {
    if (min === null && max === null) return "Not shown";
    return min !== null && max !== null && min !== max
        ? `${min}–${max} days`
        : `${max ?? min} days`;
};

export default function EcommerceShipping() {
    const canEdit = useCan()("ecommerce-shipping-edit");
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);
    const [editing, setEditing] = useState(null);
    const [confirming, setConfirming] = useState(null);

    const load = useCallback(
        () =>
            ecommerceShippingService
                .show()
                .then(({ data: response }) => setData(response.data))
                .catch(() => setFailed(true)),
        []
    );
    useEffect(() => {
        load();
    }, [load]);

    const run = async (request) => {
        try {
            const { data: response } = await request();
            toastNotify.success(response.message);
            await load();
        } catch (error) {
            toastNotify.error(errorMessage(error));
        }
    };

    if (failed) {
        return (
            <p role="alert" className="p-6 text-sm text-red-600">
                Could not load the shipping settings.
            </p>
        );
    }
    if (!data) {
        return (
            <div className="animate-pulse space-y-5 p-6">
                <div className="h-24 rounded-2xl bg-slate-100" />
                <div className="h-80 rounded-2xl bg-slate-100" />
            </div>
        );
    }

    const { zones, products, options, areas } = data;

    return (
        <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
            <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                        <Truck size={22} />
                    </span>
                    <div>
                        <h1 className="text-2xl font-semibold text-slate-950">Shipping</h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Delivery charges by area, weight and size.
                        </p>
                    </div>
                </div>
                {canEdit ? (
                    <button
                        type="button"
                        onClick={() => setEditing({})}
                        className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700"
                    >
                        <Plus size={17} /> Add zone
                    </button>
                ) : null}
            </header>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 font-semibold text-slate-950">
                    <MapPinned size={19} className="text-blue-600" /> Delivery zones
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                    The closest match is used: a city&apos;s zone comes before its district&apos;s,
                    and a district&apos;s before its country&apos;s.
                </p>
                {zones.length ? (
                    <div className="mt-4 grid gap-3 lg:grid-cols-2">
                        {zones.map((zone) => (
                            <ZoneCard
                                key={zone.id}
                                zone={zone}
                                canEdit={canEdit}
                                onEdit={() => setEditing(zone)}
                                onDelete={() =>
                                    setConfirming({
                                        title: `Delete “${zone.name}”?`,
                                        text: "Its areas use their district's or country's zone instead. If none covers them, customers there can no longer order products priced by zone.",
                                        action: "Delete zone",
                                        request: () => ecommerceShippingService.deleteZone(zone.id),
                                    })
                                }
                            />
                        ))}
                    </div>
                ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                        No zones yet, so every product uses the shipping charge typed on the product
                        itself. Small shop? One zone for “Everywhere else” is enough.
                    </div>
                )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 font-semibold text-slate-950">
                    <PackageCheck size={19} className="text-blue-600" /> Products
                </h2>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <Fact label="Use zone rates" value={products.zone} />
                    <Fact label="Own fixed charge" value={products.fixed} />
                    <Fact label="Free delivery" value={products.free} />
                    <Fact label="Zone products without weight" value={products.without_weight} />
                </dl>
                {products.without_weight > 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                        Products without a weight or size pay only the first-kg charge. Add the
                        weight on the product to charge heavy ones correctly.
                    </p>
                ) : null}
                {canEdit && zones.length && products.fixed > 0 ? (
                    <button
                        type="button"
                        onClick={() =>
                            setConfirming({
                                title: "Use zone rates for fixed-charge products?",
                                text: `${products.fixed} product(s) with their own charge, also the ones set to 0, will be charged by zone and weight. Free products stay free. You can set a fixed charge again on each product.`,
                                action: "Use zone rates",
                                request: ecommerceShippingService.useZonesForProducts,
                            })
                        }
                        className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                    >
                        Switch all fixed-charge products to zone rates
                    </button>
                ) : null}
            </section>

            <ShippingOptions
                options={options}
                canEdit={canEdit}
                onSave={(next) => run(() => ecommerceShippingService.updateOptions(next))}
            />

            {editing ? (
                <ShippingZoneDialog
                    zone={editing}
                    zones={zones}
                    areas={areas}
                    onClose={() => setEditing(null)}
                    onSaved={load}
                />
            ) : null}

            <AlertDialog
                open={Boolean(confirming)}
                onOpenChange={(open) => !open && setConfirming(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{confirming?.title}</AlertDialogTitle>
                        <AlertDialogDescription>{confirming?.text}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => run(confirming.request)}>
                            {confirming?.action}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function ZoneCard({ zone, canEdit, onEdit, onDelete }) {
    const areas = zone.locations.map((location) => location.name);

    return (
        <article
            className={`rounded-xl border border-slate-200 p-4 ${zone.is_active ? "" : "opacity-60"}`}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900">
                        {zone.name}
                        {zone.is_active ? null : (
                            <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                                Off
                            </span>
                        )}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                        {[...areas, ...(zone.is_fallback ? ["Everywhere else"] : [])].join(", ")}
                    </p>
                </div>
                {canEdit ? (
                    <div className="flex shrink-0 gap-1">
                        <button
                            type="button"
                            aria-label={`Edit ${zone.name}`}
                            onClick={onEdit}
                            className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                            <Pencil size={16} />
                        </button>
                        <button
                            type="button"
                            aria-label={`Delete ${zone.name}`}
                            onClick={onDelete}
                            className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                ) : null}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <Fact
                    label={`First ${Number(zone.included_weight)} kg`}
                    value={formatCurrency(zone.base_charge)}
                />
                <Fact label="Each extra kg" value={`+${formatCurrency(zone.extra_charge)}`} />
                <Fact
                    label="Free from"
                    value={zone.free_over ? formatCurrency(zone.free_over) : "—"}
                />
                <Fact label="Delivery" value={deliveryDays(zone)} />
            </dl>
        </article>
    );
}

function Fact({ label, value }) {
    return (
        <div className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{value}</dd>
        </div>
    );
}
