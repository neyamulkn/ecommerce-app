import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import CommonInput from "@backend/components/input/CommonInput";
import DateTimeInput from "@backend/components/input/DateTimeInput";
import InputSelect from "@backend/components/input/InputSelect";
import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import PermalinkEditor from "@backend/components/input/PermalinkEditor";
import { ToggleButton } from "@backend/components/input/toggle";
import PageTitle from "@backend/components/PageTitle";
import TextEditor from "@backend/components/text-editor/TextEditor";
import { Button } from "@backend/components/ui/button";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { useSlugGenerator } from "@backend/hooks/useSlugGenerator";
import { toastNotify } from "@backend/utils/toast";
import { getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";

import { offerService } from "../../services/offerService";
import EcommerceRecordPicker from "@module/Ecommerce/Resources/js/backend/pages/coupons/components/CouponRecordPicker";
import OfferFormPreview from "./components/OfferFormPreview";
import TieredDiscountFields from "../../../components/TieredDiscountFields";
import ItemRewardFields from "../../../components/ItemRewardFields";
import FreeGiftFields from "../../../components/FreeGiftFields";
import FreeShippingFields from "../../../components/FreeShippingFields";
import CheckoutEligibilityFields from "../../../components/CheckoutEligibilityFields";
import CashbackFields from "../../../components/CashbackFields";

const base = "/admin/offers-promotions/offers";
const isProductDiscount = (benefitType) =>
    ["percentage_discount", "flat_discount"].includes(benefitType);
const productPricingTypes = [
    { value: "percentage_discount", label: "Percentage (%)" },
    { value: "flat_discount", label: "Fixed amount" },
    { value: "fixed_price", label: "Fixed offer price" },
    { value: "price_range", label: "Offer price range" },
    { value: "discount_range", label: "Percentage range (%)" },
];
const isProductOffer = (benefitType) =>
    productPricingTypes.some((type) => type.value === benefitType);
const defaults = (benefitType = "percentage_discount") => ({
    name: "",
    slug: "",
    benefit_type: benefitType,
    sale_mode: "standard",
    status: "active",
    description: "",
    discount_type: benefitType === "flat_discount" ? "fixed" : "percentage",
    discount_value: "",
    pricing_mode: ["fixed_price", "price_range", "discount_range"].includes(benefitType)
        ? benefitType
        : "automatic",
    participation_required: false,
    fixed_offer_price: "",
    minimum_offer_price: "",
    maximum_offer_price: "",
    minimum_purchase: "",
    maximum_discount: "",
    starts_at: "",
    ends_at: "",
    priority: 100,
    allow_coupons: false,
    seller_participation: false,
    approval_required: false,
    settings: {
        offer_quantity: "",
        per_customer_limit: "",
        per_order_limit: "",
        default_offer_quantity: "",
        clearance_run_until: "stock",
        show_countdown: true,
        show_offer_badge: true,
        badge_text: "",
        show_on_product_card: true,
        show_on_product_details: true,
        feature_on_homepage: false,
        show_on_offers_page: true,
        show_in_flash_section: true,
        show_clearance_badge: true,
        seller_participation_mode: "admin_only",
        submission_deadline: "",
        minimum_products: 2,
        maximum_products: 5,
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
        minimum_discount_percent: "",
        maximum_price_cap: "",
        minimum_seller_discount_percent: "",
        maximum_seller_discount_percent: "",
    },
    product_scope: "all",
    customer_scope: "everyone",
    targets: {
        product_ids: [],
        category_ids: [],
        collection_ids: [],
        excluded_product_ids: [],
        customer_ids: [],
        audience_ids: [],
        seller_ids: [],
    },
    eligibility_rules: {
        customer: {
            first_order: false,
            min_order_count: "",
            max_order_count: "",
            min_order_spend: "",
            no_order_days: "",
            country: "",
            state: "",
            city: "",
        },
        checkout: {
            payment_method_keys: [],
        },
    },
});

const needsProductEntries = (form) =>
    form.participation_required ||
    form.product_scope === "products" ||
    ["price_range", "discount_range"].includes(form.pricing_mode) ||
    (form.benefit_type === "bundle_price" && form.settings.bundle_price !== "");

export default function OfferForm() {
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const requestedBenefit = searchParams.get("benefit_type");
    const initialBenefit = requestedBenefit || "percentage_discount";
    const formRef = useRef(null);
    const [form, setForm] = useState(() => defaults(initialBenefit));
    const [metadata, setMetadata] = useState({
        features: {},
        benefit_types: [],
        sale_modes: [],
        statuses: [],
    });
    const [loading, setLoading] = useState(Boolean(id));
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [savedSlug, setSavedSlug] = useState("");
    const [savedStatus, setSavedStatus] = useState("");
    const [savedStartAt, setSavedStartAt] = useState("");
    const { createSlug, createAutoSlug, formatSlugValue, markCustomSlug, setSlugTouched } =
        useSlugGenerator({ initialTouched: Boolean(id) });
    const { errors, setErrors, validateAllInputs, validateField } = useValidatorHook(
        formRef,
        `${form.benefit_type}:${form.status}`
    );

    useEffect(() => {
        let active = true;
        offerService
            .metadata()
            .then(({ data }) => active && setMetadata(data.data))
            .catch(() => active && setLoadError("Unable to load offer options."));

        if (id) {
            offerService
                .show(id)
                .then(({ data }) => {
                    if (!active) return;
                    setForm({
                        ...defaults(data.data.benefit_type),
                        ...data.data,
                        settings: {
                            ...defaults(data.data.benefit_type).settings,
                            ...(data.data.settings || {}),
                        },
                        targets: {
                            ...defaults(data.data.benefit_type).targets,
                            ...(data.data.targets || {}),
                        },
                        eligibility_rules: {
                            customer: {
                                ...defaults(data.data.benefit_type).eligibility_rules.customer,
                                ...(data.data.eligibility_rules?.customer || {}),
                            },
                            checkout: {
                                ...defaults(data.data.benefit_type).eligibility_rules.checkout,
                                ...(data.data.eligibility_rules?.checkout || {}),
                            },
                        },
                    });
                    setSavedSlug(data.data.slug);
                    setSavedStatus(data.data.status);
                    setSavedStartAt(data.data.starts_at || "");
                })
                .catch(() => active && setLoadError("Unable to load this offer."))
                .finally(() => active && setLoading(false));
        }

        return () => {
            active = false;
        };
    }, [id]);

    const change = (name, value) => {
        const nextValue = formatSlugValue(name, value);
        const autoSlug = createAutoSlug(name, value);
        const nextBenefit = metadata.benefit_types.find((benefit) => benefit.value === value);
        setForm((current) => ({
            ...current,
            ...(name === "discount_type" && isProductDiscount(current.benefit_type)
                ? { benefit_type: value === "fixed" ? "flat_discount" : "percentage_discount" }
                : {}),
            ...(autoSlug !== null ? { slug: autoSlug } : {}),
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
                      ...(value === "cross_sell"
                          ? { product_scope: "products", participation_required: true }
                          : {}),
                      ...(value === "cashback" && current.customer_scope === "everyone"
                          ? { customer_scope: "registered" }
                          : {}),
                  }
                : {}),
            ...(name === "product_scope" && value !== "all"
                ? {
                      targets: { ...current.targets, excluded_product_ids: [] },
                  }
                : {}),
            ...(name === "product_scope" && value === "products"
                ? {
                      participation_required: true,
                      targets: { ...current.targets, product_ids: [] },
                  }
                : {}),
            ...(name === "participation_required" && !value && current.product_scope === "products"
                ? { product_scope: "all" }
                : {}),
            ...(name === "sale_mode"
                ? {
                      settings: {
                          ...current.settings,
                          ...(value === "flash"
                              ? {
                                    show_countdown: true,
                                    show_offer_badge: true,
                                    show_in_flash_section: true,
                                    badge_text: current.settings.badge_text || "Flash Sale",
                                }
                              : value === "clearance"
                                ? {
                                      show_offer_badge: true,
                                      show_clearance_badge: true,
                                      badge_text: current.settings.badge_text || "Clearance Sale",
                                  }
                                : {}),
                      },
                  }
                : {}),
            [name]: nextValue,
        }));
        markCustomSlug(name);
        validateField(name, nextValue);
        if (autoSlug !== null) validateField("slug", autoSlug);
    };
    const changeSetting = (name, value) =>
        setForm((current) => ({
            ...current,
            ...(name === "bundle_price" && value !== ""
                ? { product_scope: "products", participation_required: true }
                : {}),
            settings: { ...current.settings, [name]: value },
        }));
    const changeParticipationMode = (mode) =>
        setForm((current) => ({
            ...current,
            seller_participation: mode !== "admin_only",
            participation_required: mode === "admin_only" ? current.participation_required : true,
            approval_required: mode === "admin_only" ? false : true,
            settings: {
                ...current.settings,
                seller_participation_mode: mode,
            },
            targets: {
                ...current.targets,
                ...(mode === "selected" ? {} : { seller_ids: [] }),
            },
        }));
    const changeTarget = (name, value) =>
        setForm((current) => ({
            ...current,
            targets: { ...current.targets, [name]: value },
        }));
    const changeCustomerRule = (name, value) =>
        setForm((current) => ({
            ...current,
            eligibility_rules: {
                ...current.eligibility_rules,
                customer: { ...current.eligibility_rules.customer, [name]: value },
            },
        }));
    const changeCheckoutRule = (name, value) =>
        setForm((current) => ({
            ...current,
            eligibility_rules: {
                ...current.eligibility_rules,
                checkout: { ...current.eligibility_rules.checkout, [name]: value },
            },
        }));
    const errorFor = (name) => errors[name]?.[0] || "";

    const save = async (event, saveAsDraft = false) => {
        event.preventDefault();
        const clientErrors = validateAllInputs();
        if (Object.keys(clientErrors).length) return;

        setSaving(true);
        setErrors({});
        try {
            const payload = normalizePayload(form);
            if (!id) {
                if (saveAsDraft) payload.status = "draft";
                else delete payload.status;
            }
            const response = await offerService.save(id, payload);
            const pausedForReview =
                id && form.status === "active" && response.data?.data?.status === "paused";
            toastNotify.success(
                pausedForReview
                    ? "Offer saved and paused. Review its products before reactivating."
                    : id
                      ? "Offer updated."
                      : saveAsDraft
                        ? "Draft saved."
                        : "Offer created."
            );
            const savedId = response.data?.data?.id || id;
            navigate(
                !saveAsDraft && needsProductEntries(form)
                    ? `${base}/${savedId}?tab=products`
                    : `${base}/${savedId}`
            );
        } catch (requestError) {
            const validationErrors = requestError.response?.data?.errors || {};
            setErrors(validationErrors);
            toastNotify.error(
                Object.values(validationErrors).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to save offer."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading)
        return <div className="animate-pulse rounded-xl bg-slate-100 p-12">Loading offer…</div>;
    if (loadError) {
        return (
            <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
                {loadError} <Link to={base}>Back to offers</Link>
            </div>
        );
    }

    const benefitDefinition = metadata.benefit_types.find(
        (benefit) => benefit.value === form.benefit_type
    );
    const benefitOptions = metadata.benefit_types
        .filter((benefit) => !isProductOffer(benefit.value) || benefit.value === "percentage_discount")
        .map((benefit) => benefit.value === "percentage_discount"
            ? { ...benefit, value: "product_offer", label: "Product discount" }
            : benefit);
    const saleModeDefinition = metadata.sale_modes.find((mode) => mode.value === form.sale_mode);
    const typeSettings = benefitDefinition?.settings_fields || [];
    const numberSettings = typeSettings.filter((field) => field.type !== "boolean");
    const booleanSettings = typeSettings.filter((field) => field.type === "boolean");
    const isSimpleProductDiscount = isProductDiscount(form.benefit_type);
    const isProductPricing = isProductOffer(form.benefit_type);
    const typeSettingsFields = (
        <>
            {numberSettings.length ? (
                <div className="grid gap-4 sm:grid-cols-2">
                    {numberSettings.map((field) => (
                        <CommonInput
                            key={field.key}
                            type={field.type || "text"}
                            label={field.label}
                            name={`settings.${field.key}`}
                            required={Boolean(field.required)}
                            min={field.type === "number" ? (field.min ?? 0) : undefined}
                            value={form.settings[field.key] ?? ""}
                            placeholder={field.placeholder}
                            error={Boolean(errorFor(`settings.${field.key}`))}
                            errorMessage={errorFor(`settings.${field.key}`)}
                            onChange={(event) => changeSetting(field.key, event.target.value)}
                        />
                    ))}
                </div>
            ) : null}
            {booleanSettings.map((field) => (
                <div key={field.key} className="mt-4 rounded-lg bg-blue-50 p-4">
                    <ToggleButton
                        label={field.label}
                        tooltip={false}
                        isActive={Boolean(form.settings[field.key])}
                        onClick={(value) => changeSetting(field.key, value)}
                    />
                </div>
            ))}
        </>
    );
    const usesExactBundlePrice =
        form.benefit_type === "bundle_price" && form.settings.bundle_price !== "";
    const startInputValue = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(form.starts_at)
        ? form.starts_at
        : getDateTimeInputValue(form.starts_at);
    const keepExistingStart =
        Boolean(id && savedStartAt) && startInputValue === getDateTimeInputValue(savedStartAt);

    return (
        <div className="mx-auto max-w-5xl space-y-5">
            <PageTitle title={id ? "Edit Offer" : "Create Offer"} />
            <div>
                <h1 className="text-2xl font-bold text-slate-900">
                    {id ? "Edit Offer" : "Create Offer"}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Choose the benefit, products and schedule. Open advanced settings only when you
                    need more control.
                </p>
            </div>

            <form ref={formRef} onSubmit={save} className="space-y-5" noValidate>
                <fieldset disabled={saving} className="space-y-5">
                    <FormSection
                        title="Offer setup"
                        description="Name the offer and choose what customers will receive."
                    >
                        <div className="grid items-start gap-5 md:grid-cols-2">
                            <div>
                                <CommonInput
                                    label="Offer name"
                                    name="name"
                                    required
                                    value={form.name}
                                    placeholder="e.g. Eid Mega Sale"
                                    error={Boolean(errorFor("name"))}
                                    errorMessage={errorFor("name")}
                                    onChange={(event) => change("name", event.target.value)}
                                />
                                <PermalinkEditor
                                    prefix="offers/"
                                    placeholder="offer-slug"
                                    value={form.slug}
                                    onChange={(slug) => change("slug", slug)}
                                    onCancel={(previousSlug) =>
                                        setSlugTouched(
                                            Boolean(id) || previousSlug !== createSlug(form.name)
                                        )
                                    }
                                    originalValue={savedSlug}
                                    published={Boolean(id) && savedStatus === "active"}
                                    error={errorFor("slug")}
                                    disabled={saving}
                                />
                            </div>
                            <div>
                                <InputSelect
                                    label="Offer benefit"
                                    required
                                    value={isProductPricing ? "product_offer" : form.benefit_type}
                                    options={benefitOptions.map(({ value, label }) => ({
                                        value,
                                        label,
                                    }))}
                                    error={errorFor("benefit_type")}
                                    disabled={saving}
                                    onChange={(value) => change(
                                        "benefit_type",
                                        value === "product_offer"
                                            ? form.discount_type === "fixed"
                                                ? "flat_discount"
                                                : "percentage_discount"
                                            : value
                                    )}
                                />
                                {benefitDefinition?.description ? (
                                    <p className="mt-1 text-xs leading-5 text-slate-500">
                                        {isProductPricing
                                            ? "Set a discount, offer price or allowed range for matching products."
                                            : benefitDefinition.description}
                                    </p>
                                ) : null}
                                {errorFor("benefit_type") ? (
                                    <p className="mt-1 text-xs text-red-600" role="alert">
                                        {errorFor("benefit_type")}
                                    </p>
                                ) : null}
                            </div>
                        </div>
                        {isProductPricing ? (
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                <SelectField
                                    name="benefit_type"
                                    label="Pricing type"
                                    value={form.benefit_type}
                                    options={productPricingTypes.filter((type) =>
                                        metadata.benefit_types.some((benefit) => benefit.value === type.value)
                                    )}
                                    error={errorFor("benefit_type")}
                                    onChange={(value) => change("benefit_type", value)}
                                />
                            </div>
                        ) : null}
                        {id ? (
                            <p className="mt-3 text-xs text-slate-500">
                                {form.status === "draft"
                                    ? "Drafts stay hidden until you activate them."
                                    : form.status === "paused"
                                      ? "Paused offers are hidden until you reactivate them."
                                      : "Active offers become available at their start time, subject to eligibility rules."}
                            </p>
                        ) : null}

                        {!isSimpleProductDiscount && typeSettings.length ? (
                            <div className="mt-5 rounded-xl bg-slate-50 p-4 sm:p-5">
                                <h3 className="mb-4 font-semibold text-slate-900">
                                    {benefitDefinition?.label || "Offer"} settings
                                </h3>
                                {typeSettingsFields}
                            </div>
                        ) : null}

                        {form.benefit_type === "tiered_discount" ? (
                            <TieredDiscountFields
                                discountType={form.discount_type}
                                tiers={form.settings.tiers}
                                errors={errors}
                                onTypeChange={(value) => change("discount_type", value)}
                                onChange={(value) => changeSetting("tiers", value)}
                            />
                        ) : null}

                        {["buy_x_get_y", "cross_sell"].includes(form.benefit_type) ? (
                            <ItemRewardFields
                                benefitType={form.benefit_type}
                                settings={form.settings}
                                errors={errors}
                                dataService={offerService}
                                onChange={changeSetting}
                            />
                        ) : null}

                        {form.benefit_type === "free_gift" ? (
                            <FreeGiftFields
                                settings={form.settings}
                                errors={errors}
                                dataService={offerService}
                                onChange={changeSetting}
                            />
                        ) : null}

                        {form.benefit_type === "free_shipping" ? (
                            <FreeShippingFields
                                settings={form.settings}
                                errors={errors}
                                onChange={changeSetting}
                            />
                        ) : null}

                        {form.benefit_type === "cashback" ? (
                            <CashbackFields
                                settings={form.settings}
                                errors={errors}
                                onChange={changeSetting}
                            />
                        ) : null}

                        {[
                            "bundle_price",
                            "tiered_discount",
                            "buy_x_get_y",
                            "cross_sell",
                            "free_gift",
                            "free_shipping",
                            "cashback",
                        ].includes(form.benefit_type) ? (
                            <p className="mt-4 text-sm text-slate-600">
                                {form.benefit_type === "bundle_price"
                                    ? "The exact bundle price above is the offer benefit."
                                    : form.benefit_type === "tiered_discount"
                                      ? "The applicable quantity tier determines the discount."
                                      : form.benefit_type === "free_gift"
                                        ? "The selected gift quantity becomes free after the minimum purchase is reached."
                                        : form.benefit_type === "free_shipping"
                                          ? "The shipping benefit applies after product and customer rules match."
                                          : form.benefit_type === "cashback"
                                            ? "Cashback is credited as Store Credit after payment and completion."
                                            : "The reward rules above determine the discount."}
                            </p>
                        ) : form.pricing_mode === "automatic" ? (
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                {["spend_save", "quantity_discount"].includes(form.benefit_type) ? (
                                    <SelectField
                                        name="discount_type"
                                        label="Discount type"
                                        value={form.discount_type}
                                        options={[
                                            { value: "percentage", label: "Percentage" },
                                            { value: "fixed", label: "Fixed amount" },
                                        ]}
                                        error={errorFor("discount_type")}
                                        onChange={(value) => change("discount_type", value)}
                                    />
                                ) : null}
                                <CommonInput
                                    type="number"
                                    label={
                                        form.discount_type === "percentage"
                                            ? "Discount (%)"
                                            : form.benefit_type === "bundle_price"
                                              ? "Bundle discount amount"
                                              : "Discount per product unit"
                                    }
                                    name="discount_value"
                                    required={!usesExactBundlePrice}
                                    min={0.01}
                                    value={form.discount_value}
                                    error={Boolean(errorFor("discount_value"))}
                                    errorMessage={errorFor("discount_value")}
                                    onChange={(event) =>
                                        change("discount_value", event.target.value)
                                    }
                                />
                            </div>
                        ) : (
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                {form.pricing_mode === "fixed_price" ? (
                                    <CommonInput
                                        type="number"
                                        label="Offer price"
                                        name="fixed_offer_price"
                                        required
                                        min={0.01}
                                        value={form.fixed_offer_price}
                                        error={Boolean(errorFor("fixed_offer_price"))}
                                        errorMessage={errorFor("fixed_offer_price")}
                                        onChange={(event) =>
                                            change("fixed_offer_price", event.target.value)
                                        }
                                    />
                                ) : form.pricing_mode === "price_range" ? (
                                    <>
                                        <CommonInput
                                            type="number"
                                            label="Minimum offer price"
                                            name="minimum_offer_price"
                                            required
                                            min={0.01}
                                            value={form.minimum_offer_price}
                                            error={Boolean(errorFor("minimum_offer_price"))}
                                            errorMessage={errorFor("minimum_offer_price")}
                                            onChange={(event) =>
                                                change("minimum_offer_price", event.target.value)
                                            }
                                        />
                                        <CommonInput
                                            type="number"
                                            label="Maximum offer price"
                                            name="maximum_offer_price"
                                            required
                                            min={0.01}
                                            value={form.maximum_offer_price}
                                            error={Boolean(errorFor("maximum_offer_price"))}
                                            errorMessage={errorFor("maximum_offer_price")}
                                            onChange={(event) =>
                                                change("maximum_offer_price", event.target.value)
                                            }
                                        />
                                    </>
                                ) : (
                                    <>
                                        <CommonInput
                                            type="number"
                                            label="Minimum offer discount (%)"
                                            name="settings.minimum_seller_discount_percent"
                                            required
                                            min={0.01}
                                            max={99.99}
                                            value={form.settings.minimum_seller_discount_percent}
                                            error={Boolean(
                                                errorFor("settings.minimum_seller_discount_percent")
                                            )}
                                            errorMessage={errorFor(
                                                "settings.minimum_seller_discount_percent"
                                            )}
                                            onChange={(event) =>
                                                changeSetting(
                                                    "minimum_seller_discount_percent",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <CommonInput
                                            type="number"
                                            label="Maximum offer discount (%)"
                                            name="settings.maximum_seller_discount_percent"
                                            required
                                            min={0.01}
                                            max={99.99}
                                            value={form.settings.maximum_seller_discount_percent}
                                            error={Boolean(
                                                errorFor("settings.maximum_seller_discount_percent")
                                            )}
                                            errorMessage={errorFor(
                                                "settings.maximum_seller_discount_percent"
                                            )}
                                            onChange={(event) =>
                                                changeSetting(
                                                    "maximum_seller_discount_percent",
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </>
                                )}
                            </div>
                        )}
                        {form.pricing_mode !== "automatic" ? (
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                <CommonInput
                                    type="number"
                                    label="Minimum discount (%)"
                                    name="settings.minimum_discount_percent"
                                    min={0.01}
                                    max={99.99}
                                    placeholder="Optional"
                                    value={form.settings.minimum_discount_percent}
                                    error={Boolean(errorFor("settings.minimum_discount_percent"))}
                                    errorMessage={errorFor("settings.minimum_discount_percent")}
                                    onChange={(event) =>
                                        changeSetting(
                                            "minimum_discount_percent",
                                            event.target.value
                                        )
                                    }
                                />
                                <CommonInput
                                    type="number"
                                    label="Maximum offer price"
                                    name="settings.maximum_price_cap"
                                    min={0.01}
                                    placeholder="Optional"
                                    value={form.settings.maximum_price_cap}
                                    error={Boolean(errorFor("settings.maximum_price_cap"))}
                                    errorMessage={errorFor("settings.maximum_price_cap")}
                                    onChange={(event) =>
                                        changeSetting("maximum_price_cap", event.target.value)
                                    }
                                />
                            </div>
                        ) : null}
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <CommonInput
                                type="number"
                                label="Minimum purchase"
                                name="minimum_purchase"
                                required={["spend_save", "free_gift"].includes(form.benefit_type)}
                                min={0}
                                value={form.minimum_purchase}
                                placeholder="No minimum"
                                error={Boolean(errorFor("minimum_purchase"))}
                                errorMessage={errorFor("minimum_purchase")}
                                onChange={(event) => change("minimum_purchase", event.target.value)}
                            />
                            {["percentage_discount", "spend_save", "quantity_discount"].includes(
                                form.benefit_type
                            ) && form.discount_type === "percentage" ? (
                                <CommonInput
                                    type="number"
                                    label="Maximum discount"
                                    name="maximum_discount"
                                    min={0.01}
                                    value={form.maximum_discount}
                                    placeholder="No maximum"
                                    error={Boolean(errorFor("maximum_discount"))}
                                    errorMessage={errorFor("maximum_discount")}
                                    onChange={(event) =>
                                        change("maximum_discount", event.target.value)
                                    }
                                />
                            ) : null}
                        </div>
                        {form.benefit_type === "bundle_price" ? (
                            <p className="mt-3 text-xs text-slate-500">
                                Each bundled product must have quantity 1 in the cart.
                            </p>
                        ) : null}
                        {isSimpleProductDiscount && typeSettings.length ? (
                            <div className="mt-4">{typeSettingsFields}</div>
                        ) : null}

                        <div className="mt-5 border-t border-slate-200 pt-5">
                            <h3 className="font-semibold text-slate-900">
                                Schedule &amp; sale type
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">
                                Choose how this offer runs and when customers can use it.
                            </p>
                            <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
                                <div>
                                    <InputSelect
                                        label="Sale type"
                                        required
                                        value={form.sale_mode}
                                        options={(metadata.sale_modes || []).map(
                                            ({ value, label }) => ({
                                                value,
                                                label,
                                            })
                                        )}
                                        error={errorFor("sale_mode")}
                                        disabled={saving}
                                        onChange={(value) => change("sale_mode", value)}
                                    />
                                    {errorFor("sale_mode") ? (
                                        <p className="mt-1 text-xs text-red-600" role="alert">
                                            {errorFor("sale_mode")}
                                        </p>
                                    ) : null}
                                </div>
                                <DateTimeInput
                                    label="Starts at"
                                    name="starts_at"
                                    required
                                    value={form.starts_at}
                                    min={keepExistingStart ? undefined : getDateTimeInputValue()}
                                    errorMessage={errorFor("starts_at")}
                                    onChange={(value) => change("starts_at", value)}
                                />
                                <DateTimeInput
                                    label="Ends at"
                                    name="ends_at"
                                    required={form.sale_mode === "flash"}
                                    value={form.ends_at}
                                    min={form.starts_at}
                                    errorMessage={errorFor("ends_at")}
                                    onChange={(value) => change("ends_at", value)}
                                />
                            </div>
                            {form.sale_mode === "flash" ? (
                                <div className="mt-5 rounded-xl bg-blue-50 p-4 sm:p-5">
                                    <h4 className="font-semibold text-slate-900">
                                        Flash Sale settings
                                    </h4>
                                    <p className="mt-1 text-xs leading-5 text-slate-600">
                                        These quantities become defaults when products are added and
                                        can still be adjusted per product.
                                    </p>
                                    <div className="mt-4 max-w-xl">
                                        <CommonInput
                                            type="number"
                                            label="Default promotional quantity"
                                            name="settings.default_offer_quantity"
                                            min={1}
                                            placeholder="Unlimited"
                                            value={form.settings.default_offer_quantity}
                                            error={Boolean(
                                                errorFor("settings.default_offer_quantity")
                                            )}
                                            errorMessage={errorFor(
                                                "settings.default_offer_quantity"
                                            )}
                                            onChange={(event) =>
                                                changeSetting(
                                                    "default_offer_quantity",
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                        <ToggleCard
                                            label="Show countdown"
                                            help="Show the remaining time while this Flash Sale is active."
                                            value={Boolean(form.settings.show_countdown)}
                                            onChange={(value) =>
                                                changeSetting("show_countdown", value)
                                            }
                                        />
                                        <ToggleCard
                                            label="Show in Flash Sale section"
                                            help="Allow storefront Flash Sale sections to include this offer."
                                            value={Boolean(form.settings.show_in_flash_section)}
                                            onChange={(value) =>
                                                changeSetting("show_in_flash_section", value)
                                            }
                                        />
                                    </div>
                                </div>
                            ) : null}
                            {form.sale_mode === "clearance" ? (
                                <div className="mt-5 rounded-xl bg-blue-50 p-4 sm:p-5">
                                    <h4 className="font-semibold text-slate-900">
                                        Clearance Sale settings
                                    </h4>
                                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                        <CommonInput
                                            type="number"
                                            label="Default clearance quantity"
                                            name="settings.default_offer_quantity"
                                            min={1}
                                            placeholder="Unlimited"
                                            value={form.settings.default_offer_quantity}
                                            error={Boolean(
                                                errorFor("settings.default_offer_quantity")
                                            )}
                                            errorMessage={errorFor(
                                                "settings.default_offer_quantity"
                                            )}
                                            onChange={(event) =>
                                                changeSetting(
                                                    "default_offer_quantity",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <InputSelect
                                            label="Run until"
                                            required
                                            value={form.settings.clearance_run_until}
                                            options={[
                                                { value: "stock", label: "Stock sold out" },
                                                { value: "end_date", label: "End date" },
                                                { value: "either", label: "Whichever comes first" },
                                            ]}
                                            error={errorFor("settings.clearance_run_until")}
                                            onChange={(value) =>
                                                changeSetting("clearance_run_until", value)
                                            }
                                        />
                                    </div>
                                </div>
                            ) : null}
                            <p className="mt-3 text-xs leading-5 text-slate-500">
                                {form.sale_mode === "flash"
                                    ? "Flash Sale requires both times. Countdown and badge start enabled; the quantity default applies when products are added."
                                    : form.sale_mode === "clearance"
                                      ? "Clearance Sale can run without an end time. Its badge starts enabled, and the quantity default applies when products are added."
                                      : `${saleModeDefinition?.description || "Standard offers work for most discounts."} End time is optional.`}
                            </p>
                        </div>
                    </FormSection>

                    <div className="grid items-start gap-5 lg:grid-cols-2">
                        <FormSection
                            title="Products"
                            description={
                                form.benefit_type === "cross_sell"
                                    ? "Add the qualifying products customers must buy."
                                    : form.benefit_type === "bundle_price"
                                      ? `Choose exactly ${Number(form.settings.minimum_products || 2)} products for this bundle.`
                                      : "Choose which products this offer applies to."
                            }
                        >
                            {["automatic", "fixed_price"].includes(form.pricing_mode) &&
                            form.benefit_type !== "bundle_price" ? (
                                <div className="mb-4">
                                    <SelectField
                                        name="participation_required"
                                        label="How should products join this offer?"
                                        value={form.participation_required ? "manual" : "automatic"}
                                        options={[
                                            {
                                                value: "automatic",
                                                label: "Apply automatically to matching products",
                                            },
                                            {
                                                value: "manual",
                                                label: "Add products and quantities individually",
                                            },
                                        ]}
                                        onChange={(value) =>
                                            change("participation_required", value === "manual")
                                        }
                                    />
                                    <p className="mt-2 text-xs leading-5 text-slate-500">
                                        {form.participation_required
                                            ? "Only products you add after saving will get this offer. Set each product’s offer quantity there."
                                            : "The price rule applies to all matching products automatically. No product-by-product setup is needed."}
                                    </p>
                                </div>
                            ) : ["price_range", "discount_range"].includes(form.pricing_mode) ? (
                                <p className="mb-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">
                                    Save the offer, then add each product with its offer price or
                                    discount and optional quantity.
                                </p>
                            ) : null}
                            <SelectField
                                name="product_scope"
                                label="Which products can receive this offer?"
                                value={form.product_scope}
                                options={
                                    ["bundle_price", "cross_sell"].includes(form.benefit_type)
                                        ? [{ value: "products", label: "Selected products" }]
                                        : [
                                              { value: "all", label: "All products" },
                                              {
                                                  value: "collections",
                                                  label: "Product collections",
                                              },
                                              { value: "categories", label: "Selected categories" },
                                              { value: "products", label: "Selected products" },
                                          ]
                                }
                                error={errorFor("product_scope")}
                                onChange={(value) => change("product_scope", value)}
                            />

                            <div className={form.product_scope === "all" ? "mt-2" : "mt-4"}>
                                {form.product_scope === "products" ? (
                                    <p className="text-xs leading-5 text-slate-500">
                                        Save the offer first, then add products and their prices or
                                        quantities in the Products tab. The offer stays hidden until
                                        you activate it.
                                    </p>
                                ) : null}
                                {form.product_scope === "categories" ? (
                                    <TargetMultiSelect
                                        type="categories"
                                        name="targets.category_ids"
                                        value={form.targets.category_ids}
                                        onChange={(value) => changeTarget("category_ids", value)}
                                        error={errorFor("targets.category_ids")}
                                    />
                                ) : null}
                                {form.product_scope === "collections" ? (
                                    <TargetMultiSelect
                                        type="collections"
                                        name="targets.collection_ids"
                                        value={form.targets.collection_ids}
                                        onChange={(value) => changeTarget("collection_ids", value)}
                                        error={errorFor("targets.collection_ids")}
                                    />
                                ) : null}
                                {form.product_scope === "all" ? (
                                    <span className="block text-xs leading-5 text-slate-500">
                                        Every published product matches, including products added
                                        later. You can exclude products below.
                                    </span>
                                ) : null}
                            </div>

                            {form.product_scope === "all" ? (
                                <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                                    <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                                        Exclude specific products (optional)
                                        {form.targets.excluded_product_ids.length
                                            ? ` · ${form.targets.excluded_product_ids.length} excluded`
                                            : ""}
                                    </summary>
                                    <div className="mt-4">
                                        <EcommerceRecordPicker
                                            type="products"
                                            dataService={offerService}
                                            name="targets.excluded_product_ids"
                                            value={form.targets.excluded_product_ids}
                                            onChange={(value) =>
                                                changeTarget("excluded_product_ids", value)
                                            }
                                            error={errorFor("targets.excluded_product_ids")}
                                        />
                                    </div>
                                </details>
                            ) : null}
                        </FormSection>

                        <FormSection title="Customers" description="Choose who can use this offer.">
                            <SelectField
                                name="customer_scope"
                                label="Applies to"
                                value={form.customer_scope}
                                options={[
                                    { value: "everyone", label: "Everyone" },
                                    { value: "registered", label: "Signed-in customers" },
                                    { value: "audiences", label: "Saved customer audiences" },
                                    { value: "customers", label: "Selected customers" },
                                    { value: "custom", label: "Custom conditions" },
                                ]}
                                error={errorFor("customer_scope")}
                                onChange={(value) => change("customer_scope", value)}
                            />

                            <div className={form.customer_scope === "everyone" ? "mt-2" : "mt-4"}>
                                {form.customer_scope === "audiences" ? (
                                    <TargetMultiSelect
                                        type="audiences"
                                        name="targets.audience_ids"
                                        value={form.targets.audience_ids}
                                        onChange={(value) => changeTarget("audience_ids", value)}
                                        error={errorFor("targets.audience_ids")}
                                    />
                                ) : null}
                                {form.customer_scope === "customers" ? (
                                    <EcommerceRecordPicker
                                        type="customers"
                                        dataService={offerService}
                                        name="targets.customer_ids"
                                        required
                                        value={form.targets.customer_ids}
                                        onChange={(value) => changeTarget("customer_ids", value)}
                                        error={errorFor("targets.customer_ids")}
                                    />
                                ) : null}
                                {form.customer_scope === "custom" ? (
                                    <CustomerRules
                                        rules={form.eligibility_rules.customer}
                                        onChange={changeCustomerRule}
                                        errors={errors}
                                    />
                                ) : null}
                                {form.customer_scope === "everyone" ? (
                                    <span className="block text-xs leading-5 text-slate-500">
                                        Available to guests and registered customers.
                                    </span>
                                ) : null}
                                {form.customer_scope === "registered" ? (
                                    <span className="block text-xs leading-5 text-slate-500">
                                        Customers must sign in to receive this offer.
                                    </span>
                                ) : null}
                            </div>
                            <div className="mt-5 rounded-xl bg-slate-50 p-4">
                                <h3 className="text-sm font-semibold text-slate-900">
                                    Checkout eligibility
                                </h3>
                                <p className="mt-1 text-xs leading-5 text-slate-500">
                                    Optionally limit this offer to first orders or selected payment
                                    methods.
                                </p>
                                <div className="mt-4">
                                    <CheckoutEligibilityFields
                                        firstOrder={form.eligibility_rules.customer.first_order}
                                        paymentMethodKeys={
                                            form.eligibility_rules.checkout.payment_method_keys
                                        }
                                        paymentMethods={metadata.payment_methods || []}
                                        allowPaymentMethods={
                                            !["product_price", "bundle"].includes(
                                                benefitDefinition?.family
                                            )
                                        }
                                        errors={errors}
                                        onFirstOrderChange={(value) =>
                                            changeCustomerRule("first_order", value)
                                        }
                                        onPaymentMethodsChange={(value) =>
                                            changeCheckoutRule("payment_method_keys", value)
                                        }
                                    />
                                </div>
                            </div>
                        </FormSection>
                    </div>

                    <FormSection
                        title="Usage limits and coupons"
                        description="Control customer quantity limits and whether coupons can reduce offer prices."
                    >
                        <div className="grid items-start gap-5 lg:grid-cols-2">
                            <div>
                                <h3 className="font-semibold text-slate-900">Usage limit</h3>
                                <p className="mt-1 text-sm text-slate-500">
                                    Leave a field empty when that limit should be unlimited.
                                </p>
                                <div className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                                    <CommonInput
                                        type="number"
                                        label="Total uses"
                                        name="settings.offer_quantity"
                                        min={1}
                                        placeholder="Unlimited"
                                        value={form.settings.offer_quantity}
                                        error={Boolean(errorFor("settings.offer_quantity"))}
                                        errorMessage={errorFor("settings.offer_quantity")}
                                        onChange={(event) =>
                                            changeSetting("offer_quantity", event.target.value)
                                        }
                                    />
                                    <CommonInput
                                        type="number"
                                        label="Per customer limit"
                                        name="settings.per_customer_limit"
                                        min={1}
                                        placeholder="Unlimited"
                                        value={form.settings.per_customer_limit}
                                        error={Boolean(errorFor("settings.per_customer_limit"))}
                                        errorMessage={errorFor("settings.per_customer_limit")}
                                        onChange={(event) =>
                                            changeSetting("per_customer_limit", event.target.value)
                                        }
                                    />
                                    <CommonInput
                                        type="number"
                                        label="Per order"
                                        name="settings.per_order_limit"
                                        min={1}
                                        placeholder="Unlimited"
                                        value={form.settings.per_order_limit}
                                        error={Boolean(errorFor("settings.per_order_limit"))}
                                        errorMessage={errorFor("settings.per_order_limit")}
                                        onChange={(event) =>
                                            changeSetting("per_order_limit", event.target.value)
                                        }
                                    />
                                </div>
                                <p className="mt-2 text-xs text-slate-500">
                                    Customers must sign in when a per-customer limit is set.
                                </p>
                            </div>

                            <div>
                                <h3 className="font-semibold text-slate-900">Coupon use</h3>
                                <p className="mt-1 text-sm text-slate-500">
                                    Choose whether coupons can further reduce offer prices.
                                </p>
                                <div className="mt-4">
                                    <ToggleCard
                                        label="Allow coupons on offer products"
                                        help="Eligible coupons can reduce these prices further."
                                        value={form.allow_coupons}
                                        onChange={(value) => change("allow_coupons", value)}
                                    />
                                </div>
                            </div>
                        </div>
                    </FormSection>

                    <FormSection
                        title="Display settings"
                        description="Control where and how customers see this offer. These options do not change pricing rules."
                    >
                        <div className="grid gap-4 md:grid-cols-2">
                            <ToggleCard
                                label="Show offer badge"
                                help="Display a short badge on supported storefront views."
                                value={Boolean(form.settings.show_offer_badge)}
                                onChange={(value) => changeSetting("show_offer_badge", value)}
                            />
                            <CommonInput
                                label="Badge text"
                                name="settings.badge_text"
                                maxLength={60}
                                placeholder={
                                    form.sale_mode === "flash"
                                        ? "Flash Sale"
                                        : form.sale_mode === "clearance"
                                          ? "Clearance Sale"
                                          : "e.g. 20% OFF"
                                }
                                value={form.settings.badge_text}
                                disabled={!form.settings.show_offer_badge}
                                error={Boolean(errorFor("settings.badge_text"))}
                                errorMessage={errorFor("settings.badge_text")}
                                onChange={(event) =>
                                    changeSetting("badge_text", event.target.value)
                                }
                            />
                            <ToggleCard
                                label="Show on product cards"
                                help="Show the offer badge in product listings."
                                value={Boolean(form.settings.show_on_product_card)}
                                onChange={(value) => changeSetting("show_on_product_card", value)}
                            />
                            <ToggleCard
                                label="Show on product details"
                                help="Show offer information on the product details page."
                                value={Boolean(form.settings.show_on_product_details)}
                                onChange={(value) =>
                                    changeSetting("show_on_product_details", value)
                                }
                            />
                            <ToggleCard
                                label="Feature on homepage"
                                help="Allow homepage offer sections to feature this offer."
                                value={Boolean(form.settings.feature_on_homepage)}
                                onChange={(value) => changeSetting("feature_on_homepage", value)}
                            />
                            <ToggleCard
                                label="Show on Offers page"
                                help="Include this offer in the public Offers listing."
                                value={Boolean(form.settings.show_on_offers_page)}
                                onChange={(value) => changeSetting("show_on_offers_page", value)}
                            />
                        </div>
                    </FormSection>

                    {metadata.features?.seller_submissions ? (
                        <FormSection
                            title="Seller participation"
                            description="Choose which sellers can submit eligible products to this offer."
                        >
                            <InputSelect
                                label="Who can add products?"
                                required
                                value={form.settings.seller_participation_mode}
                                options={[
                                    { value: "admin_only", label: "Admin products only" },
                                    { value: "open", label: "Open to all sellers" },
                                    { value: "selected", label: "Selected sellers" },
                                ]}
                                error={errorFor("settings.seller_participation_mode")}
                                onChange={changeParticipationMode}
                            />
                            {form.settings.seller_participation_mode === "selected" ? (
                                <div className="mt-4">
                                    <TargetMultiSelect
                                        type="sellers"
                                        name="targets.seller_ids"
                                        value={form.targets.seller_ids}
                                        onChange={(value) => changeTarget("seller_ids", value)}
                                        error={errorFor("targets.seller_ids")}
                                    />
                                </div>
                            ) : null}
                            {form.settings.seller_participation_mode !== "admin_only" ? (
                                <div className="mt-5 grid items-start gap-4 md:grid-cols-2">
                                    <ToggleCard
                                        label="Approval required"
                                        help="Review submitted products before they join this offer."
                                        value={form.approval_required}
                                        onChange={(value) => change("approval_required", value)}
                                    />
                                    <DateTimeInput
                                        label="Submission deadline"
                                        name="settings.submission_deadline"
                                        value={form.settings.submission_deadline}
                                        max={form.starts_at || undefined}
                                        errorMessage={errorFor("settings.submission_deadline")}
                                        onChange={(value) =>
                                            changeSetting("submission_deadline", value)
                                        }
                                    />
                                </div>
                            ) : null}
                        </FormSection>
                    ) : null}

                    <details className="group rounded-xl border border-slate-200 bg-white">
                        <summary className="cursor-pointer list-none p-5 sm:p-6">
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <h2 className="font-semibold text-slate-900">
                                        Advanced settings
                                    </h2>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Change offer conflict priority only when overlapping offers
                                        need a deterministic winner.
                                    </p>
                                </div>
                                <span className="text-sm font-semibold text-blue-600 group-open:hidden">
                                    Change
                                </span>
                                <span className="hidden text-sm font-semibold text-blue-600 group-open:inline">
                                    Hide
                                </span>
                            </div>
                        </summary>

                        <div className="space-y-5 border-t border-slate-200 p-5 sm:p-6">
                            <details className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                                <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                                    Offer conflict priority
                                </summary>
                                <div className="mt-4 max-w-md">
                                    <CommonInput
                                        type="number"
                                        label="Priority"
                                        name="priority"
                                        required
                                        min={0}
                                        value={form.priority}
                                        error={Boolean(errorFor("priority"))}
                                        errorMessage={errorFor("priority")}
                                        onChange={(event) => change("priority", event.target.value)}
                                    />
                                    <p className="mt-2 text-xs leading-5 text-slate-500">
                                        Keep the default unless overlapping offers need a winner. A
                                        lower number wins when final prices are equal.
                                    </p>
                                </div>
                            </details>
                        </div>
                    </details>

                    <FormSection
                        title="Offer description"
                        description="Optional details customers will see on the offer page."
                    >
                        <TextEditor
                            content={form.description || ""}
                            handleContentChange={(value) => change("description", value)}
                        />
                        {errorFor("description") ? (
                            <p className="mt-2 text-sm text-red-600">{errorFor("description")}</p>
                        ) : null}

                        {id ? (
                            <div className="mt-4">
                                <SelectField
                                    name="status"
                                    label="Status"
                                    value={form.status}
                                    options={metadata.statuses}
                                    error={errorFor("status")}
                                    onChange={(value) => change("status", value)}
                                />
                            </div>
                        ) : null}
                    </FormSection>
                    <OfferFormPreview form={form} typeLabel={benefitDefinition?.label} />
                </fieldset>

                {!id && needsProductEntries(form) ? (
                    <p className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                        Next: save this offer as a draft, add its products and quantities, then
                        activate it. Customers will not see the draft.
                    </p>
                ) : null}
                <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-5">
                    <Button variant="outline" asChild>
                        <Link to={base}>Cancel</Link>
                    </Button>
                    {id && needsProductEntries(form) ? (
                        <Button variant="outline" asChild>
                            <Link to={`${base}/${id}?tab=products`}>Products & prices</Link>
                        </Button>
                    ) : null}
                    {!id ? (
                        <Button
                            type="button"
                            variant="outline"
                            disabled={saving}
                            onClick={(event) => save(event, true)}
                        >
                            Save draft
                        </Button>
                    ) : null}
                    <Button type="submit" disabled={saving}>
                        {saving
                            ? "Saving…"
                            : id
                              ? "Save offer"
                              : needsProductEntries(form)
                                ? "Save & add products"
                                : "Publish offer"}
                    </Button>
                </div>
            </form>
        </div>
    );
}

function FormSection({ title, description, children }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="font-semibold text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
            <div className="mt-5">{children}</div>
        </section>
    );
}

function SelectField({ name, label, value, options, error, onChange }) {
    return (
        <div>
            <InputSelect
                name={name}
                label={label}
                required
                value={value}
                options={options}
                error={Boolean(error)}
                onChange={onChange}
            />
            {error ? <p className="mt-1 text-sm text-red-600">{error}</p> : null}
        </div>
    );
}

function TargetMultiSelect({ type, name, value, onChange, error }) {
    const [options, setOptions] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState("");
    const selectedIds = JSON.stringify(value);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setLoadError("");
        const timer = setTimeout(() => {
            offerService
                .options({ type, search, selected_ids: JSON.parse(selectedIds) })
                .then(({ data }) => {
                    if (active) {
                        setOptions(
                            (data.data || []).map((record) => ({
                                value: record.id,
                                label: record.title,
                            }))
                        );
                    }
                })
                .catch(() => active && setLoadError(`Unable to load ${type}.`))
                .finally(() => active && setLoading(false));
        }, 250);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [type, search, selectedIds]);

    return (
        <div>
            <MultiSelectDropdown
                name={name}
                required
                value={value}
                options={options}
                placeholder={`Select ${type}`}
                searchPlaceholder={`Search ${type}...`}
                loading={loading}
                error={error}
                onSearchChange={setSearch}
                onChange={(values) => onChange(values.map(Number))}
            />
            <p className="mt-2 text-xs text-slate-500">
                {value.length ? `${value.length} selected` : `Select at least one ${type}.`}
            </p>
            {loadError ? <p className="mt-2 text-sm text-red-600">{loadError}</p> : null}
        </div>
    );
}

function CustomerRules({ rules, onChange, errors }) {
    const fields = [
        ["min_order_count", "Minimum completed orders", "number"],
        ["max_order_count", "Maximum completed orders", "number"],
        ["min_order_spend", "Minimum completed spending", "number"],
        ["no_order_days", "No order for at least (days)", "number"],
        ["country", "Country", "text"],
        ["state", "State / division", "text"],
        ["city", "City", "text"],
    ];

    return (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Custom customer conditions</h3>
            <p className="mt-1 text-xs text-slate-500">
                Customers must match every condition you configure. Empty fields are ignored.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {fields.map(([key, label, type]) => (
                    <CommonInput
                        key={key}
                        type={type}
                        min={type === "number" ? 0 : undefined}
                        label={label}
                        name={`eligibility_rules.customer.${key}`}
                        value={rules[key] ?? ""}
                        error={Boolean(errors[`eligibility_rules.customer.${key}`]?.[0])}
                        errorMessage={errors[`eligibility_rules.customer.${key}`]?.[0]}
                        onChange={(event) => onChange(key, event.target.value)}
                    />
                ))}
            </div>
            {errors["eligibility_rules.customer"]?.[0] ? (
                <p className="mt-3 text-sm text-red-600">
                    {errors["eligibility_rules.customer"][0]}
                </p>
            ) : null}
        </div>
    );
}

function ToggleCard({ label, help, value, disabled = false, onChange }) {
    return (
        <div
            className={`rounded-xl border border-slate-200 p-4 ${disabled ? "bg-slate-50" : "bg-white"}`}
        >
            <div className="flex items-center justify-between gap-3">
                <strong className="text-sm text-slate-800">{label}</strong>
                <ToggleButton
                    tooltip={false}
                    isActive={Boolean(value)}
                    disabled={disabled}
                    onClick={onChange}
                />
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">{help}</p>
        </div>
    );
}

function normalizePayload(form) {
    const nullable = (value) => (value === "" || value === undefined ? null : value);
    const customerRules = Object.fromEntries(
        Object.entries(form.eligibility_rules.customer).map(([key, value]) => [
            key,
            nullable(value),
        ])
    );
    return {
        ...form,
        minimum_purchase: nullable(form.minimum_purchase),
        maximum_discount: nullable(form.maximum_discount),
        fixed_offer_price: nullable(form.fixed_offer_price),
        minimum_offer_price: nullable(form.minimum_offer_price),
        maximum_offer_price: nullable(form.maximum_offer_price),
        starts_at: nullable(form.starts_at),
        ends_at: nullable(form.ends_at),
        approval_required: form.seller_participation && form.approval_required,
        settings: Object.fromEntries(
            Object.entries(form.settings).map(([key, value]) => [key, nullable(value)])
        ),
        eligibility_rules: {
            customer: customerRules,
            checkout: {
                payment_method_keys: form.eligibility_rules.checkout?.payment_method_keys || [],
            },
        },
    };
}
