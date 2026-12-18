import { BadgePercent, CalendarClock, PackageCheck, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import CommonInput from "@backend/components/input/CommonInput";
import InputLabel from "@backend/components/input/InputLabel";
import InputSelect from "@backend/components/input/InputSelect";
import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";
import OfferProductRuleHint from "@module/OffersPromotions/Resources/js/shared/components/OfferProductRuleHint";
import {
    currentUnitPrice,
    validateOfferProductEntry,
} from "@module/OffersPromotions/Resources/js/shared/utils/offerProductPricing";

import { sellerCampaignHttp, sellerCampaignService } from "../sellerCampaignService";

const emptySubmission = {
    product_id: "",
    variant_id: "",
    offer_price: "",
    discount_percentage: "",
    offer_quantity: "",
};

export default function SellerCampaignPage({ mode, title, description }) {
    const [overview, setOverview] = useState(null);
    const [overviewError, setOverviewError] = useState("");

    useEffect(() => {
        let active = true;
        sellerCampaignService
            .overview()
            .then(({ data }) => active && setOverview(data.data))
            .catch(() => active && setOverviewError("Unable to load your plan limits."));
        return () => {
            active = false;
        };
    }, []);

    return (
        <div className="space-y-5">
            <header className="flex items-start gap-4">
                <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                    <BadgePercent className="size-6" />
                </div>
                <div>
                    <h1 className="text-2xl font-semibold text-slate-950">{title}</h1>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
                </div>
            </header>

            {overviewError ? (
                <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {overviewError}
                </p>
            ) : null}

            <QuotaSummary mode={mode} overview={overview} />

            {mode === "marketplace" ? (
                <MarketplaceCampaigns overview={overview} />
            ) : (
                <SellerOwnedCampaigns mode={mode} overview={overview} />
            )}
        </div>
    );
}

function QuotaSummary({ mode, overview }) {
    const key = mode === "promotions" ? "coupons" : "offers";
    const quota = overview?.limits?.[key];
    if (mode === "marketplace") return null;

    return (
        <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Active" value={quota?.used ?? "—"} />
            <Stat label="Plan limit" value={limitLabel(quota?.limit)} />
            <Stat label="Available" value={limitLabel(quota?.remaining)} />
        </div>
    );
}

function Stat({ label, value }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-950">{value}</p>
        </div>
    );
}

function SellerOwnedCampaigns({ mode, overview }) {
    const noun = mode === "promotions" ? "promotion or coupon" : "offer";
    const quota = overview?.limits?.[mode === "promotions" ? "coupons" : "offers"];
    const atLimit = quota?.remaining === 0;

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3">
                <PackageCheck className="mt-0.5 size-5 text-blue-700" />
                <div>
                    <h2 className="font-semibold text-slate-950">Seller-created {mode}</h2>
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                        Your plan allowance is ready. Create and management will use the same
                        campaign engine and validation as the admin portal.
                    </p>
                    {atLimit ? (
                        <p className="mt-3 text-sm font-medium text-amber-700">
                            Your active {noun} limit is reached. Deactivate one before creating
                            another.
                        </p>
                    ) : null}
                </div>
            </div>
        </section>
    );
}

