import { useEffect, useState } from "react";

import PageTitle from "@backend/components/PageTitle";
import PaymentMethodSelect from "@backend/components/input/PaymentMethodSelect";
import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useCan from "@backend/hooks/useCan";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { sellerService } from "../services/sellerService";

const money = (value, currency = null) =>
    formatCurrency(value, currency);
const payoutStatuses = ["requested", "approved", "processing", "paid", "rejected"].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
}));
const scopeOptions = [
    { value: "seller_category", label: "Seller + Category" },
    { value: "seller", label: "Seller" },
    { value: "category", label: "Category" },
    { value: "global_price_band", label: "Product Price Bands" },
    { value: "global_default", label: "Global Default" },
];
const calculationOptions = [
    { value: "percentage", label: "Percentage" },
    { value: "fixed_per_item", label: "Fixed amount per item" },
    { value: "percentage_plus_fixed", label: "Percentage + fixed per item" },
];
const emptyRule = {
    name: "",
    scope: "seller_category",
    seller_id: "",
    category_id: "",
    calculation_type: "percentage",
    percentage_rate: "",
    fixed_amount: "",
    price_bands: [],
    is_active: true,
};

export default function MultiVendorFinance() {
    const can = useCan();
    const [tab, setTab] = useState("payouts");
    const [summary, setSummary] = useState({});
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({});
    const [cursor, setCursor] = useState(null);
    const [filters, setFilters] = useState({ search: "", status: "", scope: "" });
    const [query, setQuery] = useState({ search: "", status: "", scope: "" });
    const [loading, setLoading] = useState(true);
    const [options, setOptions] = useState({ sellers: [], categories: [] });
    const [rule, setRule] = useState(null);
    const [payout, setPayout] = useState(null);

    const loadSummary = () =>
        sellerService.financeSummary().then(({ data }) => setSummary(data.data || {}));

    useEffect(() => {
        loadSummary();
        sellerService.financeOptions().then(({ data }) => setOptions(data.data || {}));
    }, []);

    useEffect(() => {
        setLoading(true);
        const request =
            tab === "payouts"
                ? sellerService.payouts({ ...query, cursor, per_page: 20 })
                : sellerService.commissionRules({
                      search: query.search,
                      scope: query.scope,
                      cursor,
                      per_page: 20,
                  });
        request
            .then(({ data }) => {
                setItems(data.data || []);
                setMeta(data.meta || {});
            })
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Unable to load finance data.")
            )
            .finally(() => setLoading(false));
    }, [tab, query, cursor]);

    const changeTab = (value) => {
        setTab(value);
        setCursor(null);
        setItems([]);
        setFilters({ search: "", status: "", scope: "" });
        setQuery({ search: "", status: "", scope: "" });
    };

    const refresh = () => {
        setCursor(null);
        setQuery((current) => ({ ...current }));
        loadSummary();
    };

    return (
        <div className="space-y-5">
            <PageTitle title="Seller Finance" />
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Seller Finance</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Control commissions and release verified seller payouts.
                    </p>
                </div>
                {tab === "rules" && can("multi-vendor-commissions-manage") ? (
                    <button
                        type="button"
                        onClick={() => setRule({ ...emptyRule })}
                        className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
                    >
                        Add commission rule
                    </button>
                ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Stat
                    label="Gross delivered sales"
                    value={money(summary.gross_sales, summary.currency)}
                />
                <Stat
                    label="Platform commission"
                    value={money(summary.commission_earned, summary.currency)}
                />
                <Stat
                    label="Pending payouts"
                    value={money(summary.pending_payouts, summary.currency)}
                />
                <Stat
                    label="Paid to sellers"
                    value={money(summary.paid_payouts, summary.currency)}
                />
            </div>
            <div className="flex gap-2 border-b border-slate-200">
                {[
                    ["payouts", "Payouts"],
                    ["rules", "Commission rules"],
                ].map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        onClick={() => changeTab(value)}
                        className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab === value ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500"}`}
                    >
                        {label}
                    </button>
                ))}
            </div>
            <DataTableFilters
                variant="dropdown"
                title={tab === "payouts" ? "Payout requests" : "Commission rules"}
                filters={filters}
                setFilters={setFilters}
                onSearch={() => {
                    setCursor(null);
                    setQuery({ ...filters });
                }}
                onReset={() => {
                    setFilters({ search: "", status: "", scope: "" });
                    setQuery({ search: "", status: "", scope: "" });
                    setCursor(null);
                }}
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: tab === "payouts" ? "Search payout or seller" : "Search rule",
                        showInToolbar: true,
                    },
                    ...(tab === "payouts"
                        ? [
                              {
                                  name: "status",
                                  type: "select",
                                  label: "Status",
                                  options: payoutStatuses,
                              },
                          ]
                        : [
                              {
                                  name: "scope",
                                  type: "select",
                                  label: "Rule scope",
                                  options: scopeOptions,
                              },
                          ]),
                ]}
            />
            <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                {tab === "payouts" ? (
                    <PayoutTable
                        items={items}
                        canManage={can("multi-vendor-payouts-manage")}
                        onManage={setPayout}
                    />
                ) : (
                    <RuleTable
                        items={items}
                        canManage={can("multi-vendor-commissions-manage")}
                        onEdit={(item) => setRule({ ...item })}
                        onDelete={async (item) => {
                            if (!globalThis.confirm(`Remove commission rule “${item.name}”?`))
                                return;
                            await sellerService.deleteCommissionRule(item.id);
                            toastNotify.success("Commission rule removed.");
                            refresh();
                        }}
                    />
                )}
                {!items.length && !loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">No records found.</p>
                ) : null}
                <DataTablePagination
                    meta={meta}
                    cursor={cursor}
                    setCursor={setCursor}
                    loading={loading}
                />
            </div>
            <RuleModal
                value={rule}
                options={options}
                onClose={() => setRule(null)}
                onSaved={() => {
                    setRule(null);
                    toastNotify.success("Commission rule saved.");
                    refresh();
                }}
            />
            <PayoutModal
                value={payout}
                onClose={() => setPayout(null)}
                onSaved={() => {
                    setPayout(null);
                    toastNotify.success("Payout updated.");
                    refresh();
                }}
            />
        </div>
    );
}

