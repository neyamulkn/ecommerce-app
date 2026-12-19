import { Banknote, ExternalLink, PackageCheck, Truck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useCan from "@backend/hooks/useCan";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import CourierStateBadge from "../../components/orders/CourierStateBadge";
import { ecommerceCourierService } from "../../services/ecommerceCourierService";

const tabs = [
    { key: "moving", label: "On the way" },
    { key: "cash", label: "Cash to receive" },
    { key: "attention", label: "Needs attention" },
    { key: "all", label: "All parcels" },
];

const columns = [
    { key: "order", label: "Order", minWidth: "160px" },
    { key: "customer", label: "Customer", minWidth: "160px" },
    { key: "courier", label: "Courier", minWidth: "160px" },
    { key: "status", label: "Status", minWidth: "140px" },
    { key: "cash", label: "Cash on delivery", minWidth: "150px" },
];

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
    error.response?.data?.message ||
    "Something went wrong. Please try again.";

export default function EcommerceCourierParcels() {
    const canRecord = useCan()("ecommerce-orders-payment");
    const [tab, setTab] = useState("moving");
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState({ search: "", page: 1 });
    const [parcels, setParcels] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    // Parcel id → the amount the courier paid for it.
    const [amounts, setAmounts] = useState({});

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await ecommerceCourierService.parcels({ tab, per_page: tab === "cash" ? 100 : 25, ...query });
            setParcels(data.data);
            setMeta(data.meta);
            setAmounts({});
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setLoading(false);
        }
    }, [tab, query]);
    useEffect(() => {
        load();
    }, [load]);

    const open = (key) => {
        setTab(key);
        setQuery((current) => ({ ...current, page: 1 }));
    };
    const selecting = tab === "cash" && canRecord;
    const allSelected = parcels.length > 0 && parcels.every(({ id }) => id in amounts);
    const summary = meta.summary || {};

    return (
        <div className="space-y-4 p-4 md:p-6">
            <PageTitle title="Courier Parcels" />
            <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950">Courier Parcels</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Parcels sent through a courier add-on, and the cash they still have to pay you.
                    </p>
                </div>
                <form
                    role="search"
                    onSubmit={(event) => {
                        event.preventDefault();
                        setQuery({ search, page: 1 });
                    }}
                >
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Order, phone or tracking number"
                        aria-label="Search parcels"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 sm:w-72"
                    />
                </form>
            </header>

            {meta.couriers && !meta.couriers.length ? (
                <p className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
                    No courier is connected yet. Install one in{" "}
                    <Link to="/admin/modules-addons" className="font-semibold underline">Modules &amp; Add-ons</Link>{" "}
                    and enter your account keys in its settings.
                </p>
            ) : null}

            <nav aria-label="Filter parcels" className="flex gap-2 overflow-x-auto">
                {tabs.map(({ key, label }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={tab === key}
                        onClick={() => open(key)}
                        className={`h-10 shrink-0 rounded-xl border px-4 text-sm font-semibold ${
                            tab === key
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                        }`}
                    >
                        {label}
                        {summary[key] ? ` (${summary[key]})` : ""}
                    </button>
                ))}
            </nav>

            {summary.cash_totals?.length ? (
                <p className="text-sm text-slate-600">
                    <Banknote className="mr-1 inline size-4 text-emerald-600" /> Couriers owe you{" "}
                    <strong className="text-slate-950">
                        {summary.cash_totals.map(({ currency, amount }) => formatCurrency(amount, currency)).join(" + ")}
                    </strong>{" "}
                    before their own charges.
                </p>
            ) : null}

            {selecting && parcels.length ? (
                <CashForm
                    parcels={parcels}
                    amounts={amounts}
                    methods={meta.payment_methods || []}
                    allSelected={allSelected}
                    onSelectAll={() =>
                        setAmounts(allSelected ? {} : Object.fromEntries(parcels.map(({ id, cod_amount }) => [id, cod_amount])))
                    }
                    onSaved={load}
                />
            ) : null}

            <div className="overflow-hidden rounded-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkView">
                <DataTable
                    columns={columns}
                    data={parcels}
                    loading={loading}
                    className="border-0 shadow-none"
                    notFoundMessage={
                        <div>
                            <PackageCheck className="mx-auto mb-2 size-8 text-slate-300" />
                            <p className="text-sm text-slate-500">No parcels here.</p>
                        </div>
                    }
                    renderRow={(parcel) => (
                        <DataTableRow key={parcel.id}>
                            <DataTableCell>
                                <div className="flex items-start gap-3">
                                    {selecting ? (
                                        <input
                                            type="checkbox"
                                            aria-label={`Select ${parcel.order.order_number}`}
                                            checked={parcel.id in amounts}
                                            onChange={(event) =>
                                                setAmounts(({ [parcel.id]: _, ...others }) =>
                                                    event.target.checked ? { ...others, [parcel.id]: parcel.cod_amount } : others
                                                )
                                            }
                                            className="mt-1 size-4 rounded text-blue-600"
                                        />
                                    ) : null}
                                    <div>
                                        <Link to={`/admin/ecommerce/orders/${parcel.order_id}`} className="font-semibold text-slate-900 hover:text-blue-600 hover:underline">
                                            {parcel.order.order_number}
                                        </Link>
                                        <p className="mt-1 text-xs text-slate-500">
                                            {parcel.courier_booked_at ? formatDateTime(parcel.courier_booked_at) : "Not booked"}
                                        </p>
                                    </div>
                                </div>
                            </DataTableCell>
                            <DataTableCell>
                                <p className="font-medium text-slate-800">{parcel.order.customer_name}</p>
                                <p className="mt-1 text-xs text-slate-500">{parcel.order.customer_phone}</p>
                            </DataTableCell>
                            <DataTableCell>
                                <p className="flex items-center gap-1.5 font-medium text-slate-800">
                                    <Truck className="size-4 text-slate-400" /> {parcel.courier_name || "—"}
                                </p>
                                {parcel.tracking_number ? (
                                    <p className="mt-1 text-xs text-slate-500">
                                        {parcel.tracking_url ? (
                                            <a href={parcel.tracking_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                                                {parcel.tracking_number} <ExternalLink className="size-3" />
                                            </a>
                                        ) : (
                                            parcel.tracking_number
                                        )}
                                    </p>
                                ) : null}
                            </DataTableCell>
                            <DataTableCell>
                                <CourierStateBadge state={parcel.courier_state} status={parcel.courier_status} />
                                {parcel.courier_error ? <p className="mt-1 text-xs text-rose-600">{parcel.courier_error}</p> : null}
                            </DataTableCell>
                            <DataTableCell>
                                {selecting && parcel.id in amounts ? (
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        aria-label={`Amount received for ${parcel.order.order_number}`}
                                        value={amounts[parcel.id]}
                                        onChange={(event) => setAmounts((current) => ({ ...current, [parcel.id]: event.target.value }))}
                                        className="h-9 w-32 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                                    />
                                ) : Number(parcel.cod_amount) > 0 ? (
                                    <>
                                        <p className="font-semibold text-slate-900">{formatCurrency(parcel.cod_amount, parcel.order.currency)}</p>
                                        {parcel.cod_received_at ? <p className="mt-1 text-xs text-emerald-600">Received</p> : null}
                                    </>
                                ) : (
                                    <span className="text-slate-400">—</span>
                                )}
                            </DataTableCell>
                        </DataTableRow>
                    )}
                />
                {meta.last_page > 1 ? (
                    <DataTablePagination
                        type="paginate"
                        meta={meta}
                        page={query.page}
                        setPage={(page) => setQuery((current) => ({ ...current, page }))}
                        loading={loading}
                    />
                ) : null}
            </div>
        </div>
    );
}

