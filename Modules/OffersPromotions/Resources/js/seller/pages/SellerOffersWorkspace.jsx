import { BadgePercent, PackagePlus, Pencil, Power, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonInput from "@backend/components/input/CommonInput";
import DateTimeInput from "@backend/components/input/DateTimeInput";
import InputSelect from "@backend/components/input/InputSelect";
import { ToggleButton } from "@backend/components/input/toggle";
import CommonModal from "@backend/components/modal/CommonModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import TextEditor from "@backend/components/text-editor/TextEditor";
import { Button } from "@backend/components/ui/button";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";
import useSellerCan from "@module/MultiVendor/Resources/js/seller/useSellerCan";

import { sellerCampaignService, sellerCouponPickerService } from "../sellerCampaignService";
import { ProductSubmissionModal } from "./SellerCampaignPage";
import TieredDiscountFields from "../../components/TieredDiscountFields";
import ItemRewardFields from "../../components/ItemRewardFields";
import FreeGiftFields from "../../components/FreeGiftFields";
import FreeShippingFields from "../../components/FreeShippingFields";
import CheckoutEligibilityFields from "../../components/CheckoutEligibilityFields";
import CashbackFields from "../../components/CashbackFields";
import SaleModeSelector, { sortBenefitsForMode } from "../../components/SaleModeSelector";

const emptyForm = () => ({
    name: "",
    slug: "",
    benefit_type: "percentage_discount",
    sale_mode: "standard",
    description: "",
    pricing_mode: "automatic",
    discount_type: "percentage",
    discount_value: "",
    fixed_offer_price: "",
    minimum_offer_price: "",
    maximum_offer_price: "",
    minimum_purchase: "",
    maximum_discount: "",
    starts_at: "",
    ends_at: "",
    allow_coupons: false,
    customer_scope: "everyone",
    eligibility_rules: {
        customer: { first_order: false },
        checkout: { payment_method_keys: [] },
    },
    settings: {
        per_customer_limit: "",
        minimum_products: 2,
        maximum_products: "",
        bundle_price: "",
        minimum_quantity: 2,
        tiers: [
            { minimum_quantity: 2, value: 5 },
            { minimum_quantity: 5, value: 10 },
        ],
        buy_quantity: 1,
        reward_quantity: 1,
        reward_scope: "same_products",
        reward_product_ids: [],
        reward_discount_type: "percentage",
        reward_discount_value: 100,
        repeat_reward: true,
        max_reward_quantity: "",
        gift_quantity: 1,
        shipping_benefit: "full",
        maximum_shipping_discount: "",
        cashback_type: "percentage",
        cashback_value: "",
        maximum_cashback: "",
        minimum_seller_discount_percent: "",
        maximum_seller_discount_percent: "",
    },
});

export default function SellerOffersWorkspace() {
    const can = useSellerCan();
    const canManage = can("seller-offers-manage");
    const [metadata, setMetadata] = useState({ benefit_types: [], sale_modes: [] });
    const [overview, setOverview] = useState(null);
    const [filters, setFilters] = useState({ search: "", status: "" });
    const [query, setQuery] = useState({ search: "", status: "" });
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: { pagination_type: "cursor" } });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState(null);
    const [productsFor, setProductsFor] = useState(null);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        let active = true;
        Promise.all([sellerCampaignService.offerMetadata(), sellerCampaignService.overview()])
            .then(([metadataResponse, overviewResponse]) => {
                if (!active) return;
                setMetadata(metadataResponse.data.data);
                setOverview(overviewResponse.data.data);
            })
            .catch(() => active && setError("Unable to load offer options."));
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerCampaignService
            .offers({ ...query, cursor: cursor || undefined, per_page: 20 })
            .then(({ data }) => active && setResult(data.data))
            .catch(
                (requestError) =>
                    active && setError(messageFrom(requestError, "Unable to load offers."))
            )
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [cursor, query, revision]);

    const refresh = () => {
        setRevision((value) => value + 1);
        sellerCampaignService
            .overview()
            .then(({ data }) => setOverview(data.data))
            .catch(() => setError("Offer updated, but plan usage could not be refreshed."));
    };
    const edit = async (offer) => {
        try {
            const { data } = await sellerCampaignService.offer(offer.id);
            setEditing(data.data);
        } catch (requestError) {
            toastNotify.error(messageFrom(requestError, "Unable to load this offer."));
        }
    };
    const updateStatus = async (offer) => {
        const status = offer.status === "active" ? "paused" : "active";
        try {
            await sellerCampaignService.updateOfferStatus(offer.id, status);
            toastNotify.success(status === "active" ? "Offer activated." : "Offer paused.");
            refresh();
        } catch (requestError) {
            toastNotify.error(messageFrom(requestError, "Unable to update offer status."));
        }
    };
    const remove = async (offer) => {
        if (!globalThis.confirm(`Remove “${offer.name}”?`)) return;
        try {
            await sellerCampaignService.deleteOffer(offer.id);
            toastNotify.success("Offer removed.");
            refresh();
        } catch (requestError) {
            toastNotify.error(messageFrom(requestError, "Unable to remove offer."));
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950">My Offers</h1>
                    <p className="mt-1 text-sm text-slate-600">
                        Save the offer rules first, add your products, then activate it.
                    </p>
                </div>
                {canManage ? (
                    <Button onClick={() => setEditing({})}>
                        <PackagePlus /> Create offer
                    </Button>
                ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                <QuotaCard label="Active offers" value={overview?.limits?.offers?.used ?? "—"} />
                <QuotaCard
                    label="Plan limit"
                    value={overview ? limitLabel(overview.limits?.offers?.limit) : "—"}
                />
                <QuotaCard
                    label="Available"
                    value={overview ? limitLabel(overview.limits?.offers?.remaining) : "—"}
                />
            </div>

            <DataTableFilters
                title="Offer list"
                variant="compact"
                fields={[
                    {
                        name: "search",
                        type: "search",
                        showInToolbar: true,
                        placeholder: "Search offer name...",
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        options: ["draft", "active", "paused"].map((value) => ({
                            value,
                            label: titleCase(value),
                        })),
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
                            <th className="px-4 py-3">Offer</th>
                            <th className="px-4 py-3">Pricing</th>
                            <th className="px-4 py-3">Products</th>
                            <th className="px-4 py-3">Status</th>
                            {canManage ? <th className="px-4 py-3 text-right">Actions</th> : null}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {(result.items || []).map((offer) => (
                            <tr key={offer.id}>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-900">{offer.name}</p>
                                    <p className="text-xs capitalize text-slate-500">
                                        {offer.benefit_type.replaceAll("_", " ")} · /{offer.slug}
                                    </p>
                                </td>
                                <td className="px-4 py-3">{pricingLabel(offer)}</td>
                                <td className="px-4 py-3">{offer.product_count}</td>
                                <td className="px-4 py-3 capitalize">
                                    <span className={statusClass(offer.display_status)}>
                                        {offer.display_status}
                                    </span>
                                </td>
                                {canManage ? (
                                    <td className="px-4 py-3">
                                        <div className="flex justify-end gap-1">
                                            <Button
                                                size="icon-sm"
                                                variant="ghost"
                                                title="Products"
                                                onClick={() => setProductsFor(offer)}
                                            >
                                                <PackagePlus />
                                            </Button>
                                            <Button
                                                size="icon-sm"
                                                variant="ghost"
                                                title="Edit"
                                                onClick={() => edit(offer)}
                                            >
                                                <Pencil />
                                            </Button>
                                            <Button
                                                size="icon-sm"
                                                variant="ghost"
                                                title={
                                                    offer.status === "active"
                                                        ? "Pause"
                                                        : activationMessage(offer)
                                                }
                                                disabled={
                                                    offer.status !== "active" &&
                                                    !canActivate(offer)
                                                }
                                                onClick={() => updateStatus(offer)}
                                            >
                                                <Power />
                                            </Button>
                                            <Button
                                                size="icon-sm"
                                                variant="ghost"
                                                className="text-red-600"
                                                title="Delete"
                                                onClick={() => remove(offer)}
                                            >
                                                <Trash2 />
                                            </Button>
                                        </div>
                                    </td>
                                ) : null}
                            </tr>
                        ))}
                    </tbody>
                </table>
                {loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">Loading offers…</p>
                ) : null}
                {!loading && !result.items?.length ? (
                    <p className="p-8 text-center text-sm text-slate-500">No offers found.</p>
                ) : null}
                {error ? <p className="p-4 text-center text-sm text-red-600">{error}</p> : null}
                <DataTablePagination
                    meta={result.meta || {}}
                    cursor={cursor}
                    setCursor={setCursor}
                    loading={loading}
                />
            </div>

            <SellerOfferFormModal
                offer={editing}
                metadata={metadata}
                onClose={() => setEditing(null)}
                onSaved={(offer) => {
                    setEditing(null);
                    setProductsFor(offer);
                    refresh();
                }}
            />
            <OfferProductsModal
                offer={productsFor}
                onClose={() => setProductsFor(null)}
                onChanged={refresh}
            />
        </div>
    );
}

function SellerOfferFormModal({ offer, metadata, onClose, onSaved }) {
    const [form, setForm] = useState(emptyForm());
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const isOpen = offer !== null;

    useEffect(() => {
        setForm(
            offer?.id
                ? {
                      ...emptyForm(),
                      ...offer,
                      settings: { ...emptyForm().settings, ...(offer.settings || {}) },
                      eligibility_rules: {
                          customer: {
                              ...emptyForm().eligibility_rules.customer,
                              ...(offer.eligibility_rules?.customer || {}),
                          },
                          checkout: {
                              ...emptyForm().eligibility_rules.checkout,
                              ...(offer.eligibility_rules?.checkout || {}),
                          },
                      },
                  }
                : emptyForm()
        );
        setErrors({});
    }, [offer]);

    const change = (name, value) => {
        const nextBenefit = metadata.benefit_types?.find((item) => item.value === value);
        setForm((current) => ({
            ...current,
            [name]: value,
            ...(name === "benefit_type"
                ? {
                      pricing_mode: nextBenefit?.pricing_mode || "automatic",
                      discount_type: nextBenefit?.discount_type || current.discount_type,
                      ...(["product_price", "bundle"].includes(nextBenefit?.family)
                          ? {
                                eligibility_rules: {
                                    ...current.eligibility_rules,
                                    checkout: { payment_method_keys: [] },
                                },
                            }
                          : {}),
                      ...(value === "cashback" && current.customer_scope === "everyone"
                          ? { customer_scope: "registered" }
                          : {}),
                  }
                : {}),
        }));
        setErrors((current) => ({ ...current, [name]: undefined }));
    };
    const setting = (name, value) =>
        setForm((current) => ({ ...current, settings: { ...current.settings, [name]: value } }));
    const eligibility = (group, name, value) =>
        setForm((current) => ({
            ...current,
            eligibility_rules: {
                ...current.eligibility_rules,
                [group]: { ...current.eligibility_rules[group], [name]: value },
            },
        }));
    const save = async () => {
        setSaving(true);
        setErrors({});
        try {
            const payload = normalizeOffer(form);
            const { data } = await sellerCampaignService.saveOffer(offer?.id, payload);
            toastNotify.success(offer?.id ? "Offer updated." : "Offer saved. Now add products.");
            onSaved(data.data);
        } catch (requestError) {
            setErrors(requestError.response?.data?.errors || {});
            toastNotify.error(messageFrom(requestError, "Unable to save offer."));
        } finally {
            setSaving(false);
        }
    };
    const benefit = (metadata.benefit_types || []).find((item) => item.value === form.benefit_type);
    const benefitOptions = sortBenefitsForMode(
        metadata.benefit_types,
        metadata.sale_modes,
        form.sale_mode
    );

    return (
        <CommonModal
            isOpen={isOpen}
            onClose={onClose}
            title={offer?.id ? "Edit offer" : "Create offer"}
            width="max-w-4xl"
            height="max-h-[82vh]"
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" onClick={onClose} disabled={saving}>
                        Cancel
                    </Button>
                    <Button onClick={save} disabled={saving}>
                        {saving ? "Saving…" : offer?.id ? "Save changes" : "Save & add products"}
                    </Button>
                </div>
            }
        >
            {isOpen ? (
                <div className="space-y-5 pt-4">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Field>
                            <CommonInput
                                label="Offer name"
                                required
                                value={form.name}
                                onChange={(event) => change("name", event.target.value)}
                            />
                            <FieldError error={errors.name} />
                        </Field>
                        <Field>
                            <InputSelect
                                label="What benefit will customers receive?"
                                required
                                value={form.benefit_type}
                                options={benefitOptions.map(({ value, label }) => ({
                                    value,
                                    label,
                                }))}
                                onChange={(value) => change("benefit_type", value)}
                            />
                            <FieldError error={errors.benefit_type} />
                            <Help>{benefit?.description}</Help>
                        </Field>
                        <div className="md:col-span-2">
                            <SaleModeSelector
                                value={form.sale_mode}
                                options={metadata.sale_modes || []}
                                error={firstError(errors.sale_mode)}
                                disabled={saving}
                                onChange={(value) => change("sale_mode", value)}
                            />
                            <Help>
                                Offer type controls timing and storefront presentation, not the
                                benefit calculation.
                            </Help>
                        </div>
                        {form.pricing_mode === "automatic" &&
                        ["spend_save", "quantity_discount"].includes(form.benefit_type) ? (
                            <Field>
                                <InputSelect
                                    label="Discount type"
                                    required
                                    value={form.discount_type}
                                    options={[
                                        { value: "percentage", label: "Percentage" },
                                        { value: "fixed", label: "Fixed amount" },
                                    ]}
                                    onChange={(value) => change("discount_type", value)}
                                />
                                <FieldError error={errors.discount_type} />
                            </Field>
                        ) : null}
                        {form.pricing_mode === "automatic" &&
                        ![
                            "bundle_price",
                            "tiered_discount",
                            "buy_x_get_y",
                            "cross_sell",
                            "free_gift",
                            "free_shipping",
                            "cashback",
                        ].includes(form.benefit_type) ? (
                            <Field>
                                <CommonInput
                                    type="number"
                                    label={
                                        form.discount_type === "percentage"
                                            ? "Discount (%)"
                                            : "Discount amount"
                                    }
                                    required
                                    min="0.01"
                                    value={form.discount_value}
                                    onChange={(event) =>
                                        change("discount_value", event.target.value)
                                    }
                                />
                                <FieldError error={errors.discount_value} />
                            </Field>
                        ) : null}
                        {form.pricing_mode === "fixed_price" ? (
                            <Field>
                                <CommonInput
                                    type="number"
                                    label="Offer price"
                                    required
                                    min="0.01"
                                    value={form.fixed_offer_price}
                                    onChange={(event) =>
                                        change("fixed_offer_price", event.target.value)
                                    }
                                />
                                <FieldError error={errors.fixed_offer_price} />
                            </Field>
                        ) : null}
                        {form.pricing_mode === "price_range" ? (
                            <>
                                <Field>
                                    <CommonInput
                                        type="number"
                                        label="Minimum offer price"
                                        required
                                        min="0.01"
                                        value={form.minimum_offer_price}
                                        onChange={(event) =>
                                            change("minimum_offer_price", event.target.value)
                                        }
                                    />
                                    <FieldError error={errors.minimum_offer_price} />
                                </Field>
                                <Field>
                                    <CommonInput
                                        type="number"
                                        label="Maximum offer price"
                                        required
                                        min="0.01"
                                        value={form.maximum_offer_price}
                                        onChange={(event) =>
                                            change("maximum_offer_price", event.target.value)
                                        }
                                    />
                                    <FieldError error={errors.maximum_offer_price} />
                                </Field>
                            </>
                        ) : null}
                        {form.pricing_mode === "discount_range" ? (
                            <>
                                <Field>
                                    <CommonInput
                                        type="number"
                                        label="Minimum discount (%)"
                                        required
                                        min="0.01"
                                        max="99.99"
                                        value={form.settings.minimum_seller_discount_percent}
                                        onChange={(event) =>
                                            setting(
                                                "minimum_seller_discount_percent",
                                                event.target.value
                                            )
                                        }
                                    />
                                    <FieldError
                                        error={errors["settings.minimum_seller_discount_percent"]}
                                    />
                                </Field>
                                <Field>
                                    <CommonInput
                                        type="number"
                                        label="Maximum discount (%)"
                                        required
                                        min="0.01"
                                        max="99.99"
                                        value={form.settings.maximum_seller_discount_percent}
                                        onChange={(event) =>
                                            setting(
                                                "maximum_seller_discount_percent",
                                                event.target.value
                                            )
                                        }
                                    />
                                    <FieldError
                                        error={errors["settings.maximum_seller_discount_percent"]}
                                    />
                                </Field>
                            </>
                        ) : null}
                        <Field>
                            <DateTimeInput
                                label="Starts at"
                                name="starts_at"
                                required
                                value={form.starts_at}
                                onChange={(value) => change("starts_at", value)}
                                errorMessage={firstError(errors.starts_at)}
                            />
                        </Field>
                        <Field>
                            <DateTimeInput
                                label="Ends at"
                                name="ends_at"
                                required={form.sale_mode === "flash"}
                                value={form.ends_at}
                                onChange={(value) => change("ends_at", value)}
                                errorMessage={firstError(errors.ends_at)}
                            />
                            <Help>
                                {form.sale_mode === "flash"
                                    ? "Required for Flash Sale; countdown is automatic."
                                    : form.sale_mode === "clearance"
                                      ? "Optional; allocate clearance quantity per product after saving."
                                      : "Optional for Standard Offer."}
                            </Help>
                        </Field>
                        <Field>
                            <CommonInput
                                type="number"
                                label="Minimum purchase"
                                required={["spend_save", "free_gift"].includes(form.benefit_type)}
                                min="0"
                                value={form.minimum_purchase}
                                placeholder="No minimum"
                                onChange={(event) => change("minimum_purchase", event.target.value)}
                            />
                            <FieldError error={errors.minimum_purchase} />
                        </Field>
                        <Field>
                            <CommonInput
                                type="number"
                                label="Per customer quantity"
                                min="1"
                                value={form.settings.per_customer_limit}
                                placeholder="Unlimited"
                                onChange={(event) =>
                                    setting("per_customer_limit", event.target.value)
                                }
                            />
                            <FieldError error={errors["settings.per_customer_limit"]} />
                        </Field>
                        <Field>
                            <InputSelect
                                label="Who can use this offer?"
                                required
                                value={form.customer_scope}
                                options={[
                                    { value: "everyone", label: "Everyone" },
                                    { value: "registered", label: "Signed-in customers" },
                                ]}
                                onChange={(value) => change("customer_scope", value)}
                            />
                        </Field>
                    </div>
                    {form.benefit_type === "tiered_discount" ? (
                        <TieredDiscountFields
                            discountType={form.discount_type}
                            tiers={form.settings.tiers}
                            errors={errors}
                            onTypeChange={(value) => change("discount_type", value)}
                            onChange={(value) => setting("tiers", value)}
                        />
                    ) : null}
                    {["buy_x_get_y", "cross_sell"].includes(form.benefit_type) ? (
                        <ItemRewardFields
                            benefitType={form.benefit_type}
                            settings={form.settings}
                            errors={errors}
                            dataService={sellerCouponPickerService}
                            onChange={setting}
                        />
                    ) : null}
                    {form.benefit_type === "free_gift" ? (
                        <FreeGiftFields
                            settings={form.settings}
                            errors={errors}
                            dataService={sellerCouponPickerService}
                            onChange={setting}
                        />
                    ) : null}
                    {form.benefit_type === "free_shipping" ? (
                        <FreeShippingFields
                            settings={form.settings}
                            errors={errors}
                            onChange={setting}
                        />
                    ) : null}
                    {form.benefit_type === "cashback" ? (
                        <CashbackFields
                            settings={form.settings}
                            errors={errors}
                            onChange={setting}
                        />
                    ) : null}
                    {form.benefit_type === "quantity_discount" ? (
                        <div className="rounded-xl bg-slate-50 p-4">
                            <CommonInput
                                type="number"
                                label="Minimum qualifying quantity"
                                required
                                min="2"
                                value={form.settings.minimum_quantity}
                                error={Boolean(errors["settings.minimum_quantity"]?.[0])}
                                errorMessage={errors["settings.minimum_quantity"]?.[0]}
                                onChange={(event) =>
                                    setting("minimum_quantity", event.target.value)
                                }
                            />
                        </div>
                    ) : null}
                    {form.benefit_type === "bundle_price" ? (
                        <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                            <CommonInput
                                type="number"
                                label="Minimum products"
                                required
                                min="2"
                                value={form.settings.minimum_products}
                                onChange={(event) =>
                                    setting("minimum_products", event.target.value)
                                }
                            />
                            <CommonInput
                                type="number"
                                label="Bundle price"
                                required
                                min="0.01"
                                value={form.settings.bundle_price}
                                onChange={(event) => setting("bundle_price", event.target.value)}
                            />
                        </div>
                    ) : null}
                    <CheckoutEligibilityFields
                        firstOrder={form.eligibility_rules.customer.first_order}
                        paymentMethodKeys={form.eligibility_rules.checkout.payment_method_keys}
                        paymentMethods={metadata.payment_methods || []}
                        allowPaymentMethods={!["product_price", "bundle"].includes(benefit?.family)}
                        errors={errors}
                        onFirstOrderChange={(value) =>
                            eligibility("customer", "first_order", value)
                        }
                        onPaymentMethodsChange={(value) =>
                            eligibility("checkout", "payment_method_keys", value)
                        }
                    />
                    <div className="rounded-xl border border-slate-200 p-4">
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <p className="font-semibold text-slate-900">
                                    Allow coupons on offer-priced products
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                    Off keeps this offer price separate from coupon discounts.
                                </p>
                            </div>
                            <ToggleButton
                                tooltip={false}
                                isActive={Boolean(form.allow_coupons)}
                                onClick={(value) => change("allow_coupons", value)}
                            />
                        </div>
                    </div>
                    <div>
                        <p className="mb-2 text-sm font-semibold text-slate-800">Description</p>
                        <TextEditor
                            content={form.description || ""}
                            handleContentChange={(value) => change("description", value)}
                        />
                        <FieldError error={errors.description} />
                    </div>
                </div>
            ) : null}
        </CommonModal>
    );
}

function OfferProductsModal({ offer, onClose, onChanged }) {
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ pagination_type: "cursor" });
    const [cursor, setCursor] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [adding, setAdding] = useState(false);
    const load = useCallback(() => {
        if (!offer) return;
        setLoading(true);
        setError("");
        sellerCampaignService
            .offerItems(offer.id, { cursor: cursor || undefined, per_page: 20 })
            .then(({ data }) => {
                setItems(data.data?.items || []);
                setMeta(data.data?.meta || { pagination_type: "cursor" });
            })
            .catch((requestError) =>
                setError(messageFrom(requestError, "Unable to load offer products."))
            )
            .finally(() => setLoading(false));
    }, [cursor, offer]);
    useEffect(() => {
        setCursor(null);
        setItems([]);
        setMeta({ pagination_type: "cursor" });
        setError("");
    }, [offer?.id]);
    useEffect(() => load(), [load]);
    const remove = async (item) => {
        await sellerCampaignService.deleteOfferProduct(offer.id, item.id);
        toastNotify.success("Product removed.");
        load();
        onChanged();
    };
    return (
        <>
            <CommonModal
                isOpen={Boolean(offer)}
                onClose={onClose}
                title={offer ? `Products · ${offer.name}` : "Offer products"}
                width="max-w-3xl"
                height="max-h-[75vh]"
                footer={
                    <Button onClick={() => setAdding(true)}>
                        <PackagePlus /> Add product
                    </Button>
                }
            >
                <div className="space-y-3 pt-4">
                    {loading ? (
                        <p className="text-sm text-slate-500">Loading products…</p>
                    ) : (
                        items.map((item) => (
                            <div
                                key={item.id}
                                className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                            >
                                <div>
                                    <p className="font-semibold text-slate-900">
                                        {item.product?.title}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {item.variant?.sku ||
                                            item.product?.sku ||
                                            `Product #${item.product_id}`}{" "}
                                        ·{" "}
                                        {item.offer_price
                                            ? formatCurrency(item.offer_price)
                                            : item.discount_percentage
                                              ? `${item.discount_percentage}% off`
                                              : "Offer rule price"}
                                    </p>
                                </div>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-red-600"
                                    onClick={() => remove(item)}
                                >
                                    Remove
                                </Button>
                            </div>
                        ))
                    )}
                    {!loading && !items.length ? (
                        <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">
                            No products added yet.
                        </p>
                    ) : null}
                    {error ? <p className="text-sm text-red-600">{error}</p> : null}
                    <DataTablePagination
                        meta={meta}
                        cursor={cursor}
                        setCursor={setCursor}
                        loading={loading}
                    />
                </div>
            </CommonModal>
            <ProductSubmissionModal
                campaign={adding ? offer : null}
                titlePrefix="Add product"
                submitProduct={sellerCampaignService.saveOfferProduct}
                onClose={() => setAdding(false)}
                onSaved={() => {
                    setAdding(false);
                    load();
                    onChanged();
                }}
            />
        </>
    );
}

function normalizeOffer(form) {
    const nullable = (value) => (value === "" || value === undefined ? null : value);
    return {
        ...form,
        slug: form.slug || "",
        discount_value: nullable(form.discount_value),
        fixed_offer_price: nullable(form.fixed_offer_price),
        minimum_offer_price: nullable(form.minimum_offer_price),
        maximum_offer_price: nullable(form.maximum_offer_price),
        minimum_purchase: form.minimum_purchase || 0,
        maximum_discount: nullable(form.maximum_discount),
        ends_at: nullable(form.ends_at),
        settings: Object.fromEntries(
            Object.entries(form.settings).filter(([, value]) => value !== "" && value !== null)
        ),
    };
}

function pricingLabel(offer) {
    if (offer.pricing_mode === "fixed_price") return formatCurrency(offer.fixed_offer_price);
    if (offer.pricing_mode === "price_range")
        return `${formatCurrency(offer.minimum_offer_price)} – ${formatCurrency(offer.maximum_offer_price)}`;
    if (offer.pricing_mode === "discount_range") return "Product-level discount";
    return offer.discount_type === "percentage"
        ? `${Number(offer.discount_value)}% off`
        : `${formatCurrency(offer.discount_value)} off`;
}
function canActivate(offer) {
    const count = Number(offer.product_count || 0);
    if (offer.benefit_type === "bundle_price" && offer.settings?.bundle_price) {
        return count === Number(offer.settings.minimum_products || 0);
    }
    return count > 0;
}
function activationMessage(offer) {
    if (canActivate(offer)) return "Activate";
    if (offer.benefit_type === "bundle_price") {
        return `Add exactly ${Number(offer.settings?.minimum_products || 2)} bundle products before activating`;
    }
    return "Add at least one product before activating";
}
function statusClass(status) {
    return `inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${status === "active" ? "bg-emerald-50 text-emerald-700" : status === "scheduled" ? "bg-blue-50 text-blue-700" : status === "paused" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`;
}
function QuotaCard({ label, value }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-950">{value}</p>
        </div>
    );
}
function Field({ children }) {
    return <div>{children}</div>;
}
function Help({ children }) {
    return children ? <p className="mt-1 text-xs text-slate-500">{children}</p> : null;
}
function FieldError({ error }) {
    const value = firstError(error);
    return value ? <p className="mt-1 text-xs text-red-600">{value}</p> : null;
}
function firstError(error) {
    return Array.isArray(error) ? error[0] : error || "";
}
function titleCase(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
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
