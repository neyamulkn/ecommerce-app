import { Building2, ChevronDown, Plus, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";

import FormSection from "@backend/components/forms/FormSection";
import { Button } from "@backend/components/ui/button";

import { b2bWholesaleService } from "../services/b2bWholesaleService";

const inputClass =
    "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm outline-none focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const baseAudienceOptions = [
    { value: "approved_b2b", label: "All approved B2B customers" },
    { value: "customer_group", label: "One customer group" },
    { value: "customer", label: "One specific customer" },
    { value: "everyone", label: "Everyone (public bulk price)" },
];

const defaultConfiguration = {
    allow_public_pricing: true,
    allow_customer_specific_pricing: true,
    allow_purchase_restrictions: true,
    default_audience: "approved_b2b",
    default_minimum_quantity: 10,
    default_pricing_method: "percentage_discount",
};

const createTier = (minimumQuantity = "", unitPrice = "", discountPercentage = "") => ({
    id: `tier-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    minimum_quantity: minimumQuantity,
    unit_price: unitPrice,
    discount_percentage: discountPercentage,
});

const createRule = (regularPrice = "", configuration = defaultConfiguration) => ({
    id: `rule-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    audience_type: configuration.default_audience || "approved_b2b",
    audience_id: "",
    restrict_purchase: false,
    variant_overrides: [],
    pricing_method: configuration.default_pricing_method || "percentage_discount",
    tiers: [
        createTier(
            String(configuration.default_minimum_quantity || 10),
            regularPrice || "900",
            "5"
        ),
    ],
});

const variantLabel = (variant) =>
    variant.combination
        ?.map((item) => item.value?.name || item.value)
        .filter(Boolean)
        .join(" / ") ||
    variant.sku ||
    "Variant";

const sellingPrice = (regularPrice, salePrice) => {
    const regular = Number(regularPrice || 0);
    const sale = Number(salePrice);

    return Number.isFinite(sale) && sale >= 0 && sale < regular ? sale : regular;
};

const sortedTiers = (tiers = []) =>
    [...tiers].sort(
        (left, right) => Number(left.minimum_quantity || 0) - Number(right.minimum_quantity || 0)
    );

function pricingWarnings(tiers, pricingMethod, referencePrice, isPublicPricing) {
    const warnings = [];
    const orderedTiers = sortedTiers(tiers).filter(
        (tier) =>
            Number(tier.minimum_quantity) > 0 &&
            Number.isFinite(
                Number(
                    pricingMethod === "percentage_discount"
                        ? tier.discount_percentage
                        : tier.unit_price
                )
            )
    );

    if (
        new Set(orderedTiers.map((tier) => Number(tier.minimum_quantity))).size !==
        orderedTiers.length
    ) {
        warnings.push("Each quantity must be different.");
    }

    if (
        orderedTiers.some(
            (tier, index) =>
                index > 0 &&
                (pricingMethod === "percentage_discount"
                    ? Number(tier.discount_percentage) <
                      Number(orderedTiers[index - 1].discount_percentage)
                    : Number(tier.unit_price) > Number(orderedTiers[index - 1].unit_price))
        )
    ) {
        warnings.push(
            pricingMethod === "percentage_discount"
                ? "A higher quantity cannot have a smaller discount."
                : "A higher quantity cannot have a higher price per item."
        );
    }

    if (
        pricingMethod === "percentage_discount" &&
        orderedTiers.some(
            (tier) =>
                Number(tier.discount_percentage) <= 0 || Number(tier.discount_percentage) > 100
        )
    ) {
        warnings.push("Discount must be greater than 0% and no more than 100%.");
    }

    if (
        pricingMethod === "fixed_price" &&
        isPublicPricing &&
        Number(referencePrice) >= 0 &&
        orderedTiers.some((tier) => Number(tier.unit_price) > Number(referencePrice))
    ) {
        warnings.push("Public bulk price cannot be higher than the current selling price.");
    }

    return warnings;
}

const createDefaultSettings = (regularPrice, configuration) => ({
    enabled: false,
    rules: [createRule(regularPrice, configuration)],
});