/** One courier payout: the parcels it covers and how the money arrived. */
function CashForm({ parcels, amounts, methods, allSelected, onSelectAll, onSaved }) {
    const [method, setMethod] = useState(methods[0]?.key || "");
    const [reference, setReference] = useState("");
    const [saving, setSaving] = useState(false);
    const selected = parcels.filter(({ id }) => id in amounts);
    const totals = selected.reduce(
        (sums, { id, order }) => ({ ...sums, [order.currency]: (sums[order.currency] || 0) + Number(amounts[id] || 0) }),
        {}
    );

    const save = async () => {
        setSaving(true);
        try {
            const { data } = await ecommerceCourierService.cashReceived({
                method,
                reference_no: reference || null,
                parcels: selected.map(({ id }) => ({ id, amount: Number(amounts[id] || 0) })),
            });
            toastNotify.success(data.message);
            await onSaved();
        } catch (error) {
            toastNotify.error(errorMessage(error));
            setSaving(false);
        }
    };

    return (
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-end">
            <label className="flex h-10 items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={allSelected} onChange={onSelectAll} className="size-4 rounded text-blue-600" />
                Select all
            </label>
            {selected.length ? (
                <>
                    <label className="text-sm font-semibold text-slate-700">
                        Received by
                        <select
                            value={method}
                            onChange={(event) => setMethod(event.target.value)}
                            className="mt-1 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal"
                        >
                            {methods.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
                        </select>
                    </label>
                    <label className="text-sm font-semibold text-slate-700">
                        Payout number
                        <input
                            value={reference}
                            onChange={(event) => setReference(event.target.value)}
                            placeholder="Optional"
                            className="mt-1 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-normal outline-none focus:border-blue-500"
                        />
                    </label>
                    <button
                        type="button"
                        disabled={saving || !method}
                        onClick={save}
                        className="h-10 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                        {saving ? "Saving..." : `Record ${Object.entries(totals).map(([currency, amount]) => formatCurrency(amount, currency)).join(" + ")}`}
                    </button>
                    <p className="text-xs leading-5 text-slate-500 lg:max-w-xs">
                        Enter what the customers paid. Add the courier&apos;s own charges as an expense.
                    </p>
                </>
            ) : (
                <p className="flex h-10 items-center text-sm text-slate-500">Select the parcels the courier paid you for.</p>
            )}
        </section>
    );
}
