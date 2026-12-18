import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

import CommonInput from "@backend/components/input/CommonInput";
import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import ProductThumbnail from "@backend/components/ProductThumbnail";
import { Button } from "@backend/components/ui/button";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";
import EcommerceRecordPicker from "@module/Ecommerce/Resources/js/backend/pages/coupons/components/CouponRecordPicker";
import OfferProductRuleHint from "@module/OffersPromotions/Resources/js/shared/components/OfferProductRuleHint";

import { offerService } from "../../services/offerService";
import {
    currentUnitPrice,
    validateOfferProductEntry,
} from "@module/OffersPromotions/Resources/js/shared/utils/offerProductPricing";

const MAX_OFFER_ENTRIES = 100;

const availableVariants = (product) =>
    product.variants.filter(
        (variant) => !product.existing_variant_keys.includes(Number(variant.id))
    );

const variantLabel = (variant) => {
    const combination = (variant.combination || [])
        .map((item) => item?.value?.name || item?.value || item?.name)
        .filter(Boolean)
        .join(" / ");

    return combination || variant.sku || `Variant #${variant.id}`;
};

const rowKey = (productId, variantId = 0) => `${productId}:${Number(variantId || 0)}`;

const currentPriceRange = (sources) => {
    const prices = sources.map(currentUnitPrice).filter((price) => Number.isFinite(price));
    if (!prices.length) return "—";

    const minimum = Math.min(...prices);
    const maximum = Math.max(...prices);
    return minimum === maximum
        ? formatCurrency(minimum)
        : `${formatCurrency(minimum)}–${formatCurrency(maximum)}`;
};

const emptyRow = (product, offer, variantId = null) => ({
    product_id: product.id,
    variant_id: variantId,
    offer_price: "",
    discount_percentage: "",
    offer_quantity: offer?.settings?.default_offer_quantity || "",
});

const initialRows = (product, offer) => {
    if (!product.variants.length) return [emptyRow(product, offer)];

    const variants = availableVariants(product);
    return variants.length ? [emptyRow(product, offer, variants[0].id)] : [];
};

function rowIssue(offer, product, row) {
    if (!product.available) return "This product is not available for purchase.";
    if (
        product.variants.length &&
        !product.variants.some((variant) => variant.id === Number(row.variant_id))
    ) {
        return "Choose an active variant.";
    }
    if (product.existing_variant_keys.includes(Number(row.variant_id || 0))) {
        return "Already in this offer. Use Edit in the list below.";
    }
    return "";
}