function Field({ label, hint, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-cGray800 dark:text-white">
                {label}
            </span>
            {children}
            {hint ? <span className="mt-1 block text-xs text-cTextLightGray">{hint}</span> : null}
        </label>
    );
}

function normalizeSettings(value, regularPrice, configuration) {
    const defaults = createDefaultSettings(regularPrice, configuration);
    if (!value) return defaults;
    if (Array.isArray(value.rules) && value.rules.length) {
        return {
            ...defaults,
            ...value,
            rules: value.rules.map((rule) => ({
                ...rule,
                pricing_method: rule.pricing_method || "fixed_price",
                variant_overrides: rule.variant_overrides || [],
            })),
        };
    }
    if (Array.isArray(value.tiers)) {
        return {
            ...defaults,
            ...value,
            rules: [
                {
                    ...createRule(regularPrice, configuration),
                    pricing_method: "fixed_price",
                    tiers: value.tiers.map((tier) => ({ ...tier, maximum_quantity: undefined })),
                },
            ],
        };
    }
    return { ...defaults, ...value, rules: [createRule(regularPrice, configuration)] };
}

function getAudienceTitle(rule, groups, customers) {
    if (rule.audience_type === "customer_group") {
        const group = groups.find((item) => String(item.id) === String(rule.audience_id));
        return group ? `${group.name} group pricing` : "Customer group pricing";
    }

    if (rule.audience_type === "customer") {
        const profile = customers.find((item) => String(item.id) === String(rule.audience_id));
        return (
            profile?.customer?.company_name ||
            profile?.customer?.name ||
            "Specific customer pricing"
        );
    }

    if (rule.audience_type === "everyone") return "Public bulk pricing";

    return "All B2B customers";
}

function getAudienceDescription(audienceType) {
    if (audienceType === "customer_group") {
        return "Applies only to customers in the selected group.";
    }

    if (audienceType === "customer") {
        return "A negotiated price for one specific customer.";
    }

    if (audienceType === "everyone") {
        return "Available to every customer when they buy the required quantity.";
    }

    return "Default quantity pricing for approved B2B customers.";
}

export default function B2BWholesaleProductSection({
    value,
    onChange,
    regularPrice = "",
    salePrice = "",
    hasVariants = false,
    variants = [],
    selectedCategoryId = "",
    portal = "admin",
    configuration: suppliedConfiguration = {},
}) {
    const configuration = { ...defaultConfiguration, ...suppliedConfiguration };
    const settings = normalizeSettings(value, regularPrice, configuration);
    const [hasAutomaticPricing, setHasAutomaticPricing] = useState(false);
    const audiences = configuration.options || { groups: [], customers: [] };

    useEffect(() => {
        if (portal === "seller") return undefined;
        let active = true;
        setHasAutomaticPricing(false);

        b2bWholesaleService
            .applicablePricingRule(selectedCategoryId)
            .then((response) => {
                if (active) {
                    setHasAutomaticPricing(response.data?.data?.applicable === true);
                }
            })
            .catch(() => {
                if (active) setHasAutomaticPricing(false);
            });

        return () => {
            active = false;
        };
    }, [selectedCategoryId, portal]);

    const update = (field, nextValue) => onChange?.({ ...settings, [field]: nextValue });
    const updateRule = (ruleId, changes) =>
        update(
            "rules",
            settings.rules.map((rule) => (rule.id === ruleId ? { ...rule, ...changes } : rule))
        );
    const addRule = () =>
        update("rules", [...settings.rules, createRule(regularPrice, configuration)]);
    const removeRule = (ruleId) =>
        update(
            "rules",
            settings.rules.filter((rule) => rule.id !== ruleId)
        );

    return (
        <FormSection title="B2B & Wholesale" bodyClassName="px-3 sm:px-4">
            {hasAutomaticPricing ? (
                <div className="rounded-br8 border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
                    <p className="font-semibold">Automatic wholesale pricing applies</p>
                    <p className="mt-0.5 text-xs">
                        Add product-specific pricing only when this product needs a different price.
                    </p>
                </div>
            ) : null}
            <div className="flex flex-col gap-3 rounded-br8 border border-cGray100 bg-cGray50 p-4 dark:border-cDarkCharcoal dark:bg-cDarkView sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-cPrimary50 text-cPrimary600">
                        <Building2 size={17} />
                    </span>
                    <div>
                        <p className="text-sm font-semibold text-cGray800 dark:text-white">
                            Set B2B and wholesale prices
                        </p>
                        <p className="mt-1 text-xs text-cTextLightGray">
                            Add one default rule, then create another only when a group or customer
                            needs different pricing.
                        </p>
                    </div>
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-sm font-semibold">
                    <input
                        type="checkbox"
                        checked={settings.enabled}
                        onChange={(event) => update("enabled", event.target.checked)}
                        className="size-4 accent-cPrimary600"
                    />
                    {settings.enabled ? "Enabled" : "Disabled"}
                </label>
            </div>

            {settings.enabled ? (
                <div className="space-y-4">
                    {settings.rules.map((rule) => (
                        <PricingRule
                            key={rule.id}
                            rule={rule}
                            canRemove={settings.rules.length > 1}
                            regularPrice={regularPrice}
                            salePrice={salePrice}
                            configuration={configuration}
                            groups={audiences.groups}
                            customers={audiences.customers}
                            variants={variants}
                            onChange={(changes) => updateRule(rule.id, changes)}
                            onRemove={() => removeRule(rule.id)}
                        />
                    ))}
                    <Button
                        type="button"
                        variant="outline"
                        className="h-10 gap-2"
                        onClick={addRule}
                    >
                        <Plus size={15} /> Add pricing rule
                    </Button>
                    {hasVariants ? (
                        <div className="rounded-br8 border border-blue-100 bg-blue-50 px-3 py-2.5 text-xs text-blue-700">
                            Default quantity prices apply to every variant. Add an override only for
                            variants that need a different price.
                        </div>
                    ) : null}
                </div>
            ) : null}
        </FormSection>
    );
}

