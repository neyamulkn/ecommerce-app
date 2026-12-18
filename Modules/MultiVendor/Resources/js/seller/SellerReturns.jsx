import { useEffect, useMemo, useState } from "react";

import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";
import useSellerDateTime from "./useSellerDateTime";

const emptyFilters = { search: "", status: "", date_from: "", date_to: "" };
const statuses = ["requested", "approved", "rejected", "received", "completed"].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
}));

const messageFrom = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Unable to update this return.";

const money = (value, currency = null) => formatCurrency(value, currency);

function Badge({ status }) {
    const color =
        status === "completed"
            ? "bg-emerald-50 text-emerald-700"
            : status === "rejected"
              ? "bg-red-50 text-red-700"
              : status === "requested"
                ? "bg-amber-50 text-amber-700"
                : "bg-blue-50 text-blue-700";

    return (
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${color}`}>
            {status || "—"}
        </span>
    );
}

function ReturnActions({ item, canManage, saving, error, onUpdate }) {
    const [rejecting, setRejecting] = useState(false);
    const [note, setNote] = useState("");
    const initialInspection = useMemo(
        () =>
            Object.fromEntries(
                (item.items || []).map((line) => [
                    line.id,
                    { condition: "sellable", restock: true },
                ])
            ),
        [item.items]
    );
    const [inspection, setInspection] = useState(initialInspection);

    if (!item.can_manage) {
        return (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
                This return is managed by the store admin.
            </p>
        );
    }

    if (!canManage) {
        return (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
                Your role can view this return but cannot process it.
            </p>
        );
    }

    if (item.status === "requested") {
        return (
            <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-900">Review request</h3>
                {rejecting ? (
                    <div className="mt-3">
                        <label className="text-sm font-medium text-slate-700">
                            Reason for rejection
                            <textarea
                                rows={3}
                                value={note}
                                onChange={(event) => setNote(event.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-200 p-3 outline-none focus:border-blue-500"
                            />
                        </label>
                        <div className="mt-3 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRejecting(false)}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold"
                            >
                                Back
                            </button>
                            <button
                                type="button"
                                disabled={saving || !note.trim()}
                                onClick={() => onUpdate({ status: "rejected", note: note.trim() })}
                                className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                            >
                                Reject return
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="mt-3 flex gap-2">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => setRejecting(true)}
                            className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700"
                        >
                            Reject
                        </button>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => onUpdate({ status: "approved" })}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        >
                            Approve return
                        </button>
                    </div>
                )}
                {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
            </section>
        );
    }

    if (item.status === "approved") {
        return (
            <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-900">Receive and inspect</h3>
                <p className="mt-1 text-sm text-slate-500">
                    Mark each product’s condition. Sellable items can be returned to stock.
                </p>
                <div className="mt-3 space-y-2">
                    {(item.items || []).map((line) => {
                        const selected = inspection[line.id] || {
                            condition: "sellable",
                            restock: true,
                        };
                        return (
                            <div
                                key={line.id}
                                className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_150px_120px] sm:items-center"
                            >
                                <span className="text-sm font-semibold text-slate-800">
                                    {line.product_name} × {line.quantity}
                                </span>
                                <select
                                    value={selected.condition}
                                    onChange={(event) =>
                                        setInspection((current) => ({
                                            ...current,
                                            [line.id]: {
                                                condition: event.target.value,
                                                restock:
                                                    event.target.value === "sellable" &&
                                                    selected.restock,
                                            },
                                        }))
                                    }
                                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm"
                                >
                                    <option value="sellable">Sellable</option>
                                    <option value="damaged">Damaged</option>
                                </select>
                                <label className="flex items-center gap-2 text-sm text-slate-700">
                                    <input
                                        type="checkbox"
                                        disabled={selected.condition === "damaged"}
                                        checked={selected.restock}
                                        onChange={(event) =>
                                            setInspection((current) => ({
                                                ...current,
                                                [line.id]: {
                                                    ...selected,
                                                    restock: event.target.checked,
                                                },
                                            }))
                                        }
                                    />
                                    Restock
                                </label>
                            </div>
                        );
                    })}
                </div>
                <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                        onUpdate({
                            status: "received",
                            items: (item.items || []).map((line) => ({
                                return_item_id: line.id,
                                ...inspection[line.id],
                            })),
                        })
                    }
                    className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                    {saving ? "Updating..." : "Mark as received"}
                </button>
                {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
            </section>
        );
    }

    if (item.status === "received") {
        return (
            <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
                Inspection complete. The store admin will issue and record the financial refund.
            </p>
        );
    }

    return null;
}

function ReturnDetails({ item, loading, saving, error, canManage, onUpdate, onClose }) {
    return (
        <CommonModal
            isOpen={Boolean(item) || loading}
            onClose={onClose}
            title={item ? `Return ${item.return_number}` : "Return details"}
            width="max-w-4xl"
            height="max-h-[84vh]"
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
                <p className="py-10 text-center text-sm text-slate-500">Loading...</p>
            ) : null}
            {item && !loading ? (
                <div className="space-y-5 pt-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Order</p>
                            <p className="mt-1 font-semibold">{item.order_number}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Status</p>
                            <div className="mt-1">
                                <Badge status={item.status} />
                            </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Requested refund</p>
                            <p className="mt-1 font-semibold">
                                {money(item.requested_refund_amount, item.currency)}
                            </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Customer</p>
                            <p className="mt-1 font-semibold">{item.customer?.name || "—"}</p>
                        </div>
                    </div>
                    <section className="rounded-xl border border-slate-200 p-4">
                        <h3 className="font-semibold text-slate-900">Reason</h3>
                        <p className="mt-2 text-sm text-slate-700">{item.reason}</p>
                        {item.customer_note ? (
                            <p className="mt-2 text-sm text-slate-500">{item.customer_note}</p>
                        ) : null}
                    </section>
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="min-w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Product</th>
                                    <th className="px-4 py-3">Qty</th>
                                    <th className="px-4 py-3 text-right">Refund value</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {(item.items || []).map((line) => (
                                    <tr key={line.id}>
                                        <td className="px-4 py-3 font-semibold text-slate-900">
                                            {line.product_name}
                                        </td>
                                        <td className="px-4 py-3">{line.quantity}</td>
                                        <td className="px-4 py-3 text-right">
                                            {money(line.refund_amount, item.currency)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <ReturnActions
                        item={item}
                        canManage={canManage}
                        saving={saving}
                        error={error}
                        onUpdate={onUpdate}
                    />
                </div>
            ) : null}
        </CommonModal>
    );
}

export default function SellerReturns() {
    const can = useSellerCan();
    const { formatDateTime } = useSellerDateTime();
    const dateTime = (value) => (value ? formatDateTime(value) : "—");
    const [filters, setFilters] = useState(emptyFilters);
    const [query, setQuery] = useState(emptyFilters);
    const [cursor, setCursor] = useState(null);
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selected, setSelected] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerApi
            .returns({ ...query, cursor, per_page: 20 })
            .then(({ data }) => {
                if (!active) return;
                setItems(data.data || []);
                setMeta(data.meta || {});
            })
            .catch((requestError) => active && setError(messageFrom(requestError)))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [query, cursor]);

    const show = async (item) => {
        setSelected(item);
        setDetailsLoading(true);
        setActionError("");
        try {
            const { data } = await sellerApi.returnDetails(item.id);
            setSelected(data.data);
        } catch (requestError) {
            setError(messageFrom(requestError));
            setSelected(null);
        } finally {
            setDetailsLoading(false);
        }
    };

    const update = async (form) => {
        setSaving(true);
        setActionError("");
        try {
            const { data } = await sellerApi.updateReturn(selected.id, form);
            setSelected(data.data);
            setItems((current) =>
                current.map((item) => (item.id === data.data.id ? { ...item, ...data.data } : item))
            );
        } catch (requestError) {
            setActionError(messageFrom(requestError));
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="space-y-5">
            <div>
                <h1 className="text-2xl font-bold text-slate-950">Returns</h1>
                <p className="mt-1 text-sm text-slate-500">
                    Review only the returned products belonging to your store.
                </p>
            </div>
            <DataTableFilters
                variant="dropdown"
                title="Return list"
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
                        placeholder: "Search return, order or customer",
                        showInToolbar: true,
                    },
                    { name: "status", type: "select", label: "Status", options: statuses },
                    { name: "date_from", type: "date", label: "From" },
                    { name: "date_to", type: "date", label: "To" },
                ]}
            />
            {error ? (
                <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
            ) : null}
            <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Return</th>
                            <th className="px-4 py-3">Order</th>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Items</th>
                            <th className="px-4 py-3">Refund value</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {items.map((item) => (
                            <tr key={item.id}>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-900">
                                        {item.return_number}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {dateTime(item.requested_at)}
                                    </p>
                                </td>
                                <td className="px-4 py-3">{item.order_number}</td>
                                <td className="px-4 py-3">{item.customer?.name || "Guest"}</td>
                                <td className="px-4 py-3">
                                    {item.items_count} lines / {item.quantity_total} units
                                </td>
                                <td className="px-4 py-3 font-semibold">
                                    {money(item.requested_refund_amount, item.currency)}
                                </td>
                                <td className="px-4 py-3">
                                    <Badge status={item.status} />
                                </td>
                                <td className="px-4 py-3 text-right">
                                    <button
                                        type="button"
                                        onClick={() => show(item)}
                                        className="font-semibold text-blue-700 hover:underline"
                                    >
                                        View
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!items.length && !loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">No returns found.</p>
                ) : null}
                <DataTablePagination
                    meta={meta}
                    cursor={cursor}
                    setCursor={setCursor}
                    loading={loading}
                />
            </div>
            {loading ? <p className="text-sm text-slate-500">Loading returns...</p> : null}
            <ReturnDetails
                item={selected}
                loading={detailsLoading}
                saving={saving}
                error={actionError}
                canManage={can("seller-returns-manage")}
                onUpdate={update}
                onClose={() => {
                    setSelected(null);
                    setActionError("");
                }}
            />
        </section>
    );
}