function Stat({ label, value }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-2 text-xl font-bold text-slate-900">{value}</p>
        </div>
    );
}

function PayoutTable({ items, canManage, onManage }) {
    return (
        <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
                <tr>
                    <th className="px-4 py-3">Payout</th>
                    <th className="px-4 py-3">Seller</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                    <tr key={item.id}>
                        <td className="px-4 py-3">
                            <span className="block font-semibold">{item.payout_number}</span>
                            {item.finance?.expense_no ? (
                                <span className="text-xs text-slate-500">
                                    Accounts: {item.finance.expense_no}
                                </span>
                            ) : null}
                        </td>
                        <td className="px-4 py-3">{item.seller?.name}</td>
                        <td className="px-4 py-3">
                            <span className="block">{item.method?.label || "—"}</span>
                            {item.payment_method ? (
                                <span className="text-xs text-slate-500">
                                    Paid via {item.payment_method}
                                </span>
                            ) : null}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                            {money(item.amount, item.currency)}
                        </td>
                        <td className="px-4 py-3 capitalize">{item.status}</td>
                        <td className="px-4 py-3 text-right">
                            {canManage &&
                            !["paid", "rejected", "cancelled"].includes(item.status) ? (
                                <button
                                    type="button"
                                    onClick={() => onManage(item)}
                                    className="font-semibold text-blue-700"
                                >
                                    Manage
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

const scopeLabel = (scope) => scopeOptions.find((option) => option.value === scope)?.label || scope;
const calculationLabel = (value) => {
    const percentage = Number(value.percentage_rate || 0);
    const fixed = Number(value.fixed_amount || 0);
    if (value.calculation_type === "fixed_per_item") return `${fixed} per item`;
    if (value.calculation_type === "percentage_plus_fixed")
        return `${percentage}% + ${fixed} per item`;
    return `${percentage}%`;
};

function RuleTable({ items, canManage, onEdit, onDelete }) {
    return (
        <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
                <tr>
                    <th className="px-4 py-3">Rule</th>
                    <th className="px-4 py-3">Applies to</th>
                    <th className="px-4 py-3">Commission</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                    <tr key={item.id}>
                        <td className="px-4 py-3 font-semibold">{item.name}</td>
                        <td className="px-4 py-3">
                            <p className="font-medium text-slate-800">{scopeLabel(item.scope)}</p>
                            <p className="text-xs text-slate-500">
                                {[item.seller_name, item.category_name]
                                    .filter(Boolean)
                                    .join(" · ") || "All sellers and products"}
                            </p>
                        </td>
                        <td className="px-4 py-3">
                            {item.scope === "global_price_band"
                                ? `${item.price_bands?.length || 0} price bands`
                                : calculationLabel(item)}
                        </td>
                        <td className="px-4 py-3">
                            <span
                                className={item.is_active ? "text-emerald-700" : "text-slate-500"}
                            >
                                {item.is_active ? "Active" : "Inactive"}
                            </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                            {canManage ? (
                                <span className="space-x-3">
                                    <button
                                        type="button"
                                        onClick={() => onEdit(item)}
                                        className="font-semibold text-blue-700"
                                    >
                                        Edit
                                    </button>
                                    {item.scope !== "global_default" ? (
                                        <button
                                            type="button"
                                            onClick={() => onDelete(item)}
                                            className="font-semibold text-red-600"
                                        >
                                            Delete
                                        </button>
                                    ) : null}
                                </span>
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

function RuleModal({ value, options, onClose, onSaved }) {
    const [form, setForm] = useState(emptyRule);
    const [saving, setSaving] = useState(false);
    useEffect(
        () => value && setForm({ ...emptyRule, ...value, price_bands: value.price_bands || [] }),
        [value]
    );
    if (!value) return null;
    const save = async () => {
        setSaving(true);
        try {
            const payload = {
                ...form,
                seller_id: form.seller_id || null,
                category_id: form.category_id || null,
            };
            if (value.id) await sellerService.updateCommissionRule(value.id, payload);
            else await sellerService.createCommissionRule(payload);
            onSaved();
        } catch (error) {
            toastNotify.error(
                Object.values(error.response?.data?.errors || {}).flat()[0] ||
                    "Unable to save rule."
            );
        } finally {
            setSaving(false);
        }
    };
    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title={value.id ? "Edit commission rule" : "Add commission rule"}
            width="max-w-4xl"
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
                        {saving ? "Saving..." : "Save rule"}
                    </button>
                </>
            }
        >
            <div className="space-y-5 pt-4">
                <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
                    Rules resolve automatically: Seller + Category, Seller, Category, Product Price
                    Bands, then Global Default.
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                        label="Rule name"
                        value={form.name}
                        onChange={(v) => setForm({ ...form, name: v })}
                    />
                    <Select
                        label="Apply this commission to"
                        value={form.scope}
                        options={scopeOptions}
                        disabled={value.scope === "global_default"}
                        onChange={(v) =>
                            setForm({ ...form, scope: v, seller_id: "", category_id: "" })
                        }
                    />
                    {["seller", "seller_category"].includes(form.scope) ? (
                        <Select
                            label="Seller"
                            value={form.seller_id || ""}
                            options={options.sellers || []}
                            empty="Select seller"
                            onChange={(v) => setForm({ ...form, seller_id: v })}
                        />
                    ) : null}
                    {["category", "seller_category"].includes(form.scope) ? (
                        <Select
                            label="Category"
                            value={form.category_id || ""}
                            options={options.categories || []}
                            empty="Select category"
                            onChange={(v) => setForm({ ...form, category_id: v })}
                        />
                    ) : null}
                </div>

                {form.scope === "global_price_band" ? (
                    <PriceBandEditor
                        bands={form.price_bands || []}
                        onChange={(price_bands) => setForm({ ...form, price_bands })}
                    />
                ) : (
                    <CalculationFields form={form} setForm={setForm} />
                )}

                <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm font-medium text-slate-700">
                    <input
                        type="checkbox"
                        checked={Boolean(form.is_active)}
                        disabled={form.scope === "global_default"}
                        onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
                    />
                    Active rule
                </label>
            </div>
        </CommonModal>
    );
}

function CalculationFields({ form, setForm }) {
    const needsPercentage = ["percentage", "percentage_plus_fixed"].includes(form.calculation_type);
    const needsFixed = ["fixed_per_item", "percentage_plus_fixed"].includes(form.calculation_type);
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <Select
                label="Commission method"
                value={form.calculation_type}
                options={calculationOptions}
                onChange={(calculation_type) => setForm({ ...form, calculation_type })}
            />
            {needsPercentage ? (
                <Field
                    label="Percentage rate"
                    type="number"
                    value={form.percentage_rate}
                    onChange={(percentage_rate) => setForm({ ...form, percentage_rate })}
                />
            ) : null}
            {needsFixed ? (
                <Field
                    label="Fixed amount per item"
                    type="number"
                    value={form.fixed_amount}
                    onChange={(fixed_amount) => setForm({ ...form, fixed_amount })}
                />
            ) : null}
        </div>
    );
}

function PriceBandEditor({ bands, onChange }) {
    const update = (index, key, value) => {
        const next = bands.map((band, bandIndex) =>
            bandIndex === index ? { ...band, [key]: value } : { ...band }
        );
        if (key === "maximum_amount" && next[index + 1]) next[index + 1].minimum_amount = value;
        onChange(next);
    };
    const add = () => {
        if (!bands.length) {
            onChange([
                {
                    minimum_amount: 0,
                    maximum_amount: "",
                    calculation_type: "percentage",
                    percentage_rate: "",
                    fixed_amount: "",
                },
            ]);
            return;
        }
        const last = bands[bands.length - 1];
        if (last.maximum_amount === "" || last.maximum_amount == null) return;
        onChange([
            ...bands,
            {
                minimum_amount: last.maximum_amount,
                maximum_amount: "",
                calculation_type: "percentage",
                percentage_rate: "",
                fixed_amount: "",
            },
        ]);
    };
    const remove = (index) => {
        const next = bands
            .filter((_, bandIndex) => bandIndex !== index)
            .map((band) => ({ ...band }));
        next.forEach((band, bandIndex) => {
            band.minimum_amount = bandIndex === 0 ? 0 : next[bandIndex - 1].maximum_amount;
        });
        if (next.length) next[next.length - 1].maximum_amount = "";
        onChange(next);
    };

    return (
        <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div>
                <h3 className="font-semibold text-slate-900">Product price bands</h3>
                <p className="mt-1 text-xs text-slate-500">
                    Bands use the final unit selling price. The minimum is inclusive and the maximum
                    is exclusive.
                </p>
            </div>
            {bands.map((band, index) => {
                const needsPercentage = ["percentage", "percentage_plus_fixed"].includes(
                    band.calculation_type
                );
                const needsFixed = ["fixed_per_item", "percentage_plus_fixed"].includes(
                    band.calculation_type
                );
                return (
                    <div
                        key={band.id || index}
                        className="grid gap-3 rounded-lg bg-slate-50 p-3 md:grid-cols-5"
                    >
                        <Field label="From" type="number" value={band.minimum_amount} disabled />
                        <Field
                            label={
                                index === bands.length - 1 ? "Up to (blank = unlimited)" : "Up to"
                            }
                            type="number"
                            value={band.maximum_amount ?? ""}
                            onChange={(value) => update(index, "maximum_amount", value)}
                        />
                        <Select
                            label="Method"
                            value={band.calculation_type}
                            options={calculationOptions}
                            onChange={(value) => update(index, "calculation_type", value)}
                        />
                        {needsPercentage ? (
                            <Field
                                label="Rate %"
                                type="number"
                                value={band.percentage_rate ?? ""}
                                onChange={(value) => update(index, "percentage_rate", value)}
                            />
                        ) : needsFixed ? (
                            <Field
                                label="Fixed/item"
                                type="number"
                                value={band.fixed_amount ?? ""}
                                onChange={(value) => update(index, "fixed_amount", value)}
                            />
                        ) : null}
                        <div className="flex items-end">
                            <button
                                type="button"
                                onClick={() => remove(index)}
                                className="h-11 font-semibold text-red-600"
                            >
                                Remove
                            </button>
                        </div>
                        {needsPercentage && needsFixed ? (
                            <div className="md:col-start-4">
                                <Field
                                    label="Fixed/item"
                                    type="number"
                                    value={band.fixed_amount ?? ""}
                                    onChange={(value) => update(index, "fixed_amount", value)}
                                />
                            </div>
                        ) : null}
                    </div>
                );
            })}
            <button
                type="button"
                onClick={add}
                disabled={Boolean(
                    bands.length &&
                    (bands[bands.length - 1].maximum_amount === "" ||
                        bands[bands.length - 1].maximum_amount == null)
                )}
                className="text-sm font-semibold text-blue-700 disabled:text-slate-400"
            >
                + Add price band
            </button>
        </section>
    );
}

function PayoutModal({ value, onClose, onSaved }) {
    const [status, setStatus] = useState("approved");
    const [paymentMethod, setPaymentMethod] = useState("");
    const [paymentDetails, setPaymentDetails] = useState({});
    const [reference, setReference] = useState("");
    const [note, setNote] = useState("");
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (value) {
            setStatus(
                value.status === "requested"
                    ? "approved"
                    : value.status === "approved"
                      ? "processing"
                      : "paid"
            );
            setPaymentMethod("");
            setPaymentDetails({});
            setReference("");
            setNote("");
        }
    }, [value]);
    if (!value) return null;
    const allowed =
        value.status === "requested"
            ? ["approved", "rejected"]
            : value.status === "approved"
              ? ["processing", "paid", "rejected"]
              : ["paid", "rejected"];
    const save = async () => {
        setSaving(true);
        try {
            await sellerService.updatePayout(value.id, {
                status,
                payment_method: status === "paid" ? paymentMethod : null,
                payment_reference: reference || null,
                payment_details: status === "paid" ? paymentDetails : {},
                note: note || null,
            });
            onSaved();
        } catch (error) {
            toastNotify.error(
                Object.values(error.response?.data?.errors || {}).flat()[0] ||
                    "Unable to update payout."
            );
        } finally {
            setSaving(false);
        }
    };
    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title={`Manage ${value.payout_number}`}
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
                        {saving ? "Updating..." : "Update payout"}
                    </button>
                </>
            }
        >
            <div className="space-y-4 pt-4">
                <p className="rounded-lg bg-slate-50 p-3 font-semibold">
                    {value.seller?.name} · {money(value.amount, value.currency)}
                </p>
                <Select
                    label="Next status"
                    value={status}
                    options={allowed.map((item) => ({
                        value: item,
                        label: item[0].toUpperCase() + item.slice(1),
                    }))}
                    onChange={setStatus}
                />
                {status === "paid" ? (
                    <label className="block text-sm font-medium text-slate-700">
                        <span>
                            Paid from<span className="ml-0.5 text-rose-500">*</span>
                        </span>
                        <PaymentMethodSelect
                            value={paymentMethod}
                            usage="pay"
                            className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3"
                            detailsValue={paymentDetails}
                            referenceValue={reference}
                            detailsContext="payment"
                            onChange={setPaymentMethod}
                            onDetailsChange={setPaymentDetails}
                            onReferenceChange={setReference}
                        />
                        <span className="mt-1.5 block text-xs text-slate-500">
                            This creates a linked Seller Payout expense and payment in Accounts
                            &amp; Finance.
                        </span>
                    </label>
                ) : null}
                <label className="block text-sm font-medium text-slate-700">
                    Note
                    <textarea
                        rows="3"
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 p-3"
                    />
                </label>
            </div>
        </CommonModal>
    );
}

function Field({ label, value, onChange = () => {}, type = "text", disabled = false }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <input
                type={type}
                disabled={disabled}
                value={value ?? ""}
                onChange={(event) => onChange(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3"
            />
        </label>
    );
}
function Select({ label, value, options, onChange, empty, disabled = false }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            <select
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3"
            >
                {empty !== undefined ? <option value="">{empty}</option> : null}
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </label>
    );
}
