import { ImagePlus, PackagePlus, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import CommonTitle from "@backend/components/CommonTitle";
import FormSection from "@backend/components/forms/FormSection";
import PermalinkEditor from "@backend/components/input/PermalinkEditor";
import SellerSelect from "@backend/components/input/SellerSelect";
import TagsInput from "@backend/components/input/TagsInput";
import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import { VideoSource, VideoUpload } from "@backend/components/media/video/VideoField";
import SeoFields from "@backend/components/seo/SeoFields";
import TextEditor from "@backend/components/text-editor/TextEditor";
import { Button } from "@backend/components/ui/button";
import { useSlugGenerator } from "@backend/hooks/useSlugGenerator";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { toastNotify } from "@backend/utils/toast";

import ProductVariantsPanel from "../../components/products/ProductVariantsPanel";
import ProductCategorySelector from "../../components/products/ProductCategorySelector";
import ProductCoreDetailsPanel from "../../components/products/ProductCoreDetailsPanel";
import ProductAddonSections from "../../components/products/ProductAddonSections";
import ProductCollectionSelect from "../../components/products/ProductCollectionSelect";
import {
    cancellationPolicies,
    productBrands,
    productConditions,
    returnProfiles,
    shippingClasses,
    warrantyProfiles,
} from "../../components/products/productFormStaticData";
import { ecommerceProductService } from "../../services/ecommerceProductService";

const PRODUCT_MEDIA_FOLDER = "Products";

const emptyProduct = {
    title: "",
    slug: "",
    short_description: "",
    description: "",
    product_type: "physical",
    cost_price: "",
    regular_price: "",
    sale_price: "",
    sku: "",
    barcode: "",
    condition: "new",
    stock: "0",
    low_stock_threshold: "5",
    unit: "Piece",
    manage_stock: true,
    allow_backorders: false,
    minimum_order_quantity: "1",
    maximum_order_quantity: "",
    maximum_per_customer: "",
    categories: { primary: null, additional: [] },
    brand: "No Brand",
    seller_id: null,
    collection_ids: [],
    tags: [],
    feature_image: "",
    thumbnail_media_id: null,
    feature_image_alt: "",
    gallery: [],
    video_source: "youtube",
    video_url: "",
    shipping_type: "zone",
    shipping_cost: "",
    shipping_time: "",
    shipping_class: "Standard",
    handling_time: "0",
    weight: "",
    length: "",
    width: "",
    height: "",
    package_weight: "",
    package_length: "",
    package_width: "",
    package_height: "",
    hs_code: "",
    contains_battery: false,
    is_fragile: false,
    cod_allowed: true,
    warranty_profile: "none",
    return_profile: "store-default",
    cancellation_policy: "standard",
    digital_file_type: "upload",
    digital_file_url: "",
    meta_title: "",
    meta_description: "",
    status: "draft",
    visibility: "public",
    is_featured: false,
    extensions: {},
};

const emptyVariantData = { attributes: [], variants: [] };

function variantKey(combination = []) {
    return combination
        .map(
            (item) =>
                `${item.attributeId}:${String(item.value?.id || item.value?.name || "").toLowerCase()}`
        )
        .join("|");
}

function normalizeProduct(product) {
    const variants = (product.variants || []).map((variant) => ({
        id: variant.id,
        key: variantKey(variant.combination),
        combination: variant.combination,
        sku: variant.sku || "",
        barcode: variant.barcode || "",
        cost: variant.cost_price ?? "",
        regularPrice: variant.regular_price ?? "",
        salePrice: variant.sale_price ?? "",
        stock: variant.stock ?? "0",
        reorderPoint: variant.low_stock_threshold ?? "5",
        weight: variant.weight ?? "",
        image: variant.image || "",
        image_media_id: variant.image_media_id || null,
        enabled: Boolean(variant.is_active),
    }));

    return {
        form: {
            ...emptyProduct,
            ...product,
            feature_image: product.thumbnail || "",
            categories: product.categories || emptyProduct.categories,
            collection_ids: product.collection_ids || [],
            tags: product.tags || [],
            gallery: product.gallery || [],
            extensions: { ...emptyProduct.extensions, ...(product.extensions || {}) },
        },
        specifications: product.specifications || [],
        variantData: { attributes: product.variation_attributes || [], variants },
    };
}

function productPayload(form, specifications, variantData, status) {
    const hasPhysicalVariants = form.product_type === "physical";

    const { feature_image, gallery, ...productFields } = form;

    return {
        ...productFields,
        thumbnail_media_id: feature_image?.id || form.thumbnail_media_id || null,
        gallery_media_ids: gallery.map((item) => item?.id).filter(Boolean),
        status: status || form.status,
        specifications,
        variation_attributes: hasPhysicalVariants ? variantData.attributes : [],
        variants: (hasPhysicalVariants ? variantData.variants : []).map((variant) => ({
            id: variant.id || null,
            combination: variant.combination,
            sku: variant.sku || null,
            barcode: variant.barcode || null,
            cost_price: variant.cost || null,
            regular_price: variant.regularPrice,
            sale_price: variant.salePrice || null,
            stock: variant.stock || 0,
            low_stock_threshold: variant.reorderPoint || 0,
            weight: variant.weight || null,
            image_media_id: variant.image?.id || variant.image_media_id || null,
            is_active: Boolean(variant.enabled),
        })),
    };
}

const inputClass =
    "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";

function Field({ label, required = false, hint = "", children }) {
    return (
        <div>
            <label className="mb-1.5 block text-sm font-semibold text-cGray800 dark:text-white">
                {label}
                {required ? <span className="ml-1 text-red-500">*</span> : null}
            </label>
            {children}
            {hint ? <p className="mt-1 text-xs text-cTextLightGray">{hint}</p> : null}
        </div>
    );
}

export default function EcommerceProductForm({
    service = ecommerceProductService,
    portal = "admin",
    listPath = "/admin/ecommerce/products",
    loadCategories,
    MediaPicker = MediaManagerModal,
    uploadMedia,
}) {
    const sellerMode = portal === "seller";
    const { id } = useParams();
    const navigate = useNavigate();
    const formRef = useRef(null);
    const [form, setForm] = useState(emptyProduct);
    const [variantData, setVariantData] = useState(emptyVariantData);
    const [hasVariants, setHasVariants] = useState(false);
    const [loading, setLoading] = useState(Boolean(id));
    const [sellerEnabled, setSellerEnabled] = useState(false);
    const [saving, setSaving] = useState(false);
    const [galleryOpen, setGalleryOpen] = useState(false);
    const [savedSlug, setSavedSlug] = useState("");
    const [specificationGroups, setSpecificationGroups] = useState([]);
    const { errors, setErrors, validateAllInputs } = useValidatorHook(
        formRef,
        `${loading}-${form.product_type}-${hasVariants}`
    );
    const { createSlug, createAutoSlug, formatSlugValue, markCustomSlug, setSlugTouched } =
        useSlugGenerator({
            sourceField: "title",
            initialTouched: Boolean(id),
        });
    const updateField = (name, value) => {
        const nextValue = formatSlugValue(name, value);
        const autoSlug = createAutoSlug(name, value);
        setForm((current) => ({
            ...current,
            ...(autoSlug !== null ? { slug: autoSlug } : {}),
            [name]: nextValue,
        }));
        markCustomSlug(name);
    };
    const updateExtension = (key, value) =>
        setForm((current) => ({
            ...current,
            extensions: { ...(current.extensions || {}), [key]: value },
        }));
    const addGalleryImages = (selection) => {
        const items = (Array.isArray(selection) ? selection : [selection]).filter(Boolean);
        setForm((current) => ({
            ...current,
            gallery: [
                ...current.gallery,
                ...items.filter(
                    (item) =>
                        !current.gallery.some((existing) => existing.id && existing.id === item.id)
                ),
            ],
        }));
    };
    const galleryUrl = (item) =>
        typeof item === "string" ? item : item?.thumb_url || item?.url || item?.path || "";
    useEffect(() => {
        if (sellerMode) return;
        service
            .formOptions()
            .then((response) => setSellerEnabled(Boolean(response.data?.data?.seller_enabled)))
            .catch(() => setSellerEnabled(false));
    }, [sellerMode, service]);

    useEffect(() => {
        if (!id) return;

        service
            .show(id)
            .then((response) => {
                const normalized = normalizeProduct(response.data?.data || {});
                setForm(normalized.form);
                setSavedSlug(normalized.form.slug);
                setSpecificationGroups(normalized.specifications);
                setVariantData(normalized.variantData);
                setHasVariants(normalized.variantData.attributes.length > 0);
            })
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Failed to load product.")
            )
            .finally(() => setLoading(false));
    }, [id, service]);

    const submit = async (event, status = null) => {
        event?.preventDefault();
        if (saving) return;

        const clientErrors = validateAllInputs();
        if (Object.keys(clientErrors).length) {
            toastNotify.error("Please complete the required product fields.");
            return;
        }

        setSaving(true);
        setErrors({});
        try {
            const payload = productPayload(form, specificationGroups, variantData, sellerMode ? "draft" : status);
            const response = id
                ? await service.update(id, payload)
                : await service.create(payload);
            toastNotify.success(response.data?.message || "Product saved successfully.");
            navigate(listPath);
        } catch (error) {
            const validationErrors = error.response?.data?.errors;
            setErrors(validationErrors || {});
            const firstError = validationErrors ? Object.values(validationErrors).flat()[0] : null;
            toastNotify.error(
                firstError || error.response?.data?.message || "Failed to save product."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading)
        return (
            <div className="py-16 text-center text-sm text-cTextLightGray">Loading product...</div>
        );

    return (
        <form ref={formRef} onSubmit={submit} noValidate className="mx-auto max-w-screen-2xl">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CommonTitle title={id ? "Edit product" : "Add new product"} sticky={false} />
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        title="Save product as draft"
                        variant="outline"
                        disabled={saving}
                        onClick={() => submit(null, "draft")}
                    >
                        Save draft
                    </Button>
                    <Button type="submit" title="Save product" disabled={saving} className="gap-2">
                        <Save size={16} /> {saving ? "Saving..." : "Save Product"}
                    </Button>
                </div>
            </div>

            {Object.keys(errors).length ? (
                <div
                    className="mb-4 rounded-br8 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                    role="alert"
                >
                    Please review the product information.{" "}
                    {Object.values(errors).flat()[0] || "Some fields are invalid."}
                </div>
            ) : null}

            <div className="grid grid-cols-12 gap-6">
                <div className="col-span-12 flex flex-col gap-6 lg:col-span-9">
                    <FormSection title="Product content">
                        <Field label="Product title" required>
                            <input
                                name="title"
                                required
                                className={inputClass}
                                value={form.title}
                                onChange={(event) => updateField("title", event.target.value)}
                                placeholder="Enter product title"
                            />
                            <PermalinkEditor
                                prefix="products/"
                                placeholder="product-slug"
                                value={form.slug}
                                onChange={(slug) => updateField("slug", slug)}
                                onCancel={(previousSlug) =>
                                    setSlugTouched(
                                        Boolean(id) || previousSlug !== createSlug(form.title)
                                    )
                                }
                                originalValue={savedSlug}
                                published={Boolean(id) && form.status === "published"}
                                error={errors.slug?.[0]}
                                disabled={saving}
                            />
                        </Field>
                        <div className="grid gap-4 md:grid-cols-2">
                            <ProductCategorySelector
                                value={form.categories}
                                onChange={(value) => updateField("categories", value)}
                                loadOptions={loadCategories}
                                required
                            />
                            <Field label="Brand">
                                <select
                                    name="product_type"
                                    required
                                    className={inputClass}
                                    value={form.brand}
                                    onChange={(event) => updateField("brand", event.target.value)}
                                >
                                    {productBrands.map((item) => (
                                        <option key={item} value={item}>
                                            {item}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>
                        {sellerEnabled && !sellerMode ? (
                            <Field label="Seller" hint="Leave empty for an admin-owned product.">
                                <SellerSelect
                                    value={form.seller_id || ""}
                                    onChange={(value) => updateField("seller_id", value || null)}
                                />
                                {errors.seller_id?.[0] ? (
                                    <p className="mt-1 text-xs text-red-600" role="alert">
                                        {errors.seller_id[0]}
                                    </p>
                                ) : null}
                            </Field>
                        ) : null}
                        <Field label="Short summary" required>
                            <textarea
                                name="short_description"
                                required
                                rows={3}
                                className={inputClass}
                                value={form.short_description}
                                onChange={(event) =>
                                    updateField("short_description", event.target.value)
                                }
                                placeholder="A short storefront summary"
                            />
                        </Field>
                        <Field label="Full description">
                            <TextEditor
                                content={form.description}
                                handleContentChange={(_format, value) => updateField("description", value)}
                                MediaPicker={MediaPicker}
                                uploadMedia={uploadMedia}
                            />
                        </Field>
                    </FormSection>

                    <FormSection title="Product type & pricing">
                        <div className="grid gap-4 md:grid-cols-2">
                            <Field label="Product type" required>
                                <select
                                    className={inputClass}
                                    value={form.product_type}
                                    onChange={(event) =>
                                        updateField("product_type", event.target.value)
                                    }
                                >
                                    <option value="physical">Physical product</option>
                                    <option value="digital">Digital product</option>
                                </select>
                            </Field>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                            <Field label="Purchase price" hint="Visible only to admins.">
                                <input
                                    name="regular_price"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={inputClass}
                                    value={form.cost_price}
                                    onChange={(event) =>
                                        updateField("cost_price", event.target.value)
                                    }
                                />
                            </Field>
                            <Field label="Regular price" required>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    required
                                    className={inputClass}
                                    value={form.regular_price}
                                    onChange={(event) =>
                                        updateField("regular_price", event.target.value)
                                    }
                                />
                            </Field>
                            <Field label="Sale price">
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={inputClass}
                                    value={form.sale_price}
                                    onChange={(event) =>
                                        updateField("sale_price", event.target.value)
                                    }
                                />
                            </Field>
                        </div>
                        <div className="grid gap-4 md:grid-cols-3">
                            <Field label="Minimum order quantity">
                                <input
                                    type="number"
                                    min="1"
                                    className={inputClass}
                                    value={form.minimum_order_quantity}
                                    onChange={(event) =>
                                        updateField("minimum_order_quantity", event.target.value)
                                    }
                                />
                            </Field>
                            <Field label="Maximum per order">
                                <input
                                    type="number"
                                    min="1"
                                    className={inputClass}
                                    value={form.maximum_order_quantity}
                                    onChange={(event) =>
                                        updateField("maximum_order_quantity", event.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label="Maximum per customer"
                                hint="Leave empty for no customer limit."
                            >
                                <input
                                    type="number"
                                    min="1"
                                    className={inputClass}
                                    value={form.maximum_per_customer}
                                    onChange={(event) =>
                                        updateField("maximum_per_customer", event.target.value)
                                    }
                                />
                            </Field>
                        </div>
                    </FormSection>

                    <FormSection title="Inventory">
                        <div className="grid gap-4 md:grid-cols-4">
                            <Field label="Main SKU">
                                <input
                                    className={inputClass}
                                    value={form.sku}
                                    onChange={(event) => updateField("sku", event.target.value)}
                                    placeholder="SKU-001"
                                />
                            </Field>
                            <Field label="Barcode / GTIN">
                                <input
                                    className={inputClass}
                                    value={form.barcode}
                                    onChange={(event) => updateField("barcode", event.target.value)}
                                    placeholder="UPC, EAN or ISBN"
                                />
                            </Field>
                            <Field label="Measurement unit">
                                <input
                                    className={inputClass}
                                    value={form.unit}
                                    onChange={(event) => updateField("unit", event.target.value)}
                                    placeholder="Piece, KG, Litre"
                                />
                            </Field>
                            <Field label="Low-stock alert">
                                <input
                                    type="number"
                                    min="0"
                                    className={inputClass}
                                    value={form.low_stock_threshold}
                                    onChange={(event) =>
                                        updateField("low_stock_threshold", event.target.value)
                                    }
                                />
                            </Field>
                        </div>
                        {form.product_type === "physical" && !hasVariants ? (
                            <Field label="Stock quantity">
                                <input
                                    type="number"
                                    min="0"
                                    className={inputClass}
                                    value={form.stock}
                                    onChange={(event) => updateField("stock", event.target.value)}
                                />
                            </Field>
                        ) : null}
                        <div className="flex flex-wrap gap-5 text-sm">
                            <label className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={form.manage_stock}
                                    onChange={(event) =>
                                        updateField("manage_stock", event.target.checked)
                                    }
                                />{" "}
                                Track inventory
                            </label>
                            <label className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={form.allow_backorders}
                                    onChange={(event) =>
                                        updateField("allow_backorders", event.target.checked)
                                    }
                                />{" "}
                                Allow backorders
                            </label>
                        </div>
                    </FormSection>

                    {form.product_type === "physical" ? (
                        <FormSection title="Product variations" bodyClassName="px-3 sm:px-4">
                            <ProductVariantsPanel
                                key={id || "new"}
                                value={variantData}
                                onChange={setVariantData}
                                productTitle={form.title}
                                productSlug={form.slug}
                                defaultCost={form.cost_price}
                                defaultRegularPrice={form.regular_price}
                                defaultSalePrice={form.sale_price}
                                onHasVariantsChange={setHasVariants}
                                MediaPicker={MediaPicker}
                            />
                        </FormSection>
                    ) : null}

                    <ProductAddonSections
                        extensions={form.extensions}
                        onChange={updateExtension}
                        portal={portal}
                        productType={form.product_type}
                        regularPrice={form.regular_price}
                        salePrice={form.sale_price}
                        hasVariants={hasVariants}
                        variants={variantData.variants}
                        selectedCategoryId={form.categories.primary?.id || ""}
                    />

                    <ProductCoreDetailsPanel
                        specificationGroups={specificationGroups}
                        setSpecificationGroups={setSpecificationGroups}
                    />

                    {form.product_type !== "digital" ? (
                        <FormSection title="Shipping">
                            <div className="grid gap-4 md:grid-cols-3">
                                <Field label="Shipping method">
                                    <select
                                        className={inputClass}
                                        value={form.shipping_type}
                                        onChange={(event) =>
                                            updateField("shipping_type", event.target.value)
                                        }
                                    >
                                        <option value="zone">By area and weight (shipping zones)</option>
                                        <option value="flat">Own fixed charge</option>
                                        <option value="free">Free shipping</option>
                                        {form.shipping_type === "calculated" ? <option value="calculated">By area and weight</option> : null}
                                    </select>
                                </Field>
                                {form.shipping_type !== "free" ? (
                                    <Field
                                        label="Shipping charge"
                                        hint={form.shipping_type === "flat" ? undefined : "Used only while the store has no shipping zones."}
                                    >
                                        <input
                                            type="number"
                                            min="0"
                                            className={inputClass}
                                            value={form.shipping_cost}
                                            onChange={(event) =>
                                                updateField("shipping_cost", event.target.value)
                                            }
                                        />
                                    </Field>
                                ) : null}
                                <Field label="Estimated delivery">
                                    <input
                                        className={inputClass}
                                        value={form.shipping_time}
                                        onChange={(event) =>
                                            updateField("shipping_time", event.target.value)
                                        }
                                        placeholder="2-4 business days"
                                    />
                                </Field>
                            </div>
                            <div className="grid gap-4 md:grid-cols-3">
                                <Field label="Shipping class">
                                    <select
                                        className={inputClass}
                                        value={form.shipping_class}
                                        onChange={(event) =>
                                            updateField("shipping_class", event.target.value)
                                        }
                                    >
                                        {shippingClasses.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                                <Field label="Handling time (days)">
                                    <input
                                        type="number"
                                        min="0"
                                        className={inputClass}
                                        value={form.handling_time}
                                        onChange={(event) =>
                                            updateField("handling_time", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field
                                    label="HS / customs code"
                                    hint="Optional; useful for international shipping."
                                >
                                    <input
                                        className={inputClass}
                                        value={form.hs_code}
                                        onChange={(event) =>
                                            updateField("hs_code", event.target.value)
                                        }
                                        placeholder="e.g. 6109.10"
                                    />
                                </Field>
                            </div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-cTextLightGray">
                                Product dimensions
                            </p>
                            <div className="grid gap-4 md:grid-cols-4">
                                <Field label="Weight (kg)">
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        className={inputClass}
                                        value={form.weight}
                                        onChange={(event) =>
                                            updateField("weight", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Length (cm)">
                                    <input
                                        type="number"
                                        min="0"
                                        className={inputClass}
                                        value={form.length}
                                        onChange={(event) =>
                                            updateField("length", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Width (cm)">
                                    <input
                                        type="number"
                                        min="0"
                                        className={inputClass}
                                        value={form.width}
                                        onChange={(event) =>
                                            updateField("width", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Height (cm)">
                                    <input
                                        type="number"
                                        min="0"
                                        className={inputClass}
                                        value={form.height}
                                        onChange={(event) =>
                                            updateField("height", event.target.value)
                                        }
                                    />
                                </Field>
                            </div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-cTextLightGray">
                                Packed shipment
                            </p>
                            <div className="grid gap-4 md:grid-cols-4">
                                <Field label="Package weight (kg)">
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        className={inputClass}
                                        value={form.package_weight}
                                        onChange={(event) =>
                                            updateField("package_weight", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Package length (cm)">
                                    <input
                                        type="number"
                                        min="0"
                                        className={inputClass}
                                        value={form.package_length}
                                        onChange={(event) =>
                                            updateField("package_length", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Package width (cm)">
                                    <input
                                        type="number"
                                        min="0"
                                        className={inputClass}
                                        value={form.package_width}
                                        onChange={(event) =>
                                            updateField("package_width", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Package height (cm)">
                                    <input
                                        type="number"
                                        min="0"
                                        className={inputClass}
                                        value={form.package_height}
                                        onChange={(event) =>
                                            updateField("package_height", event.target.value)
                                        }
                                    />
                                </Field>
                            </div>
                            <div className="flex flex-wrap gap-5 text-sm">
                                <label className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={form.contains_battery}
                                        onChange={(event) =>
                                            updateField("contains_battery", event.target.checked)
                                        }
                                    />{" "}
                                    Contains battery
                                </label>
                                <label className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={form.is_fragile}
                                        onChange={(event) =>
                                            updateField("is_fragile", event.target.checked)
                                        }
                                    />{" "}
                                    Fragile item
                                </label>
                                <label className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={form.cod_allowed !== false}
                                        onChange={(event) =>
                                            updateField("cod_allowed", event.target.checked)
                                        }
                                    />{" "}
                                    Allow cash on delivery
                                </label>
                            </div>
                        </FormSection>
                    ) : (
                        <FormSection title="Digital delivery">
                            <div className="grid gap-4 md:grid-cols-2">
                                <Field label="File source">
                                    <select
                                        className={inputClass}
                                        value={form.digital_file_type}
                                        onChange={(event) =>
                                            updateField("digital_file_type", event.target.value)
                                        }
                                    >
                                        <option value="upload">Local upload</option>
                                        <option value="url">External download URL</option>
                                    </select>
                                </Field>
                                <Field label="Download file / URL">
                                    <input
                                        type={form.digital_file_type === "upload" ? "file" : "url"}
                                        className={inputClass}
                                        value={
                                            form.digital_file_type === "url"
                                                ? form.digital_file_url
                                                : undefined
                                        }
                                        onChange={(event) =>
                                            updateField(
                                                "digital_file_url",
                                                form.digital_file_type === "url"
                                                    ? event.target.value
                                                    : event.target.files?.[0]?.name || ""
                                            )
                                        }
                                    />
                                </Field>
                            </div>
                        </FormSection>
                    )}

                    <FormSection title="Warranty & order policy">
                        <div className="grid gap-4 md:grid-cols-3">
                            <Field label="Warranty profile">
                                <select
                                    className={inputClass}
                                    value={form.warranty_profile}
                                    onChange={(event) =>
                                        updateField("warranty_profile", event.target.value)
                                    }
                                >
                                    {warrantyProfiles.map((item) => (
                                        <option key={item.value} value={item.value}>
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Return profile">
                                <select
                                    className={inputClass}
                                    value={form.return_profile}
                                    onChange={(event) =>
                                        updateField("return_profile", event.target.value)
                                    }
                                >
                                    {returnProfiles.map((item) => (
                                        <option key={item.value} value={item.value}>
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Cancellation policy">
                                <select
                                    className={inputClass}
                                    value={form.cancellation_policy}
                                    onChange={(event) => {
                                        const value = event.target.value;
                                        updateField("cancellation_policy", value);
                                        if (value === "final-sale") {
                                            updateField("return_profile", "non-returnable");
                                        }
                                    }}
                                >
                                    {cancellationPolicies.map((item) => (
                                        <option key={item.value} value={item.value}>
                                            {item.label}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>
                        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                            Store defaults handle most products automatically. Use Final sale only
                            for products customers must not cancel or return after ordering.
                        </p>
                    </FormSection>

                    <FormSection title="SEO">
                        <SeoFields
                            value={form}
                            onChange={updateField}
                            sourceTitle={form.title}
                            previewUrl={`store.example.com/product/${form.slug || "product"}`}
                            inputClassName={inputClass}
                            showPreview
                        />
                    </FormSection>
                </div>

                <aside className="col-span-12 flex flex-col gap-4 self-start lg:sticky lg:top-20 lg:col-span-3">
                    <FormSection title="Organization">
                        <Field label="Condition">
                            <select
                                className={inputClass}
                                value={form.condition}
                                onChange={(event) => updateField("condition", event.target.value)}
                            >
                                {productConditions.map((item) => (
                                    <option key={item.value} value={item.value}>
                                        {item.label}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        {!sellerMode ? <Field label="Collections">
                            <ProductCollectionSelect
                                value={form.collection_ids}
                                onChange={(value) => updateField("collection_ids", value)}
                            />
                        </Field> : null}
                        <Field label="Product tags">
                            <TagsInput
                                mode="inline"
                                canEdit
                                allowCreate
                                value={form.tags}
                                outputFormat="label"
                                placeholder="Search or create tag..."
                                className="min-h-10 rounded-br8 border border-cGray200 bg-white px-2 py-1.5 dark:border-cDarkCharcoal dark:bg-cDarkView"
                                onChange={(value) => updateField("tags", value)}
                            />
                        </Field>
                    </FormSection>

                    <FormSection title="Images & video">
                        <ImagePickerControl
                            label="Feature image"
                            mode="media-manager"
                            value={form.feature_image}
                            folderName={PRODUCT_MEDIA_FOLDER}
                            returnObject
                            uploadText="Select product image"
                            onChange={(value) => updateField("feature_image", value)}
                            MediaPicker={MediaPicker}
                            uploadMedia={uploadMedia}
                        />
                        <Field
                            label="Feature image alt text"
                            hint="Describe the image for accessibility and SEO."
                        >
                            <input
                                className={inputClass}
                                value={form.feature_image_alt}
                                onChange={(event) =>
                                    updateField("feature_image_alt", event.target.value)
                                }
                                placeholder="Describe the product image"
                            />
                        </Field>
                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-sm font-semibold">Gallery</span>
                                {form.gallery.length ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="h-8 gap-1 px-2 text-xs"
                                        onClick={() => setGalleryOpen(true)}
                                    >
                                        <Plus size={14} /> Add
                                    </Button>
                                ) : null}
                            </div>
                            {form.gallery.length ? (
                                <div className="grid grid-cols-3 gap-2">
                                    {form.gallery.map((item, index) => (
                                        <div
                                            key={`${galleryUrl(item)}-${index}`}
                                            className="relative aspect-square overflow-hidden rounded-br8 border border-cGray200"
                                        >
                                            <img
                                                src={galleryUrl(item)}
                                                alt={`Gallery ${index + 1}`}
                                                className="h-full w-full object-cover"
                                            />
                                            <button
                                                type="button"
                                                title="Remove gallery image"
                                                className="absolute right-1 top-1 rounded bg-white p-1 text-red-600 shadow"
                                                onClick={() =>
                                                    setForm((current) => ({
                                                        ...current,
                                                        gallery: current.gallery.filter(
                                                            (_, itemIndex) => itemIndex !== index
                                                        ),
                                                    }))
                                                }
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setGalleryOpen(true)}
                                    className="flex h-16 w-full items-center justify-center gap-2 rounded-br8 border border-dashed border-cGray200 text-sm text-cTextLightGray hover:border-cPrimary600 hover:text-cPrimary600"
                                >
                                    <ImagePlus size={16} /> Select gallery images
                                </button>
                            )}
                        </div>
                        <div className="space-y-3 rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
                            <Field label="Product video">
                                <VideoSource
                                    value={form.video_source}
                                    onChange={(value) =>
                                        setForm((current) => ({
                                            ...current,
                                            video_source: value,
                                            video_url: "",
                                        }))
                                    }
                                    inputClassName={inputClass}
                                    includeEmpty
                                />
                            </Field>
                            <VideoUpload
                                source={form.video_source}
                                value={form.video_url}
                                inputClassName={inputClass}
                                onChange={(value) => updateField("video_url", value)}
                                MediaPicker={MediaPicker}
                            />
                        </div>
                    </FormSection>

                    <FormSection title={sellerMode ? "Save" : "Publish"}>
                        {sellerMode ? <p className="text-sm text-cTextLightGray">Changes are saved as drafts for admin review.</p> : <>
                        <Field label="Status">
                            <select
                                className={inputClass}
                                value={form.status}
                                onChange={(event) => updateField("status", event.target.value)}
                            >
                                <option value="draft">Draft</option>
                                <option value="published">Published</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="archived">Archived</option>
                            </select>
                        </Field>
                        <Field label="Visibility">
                            <select
                                className={inputClass}
                                value={form.visibility}
                                onChange={(event) => updateField("visibility", event.target.value)}
                            >
                                <option value="public">Public</option>
                                <option value="private">Private</option>
                                <option value="catalog">Catalog only</option>
                            </select>
                        </Field>
                        <label className="flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={form.is_featured}
                                onChange={(event) =>
                                    updateField("is_featured", event.target.checked)
                                }
                            />{" "}
                            Featured product
                        </label>
                        </>}
                        <Button
                            type="submit"
                            title="Save product"
                            disabled={saving}
                            className="w-full gap-2"
                        >
                            <PackagePlus size={16} /> {saving ? "Saving..." : "Save Product"}
                        </Button>
                    </FormSection>
                </aside>
            </div>

            <MediaPicker
                isOpen={galleryOpen}
                onClose={() => setGalleryOpen(false)}
                onSelect={addGalleryImages}
                initialFolderName={PRODUCT_MEDIA_FOLDER}
                fileType="image"
                multiSelect
                multiUpload
                returnObject
            />
        </form>
    );
}
