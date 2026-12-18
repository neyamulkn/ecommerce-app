import { useEffect, useState } from "react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import InputSelect from "@backend/components/input/InputSelect";
import ToggleButton from "@backend/components/input/toggle/ToggleButton";
import PageTitle from "@backend/components/PageTitle";
import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useCan from "@backend/hooks/useCan";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { sellerSubscriptionService } from "../services/sellerSubscriptionService";

const emptyPlan = {
    name: "",
    description: "",
    billing_interval: "monthly",
    price: "0",
    commission_behavior: "normal",
    commission_value: "",
    entitlements: {
        product_listing_limit: "",
        staff_account_limit: "",
        offer_creation_limit: "",
        coupon_creation_limit: "",
        campaign_participation: false,
        advanced_reports: false,
        bulk_product_tools: false,
        priority_support: false,
    },
    trial_days: 0,
    status: "active",
    sort_order: 0,
};
const statusOptions = ["active", "inactive"].map((value) => ({
    value,
    label: titleCase(value),
}));

export default function SellerSubscriptionsDashboard() {
    const can = useCan();
    const [tab, setTab] = useState("subscriptions");
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({});
    const [cursor, setCursor] = useState(null);
    const [filters, setFilters] = useState({ search: "", status: "" });
    const [query, setQuery] = useState({ search: "", status: "" });
    const [loading, setLoading] = useState(true);
    const [plan, setPlan] = useState(null);
    const [assigning, setAssigning] = useState(false);
    const [planOptions, setPlanOptions] = useState([]);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        sellerSubscriptionService
            .planOptions()
            .then(({ data }) => setPlanOptions(data.data || []))
            .catch(() => setPlanOptions([]));
    }, [reload]);

    useEffect(() => {
        setLoading(true);
        const request =
            tab === "plans"
                ? sellerSubscriptionService.plans({ ...query, cursor, per_page: 20 })
                : sellerSubscriptionService.subscriptions({ ...query, cursor, per_page: 20 });
        request
            .then(({ data }) => {
                setItems(data.data || []);
                setMeta(data.meta || {});
            })
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Unable to load subscriptions.")
            )
            .finally(() => setLoading(false));
    }, [cursor, query, reload, tab]);

    const refresh = () => {
        setCursor(null);
        setReload((value) => value + 1);
    };
    const changeTab = (next) => {
        setTab(next);
        setItems([]);
        setCursor(null);
        setFilters({ search: "", status: "" });
        setQuery({ search: "", status: "" });
    };

    return (
        <div className="space-y-5">
            <PageTitle title="Seller Subscriptions" />
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Seller Subscriptions</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage seller plans and commission benefits without changing commission
                        rules.
                    </p>
                </div>
                {tab === "plans" && can("seller-subscriptions-plans-manage") ? (
                    <PrimaryButton onClick={() => setPlan({ ...emptyPlan })}>
                        Add plan
                    </PrimaryButton>
                ) : tab === "subscriptions" && can("seller-subscriptions-manage") ? (
                    <PrimaryButton onClick={() => setAssigning(true)}>Assign plan</PrimaryButton>
                ) : null}
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
                Commission rules calculate the base fee first. The seller&apos;s current plan then
                applies its benefit to future order items.
            </div>

            <div className="flex gap-2 border-b border-slate-200">
                {[
                    ["subscriptions", "Seller subscriptions"],
                    ["plans", "Plans"],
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
                title={tab === "plans" ? "Subscription plans" : "Seller subscriptions"}
                filters={filters}
                setFilters={setFilters}
                onSearch={() => {
                    setCursor(null);
                    setQuery({ ...filters });
                }}
                onReset={() => {
                    setFilters({ search: "", status: "" });
                    setQuery({ search: "", status: "" });
                    setCursor(null);
                }}
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: tab === "plans" ? "Search plans..." : "Search sellers...",
                        showInToolbar: true,
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        options:
                            tab === "plans"
                                ? statusOptions
                                : ["trialing", "active", "cancelled", "expired"].map((value) => ({
                                      value,
                                      label: titleCase(value),
                                  })),
                    },
                ]}
            />

            <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                {tab === "plans" ? (
                    <PlanTable
                        items={items}
                        canManage={can("seller-subscriptions-plans-manage")}
                        onEdit={setPlan}
                        onDelete={async (item) => {
                            if (!globalThis.confirm(`Delete “${item.name}”?`)) return;
                            try {
                                await sellerSubscriptionService.deletePlan(item.id);
                                toastNotify.success("Subscription plan deleted.");
                                refresh();
                            } catch (error) {
                                toastNotify.error(firstError(error, "Unable to delete plan."));
                            }
                        }}
                    />
                ) : (
                    <SubscriptionTable
                        items={items}
                        canManage={can("seller-subscriptions-manage")}
                        onCancel={async (item) => {
                            if (!globalThis.confirm(`Cancel ${item.seller?.name}'s subscription?`))
                                return;
                            try {
                                await sellerSubscriptionService.cancel(item.id);
                                toastNotify.success("Seller subscription cancelled.");
                                refresh();
                            } catch (error) {
                                toastNotify.error(
                                    firstError(error, "Unable to cancel subscription.")
                                );
                            }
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

            <PlanModal value={plan} onClose={() => setPlan(null)} onSaved={refresh} />
            <AssignModal
                open={assigning}
                plans={planOptions}
                onClose={() => setAssigning(false)}
                onSaved={refresh}
            />
        </div>
    );
}

function PlanTable({ items, canManage, onEdit, onDelete }) {
    return (
        <Table
            headers={["Plan", "Price", "Commission benefit", "Subscribers", "Status", "Actions"]}
        >
            {items.map((item) => (
                <tr key={item.id} className="border-t border-slate-100">
                    <Cell>
                        <span className="block font-semibold text-slate-900">{item.name}</span>
                        <span className="text-xs text-slate-500">
                            {titleCase(item.billing_interval)}
                        </span>
                    </Cell>
                    <Cell>{money(item.price, item.currency)}</Cell>
                    <Cell>{benefitLabel(item)}</Cell>
                    <Cell>{item.active_subscriptions_count}</Cell>
                    <Cell>{titleCase(item.status)}</Cell>
                    <Cell className="text-right">
                        {canManage ? (
                            <span className="space-x-3">
                                <button
                                    className="font-semibold text-blue-700"
                                    onClick={() => onEdit(item)}
                                >
                                    Edit
                                </button>
                                <button
                                    className="font-semibold text-red-600"
                                    onClick={() => onDelete(item)}
                                >
                                    Delete
                                </button>
                            </span>
                        ) : (
                            "—"
                        )}
                    </Cell>
                </tr>
            ))}
        </Table>
    );
}

function SubscriptionTable({ items, canManage, onCancel }) {
    return (
        <Table headers={["Seller", "Plan", "Benefit", "Current period ends", "Status", "Action"]}>
            {items.map((item) => (
                <tr key={item.id} className="border-t border-slate-100">
                    <Cell className="font-semibold text-slate-900">{item.seller?.name}</Cell>
                    <Cell>{item.plan?.name}</Cell>
                    <Cell>{benefitLabel(item.plan || {})}</Cell>
                    <Cell>
                        {item.current_period_ends_at
                            ? formatDate(item.current_period_ends_at)
                            : "Lifetime"}
                    </Cell>
                    <Cell>{titleCase(item.status)}</Cell>
                    <Cell className="text-right">
                        {canManage && ["trialing", "active"].includes(item.status) ? (
                            <button
                                className="font-semibold text-red-600"
                                onClick={() => onCancel(item)}
                            >
                                Cancel
                            </button>
                        ) : (
                            "—"
                        )}
                    </Cell>
                </tr>
            ))}
        </Table>
    );
}

function PlanModal({ value, onClose, onSaved }) {
    const [form, setForm] = useState(emptyPlan);
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (value) {
            setForm({
                ...emptyPlan,
                ...value,
                entitlements: {
                    ...emptyPlan.entitlements,
                    ...(value.entitlements || {}),
                },
            });
        }
    }, [value]);
    if (!value) return null;
    const save = async () => {
        setSaving(true);
        try {
            if (value.id) await sellerSubscriptionService.updatePlan(value.id, form);
            else await sellerSubscriptionService.createPlan(form);
            toastNotify.success(
                value.id ? "Subscription plan updated." : "Subscription plan created."
            );
            onClose();
            onSaved();
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to save plan."));
        } finally {
            setSaving(false);
        }
    };
    const set = (key, next) => setForm((current) => ({ ...current, [key]: next }));
    const setEntitlement = (key, next) =>
        setForm((current) => ({
            ...current,
            entitlements: { ...current.entitlements, [key]: next },
        }));

    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title={value.id ? "Edit subscription plan" : "Add subscription plan"}
            width="max-w-3xl"
            footer={
                <ModalActions saving={saving} onClose={onClose} onSave={save} label="Save plan" />
            }
        >
            <div className="grid gap-4 pt-4 sm:grid-cols-2">
                <Field
                    label="Plan name"
                    required
                    value={form.name}
                    onChange={(next) => set("name", next)}
                />
                <InputSelect
                    label="Billing interval"
                    required
                    value={form.billing_interval}
                    options={["monthly", "yearly", "lifetime"].map((item) => ({
                        value: item,
                        label: titleCase(item),
                    }))}
                    onChange={(next) => set("billing_interval", next)}
                />
                <Field
                    label="Price"
                    required
                    type="number"
                    value={form.price}
                    onChange={(next) => set("price", next)}
                />
                <Field
                    label="Trial days"
                    required
                    type="number"
                    value={form.trial_days}
                    onChange={(next) => set("trial_days", next)}
                />
                <InputSelect
                    label="Commission benefit"
                    required
                    value={form.commission_behavior}
                    options={[
                        { value: "normal", label: "Normal commission" },
                        { value: "free", label: "0% commission" },
                        { value: "override", label: "Use a fixed commission rate" },
                        { value: "discount", label: "Discount the normal commission" },
                    ]}
                    onChange={(next) => set("commission_behavior", next)}
                />
                {["override", "discount"].includes(form.commission_behavior) ? (
                    <Field
                        label={
                            form.commission_behavior === "override"
                                ? "Commission rate (%)"
                                : "Commission discount (%)"
                        }
                        required
                        type="number"
                        value={form.commission_value}
                        onChange={(next) => set("commission_value", next)}
                    />
                ) : null}
                <InputSelect
                    label="Status"
                    required
                    value={form.status}
                    options={statusOptions}
                    onChange={(next) => set("status", next)}
                />
                <Field
                    label="Sort order"
                    required
                    type="number"
                    value={form.sort_order}
                    onChange={(next) => set("sort_order", next)}
                />
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                    Description
                    <textarea
                        className="mt-1.5 w-full rounded-lg border border-slate-200 p-3"
                        rows="3"
                        value={form.description || ""}
                        onChange={(event) => set("description", event.target.value)}
                    />
                </label>
                <EntitlementFields values={form.entitlements} onChange={setEntitlement} />
            </div>
        </CommonModal>
    );
}

