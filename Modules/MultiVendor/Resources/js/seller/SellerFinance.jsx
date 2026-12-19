import { useEffect, useState } from "react";

import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";
import useSellerDateTime from "./useSellerDateTime";

const money = (value, currency = null) =>
    formatCurrency(value, currency);
const messageFrom = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Something went wrong.";
const emptyMethod = {
    method_type: "bank",
    label: "",
    account_name: "",
    account_number: "",
    provider: "",
    bank_name: "",
    branch_name: "",
    routing_number: "",
    is_default: true,
};

export default function SellerFinance() {
    const can = useSellerCan();
    const [summary, setSummary] = useState({});
    const [tab, setTab] = useState("transactions");
    const [items, setItems] = useState([]);
    const [methods, setMethods] = useState([]);
    const [meta, setMeta] = useState({});
    const [cursor, setCursor] = useState(null);
    const [filters, setFilters] = useState({ entry_type: "", status: "" });
    const [query, setQuery] = useState({ entry_type: "", status: "" });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [methodOpen, setMethodOpen] = useState(false);
    const [payoutOpen, setPayoutOpen] = useState(false);

    const loadHeader = () =>
        Promise.all([sellerApi.financeSummary(), sellerApi.payoutMethods()]).then(
            ([summaryResponse, methodResponse]) => {
                setSummary(summaryResponse.data.data || {});
                setMethods(methodResponse.data.data || []);
            }
        );

    useEffect(() => {
        loadHeader().catch((requestError) => setError(messageFrom(requestError)));
    }, []);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        const request =
            tab === "transactions"
                ? sellerApi.financeTransactions({
                      entry_type: query.entry_type,
                      cursor,
                      per_page: 20,
                  })
                : sellerApi.financePayouts({ status: query.status, cursor, per_page: 20 });
        request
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
    }, [tab, query, cursor]);

    const refresh = () => {
        setCursor(null);
        setQuery((current) => ({ ...current }));
        loadHeader();
    };

    return (
        <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950">Finance</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Track delivered earnings, returns and payouts.
                    </p>
                </div>
                {can("seller-finance-manage") ? (
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => setMethodOpen(true)}
                            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold"
                        >
                            Add payout method
                        </button>
                        <button
                            type="button"
                            disabled={
                                !methods.length || Number(summary.available_balance || 0) <= 0
                            }
                            onClick={() => setPayoutOpen(true)}
                            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                            Request payout
                        </button>
                    </div>
                ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Stat
                    label="Available"
                    value={money(summary.available_balance, summary.currency)}
                />
                <Stat
                    label="Pending hold"
                    value={money(summary.pending_balance, summary.currency)}
                />
                <Stat
                    label="Payouts processing"
                    value={money(summary.reserved_balance, summary.currency)}
                />
                <Stat
                    label="Platform commission"
                    value={money(summary.platform_commission, summary.currency)}
                />
            </div>
            <div className="rounded-xl border border-slate-200 bg-blue-50 p-4 text-sm text-blue-800">
                Delivered sales stay on hold before becoming available. Returns automatically adjust
                your balance. Minimum payout:{" "}
                <strong>{money(summary.minimum_payout_amount, summary.currency)}</strong>.
            </div>
            {Number(summary.negative_balance || 0) > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    Returns made after payout created an adjustment of{" "}
                    <strong>{money(summary.negative_balance, summary.currency)}</strong>. Future
                    earnings will clear it automatically.
                </div>
            ) : null}
            <div className="flex gap-2 border-b border-slate-200">
                {[
                    ["transactions", "Transactions"],
                    ["payouts", "Payouts"],
                ].map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        onClick={() => {
                            setTab(value);
                            setCursor(null);
                            setItems([]);
                        }}
                        className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab === value ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500"}`}
                    >
                        {label}
                    </button>
                ))}
            </div>
            <DataTableFilters
                variant="dropdown"
                title={tab === "transactions" ? "Transaction history" : "Payout history"}
                filters={filters}
                setFilters={setFilters}
                onSearch={() => {
                    setCursor(null);
                    setQuery({ ...filters });
                }}
                onReset={() => {
                    setFilters({ entry_type: "", status: "" });
                    setQuery({ entry_type: "", status: "" });
                    setCursor(null);
                }}
                fields={
                    tab === "transactions"
                        ? [
                              {
                                  name: "entry_type",
                                  type: "select",
                                  label: "Transaction type",
                                  options: [
                                      { value: "sale_earning", label: "Sale earning" },
                                      { value: "shipping_earning", label: "Delivery charge" },
                                      { value: "return_reversal", label: "Return adjustment" },
                                      { value: "payout", label: "Payout" },
                                      { value: "adjustment", label: "Adjustment" },
                                  ],
                              },
                          ]
                        : [
                              {
                                  name: "status",
                                  type: "select",
                                  label: "Status",
                                  options: [
                                      "requested",
                                      "approved",
                                      "processing",
                                      "paid",
                                      "rejected",
                                      "cancelled",
                                  ].map((value) => ({
                                      value,
                                      label: value[0].toUpperCase() + value.slice(1),
                                  })),
                              },
                          ]
                }
            />
            {error ? (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
            ) : null}
            <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                {tab === "transactions" ? (
                    <TransactionTable items={items} />
                ) : (
                    <PayoutTable
                        items={items}
                        canManage={can("seller-finance-manage")}
                        onCancel={async (item) => {
                            if (!globalThis.confirm(`Cancel payout request ${item.payout_number}?`))
                                return;
                            try {
                                await sellerApi.cancelPayout(item.id);
                                refresh();
                            } catch (requestError) {
                                setError(messageFrom(requestError));
                            }
                        }}
                    />
                )}
                {!items.length && !loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                        No finance records found.
                    </p>
                ) : null}
                <DataTablePagination
                    meta={meta}
                    cursor={cursor}
                    setCursor={setCursor}
                    loading={loading}
                />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="font-bold text-slate-900">Payout methods</h2>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {methods.map((method) => (
                        <div
                            key={method.id}
                            className="flex items-center justify-between rounded-lg bg-slate-50 p-3"
                        >
                            <div>
                                <p className="font-semibold text-slate-900">
                                    {method.label}
                                    {method.is_default ? " · Default" : ""}
                                </p>
                                <p className="text-xs text-slate-500">
                                    {method.account_name} · {method.account_number_masked}
                                </p>
                            </div>
                            {can("seller-finance-manage") ? (
                                <button
                                    type="button"
                                    onClick={async () => {
                                        if (!globalThis.confirm(`Remove ${method.label}?`)) return;
                                        await sellerApi.deletePayoutMethod(method.id);
                                        loadHeader();
                                    }}
                                    className="text-sm font-semibold text-red-600"
                                >
                                    Remove
                                </button>
                            ) : null}
                        </div>
                    ))}
                </div>
                {!methods.length ? (
                    <p className="mt-3 text-sm text-slate-500">
                        Add a bank or mobile wallet before requesting a payout.
                    </p>
                ) : null}
            </div>
            <MethodModal
                open={methodOpen}
                onClose={() => setMethodOpen(false)}
                onSaved={() => {
                    setMethodOpen(false);
                    loadHeader();
                }}
            />
            <PayoutRequestModal
                open={payoutOpen}
                summary={summary}
                methods={methods}
                onClose={() => setPayoutOpen(false)}
                onSaved={() => {
                    setPayoutOpen(false);
                    refresh();
                }}
            />
        </section>
    );
}