function PricingRule({
    rule,
    canRemove,
    regularPrice,
    salePrice,
    configuration,
    groups,
    customers,
    variants,
    onChange,
    onRemove,
}) {
    const updateTier = (tierId, field, nextValue) =>
        onChange({
            tiers: rule.tiers.map((tier) =>
                tier.id === tierId ? { ...tier, [field]: nextValue } : tier
            ),
        });
    const pricingMethod = rule.pricing_method || "fixed_price";
    const addTier = () =>
        onChange({
            tiers: [
                ...rule.tiers,
                createTier(
                    "",
                    pricingMethod === "fixed_price" ? regularPrice : "",
                    pricingMethod === "percentage_discount" ? "5" : ""
                ),
            ],
        });
    const removeTier = (tierId) =>
        onChange({ tiers: rule.tiers.filter((tier) => tier.id !== tierId) });
    const audienceTitle = getAudienceTitle(rule, groups, customers);
    const audienceDescription = getAudienceDescription(rule.audience_type);
    const defaultSellingPrice = sellingPrice(regularPrice, salePrice);
    const overriddenVariantKeys = new Set(
        (rule.variant_overrides || []).map((override) => override.variant_key)
    );
    const variantSellingPrices = variants
        .filter((variant) => !overriddenVariantKeys.has(variant.key))
        .map((variant) => sellingPrice(variant.regularPrice, variant.salePrice))
        .filter((price) => price > 0);
    const publicPriceLimit =
        rule.audience_type === "everyone" && variants.length
            ? Math.min(...variantSellingPrices)
            : defaultSellingPrice;
    const defaultWarnings = pricingWarnings(
        rule.tiers,
        pricingMethod,
        publicPriceLimit,
        rule.audience_type === "everyone"
    );
    const audienceOptions = baseAudienceOptions.filter((option) => {
        if (option.value === "everyone" && !configuration.allow_public_pricing) return false;
        if (option.value === "customer_group" && configuration.allow_group_pricing === false) {
            return false;
        }
        if (option.value === "customer" && !configuration.allow_customer_specific_pricing) {
            return false;
        }
        return true;
    });
    const currentAudience = baseAudienceOptions.find(
        (option) => option.value === rule.audience_type
    );
    if (
        currentAudience &&
        !audienceOptions.some((option) => option.value === currentAudience.value)
    ) {
        audienceOptions.push({
            ...currentAudience,
            label: `${currentAudience.label} (disabled in settings)`,
        });
    }

    return (
        <section className="overflow-hidden rounded-br8 border border-cGray100 bg-white dark:border-cDarkCharcoal dark:bg-cDarkBody">
            <div className="flex items-center justify-between gap-3 border-b border-cGray100 bg-cGray50 px-4 py-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-cPrimary50 text-cPrimary600">
                        <Users size={16} />
                    </span>
                    <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-cGray800 dark:text-white">
                            {audienceTitle}
                        </h3>
                        <p className="truncate text-xs text-cTextLightGray">
                            {audienceDescription}
                        </p>
                    </div>
                </div>
                {canRemove ? (
                    <Button
                        type="button"
                        variant="ghost"
                        title={`Remove ${audienceTitle}`}
                        className="size-9 p-0 text-red-600"
                        onClick={onRemove}
                    >
                        <Trash2 size={15} />
                    </Button>
                ) : null}
            </div>

            <div className="space-y-5 p-4">
                <div className="grid gap-3 lg:grid-cols-2">
                    <Field label="Pricing applies to">
                        <select
                            className={inputClass}
                            value={rule.audience_type}
                            onChange={(event) =>
                                onChange({
                                    audience_type: event.target.value,
                                    audience_id: "",
                                    restrict_purchase:
                                        event.target.value === "everyone"
                                            ? false
                                            : rule.restrict_purchase,
                                })
                            }
                        >
                            {audienceOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </Field>
                    {rule.audience_type === "customer_group" ? (
                        <Field label="Customer group">
                            <select
                                className={inputClass}
                                value={rule.audience_id}
                                onChange={(event) => onChange({ audience_id: event.target.value })}
                            >
                                <option value="">Select a group</option>
                                {groups.map((group) => (
                                    <option key={group.id} value={group.id}>
                                        {group.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    ) : null}
                    {rule.audience_type === "customer" ? (
                        <Field label="Customer">
                            <select
                                className={inputClass}
                                value={rule.audience_id}
                                onChange={(event) => onChange({ audience_id: event.target.value })}
                            >
                                <option value="">Search or select a B2B customer</option>
                                {customers.map((profile) => (
                                    <option key={profile.id} value={profile.id}>
                                        {profile.customer?.company_name || profile.customer?.name}
                                        {profile.customer?.phone
                                            ? ` — ${profile.customer.phone}`
                                            : ""}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    ) : null}
                </div>

                <Field
                    label="Price method"
                    hint={
                        pricingMethod === "percentage_discount"
                            ? "Recommended for variants. The discount uses each variant's regular price, while a lower active sale price is kept."
                            : "Sets an exact price per item. All variants use it unless you add an override."
                    }
                >
                    <select
                        className={inputClass}
                        value={pricingMethod}
                        onChange={(event) =>
                            onChange({
                                pricing_method: event.target.value,
                                tiers: rule.tiers.map((tier) => ({
                                    ...tier,
                                    unit_price: tier.unit_price || regularPrice,
                                    discount_percentage: tier.discount_percentage || "5",
                                })),
                            })
                        }
                    >
                        <option value="percentage_discount">
                            Percentage off regular price — recommended for variants
                        </option>
                        <option value="fixed_price">Exact price per item</option>
                    </select>
                </Field>

                {rule.audience_type !== "everyone" && configuration.allow_purchase_restrictions ? (
                    <label className="flex cursor-pointer items-start gap-3 rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
                        <input
                            type="checkbox"
                            checked={rule.restrict_purchase}
                            onChange={(event) =>
                                onChange({ restrict_purchase: event.target.checked })
                            }
                            className="mt-0.5 size-4 accent-cPrimary600"
                        />
                        <span>
                            <span className="block text-sm font-semibold text-cGray800 dark:text-white">
                                Only these customers can buy this product
                            </span>
                            <span className="mt-0.5 block text-xs text-cTextLightGray">
                                Leave unchecked when other customers should still buy at the regular
                                price.
                            </span>
                        </span>
                    </label>
                ) : null}

                <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Users size={15} className="text-cPrimary600" />
                            <h4 className="text-sm font-semibold">Default quantity prices</h4>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            className="h-9 gap-2"
                            onClick={addTier}
                        >
                            <Plus size={14} /> Add price tier
                        </Button>
                    </div>
                    <div className="space-y-2">
                        {rule.tiers.map((tier, tierIndex) => (
                            <div
                                key={tier.id}
                                className="grid gap-2 rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                            >
                                <Field label="Buy at least">
                                    <input
                                        type="number"
                                        min="1"
                                        className={inputClass}
                                        value={tier.minimum_quantity}
                                        onChange={(event) =>
                                            updateTier(
                                                tier.id,
                                                "minimum_quantity",
                                                event.target.value
                                            )
                                        }
                                        placeholder="e.g. 10"
                                    />
                                </Field>
                                <Field
                                    label={
                                        pricingMethod === "percentage_discount"
                                            ? "Discount (%)"
                                            : "Price per item"
                                    }
                                >
                                    <input
                                        type="number"
                                        min="0"
                                        max={
                                            pricingMethod === "percentage_discount"
                                                ? "100"
                                                : undefined
                                        }
                                        step="0.01"
                                        className={inputClass}
                                        value={
                                            pricingMethod === "percentage_discount"
                                                ? tier.discount_percentage || ""
                                                : tier.unit_price
                                        }
                                        onChange={(event) =>
                                            updateTier(
                                                tier.id,
                                                pricingMethod === "percentage_discount"
                                                    ? "discount_percentage"
                                                    : "unit_price",
                                                event.target.value
                                            )
                                        }
                                        placeholder="0.00"
                                    />
                                </Field>
                                <Button
                                    type="button"
                                    variant="outline"
                                    title={`Remove quantity price ${tierIndex + 1}`}
                                    disabled={rule.tiers.length === 1}
                                    className="h-10 w-10 p-0 text-red-600"
                                    onClick={() => removeTier(tier.id)}
                                >
                                    <Trash2 size={14} />
                                </Button>
                            </div>
                        ))}
                    </div>
                    <p className="mt-2 flex items-center gap-1 text-xs text-cTextLightGray">
                        <ChevronDown size={13} /> The highest matching quantity tier is applied
                        automatically.
                    </p>
                    {defaultWarnings.length ? (
                        <PricingWarnings warnings={defaultWarnings} />
                    ) : (
                        <PricePreview
                            tiers={rule.tiers}
                            pricingMethod={pricingMethod}
                            label="Default price preview"
                            regularPrice={regularPrice}
                            salePrice={salePrice}
                        />
                    )}
                </div>

                {variants.length ? (
                    <VariantPriceOverrides
                        rule={rule}
                        variants={variants}
                        isPublicPricing={rule.audience_type === "everyone"}
                        onChange={(variantOverrides) =>
                            onChange({ variant_overrides: variantOverrides })
                        }
                    />
                ) : null}
            </div>
        </section>
    );
}

function PricingWarnings({ warnings }) {
    return (
        <div className="mt-3 rounded-br8 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {warnings.map((warning) => (
                <p key={warning}>{warning}</p>
            ))}
        </div>
    );
}

function percentageTierPreview(tier, regularPrice, currentPrice) {
    const discount = Number(tier.discount_percentage);
    const discountedPrice = Number(regularPrice || 0) * (1 - discount / 100);
    const finalPrice = Math.min(currentPrice, discountedPrice);
    const saleNote = currentPrice < discountedPrice ? " (current sale price stays lower)" : "";

    return `${discount.toFixed(2)}% off = ${finalPrice.toFixed(2)} each${saleNote}`;
}

function PricePreview({ tiers, pricingMethod, label, regularPrice, salePrice }) {
    const referencePrice = sellingPrice(regularPrice, salePrice);
    const ranges = sortedTiers(tiers).filter(
        (tier) =>
            Number(tier.minimum_quantity) > 0 &&
            Number.isFinite(
                Number(
                    pricingMethod === "percentage_discount"
                        ? tier.discount_percentage
                        : tier.unit_price
                )
            )
    );

    if (!ranges.length) return null;

    return (
        <div className="mt-3 rounded-br8 border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <p className="font-semibold">{label}</p>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {referencePrice > 0 ? <span>Before bulk: {referencePrice.toFixed(2)}</span> : null}
                {ranges.map((tier) => (
                    <span
                        key={`${tier.minimum_quantity}-${tier.unit_price}-${tier.discount_percentage}`}
                    >
                        {tier.minimum_quantity}+ items:{" "}
                        {pricingMethod === "percentage_discount"
                            ? percentageTierPreview(tier, regularPrice, referencePrice)
                            : `${Number(tier.unit_price).toFixed(2)} each`}
                    </span>
                ))}
            </p>
        </div>
    );
}

function VariantPriceOverrides({ rule, variants, isPublicPricing, onChange }) {
    const [selectedVariantKey, setSelectedVariantKey] = useState("");
    const overrides = Array.isArray(rule.variant_overrides) ? rule.variant_overrides : [];
    const availableVariants = variants.filter(
        (variant) => !overrides.some((override) => override.variant_key === variant.key)
    );
    const addOverride = () => {
        const variant = variants.find((item) => item.key === selectedVariantKey);
        if (!variant) return;

        onChange([
            ...overrides,
            {
                variant_key: variant.key,
                tiers: rule.tiers.map((tier) =>
                    createTier(tier.minimum_quantity, tier.unit_price, tier.discount_percentage)
                ),
            },
        ]);
        setSelectedVariantKey("");
    };
    const updateOverride = (variantKey, changes) =>
        onChange(
            overrides.map((override) =>
                override.variant_key === variantKey ? { ...override, ...changes } : override
            )
        );
    const removeOverride = (variantKey) =>
        onChange(overrides.filter((override) => override.variant_key !== variantKey));

    return (
        <details className="overflow-hidden rounded-br8 border border-cGray100 dark:border-cDarkCharcoal">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-cGray50 px-3 py-3 dark:bg-cDarkView">
                <span>
                    <span className="block text-sm font-semibold text-cGray800 dark:text-white">
                        Customize variant prices (optional)
                    </span>
                    <span className="mt-0.5 block text-xs text-cTextLightGray">
                        Most products do not need this. Unchanged variants use the default prices.
                    </span>
                </span>
                <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-cPrimary600 dark:bg-cDarkBody">
                    {overrides.length} customized
                </span>
            </summary>
            <div className="p-3">
                {availableVariants.length ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <select
                            className={inputClass}
                            value={selectedVariantKey}
                            aria-label="Variant to customize"
                            onChange={(event) => setSelectedVariantKey(event.target.value)}
                        >
                            <option value="">Choose a variant to customize</option>
                            {availableVariants.map((variant) => (
                                <option key={variant.key} value={variant.key}>
                                    {variantLabel(variant)}
                                    {variant.sku ? ` — ${variant.sku}` : ""}
                                </option>
                            ))}
                        </select>
                        <Button
                            type="button"
                            variant="outline"
                            className="h-10 shrink-0 gap-2"
                            disabled={!selectedVariantKey}
                            onClick={addOverride}
                        >
                            <Plus size={14} /> Add override
                        </Button>
                    </div>
                ) : null}

                {overrides.length ? (
                    <div className="mt-3 space-y-3">
                        {overrides.map((override) => {
                            const variant = variants.find(
                                (item) => item.key === override.variant_key
                            );
                            if (!variant) {
                                return (
                                    <div
                                        key={override.variant_key}
                                        className="flex items-center justify-between gap-3 rounded-br8 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
                                    >
                                        <span>
                                            This override belongs to a removed variant. Remove it
                                            before saving.
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            title="Remove unavailable variant override"
                                            className="size-8 shrink-0 p-0 text-red-600"
                                            onClick={() => removeOverride(override.variant_key)}
                                        >
                                            <Trash2 size={14} />
                                        </Button>
                                    </div>
                                );
                            }

                            return (
                                <VariantPriceOverride
                                    key={override.variant_key}
                                    override={override}
                                    variant={variant}
                                    pricingMethod={rule.pricing_method || "fixed_price"}
                                    isPublicPricing={isPublicPricing}
                                    onChange={(changes) =>
                                        updateOverride(override.variant_key, changes)
                                    }
                                    onRemove={() => removeOverride(override.variant_key)}
                                />
                            );
                        })}
                    </div>
                ) : (
                    <p className="mt-3 rounded-br8 border border-dashed border-cGray200 px-3 py-3 text-xs text-cTextLightGray">
                        No custom variant prices. All variants currently use the default quantity
                        prices.
                    </p>
                )}
            </div>
        </details>
    );
}

function VariantPriceOverride({
    override,
    variant,
    pricingMethod,
    isPublicPricing,
    onChange,
    onRemove,
}) {
    const tiers = Array.isArray(override.tiers) ? override.tiers : [];
    const referencePrice = sellingPrice(variant.regularPrice, variant.salePrice);
    const warnings = pricingWarnings(tiers, pricingMethod, referencePrice, isPublicPricing);
    const updateTier = (tierId, field, value) =>
        onChange({
            tiers: tiers.map((tier) => (tier.id === tierId ? { ...tier, [field]: value } : tier)),
        });

    return (
        <div className="rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
            <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm font-semibold text-cGray800 dark:text-white">
                        {variantLabel(variant)}
                    </p>
                    <p className="mt-0.5 text-xs text-cTextLightGray">
                        Current selling price: {referencePrice.toFixed(2)}
                        {variant.sku ? ` · SKU: ${variant.sku}` : ""}
                    </p>
                </div>
                <Button
                    type="button"
                    variant="ghost"
                    title={`Use default prices for ${variantLabel(variant)}`}
                    className="size-9 shrink-0 p-0 text-red-600"
                    onClick={onRemove}
                >
                    <Trash2 size={14} />
                </Button>
            </div>
            <div className="space-y-2">
                {tiers.map((tier, tierIndex) => (
                    <div
                        key={tier.id}
                        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                    >
                        <Field label="Buy at least">
                            <input
                                type="number"
                                min="1"
                                className={inputClass}
                                value={tier.minimum_quantity}
                                onChange={(event) =>
                                    updateTier(tier.id, "minimum_quantity", event.target.value)
                                }
                            />
                        </Field>
                        <Field
                            label={
                                pricingMethod === "percentage_discount"
                                    ? "Discount (%)"
                                    : "Price per item"
                            }
                        >
                            <input
                                type="number"
                                min="0"
                                max={pricingMethod === "percentage_discount" ? "100" : undefined}
                                step="0.01"
                                className={inputClass}
                                value={
                                    pricingMethod === "percentage_discount"
                                        ? tier.discount_percentage || ""
                                        : tier.unit_price
                                }
                                onChange={(event) =>
                                    updateTier(
                                        tier.id,
                                        pricingMethod === "percentage_discount"
                                            ? "discount_percentage"
                                            : "unit_price",
                                        event.target.value
                                    )
                                }
                            />
                        </Field>
                        <Button
                            type="button"
                            variant="outline"
                            title={`Remove variant quantity price ${tierIndex + 1}`}
                            disabled={tiers.length === 1}
                            className="h-10 w-10 p-0 text-red-600"
                            onClick={() =>
                                onChange({ tiers: tiers.filter((item) => item.id !== tier.id) })
                            }
                        >
                            <Trash2 size={14} />
                        </Button>
                    </div>
                ))}
            </div>
            <Button
                type="button"
                variant="outline"
                className="mt-3 h-9 gap-2"
                onClick={() =>
                    onChange({
                        tiers: [
                            ...tiers,
                            createTier(
                                "",
                                pricingMethod === "fixed_price" ? referencePrice || "" : "",
                                pricingMethod === "percentage_discount" ? "5" : ""
                            ),
                        ],
                    })
                }
            >
                <Plus size={14} /> Add price tier
            </Button>
            {warnings.length ? (
                <PricingWarnings warnings={warnings} />
            ) : (
                <PricePreview
                    tiers={tiers}
                    pricingMethod={pricingMethod}
                    label={`${variantLabel(variant)} price preview`}
                    regularPrice={variant.regularPrice}
                    salePrice={variant.salePrice}
                />
            )}
        </div>
    );
}
