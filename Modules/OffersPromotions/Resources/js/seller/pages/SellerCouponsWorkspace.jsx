import { Pencil, Power, TicketPercent, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import CommonInput from "@backend/components/input/CommonInput";
import DateTimeInput from "@backend/components/input/DateTimeInput";
import InputSelect from "@backend/components/input/InputSelect";
import { ToggleButton } from "@backend/components/input/toggle";
import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";
import EcommerceRecordPicker from "@module/Ecommerce/Resources/js/backend/pages/coupons/components/CouponRecordPicker";
import useSellerCan from "@module/MultiVendor/Resources/js/seller/useSellerCan";

import { sellerCampaignService, sellerCouponPickerService } from "../sellerCampaignService";

const emptyForm = () => ({
    name: "",
    code: "",
    type: "percentage",
    value: "",
    minimum_purchase: "",
    maximum_discount: "",
    usage_limit: "",
    uses_per_customer: "",
    starts_at: "",
    ends_at: "",
    allow_sale_products: true,
    product_ids: [],
});

export default function SellerCouponsWorkspace() {
    const can = useSellerCan();
    const canManage = can("seller-coupons-manage");
    const [overview, setOverview] = useState(null);
    const [filters, setFilters] = useState({ search: "", status: "" });
    const [query, setQuery] = useState({ search: "", status: "" });
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: { pagination_type: "cursor" } });
    const [editing, setEditing] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        sellerCampaignService
            .overview()
            .then(({ data }) => setOverview(data.data))
            .catch(() => setError("Unable to load plan usage."));
    }, [revision]);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerCampaignService
            .coupons({ ...query, cursor: cursor || undefined, per_page: 20 })
            .then(({ data }) => active && setResult(data.data))
            .catch((requestError) => active && setError(messageFrom(requestError, "Unable to load coupons.")))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [cursor, query, revision]);

    const refresh = () => setRevision((value) => value + 1);
    const edit = async (coupon) => {
        try {
            const { data } = await sellerCampaignService.coupon(coupon.id);
            setEditing(data.data);
        } catch (requestError) {
            toastNotify.error(messageFrom(requestError, "Unable to load this coupon."));
        }
    };
    const toggleStatus = async (coupon) => {
        try {
            await sellerCampaignService.updateCouponStatus(coupon.id, !coupon.is_active);
            toastNotify.success(coupon.is_active ? "Coupon deactivated." : "Coupon activated.");
            refresh();
        } catch (requestError) {
            toastNotify.error(messageFrom(requestError, "Unable to update coupon status."));
        }
    };
    const remove = async (coupon) => {
        if (!globalThis.confirm(`Remove “${coupon.name}”?`)) return;
        try {
            await sellerCampaignService.deleteCoupon(coupon.id);
            toastNotify.success("Coupon removed.");
            refresh();
        } catch (requestError) {
            toastNotify.error(messageFrom(requestError, "Unable to remove coupon."));
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950">Coupons</h1>
                    <p className="mt-1 text-sm text-slate-600">
                        Create codes for selected products from your store. Coupons never discount another seller’s products.
                    </p>
                </div>
                {canManage ? (
                    <Button onClick={() => setEditing({})}>
                        <TicketPercent /> Create coupon
                    </Button>
                ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                <QuotaCard label="Active coupons" value={overview?.limits?.coupons?.used ?? "—"} />
                <QuotaCard label="Plan limit" value={overview ? limitLabel(overview.limits?.coupons?.limit) : "—"} />
                <QuotaCard label="Available" value={overview ? limitLabel(overview.limits?.coupons?.remaining) : "—"} />
            </div>

            <DataTableFilters
                title="Coupon list"
                variant="compact"
                fields={[
                    { name: "search", type: "search", showInToolbar: true, placeholder: "Search name or code..." },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        options: [
                            { value: "active", label: "Active" },
                            { value: "inactive", label: "Inactive" },
                        ],
                    },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                debounceMs={400}
                onSearch={() => {
                    setCursor(null);
                    setQuery({ ...filters });
                }}
                onReset={() => {
                    setFilters({ search: "", status: "" });
                    setQuery({ search: "", status: "" });
                    setCursor(null);
                }}
            />
            <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                        <tr>
                            <th className="px-4 py-3">Coupon</th>
                            <th className="px-4 py-3">Discount</th>
                            <th className="px-4 py-3">Uses</th>
                            <th className="px-4 py-3">Status</th>
                            {canManage ? <th className="px-4 py-3 text-right">Actions</th> : null}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {(result.items || []).map((coupon) => (
                            <tr key={coupon.id}>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-900">{coupon.name}</p>
                                    <p className="text-xs font-medium text-blue-600">{coupon.code}</p>
                                </td>
                                <td className="px-4 py-3">{discountLabel(coupon)}</td>
                                <td className="px-4 py-3">
                                    {coupon.used_count || 0}{coupon.usage_limit ? ` / ${coupon.usage_limit}` : ""}
                                </td>
                                <td className="px-4 py-3">
                                    <span className={coupon.is_active ? activeClass : inactiveClass}>
                                        {coupon.is_active ? "Active" : "Inactive"}
                                    </span>
                                </td>
                                {canManage ? (
                                    <td className="px-4 py-3">
                                        <div className="flex justify-end gap-1">
                                            <Button size="icon-sm" variant="ghost" title="Edit" onClick={() => edit(coupon)}><Pencil /></Button>
                                            <Button size="icon-sm" variant="ghost" title={coupon.is_active ? "Deactivate" : "Activate"} onClick={() => toggleStatus(coupon)}><Power /></Button>
                                            <Button size="icon-sm" variant="ghost" className="text-red-600" title="Delete" onClick={() => remove(coupon)}><Trash2 /></Button>
                                        </div>
                                    </td>
                                ) : null}
                            </tr>
                        ))}
                    </tbody>
                </table>
                {loading ? <p className="p-8 text-center text-sm text-slate-500">Loading coupons…</p> : null}
                {!loading && !result.items?.length ? <p className="p-8 text-center text-sm text-slate-500">No coupons found.</p> : null}
                {error ? <p className="p-4 text-center text-sm text-red-600">{error}</p> : null}
                <DataTablePagination meta={result.meta || {}} cursor={cursor} setCursor={setCursor} loading={loading} />
            </div>

            <CouponFormModal
                coupon={editing}
                onClose={() => setEditing(null)}
                onSaved={() => {
                    setEditing(null);
                    refresh();
                }}
            />
        </div>
    );
}

function CouponFormModal({ coupon, onClose, onSaved }) {
    const [form, setForm] = useState(emptyForm());
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setForm(coupon?.id ? {
            ...emptyForm(),
            ...coupon,
            product_ids: coupon.conditions?.product_ids || [],
            allow_sale_products: coupon.conditions?.allow_sale_products ?? true,
        } : emptyForm());
        setErrors({});
    }, [coupon]);

    const change = (name, value) => {
        setForm((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: undefined }));
    };
    const save = async () => {
        setSaving(true);
        setErrors({});
        try {
            await sellerCampaignService.saveCoupon(coupon?.id, normalize(form));
            toastNotify.success(coupon?.id ? "Coupon updated." : "Coupon saved. Activate it when ready.");
            onSaved();
        } catch (requestError) {
            setErrors(requestError.response?.data?.errors || {});
            toastNotify.error(messageFrom(requestError, "Unable to save coupon."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <CommonModal
            isOpen={coupon !== null}
            onClose={onClose}
            title={coupon?.id ? "Edit coupon" : "Create coupon"}
            width="max-w-4xl"
            height="max-h-[82vh]"
            footer={<div className="flex gap-2"><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save coupon"}</Button></div>}
        >
            <div className="space-y-5 pt-4">
                <div className="grid gap-4 md:grid-cols-2">
                    <Field><CommonInput label="Coupon name" required value={form.name} placeholder="e.g. Eid welcome discount" onChange={(event) => change("name", event.target.value)} /><FieldError error={errors.name} /></Field>
                    <Field>
                        <CommonInput label="Coupon code" required value={form.code} placeholder="e.g. EID10" onChange={(event) => change("code", event.target.value.toUpperCase())} rightIcon={<TicketPercent className="size-4" />} rightIconOnClick={() => change("code", generateCode())} />
                        <FieldError error={errors.code} />
                    </Field>
                    <Field><InputSelect label="Discount type" required value={form.type} options={[{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed amount" }, { value: "free_shipping", label: "Free shipping" }]} onChange={(value) => change("type", value)} /><FieldError error={errors.type} /></Field>
                    <Field><CommonInput type="number" label={form.type === "percentage" ? "Discount (%)" : form.type === "fixed" ? "Discount amount" : "Discount value"} required value={form.type === "free_shipping" ? 0 : form.value} disabled={form.type === "free_shipping"} min="0" max={form.type === "percentage" ? 100 : undefined} onChange={(event) => change("value", event.target.value)} /><FieldError error={errors.value} /></Field>
                    <Field><CommonInput type="number" label="Minimum purchase" value={form.minimum_purchase} placeholder="No minimum" onChange={(event) => change("minimum_purchase", event.target.value)} /><FieldError error={errors.minimum_purchase} /></Field>
                    <Field><CommonInput type="number" label="Maximum discount" value={form.maximum_discount} placeholder="No maximum" disabled={form.type !== "percentage"} onChange={(event) => change("maximum_discount", event.target.value)} /><FieldError error={errors.maximum_discount} /></Field>
                    <Field><CommonInput type="number" label="Total usage limit" value={form.usage_limit} placeholder="Unlimited" min="1" onChange={(event) => change("usage_limit", event.target.value)} /><FieldError error={errors.usage_limit} /></Field>
                    <Field><CommonInput type="number" label="Uses per customer" value={form.uses_per_customer} placeholder="Unlimited" min="1" onChange={(event) => change("uses_per_customer", event.target.value)} /><FieldError error={errors.uses_per_customer} /></Field>
                    <Field><DateTimeInput label="Starts at" name="starts_at" value={form.starts_at} onChange={(value) => change("starts_at", value)} errorMessage={firstError(errors.starts_at)} /></Field>
                    <Field><DateTimeInput label="Ends at" name="ends_at" value={form.ends_at} onChange={(value) => change("ends_at", value)} errorMessage={firstError(errors.ends_at)} /></Field>
                </div>

                <div className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-3">
                        <p className="font-semibold text-slate-900">Products</p>
                        <p className="text-xs text-slate-500">Choose products from your store that can receive this coupon.</p>
                    </div>
                    <EcommerceRecordPicker type="products" name="product_ids" required value={form.product_ids} onChange={(value) => change("product_ids", value)} error={firstError(errors.product_ids)} dataService={sellerCouponPickerService} description="Search and select products from your store. Only these products will receive the discount." />
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
                    <div>
                        <p className="font-semibold text-slate-900">Include sale-priced products</p>
                        <p className="mt-1 text-xs text-slate-500">Allow this coupon on your products that already have a sale price.</p>
                    </div>
                    <ToggleButton tooltip={false} isActive={Boolean(form.allow_sale_products)} onClick={(value) => change("allow_sale_products", value)} />
                </div>
            </div>
        </CommonModal>
    );
}

function normalize(form) {
    const nullable = (value) => value === "" || value === null ? null : value;
    return {
        ...form,
        value: form.type === "free_shipping" ? 0 : form.value,
        minimum_purchase: form.minimum_purchase === "" ? 0 : form.minimum_purchase,
        maximum_discount: form.type === "percentage" ? nullable(form.maximum_discount) : null,
        usage_limit: nullable(form.usage_limit),
        uses_per_customer: nullable(form.uses_per_customer),
        starts_at: nullable(form.starts_at),
        ends_at: nullable(form.ends_at),
    };
}

function generateCode() {
    return `SAVE-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
}

function discountLabel(coupon) {
    if (coupon.type === "free_shipping") return "Free shipping";
    return coupon.type === "percentage" ? `${Number(coupon.value)}%` : formatCurrency(coupon.value);
}

function QuotaCard({ label, value }) {
    return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-xl font-bold text-slate-900">{value}</p></div>;
}

function Field({ children }) { return <div>{children}</div>; }
function FieldError({ error }) { return firstError(error) ? <p className="mt-1 text-xs text-red-600">{firstError(error)}</p> : null; }
function firstError(error) { return Array.isArray(error) ? error[0] : error; }
function limitLabel(value) { return value === null || value === undefined ? "Unlimited" : value; }
function messageFrom(error, fallback) { return error.response?.data?.message || firstError(Object.values(error.response?.data?.errors || {})[0]) || fallback; }

const activeClass = "inline-flex rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700";
const inactiveClass = "inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600";