function MarketplaceCampaigns({ overview }) {
    const [filters, setFilters] = useState({ search: "" });
    const [query, setQuery] = useState({ search: "" });
    const [cursor, setCursor] = useState(null);
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ pagination_type: "cursor" });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selected, setSelected] = useState(null);
    const [viewingSubmissions, setViewingSubmissions] = useState(null);

    const load = useCallback(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerCampaignService
            .marketplace({ ...query, cursor: cursor || undefined, per_page: 20 })
            .then(({ data }) => {
                if (!active) return;
                setItems(data.data?.items || []);
                setMeta(data.data?.meta || { pagination_type: "cursor" });
            })
            .catch((requestError) => {
                if (active) setError(messageFrom(requestError, "Unable to load campaigns."));
            })
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [cursor, query]);

    useEffect(() => load(), [load]);

    if (overview && !overview.campaign_participation) {
        return (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-6">
                <h2 className="font-semibold text-amber-950">
                    Campaign participation is not included
                </h2>
                <p className="mt-1 text-sm text-amber-800">
                    Upgrade or change your seller plan to submit products to marketplace campaigns.
                </p>
            </section>
        );
    }

    return (
        <section>
            <DataTableFilters
                title="Available campaigns"
                variant="compact"
                fields={[
                    {
                        name: "search",
                        type: "search",
                        showInToolbar: true,
                        placeholder: "Search campaigns...",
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
                    setFilters({ search: "" });
                    setQuery({ search: "" });
                    setCursor(null);
                }}
            />
            <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                        <tr>
                            <th className="px-4 py-3">Campaign</th>
                            <th className="px-4 py-3">Pricing rule</th>
                            <th className="px-4 py-3">Schedule</th>
                            <th className="px-4 py-3">Submitted</th>
                            <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {items.map((campaign) => (
                            <tr key={campaign.id}>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-900">{campaign.name}</p>
                                    <p className="text-xs capitalize text-slate-500">
                                        {benefitName(campaign.benefit_type)}
                                        {campaign.approval_required ? " · Approval required" : ""}
                                    </p>
                                </td>
                                <td className="px-4 py-3 text-slate-700">
                                    {pricingLabel(campaign)}
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                    <CampaignSchedule campaign={campaign} />
                                </td>
                                <td className="px-4 py-3 font-medium text-slate-700">
                                    {campaign.submitted_products_count}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    <div className="flex justify-end gap-2">
                                        {campaign.submitted_products_count > 0 ? (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setViewingSubmissions(campaign)}
                                            >
                                                My submissions
                                            </Button>
                                        ) : null}
                                        <Button size="sm" onClick={() => setSelected(campaign)}>
                                            Submit product
                                        </Button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!items.length && !loading ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                        <Search className="mx-auto mb-2 size-6" />
                        No available marketplace campaigns found.
                    </div>
                ) : null}
                {loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">Loading campaigns…</p>
                ) : null}
                {error ? <p className="p-4 text-center text-sm text-red-600">{error}</p> : null}
                <DataTablePagination
                    meta={meta}
                    cursor={cursor}
                    setCursor={setCursor}
                    loading={loading}
                />
            </div>
            <ProductSubmissionModal
                campaign={selected}
                onClose={() => setSelected(null)}
                onSaved={() => {
                    setSelected(null);
                    load();
                }}
            />
            <MarketplaceSubmissionsModal
                campaign={viewingSubmissions}
                onClose={() => setViewingSubmissions(null)}
                onChanged={load}
            />
        </section>
    );
}