function ProductSelectionCell({
    product,
    rows,
    individualSettings,
    onVariantsChange,
    onIndividualSettingsChange,
}) {
    const variants = availableVariants(product);
    const selectedValues = rows.map((row) => String(row.variant_id));
    const allSelected = variants.length > 0 && selectedValues.length === variants.length;

    return (
        <div className="min-w-0">
            <div className="flex items-center gap-3">
                <ProductThumbnail src={product.thumbnail} alt={product.title} />
                <div className="min-w-0">
                    <strong className="block truncate text-slate-900" title={product.title}>
                        {product.title}
                    </strong>
                    <p className="truncate text-xs text-slate-500">
                        {product.sku || `#${product.id}`}
                    </p>
                </div>
            </div>
            {product.variants.length ? (
                <div className="mt-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-600">Variants</span>
                        <div className="flex items-center gap-2 text-xs">
                            <button
                                type="button"
                                className="font-medium text-blue-600 hover:text-blue-700 disabled:cursor-default disabled:text-slate-400"
                                disabled={allSelected}
                                onClick={() =>
                                    onVariantsChange(variants.map((variant) => String(variant.id)))
                                }
                            >
                                Select all
                            </button>
                        </div>
                    </div>
                    <MultiSelectDropdown
                        name={`product_${product.id}_variants`}
                        value={selectedValues}
                        options={variants.map((variant) => {
                            const label = variantLabel(variant);
                            return {
                                value: String(variant.id),
                                label:
                                    variant.sku && label !== variant.sku
                                        ? `${label} - ${variant.sku}`
                                        : label,
                                searchText: variant.sku,
                            };
                        })}
                        placeholder="Select variants"
                        searchPlaceholder="Search variants..."
                        emptyText="No available variants."
                        compactSummary
                        compactSummaryLabel={({ selectedOptions, options }) =>
                            selectedOptions.length === options.length && options.length > 1
                                ? `All ${options.length} variants selected`
                                : selectedOptions.length > 1
                                  ? `${selectedOptions[0].label} +${selectedOptions.length - 1} more`
                                  : selectedOptions[0]?.label
                        }
                        onChange={onVariantsChange}
                    />
                    <p className="mt-1 text-xs text-slate-500">
                        {selectedValues.length} of {variants.length} selected
                    </p>
                    {selectedValues.length > 1 ? (
                        <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs text-slate-600">
                            <input
                                type="checkbox"
                                className="mt-0.5 accent-blue-600"
                                checked={individualSettings}
                                onChange={(event) =>
                                    onIndividualSettingsChange(event.target.checked)
                                }
                            />
                            <span>Set different price or quantity per variant</span>
                        </label>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

export default function BulkOfferProducts({
    offer,
    onSaved,
    dataService = offerService,
    hideTrigger = false,
    openRequest = 0,
}) {
    const [selectedIds, setSelectedIds] = useState([]);
    const [products, setProducts] = useState([]);
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [touchedFields, setTouchedFields] = useState({});
    const [individualSettings, setIndividualSettings] = useState({});
    const selectedKey = JSON.stringify(selectedIds);

    useEffect(() => {
        if (!selectedIds.length) {
            setProducts([]);
            setRows([]);
            return;
        }
        let active = true;
        setLoading(true);
        setError("");
        dataService
            .productOptionsMany(offer.id, selectedIds)
            .then(({ data }) => {
                if (!active) return;
                const loaded = data.data || [];
                const newProducts = loaded.filter((product) =>
                    product.variants.length
                        ? product.variants.some(
                              (variant) => !product.existing_variant_keys.includes(variant.id)
                          )
                        : !product.existing_variant_keys.includes(0)
                );
                if (newProducts.length !== loaded.length) {
                    const skipped = loaded.length - newProducts.length;
                    setNotice(
                        `${skipped} already-added ${skipped === 1 ? "product was" : "products were"} skipped.`
                    );
                    setSelectedIds(newProducts.map((product) => product.id));
                }
                setProducts(newProducts);
                setRows((current) =>
                    newProducts.flatMap((product) => {
                        const validVariantIds = new Set(
                            availableVariants(product).map((variant) => Number(variant.id))
                        );
                        const savedRows = current.filter(
                            (row) =>
                                row.product_id === product.id &&
                                (product.variants.length
                                    ? validVariantIds.has(Number(row.variant_id))
                                    : !row.variant_id)
                        );

                        return savedRows.length ? savedRows : initialRows(product, offer);
                    })
                );
                if (loaded.length < selectedIds.length) {
                    setError(
                        "Some selected products are no longer available. Remove them and retry."
                    );
                }
            })
            .catch(() => active && setError("Unable to load the selected products. Try again."))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [dataService, offer.id, selectedKey]);

    const changeRow = (productId, variantId, name, value) => {
        const key = rowKey(productId, variantId);
        setRows((current) =>
            current.map((row) =>
                rowKey(row.product_id, row.variant_id) === key ? { ...row, [name]: value } : row
            )
        );
        setTouchedFields((current) => ({ ...current, [`${key}.${name}`]: true }));
        setFieldErrors({});
    };
    const touchRow = (productId, variantId, name) => {
        const key = rowKey(productId, variantId);
        setTouchedFields((current) => ({ ...current, [`${key}.${name}`]: true }));
    };
    const changeProductRows = (productId, name, value) => {
        setRows((current) =>
            current.map((row) => (row.product_id === productId ? { ...row, [name]: value } : row))
        );
        setTouchedFields((current) => ({
            ...current,
            [`${productId}:common.${name}`]: true,
        }));
        setFieldErrors({});
    };
    const touchProductRows = (productId, name) =>
        setTouchedFields((current) => ({
            ...current,
            [`${productId}:common.${name}`]: true,
        }));
    const removeProduct = (productId) => {
        setSelectedIds((current) => current.filter((id) => Number(id) !== Number(productId)));
        setIndividualSettings((current) => {
            const next = { ...current };
            delete next[productId];
            return next;
        });
    };
    const removeRow = (productId, variantId) => {
        const product = products.find((item) => item.id === productId);
        if (!product?.variants.length) {
            removeProduct(productId);
            return;
        }
        if (rows.filter((row) => row.product_id === productId).length === 1) {
            removeProduct(productId);
            return;
        }

        const key = rowKey(productId, variantId);
        setRows((current) =>
            current.filter((row) => rowKey(row.product_id, row.variant_id) !== key)
        );
        setTouchedFields((current) => {
            const next = { ...current };
            Object.keys(next)
                .filter((field) => field.startsWith(`${key}.`))
                .forEach((field) => delete next[field]);
            return next;
        });
        setFieldErrors({});
    };
    const changeVariants = (product, values) => {
        const selected = new Set(values.map(Number));
        const variants = availableVariants(product).filter((variant) =>
            selected.has(Number(variant.id))
        );
        if (!variants.length) {
            setNotice("Keep at least one variant selected, or remove the product.");
            return;
        }
        const otherRows = rows.filter((row) => row.product_id !== product.id);
        const commonRow = rows.find((row) => row.product_id === product.id);

        if (otherRows.length + variants.length > MAX_OFFER_ENTRIES) {
            setNotice(`You can add up to ${MAX_OFFER_ENTRIES} product variants at once.`);
            return;
        }

        setNotice("");
        setRows([
            ...otherRows,
            ...variants.map(
                (variant) =>
                    rows.find(
                        (row) =>
                            rowKey(row.product_id, row.variant_id) ===
                            rowKey(product.id, variant.id)
                    ) || {
                        ...emptyRow(product, offer, variant.id),
                        offer_price: commonRow?.offer_price || "",
                        discount_percentage: commonRow?.discount_percentage || "",
                        offer_quantity:
                            commonRow?.offer_quantity ??
                            offer?.settings?.default_offer_quantity ??
                            "",
                    }
            ),
        ]);
        setTouchedFields({});
        setFieldErrors({});
    };
    const changeIndividualSettings = (productId, enabled) => {
        setIndividualSettings((current) => ({ ...current, [productId]: enabled }));
        if (!enabled) {
            setRows((current) => {
                const commonRow = current.find((row) => row.product_id === productId);
                if (!commonRow) return current;

                return current.map((row) =>
                    row.product_id === productId
                        ? {
                              ...row,
                              offer_price: commonRow.offer_price,
                              discount_percentage: commonRow.discount_percentage,
                              offer_quantity: commonRow.offer_quantity,
                          }
                        : row
                );
            });
        }
        setTouchedFields({});
        setFieldErrors({});
    };
    const canSave =
        !loading &&
        !saving &&
        !error &&
        rows.length > 0 &&
        rows.length <= MAX_OFFER_ENTRIES &&
        products.every((product) =>
            product.variants.length
                ? rows.some((row) => row.product_id === product.id && row.variant_id)
                : rows.some((row) => row.product_id === product.id && !row.variant_id)
        ) &&
        rows.every((row) => {
            const product = products.find((item) => item.id === row.product_id);
            if (!product) return false;
            const source = product.variants.length
                ? product.variants.find((variant) => variant.id === Number(row.variant_id))
                : product;

            return (
                !rowIssue(offer, product, row) &&
                Object.keys(validateOfferProductEntry(offer, source, row)).length === 0
            );
        });

    const save = async (event, onClose) => {
        event.preventDefault();
        if (!canSave) return;
        setSaving(true);
        setFieldErrors({});
        try {
            const payload = rows.map((row) => ({
                ...row,
                variant_id: row.variant_id || null,
                offer_price: offer.pricing_mode === "price_range" ? row.offer_price : null,
                discount_percentage:
                    offer.pricing_mode === "discount_range" ? row.discount_percentage : null,
                offer_quantity: row.offer_quantity || null,
            }));
            await dataService.saveItems(offer.id, payload);
            toastNotify.success(`${rows.length} offer items added.`);
            setSelectedIds([]);
            setTouchedFields({});
            onSaved();
            onClose();
        } catch (requestError) {
            const errors = requestError.response?.data?.errors || {};
            setFieldErrors(errors);
            toastNotify.error(
                Object.values(errors).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to add offer products."
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <EcommerceRecordPicker
                    type="products"
                    name="bulk_product_ids"
                    value={selectedIds}
                    maxSelected={MAX_OFFER_ENTRIES}
                    dataService={dataService}
                    requestData={{ offer_id: Number(offer.id) }}
                    hideTrigger={hideTrigger}
                    openRequest={openRequest}
                    description={`Select up to ${MAX_OFFER_ENTRIES} eligible products per batch. Product variants count toward the same ${MAX_OFFER_ENTRIES}-entry limit.`}
                    onChange={(ids) => {
                        setNotice("");
                        setSelectedIds(ids);
                    }}
                    renderSelectionReview={({ onBack, onClose }) => (
                        <form
                            onSubmit={(event) => save(event, onClose)}
                            className="flex min-h-0 flex-1 flex-col"
                        >
                            <p className="mb-4 text-sm text-slate-500">
                                Set the price and quantity for the selected products, then add them
                                together.
                            </p>
                            {notice ? (
                                <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                                    {notice}
                                </p>
                            ) : null}
                            <div className="flex min-h-0 flex-1 flex-col pr-1">
                                {error ? (
                                    <p role="alert" className="mt-3 text-sm text-red-600">
                                        {error}
                                    </p>
                                ) : null}
                                {loading ? (
                                    <p className="mt-4 text-sm text-slate-500">Loading products…</p>
                                ) : null}

                                {!loading && products.length ? (
                                    <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200">
                                        <table className="w-full min-w-[980px] table-fixed text-left text-sm">
                                            <colgroup>
                                                <col className="w-[26%]" />
                                                <col className="w-[20%]" />
                                                <col className="w-[26%]" />
                                                <col className="w-[22%]" />
                                                <col className="w-16" />
                                            </colgroup>
                                            <thead className="text-slate-600">
                                                <tr>
                                                    <th className="sticky top-0 z-10 bg-slate-50 p-3 shadow-[inset_0_-1px_0_#e2e8f0]">
                                                        Product
                                                    </th>
                                                    <th className="sticky top-0 z-10 bg-slate-50 p-3 whitespace-nowrap shadow-[inset_0_-1px_0_#e2e8f0]">
                                                        Current price
                                                    </th>
                                                    <th className="sticky top-0 z-10 bg-slate-50 p-3 shadow-[inset_0_-1px_0_#e2e8f0]">
                                                        Offer price
                                                    </th>
                                                    <th className="sticky top-0 z-10 bg-slate-50 p-3 shadow-[inset_0_-1px_0_#e2e8f0]">
                                                        Offer quantity
                                                    </th>
                                                    <th className="sticky top-0 z-10 w-16 bg-slate-50 p-3 text-center shadow-[inset_0_-1px_0_#e2e8f0]">
                                                        Action
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {products.flatMap((product) => {
                                                    const productRows = rows.filter(
                                                        (row) => row.product_id === product.id
                                                    );
                                                    const useIndividualSettings =
                                                        product.variants.length > 0 &&
                                                        productRows.length > 1 &&
                                                        Boolean(individualSettings[product.id]);
                                                    const displayRows = useIndividualSettings
                                                        ? productRows
                                                        : productRows.slice(0, 1);

                                                    return displayRows.map(
                                                        (row, productRowIndex) => {
                                                            const index = rows.findIndex(
                                                                (item) =>
                                                                    rowKey(
                                                                        item.product_id,
                                                                        item.variant_id
                                                                    ) ===
                                                                    rowKey(
                                                                        row.product_id,
                                                                        row.variant_id
                                                                    )
                                                            );
                                                            const source = product.variants.length
                                                                ? product.variants.find(
                                                                      (variant) =>
                                                                          variant.id ===
                                                                          Number(row.variant_id)
                                                                  )
                                                                : product;
                                                            const selectedSources = product.variants
                                                                .length
                                                                ? productRows
                                                                      .map((item) =>
                                                                          product.variants.find(
                                                                              (variant) =>
                                                                                  variant.id ===
                                                                                  Number(
                                                                                      item.variant_id
                                                                                  )
                                                                          )
                                                                      )
                                                                      .filter(Boolean)
                                                                : [product];
                                                            const commonSettings =
                                                                product.variants.length > 0 &&
                                                                !useIndividualSettings;
                                                            const issue = rowIssue(
                                                                offer,
                                                                product,
                                                                row
                                                            );
                                                            const validation = commonSettings
                                                                ? productRows.reduce(
                                                                      (errors, item) => {
                                                                          const itemSource =
                                                                              product.variants.find(
                                                                                  (variant) =>
                                                                                      variant.id ===
                                                                                      Number(
                                                                                          item.variant_id
                                                                                      )
                                                                              );
                                                                          const itemErrors =
                                                                              validateOfferProductEntry(
                                                                                  offer,
                                                                                  itemSource,
                                                                                  item
                                                                              );
                                                                          return {
                                                                              ...itemErrors,
                                                                              ...errors,
                                                                          };
                                                                      },
                                                                      {}
                                                                  )
                                                                : validateOfferProductEntry(
                                                                      offer,
                                                                      source,
                                                                      row
                                                                  );
                                                            const key = commonSettings
                                                                ? `${product.id}:common`
                                                                : rowKey(
                                                                      product.id,
                                                                      row.variant_id
                                                                  );
                                                            const backendError = (field) => {
                                                                const relevantRows = commonSettings
                                                                    ? productRows
                                                                    : [row];
                                                                return relevantRows
                                                                    .map((item) =>
                                                                        rows.findIndex(
                                                                            (candidate) =>
                                                                                rowKey(
                                                                                    candidate.product_id,
                                                                                    candidate.variant_id
                                                                                ) ===
                                                                                rowKey(
                                                                                    item.product_id,
                                                                                    item.variant_id
                                                                                )
                                                                        )
                                                                    )
                                                                    .map(
                                                                        (itemIndex) =>
                                                                            fieldErrors[
                                                                                `items.${itemIndex}.${field}`
                                                                            ]?.[0]
                                                                    )
                                                                    .find(Boolean);
                                                            };
                                                            const visibleValidation = (field) =>
                                                                touchedFields[`${key}.${field}`]
                                                                    ? validation[field]
                                                                    : "";
                                                            return (
                                                                <tr
                                                                    key={key}
                                                                    className="border-t border-slate-100 align-top transition-colors hover:bg-slate-50/60"
                                                                >
                                                                    {productRowIndex === 0 ? (
                                                                        <td
                                                                            rowSpan={
                                                                                displayRows.length
                                                                            }
                                                                            className="min-w-60 p-3 align-top"
                                                                        >
                                                                            <ProductSelectionCell
                                                                                product={product}
                                                                                rows={productRows}
                                                                                individualSettings={
                                                                                    useIndividualSettings
                                                                                }
                                                                                onVariantsChange={(
                                                                                    values
                                                                                ) =>
                                                                                    changeVariants(
                                                                                        product,
                                                                                        values
                                                                                    )
                                                                                }
                                                                                onIndividualSettingsChange={(
                                                                                    enabled
                                                                                ) =>
                                                                                    changeIndividualSettings(
                                                                                        product.id,
                                                                                        enabled
                                                                                    )
                                                                                }
                                                                            />
                                                                        </td>
                                                                    ) : null}
                                                                    <td className="p-3 align-top text-slate-700">
                                                                        {useIndividualSettings ? (
                                                                            <div>
                                                                                <p className="font-medium whitespace-normal text-slate-800">
                                                                                    {variantLabel(
                                                                                        source
                                                                                    )}
                                                                                </p>
                                                                                {source?.sku &&
                                                                                variantLabel(
                                                                                    source
                                                                                ) !== source.sku ? (
                                                                                    <p className="text-xs whitespace-normal text-slate-500">
                                                                                        {source.sku}
                                                                                    </p>
                                                                                ) : null}
                                                                                <p className="mt-1.5 font-semibold whitespace-nowrap text-slate-700">
                                                                                    {formatCurrency(
                                                                                        currentUnitPrice(
                                                                                            source
                                                                                        )
                                                                                    )}
                                                                                </p>
                                                                            </div>
                                                                        ) : (
                                                                            <div>
                                                                                <p className="font-semibold whitespace-nowrap">
                                                                                    {currentPriceRange(
                                                                                        selectedSources
                                                                                    )}
                                                                                </p>
                                                                                {productRows.length >
                                                                                1 ? (
                                                                                    <p className="mt-1 text-xs whitespace-normal text-slate-500">
                                                                                        For{" "}
                                                                                        {
                                                                                            productRows.length
                                                                                        }{" "}
                                                                                        selected
                                                                                        variants
                                                                                    </p>
                                                                                ) : null}
                                                                            </div>
                                                                        )}
                                                                        {backendError(
                                                                            "variant_id"
                                                                        ) ? (
                                                                            <p className="mt-2 text-xs whitespace-normal text-red-400">
                                                                                {backendError(
                                                                                    "variant_id"
                                                                                )}
                                                                            </p>
                                                                        ) : null}
                                                                    </td>
                                                                    <td className="min-w-44 p-3">
                                                                        {offer.pricing_mode ===
                                                                        "price_range" ? (
                                                                            <CommonInput
                                                                                type="number"
                                                                                name={`items.${index}.offer_price`}
                                                                                min={
                                                                                    offer.minimum_offer_price
                                                                                }
                                                                                max={
                                                                                    offer.maximum_offer_price
                                                                                }
                                                                                placeholder={`${offer.minimum_offer_price}–${offer.maximum_offer_price}`}
                                                                                value={
                                                                                    row.offer_price
                                                                                }
                                                                                error={Boolean(
                                                                                    visibleValidation(
                                                                                        "offer_price"
                                                                                    ) ||
                                                                                    backendError(
                                                                                        "offer_price"
                                                                                    )
                                                                                )}
                                                                                errorMessage={
                                                                                    visibleValidation(
                                                                                        "offer_price"
                                                                                    ) ||
                                                                                    backendError(
                                                                                        "offer_price"
                                                                                    )
                                                                                }
                                                                                errorMessageClassName="text-xs text-red-400"
                                                                                onChange={(
                                                                                    event
                                                                                ) =>
                                                                                    commonSettings
                                                                                        ? changeProductRows(
                                                                                              product.id,
                                                                                              "offer_price",
                                                                                              event
                                                                                                  .target
                                                                                                  .value
                                                                                          )
                                                                                        : changeRow(
                                                                                              product.id,
                                                                                              row.variant_id,
                                                                                              "offer_price",
                                                                                              event
                                                                                                  .target
                                                                                                  .value
                                                                                          )
                                                                                }
                                                                                onBlur={() =>
                                                                                    commonSettings
                                                                                        ? touchProductRows(
                                                                                              product.id,
                                                                                              "offer_price"
                                                                                          )
                                                                                        : touchRow(
                                                                                              product.id,
                                                                                              row.variant_id,
                                                                                              "offer_price"
                                                                                          )
                                                                                }
                                                                            />
                                                                        ) : offer.pricing_mode ===
                                                                          "discount_range" ? (
                                                                            <CommonInput
                                                                                type="number"
                                                                                name={`items.${index}.discount_percentage`}
                                                                                min={
                                                                                    offer.settings
                                                                                        ?.minimum_seller_discount_percent
                                                                                }
                                                                                max={
                                                                                    offer.settings
                                                                                        ?.maximum_seller_discount_percent
                                                                                }
                                                                                placeholder={`${offer.settings?.minimum_seller_discount_percent}%–${offer.settings?.maximum_seller_discount_percent}%`}
                                                                                value={
                                                                                    row.discount_percentage
                                                                                }
                                                                                error={Boolean(
                                                                                    visibleValidation(
                                                                                        "discount_percentage"
                                                                                    ) ||
                                                                                    backendError(
                                                                                        "discount_percentage"
                                                                                    )
                                                                                )}
                                                                                errorMessage={
                                                                                    visibleValidation(
                                                                                        "discount_percentage"
                                                                                    ) ||
                                                                                    backendError(
                                                                                        "discount_percentage"
                                                                                    )
                                                                                }
                                                                                errorMessageClassName="text-xs text-red-400"
                                                                                onChange={(
                                                                                    event
                                                                                ) =>
                                                                                    commonSettings
                                                                                        ? changeProductRows(
                                                                                              product.id,
                                                                                              "discount_percentage",
                                                                                              event
                                                                                                  .target
                                                                                                  .value
                                                                                          )
                                                                                        : changeRow(
                                                                                              product.id,
                                                                                              row.variant_id,
                                                                                              "discount_percentage",
                                                                                              event
                                                                                                  .target
                                                                                                  .value
                                                                                          )
                                                                                }
                                                                                onBlur={() =>
                                                                                    commonSettings
                                                                                        ? touchProductRows(
                                                                                              product.id,
                                                                                              "discount_percentage"
                                                                                          )
                                                                                        : touchRow(
                                                                                              product.id,
                                                                                              row.variant_id,
                                                                                              "discount_percentage"
                                                                                          )
                                                                                }
                                                                            />
                                                                        ) : (
                                                                            <span className="font-medium text-slate-700">
                                                                                {offer.pricing_mode ===
                                                                                "fixed_price"
                                                                                    ? formatCurrency(
                                                                                          offer.fixed_offer_price
                                                                                      )
                                                                                    : offer.discount_type ===
                                                                                        "percentage"
                                                                                      ? `${offer.discount_value}% off when eligible`
                                                                                      : `${formatCurrency(offer.discount_value)} off per unit when eligible`}
                                                                            </span>
                                                                        )}
                                                                        {issue ? (
                                                                            <p className="mt-1 text-xs text-red-400">
                                                                                {issue}
                                                                            </p>
                                                                        ) : null}
                                                                        {backendError(
                                                                            "product_id"
                                                                        ) ? (
                                                                            <p className="mt-1 text-xs text-red-400">
                                                                                {backendError(
                                                                                    "product_id"
                                                                                )}
                                                                            </p>
                                                                        ) : null}
                                                                    </td>
                                                                    <td className="min-w-36 p-3">
                                                                        <CommonInput
                                                                            type="number"
                                                                            name={`items.${index}.offer_quantity`}
                                                                            min={1}
                                                                            placeholder="Use available stock"
                                                                            value={
                                                                                row.offer_quantity
                                                                            }
                                                                            error={Boolean(
                                                                                visibleValidation(
                                                                                    "offer_quantity"
                                                                                ) ||
                                                                                backendError(
                                                                                    "offer_quantity"
                                                                                )
                                                                            )}
                                                                            errorMessage={
                                                                                visibleValidation(
                                                                                    "offer_quantity"
                                                                                ) ||
                                                                                backendError(
                                                                                    "offer_quantity"
                                                                                )
                                                                            }
                                                                            errorMessageClassName="text-xs text-red-400"
                                                                            onChange={(event) =>
                                                                                commonSettings
                                                                                    ? changeProductRows(
                                                                                          product.id,
                                                                                          "offer_quantity",
                                                                                          event
                                                                                              .target
                                                                                              .value
                                                                                      )
                                                                                    : changeRow(
                                                                                          product.id,
                                                                                          row.variant_id,
                                                                                          "offer_quantity",
                                                                                          event
                                                                                              .target
                                                                                              .value
                                                                                      )
                                                                            }
                                                                            onBlur={() =>
                                                                                commonSettings
                                                                                    ? touchProductRows(
                                                                                          product.id,
                                                                                          "offer_quantity"
                                                                                      )
                                                                                    : touchRow(
                                                                                          product.id,
                                                                                          row.variant_id,
                                                                                          "offer_quantity"
                                                                                      )
                                                                            }
                                                                        />
                                                                        {commonSettings &&
                                                                        productRows.length > 1 ? (
                                                                            <p className="mt-1 text-xs leading-5 text-slate-500">
                                                                                Leave empty to use
                                                                                each variant&apos;s
                                                                                regular stock.
                                                                            </p>
                                                                        ) : (
                                                                            <OfferProductRuleHint
                                                                                field="offer_quantity"
                                                                                offer={offer}
                                                                                source={source}
                                                                            />
                                                                        )}
                                                                    </td>
                                                                    <td className="w-16 p-3 text-center align-top">
                                                                        <button
                                                                            type="button"
                                                                            className="inline-flex size-9 items-center justify-center rounded-md text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:ring-red-200 focus-visible:outline-none"
                                                                            onClick={() =>
                                                                                commonSettings
                                                                                    ? removeProduct(
                                                                                          product.id
                                                                                      )
                                                                                    : removeRow(
                                                                                          product.id,
                                                                                          row.variant_id
                                                                                      )
                                                                            }
                                                                            title={
                                                                                useIndividualSettings
                                                                                    ? `Remove ${variantLabel(source)}`
                                                                                    : `Remove ${product.title}`
                                                                            }
                                                                            aria-label={
                                                                                useIndividualSettings
                                                                                    ? `Remove ${variantLabel(source)}`
                                                                                    : `Remove ${product.title}`
                                                                            }
                                                                        >
                                                                            <Trash2 className="size-4" />
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        }
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : null}
                                {fieldErrors.items?.[0] ? (
                                    <p role="alert" className="mt-3 text-sm text-red-600">
                                        {fieldErrors.items[0]}
                                    </p>
                                ) : null}
                                {!loading && !products.length ? (
                                    <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                                        No new products to add. Go back and choose other products.
                                    </p>
                                ) : null}
                            </div>
                            <div className="mt-4 flex justify-end gap-2 border-t pt-4">
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={saving}
                                    onClick={onBack}
                                >
                                    Back
                                </Button>
                                <Button type="submit" disabled={!canSave}>
                                    {saving ? "Saving…" : `Add ${rows.length} items`}
                                </Button>
                            </div>
                        </form>
                    )}
        />
    );
}