function Stat({ label, value }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-2 text-xl font-bold">{value}</p>
        </div>
    );
}
function TransactionTable({ items }) {
    const { formatDate } = useSellerDateTime();

    return (
        <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
                <tr>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Available</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                    <tr key={item.id}>
                        <td className="px-4 py-3">
                            <p className="font-semibold">{item.description}</p>
                            <p className="text-xs capitalize text-slate-500">
                                {item.entry_type.replaceAll("_", " ")}
                            </p>
                        </td>
                        <td className="px-4 py-3">
                            {item.order_number || item.payout_number || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                            {item.available_at ? formatDate(item.available_at) : "Now"}
                        </td>
                        <td
                            className={`px-4 py-3 text-right font-bold ${item.direction === "credit" ? "text-emerald-700" : "text-red-600"}`}
                        >
                            {item.direction === "credit" ? "+" : "−"}
                            {money(item.amount, item.currency)}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
function PayoutTable({ items, canManage, onCancel }) {
    return (
        <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
                <tr>
                    <th className="px-4 py-3">Payout</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                    <tr key={item.id}>
                        <td className="px-4 py-3 font-semibold">{item.payout_number}</td>
                        <td className="px-4 py-3">{item.method?.label || "—"}</td>
                        <td className="px-4 py-3 font-semibold">
                            {money(item.amount, item.currency)}
                        </td>
                        <td className="px-4 py-3 capitalize">{item.status}</td>
                        <td className="px-4 py-3 text-right">
                            {canManage && item.status === "requested" ? (
                                <button
                                    type="button"
                                    onClick={() => onCancel(item)}
                                    className="font-semibold text-red-600"
                                >
                                    Cancel
                                </button>
                            ) : (
                                "—"
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function MethodModal({ open, onClose, onSaved }) {
    const [form, setForm] = useState(emptyMethod);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        if (open) {
            setForm(emptyMethod);
            setError("");
        }
    }, [open]);
    if (!open) return null;
    const save = async () => {
        setSaving(true);
        setError("");
        try {
            await sellerApi.createPayoutMethod({
                method_type: form.method_type,
                label: form.label,
                account_name: form.account_name,
                is_default: form.is_default,
                details: {
                    account_number: form.account_number,
                    provider: form.provider || null,
                    bank_name: form.bank_name || null,
                    branch_name: form.branch_name || null,
                    routing_number: form.routing_number || null,
                },
            });
            onSaved();
        } catch (requestError) {
            setError(messageFrom(requestError));
        } finally {
            setSaving(false);
        }
    };
    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title="Add payout method"
            width="max-w-2xl"
            footer={
                <>
                    <button type="button" onClick={onClose} className="rounded-lg border px-4 py-2">
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={save}
                        className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white"
                    >
                        {saving ? "Saving..." : "Save method"}
                    </button>
                </>
            }
        >
            <div className="grid gap-4 pt-4 sm:grid-cols-2">
                <Select
                    label="Method type"
                    value={form.method_type}
                    options={[
                        { value: "bank", label: "Bank account" },
                        { value: "mobile_wallet", label: "Mobile wallet" },
                        { value: "other", label: "Other" },
                    ]}
                    onChange={(value) => setForm({ ...form, method_type: value })}
                />
                <Field
                    label="Display label"
                    value={form.label}
                    onChange={(value) => setForm({ ...form, label: value })}
                />
                <Field
                    label="Account name"
                    value={form.account_name}
                    onChange={(value) => setForm({ ...form, account_name: value })}
                />
                <Field
                    label="Account number"
                    value={form.account_number}
                    onChange={(value) => setForm({ ...form, account_number: value })}
                />
                {form.method_type === "bank" ? (
                    <>
                        <Field
                            label="Bank name"
                            value={form.bank_name}
                            onChange={(value) => setForm({ ...form, bank_name: value })}
                        />
                        <Field
                            label="Branch"
                            value={form.branch_name}
                            onChange={(value) => setForm({ ...form, branch_name: value })}
                        />
                        <Field
                            label="Routing number"
                            value={form.routing_number}
                            onChange={(value) => setForm({ ...form, routing_number: value })}
                        />
                    </>
                ) : (
                    <Field
                        label="Provider"
                        value={form.provider}
                        onChange={(value) => setForm({ ...form, provider: value })}
                    />
                )}
            </div>
            {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
        </CommonModal>
    );
}

function PayoutRequestModal({ open, summary, methods, onClose, onSaved }) {
    const [form, setForm] = useState({ payout_method_id: "", amount: "", note: "" });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        if (open) {
            setForm({
                payout_method_id:
                    methods.find((item) => item.is_default)?.id || methods[0]?.id || "",
                amount: "",
                note: "",
            });
            setError("");
        }
    }, [open, methods]);
    if (!open) return null;
    const save = async () => {
        setSaving(true);
        setError("");
        try {
            await sellerApi.requestPayout(form);
            onSaved();
        } catch (requestError) {
            setError(messageFrom(requestError));
        } finally {
            setSaving(false);
        }
    };
    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title="Request payout"
            width="max-w-lg"
            footer={
                <>
                    <button type="button" onClick={onClose} className="rounded-lg border px-4 py-2">
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={save}
                        className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white"
                    >
                        {saving ? "Requesting..." : "Request payout"}
                    </button>
                </>
            }
        >
            <div className="space-y-4 pt-4">
                <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                    Available: <strong>{money(summary.available_balance, summary.currency)}</strong>
                </p>
                <Select
                    label="Payout method"
                    value={form.payout_method_id}
                    options={methods.map((item) => ({
                        value: item.id,
                        label: `${item.label} · ${item.account_number_masked}`,
                    }))}
                    onChange={(value) => setForm({ ...form, payout_method_id: value })}
                />
                <Field
                    label="Amount"
                    type="number"
                    value={form.amount}
                    onChange={(value) => setForm({ ...form, amount: value })}
                />
                <label className="block text-sm font-medium text-slate-700">
                    Note (optional)
                    <textarea
                        rows="3"
                        value={form.note}
                        onChange={(event) => setForm({ ...form, note: event.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 p-3"
                    />
                </label>
                {error ? <p className="text-sm text-red-600">{error}</p> : null}
            </div>
        </CommonModal>
    );
}

function Field({ label, value, onChange, type = "text" }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <input
                type={type}
                value={value ?? ""}
                onChange={(event) => onChange(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3"
            />
        </label>
    );
}
function Select({ label, value, options, onChange }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <select
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3"
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </label>
    );
}