function MarketplaceSubmissionsModal({ campaign, onClose, onChanged }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState(null);

    const load = useCallback(() => {
        if (!campaign) return;
        setLoading(true);
        setError("");
        sellerCampaignService
            .marketplaceItems(campaign.id, { per_page: 50 })
            .then(({ data }) => setItems(data.data?.items || []))
            .catch((requestError) =>
                setError(messageFrom(requestError, "Unable to load your submissions."))
            )
            .finally(() => setLoading(false));
    }, [campaign]);

    useEffect(() => {
        setItems([]);
        setEditing(null);
        if (campaign) load();
    }, [campaign, load]);

    return (
        <>
            <CommonModal
                isOpen={Boolean(campaign)}
                onClose={onClose}
                title={campaign ? `My submissions Â· ${campaign.name}` : "My submissions"}
                width="max-w-3xl"
                height="max-h-[75vh]"
            >
                <div className="space-y-3 pt-4">
                    {loading ? (
                        <p className="text-sm text-slate-500">Loading submissionsâ€¦</p>
                    ) : null}
                    {!loading && !items.length ? (
                        <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">
                            No products submitted yet.
                        </p>
                    ) : null}
                    {items.map((item) => (
                        <div key={item.id} className="rounded-xl border border-slate-200 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <p className="font-semibold text-slate-900">
                                        {item.product?.title}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        {item.variant?.sku ||
                                            item.product?.sku ||
                                            `Product #${item.product_id}`}
                                    </p>
                                </div>
                                <span
                                    className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${
                                        item.status === "approved"
                                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                            : item.status === "rejected"
                                              ? "bg-red-50 text-red-700 ring-red-200"
                                              : item.status === "paused"
                                                ? "bg-amber-50 text-amber-700 ring-amber-200"
                                                : "bg-blue-50 text-blue-700 ring-blue-200"
                                    }`}
                                >
                                    {item.status}
                                </span>
                            </div>
                            {item.status === "rejected" ? (
                                <div className="mt-3 rounded-lg border border-red-100 bg-red-50 p-3">
                                    <p className="text-xs font-semibold text-red-700">
                                        Admin feedback
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap text-sm text-red-700">
                                        {item.rejection_reason || "Please update this submission."}
                                    </p>
                                </div>
                            ) : null}
                            <div className="mt-3 flex items-center justify-between gap-3 text-sm text-slate-600">
                                <span>
                                    {item.offer_price
                                        ? formatCurrency(item.offer_price)
                                        : item.discount_percentage
                                          ? `${item.discount_percentage}% off`
                                          : "Offer rule price"}
                                </span>
                                {item.status === "rejected" ? (
                                    <Button size="sm" onClick={() => setEditing(item)}>
                                        Edit & resubmit
                                    </Button>
                                ) : null}
                            </div>
                        </div>
                    ))}
                    {error ? <p className="text-sm text-red-600">{error}</p> : null}
                </div>
            </CommonModal>
            <ProductSubmissionModal
                campaign={editing ? campaign : null}
                submission={editing}
                titlePrefix="Edit submission"
                onClose={() => setEditing(null)}
                onSaved={() => {
                    setEditing(null);
                    load();
                    onChanged();
                }}
            />
        </>
    );
}

function CampaignSchedule({ campaign }) {
    return (
        <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="size-4" />
            {formatDate(campaign.starts_at)} – {formatDate(campaign.ends_at)}
        </span>
    );
}

export function ProductSubmissionModal({
    campaign,
    onClose,
    onSaved,
    submitProduct = sellerCampaignService.submitProduct,
    titlePrefix = "Submit product",
    submission = null,
}) {
    const [form, setForm] = useState(emptySubmission);
    const [product, setProduct] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const initialProduct = submission
            ? {
                  ...submission.product,
                  name: submission.product?.title,
                  variants: submission.variant ? [submission.variant] : [],
              }
            : null;
        setForm({
            ...emptySubmission,
            product_id: submission?.product_id ? String(submission.product_id) : "",
            variant_id: submission?.variant_id ? String(submission.variant_id) : "",
            offer_price: submission?.offer_price || "",
            discount_percentage: submission?.discount_percentage || "",
            offer_quantity:
                submission?.offer_quantity || campaign?.settings?.default_offer_quantity || "",
        });
        setProduct(initialProduct);
        setErrors({});
    }, [campaign, submission]);

    const variants = product?.variants || [];
    const selectedSource = variants.length
        ? variants.find((variant) => String(variant.id) === String(form.variant_id))
        : product;
    const currentPrice = currentUnitPrice(selectedSource);
    const requiresPrice = campaign?.pricing_mode === "price_range";
    const requiresDiscount = campaign?.pricing_mode === "discount_range";
    const instantErrors = validateOfferProductEntry(campaign, selectedSource, form);
    const canSubmit =
        form.product_id &&
        (!variants.length || form.variant_id) &&
        (!requiresPrice || form.offer_price) &&
        (!requiresDiscount || form.discount_percentage) &&
        Object.keys(instantErrors).length === 0;

    const change = (name, value) => {
        setForm((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: undefined }));
    };
    const save = async () => {
        if (!campaign || !canSubmit) return;
        setSaving(true);
        setErrors({});
        try {
            await submitProduct(campaign.id, {
                product_id: Number(form.product_id),
                variant_id: form.variant_id ? Number(form.variant_id) : null,
                offer_price: requiresPrice ? form.offer_price : null,
                discount_percentage: requiresDiscount ? form.discount_percentage : null,
                offer_quantity: form.offer_quantity || null,
            });
            toastNotify.success(
                campaign.approval_required
                    ? "Product submitted for approval."
                    : "Product added to the campaign."
            );
            onSaved();
        } catch (requestError) {
            setErrors(requestError.response?.data?.errors || {});
            toastNotify.error(messageFrom(requestError, "Unable to submit this product."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <CommonModal
            isOpen={Boolean(campaign)}
            onClose={onClose}
            title={campaign ? `${titlePrefix} · ${campaign.name}` : titlePrefix}
            width="max-w-2xl"
            height="max-h-[75vh]"
            footer={
                <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
                        Cancel
                    </Button>
                    <Button type="button" onClick={save} disabled={!canSubmit || saving}>
                        {saving
                            ? "Submitting…"
                            : campaign?.approval_required
                              ? submission
                                  ? "Resubmit for approval"
                                  : "Submit for approval"
                              : "Add product"}
                    </Button>
                </div>
            }
        >
            {campaign ? (
                <div className="space-y-5 pt-4">
                    <div>
                        <InputLabel label="Product" required />
                        <AsyncSearchableSelect
                            endpoint="/product-options"
                            apiClient={sellerCampaignHttp}
                            value={form.product_id}
                            valueKey="id"
                            labelKey="name"
                            descriptionKey="description"
                            placeholder="Choose a product"
                            searchPlaceholder="Search name or SKU..."
                            minSearchLength={0}
                            limit={20}
                            onChange={(value, option) => {
                                const nextProduct = option?.raw || null;
                                setProduct(nextProduct);
                                setForm((current) => ({
                                    ...current,
                                    product_id: value,
                                    variant_id:
                                        nextProduct?.variants?.length === 1
                                            ? String(nextProduct.variants[0].id)
                                            : "",
                                }));
                                setErrors({});
                            }}
                        />
                        <FieldError error={errors.product_id} />
                    </div>
                    {variants.length ? (
                        <div>
                            <InputSelect
                                label="Variant"
                                required
                                value={form.variant_id}
                                placeholder="Choose a variant"
                                options={variants.map((variant) => ({
                                    value: String(variant.id),
                                    label: variant.sku || `Variant #${variant.id}`,
                                }))}
                                onChange={(value) => change("variant_id", value)}
                            />
                            <FieldError error={errors.variant_id} />
                        </div>
                    ) : null}
                    {currentPrice !== null ? (
                        <p className="text-sm text-slate-600">
                            Current price: <strong>{formatCurrency(currentPrice)}</strong>
                        </p>
                    ) : null}
                    <div className="grid gap-4 sm:grid-cols-2">
                        {requiresPrice ? (
                            <div>
                                <CommonInput
                                    type="number"
                                    label="Offer price"
                                    required
                                    min={campaign.minimum_offer_price}
                                    max={campaign.maximum_offer_price}
                                    value={form.offer_price}
                                    onChange={(event) => change("offer_price", event.target.value)}
                                    placeholder={`${campaign.minimum_offer_price} – ${campaign.maximum_offer_price}`}
                                />
                                <FieldError
                                    error={instantErrors.offer_price || errors.offer_price}
                                />
                                <OfferProductRuleHint field="offer_price" offer={campaign} />
                            </div>
                        ) : null}
                        {requiresDiscount ? (
                            <div>
                                <CommonInput
                                    type="number"
                                    label="Discount (%)"
                                    required
                                    min="0.01"
                                    max="99.99"
                                    value={form.discount_percentage}
                                    onChange={(event) =>
                                        change("discount_percentage", event.target.value)
                                    }
                                />
                                <FieldError
                                    error={
                                        instantErrors.discount_percentage ||
                                        errors.discount_percentage
                                    }
                                />
                                <OfferProductRuleHint
                                    field="discount_percentage"
                                    offer={campaign}
                                />
                            </div>
                        ) : null}
                        <div>
                            <CommonInput
                                type="number"
                                label="Offer quantity"
                                min="1"
                                value={form.offer_quantity}
                                onChange={(event) => change("offer_quantity", event.target.value)}
                                placeholder="Use available stock"
                            />
                            <FieldError
                                error={instantErrors.offer_quantity || errors.offer_quantity}
                            />
                            <OfferProductRuleHint
                                field="offer_quantity"
                                offer={campaign}
                                source={selectedSource}
                            />
                        </div>
                    </div>
                </div>
            ) : null}
        </CommonModal>
    );
}