function EntitlementFields({ values, onChange }) {
    const limits = [
        ["product_listing_limit", "Published product limit"],
        ["staff_account_limit", "Staff account limit"],
        ["offer_creation_limit", "Active offer limit"],
        ["coupon_creation_limit", "Active coupon limit"],
    ];
    const switches = [
        ["campaign_participation", "Admin campaign participation"],
        ["advanced_reports", "Advanced analytics and reports"],
        ["bulk_product_tools", "Bulk product import/export"],
        ["priority_support", "Priority support"],
    ];

    return (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
            <div>
                <h3 className="font-semibold text-slate-900">Plan benefits</h3>
                <p className="mt-1 text-xs text-slate-500">
                    Leave a numeric limit empty for unlimited access.
                </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                {limits.map(([key, label]) => (
                    <Field
                        key={key}
                        label={label}
                        type="number"
                        value={values[key] ?? ""}
                        placeholder="Unlimited"
                        onChange={(next) => onChange(key, next)}
                    />
                ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
                {switches.map(([key, label]) => (
                    <div
                        key={key}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3"
                    >
                        <span className="text-sm font-medium text-slate-700">{label}</span>
                        <ToggleButton
                            isActive={Boolean(values[key])}
                            onClick={(next) => onChange(key, next)}
                            tooltip={false}
                            size="sm"
                        />
                    </div>
                ))}
            </div>
        </div>
    );
}

function AssignModal({ open, plans, onClose, onSaved }) {
    const [sellerId, setSellerId] = useState("");
    const [planId, setPlanId] = useState("");
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (open) {
            setSellerId("");
            setPlanId("");
        }
    }, [open]);
    if (!open) return null;
    const save = async () => {
        setSaving(true);
        try {
            await sellerSubscriptionService.assign({ seller_id: sellerId, plan_id: planId });
            toastNotify.success("Seller subscription assigned.");
            onClose();
            onSaved();
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to assign plan."));
        } finally {
            setSaving(false);
        }
    };
    return (
        <CommonModal
            isOpen
            onClose={onClose}
            title="Assign subscription plan"
            width="max-w-xl"
            footer={
                <ModalActions saving={saving} onClose={onClose} onSave={save} label="Assign plan" />
            }
        >
            <div className="space-y-4 pt-4">
                <label className="block text-sm font-medium text-slate-700">
                    Seller <span className="text-rose-500">*</span>
                    <AsyncSearchableSelect
                        endpoint="/seller-subscriptions/seller-options"
                        value={sellerId}
                        valueKey="id"
                        labelKey="name"
                        descriptionKey="description"
                        selectedParam="selected_id"
                        placeholder="Select seller"
                        searchPlaceholder="Search sellers..."
                        onChange={setSellerId}
                        className="mt-1.5"
                    />
                </label>
                <InputSelect
                    label="Plan"
                    required
                    value={planId}
                    placeholder="Select plan"
                    options={plans.map((item) => ({
                        value: item.id,
                        label: `${item.name} · ${money(item.price, item.currency)} / ${item.billing_interval}`,
                    }))}
                    onChange={setPlanId}
                />
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                    Assigning a new plan immediately ends the seller&apos;s current plan. Previous
                    subscription history is preserved.
                </p>
            </div>
        </CommonModal>
    );
}

function ModalActions({ saving, onClose, onSave, label }) {
    return (
        <div className="flex gap-2">
            <button type="button" className="rounded-lg border px-4 py-2" onClick={onClose}>
                Cancel
            </button>
            <button
                type="button"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-60"
                onClick={onSave}
            >
                {saving ? "Saving..." : label}
            </button>
        </div>
    );
}

function PrimaryButton({ onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
        >
            {children}
        </button>
    );
}

function Table({ headers, children }) {
    return (
        <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
                <tr>
                    {headers.map((header) => (
                        <th key={header} className="px-4 py-3 last:text-right">
                            {header}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>{children}</tbody>
        </table>
    );
}

function Cell({ className = "", children }) {
    return <td className={`px-4 py-3 ${className}`}>{children}</td>;
}

function Field({
    label,
    value,
    onChange,
    type = "text",
    required = false,
    placeholder = undefined,
}) {
    return (
        <label className="text-sm font-medium text-slate-700">
            {label}
            {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
            <input
                type={type}
                min={type === "number" ? 0 : undefined}
                value={value ?? ""}
                placeholder={placeholder}
                onChange={(event) => onChange(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3"
            />
        </label>
    );
}

function benefitLabel(item) {
    if (item.commission_behavior === "free") return "0% commission";
    if (item.commission_behavior === "override")
        return `${Number(item.commission_value || 0)}% commission`;
    if (item.commission_behavior === "discount")
        return `${Number(item.commission_value || 0)}% off normal commission`;
    return "Normal commission";
}

function money(value, currency = null) {
    return formatCurrency(value, currency);
}

function formatDate(value) {
    return adminFormatDate(value);
}

function titleCase(value = "") {
    return String(value)
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function firstError(error, fallback) {
    return (
        Object.values(error.response?.data?.errors || {}).flat()[0] ||
        error.response?.data?.message ||
        fallback
    );
}