function FieldError({ error }) {
    const message = Array.isArray(error) ? error[0] : error;
    return message ? <p className="mt-1 text-xs text-red-600">{message}</p> : null;
}

function pricingLabel(campaign) {
    if (campaign.pricing_mode === "price_range") {
        return `${formatCurrency(campaign.minimum_offer_price)} – ${formatCurrency(campaign.maximum_offer_price)}`;
    }
    if (campaign.pricing_mode === "discount_range") {
        const minimum = campaign.settings?.minimum_seller_discount_percent;
        const maximum = campaign.settings?.maximum_seller_discount_percent;
        return minimum && maximum
            ? `Choose ${minimum}%–${maximum}% discount`
            : "Choose discount within the allowed range";
    }
    if (campaign.benefit_type === "bundle_price") {
        const products = Number(campaign.settings?.minimum_products || 0);
        const price = campaign.settings?.bundle_price;
        return products && price
            ? `${products} products for ${formatCurrency(price)}`
            : "Bundle price is calculated automatically";
    }
    if (campaign.benefit_type === "buy_x_get_y") {
        const buy = Number(campaign.settings?.buy_quantity || 1);
        const get = Number(campaign.settings?.get_quantity || 1);
        const reward = Number(campaign.settings?.reward_discount_value ?? 100);
        return reward >= 100
            ? `Buy ${buy}, get ${get} free`
            : `Buy ${buy}, get ${get} at ${reward}% off`;
    }
    if (["quantity_discount", "tiered_discount"].includes(campaign.benefit_type)) {
        return "Discount is calculated automatically from quantity";
    }
    if (campaign.discount_type === "percentage") {
        return `${Number(campaign.discount_value)}% off`;
    }
    if (campaign.discount_value) return `${formatCurrency(campaign.discount_value)} off`;
    return "Campaign pricing";
}

function benefitName(value) {
    return String(value || "offer")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
    if (!value) return "Open";
    return adminFormatDate(value);
}

function limitLabel(value) {
    return value === null || value === undefined ? "Unlimited" : value;
}

function messageFrom(error, fallback) {
    return (
        Object.values(error.response?.data?.errors || {}).flat()[0] ||
        error.response?.data?.message ||
        fallback
    );
}
