import { ImagePlus, Plus, RefreshCw, Trash2, WandSparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import TagsInput from "@backend/components/input/TagsInput";
import { Button } from "@backend/components/ui/button";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";

import { variationAttributes } from "./productFormStaticData";

const inputClass =
    "common-input-text min-h-9 w-full rounded-br8 border border-cGray200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const valueIdentity = (value) => String(value?.id || value?.name || "").toLowerCase();
const slugPart = (value) =>
    String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
const mediaUrl = (value) =>
    typeof value === "string" ? value : value?.thumb_url || value?.url || value?.path || "";
const variantSalePriceError = (variant) => {
    if (variant.salePrice === "" || variant.salePrice === null) return "";

    return Number(variant.salePrice) > Number(variant.regularPrice)
        ? "Sale price cannot be higher than regular price."
        : "";
};

function buildCombinations(rows) {
    if (!rows.length || rows.some((row) => !row.values.length)) return [];

    return rows
        .reduce(
            (combinations, row) =>
                combinations.flatMap((combination) =>
                    row.values.map((value) => [
                        ...combination,
                        { attributeId: row.attributeId, value },
                    ])
                ),
            [[]]
        )
        .slice(0, 100);
}

function combinationKey(combination) {
    return combination.map((item) => `${item.attributeId}:${valueIdentity(item.value)}`).join("|");
}

function VariantField({ label, type = "text", value, onChange, error = "" }) {
    const isNumber = type === "number";
    return (
        <label className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-cGray700 dark:text-cGray300">
                {label}
            </span>
            <input
                className={`${inputClass} ${error ? "border-red-400 focus:border-red-500" : ""}`}
                type={type}
                min={isNumber ? "0" : undefined}
                step={isNumber ? "0.01" : undefined}
                value={value}
                onChange={onChange}
            />
            {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
        </label>
    );
}

export default function ProductVariantsPanel({
    value = {},
    onChange,
    productTitle,
    productSlug,
    defaultCost,
    defaultRegularPrice,
    defaultSalePrice,
    onHasVariantsChange,
    MediaPicker = MediaManagerModal,
}) {
    const [attributeRows, setAttributeRows] = useState(value.attributes || []);
    const [variants, setVariants] = useState(value.variants || []);
    const [bulk, setBulk] = useState({ cost: "", regularPrice: "", salePrice: "", stock: "" });
    const [imageVariantKey, setImageVariantKey] = useState(null);
    const combinations = useMemo(() => buildCombinations(attributeRows), [attributeRows]);
    const combinationSignature = combinations.map(combinationKey).join(";");
    const totalCombinationCount = attributeRows.reduce(
        (total, row) => total * Math.max(row.values.length, 1),
        attributeRows.length ? 1 : 0
    );

    useEffect(() => {
        onHasVariantsChange?.(attributeRows.length > 0);
    }, [attributeRows.length, onHasVariantsChange]);

    useEffect(() => {
        onChange?.({ attributes: attributeRows, variants });
    }, [attributeRows, variants]);

    useEffect(() => {
        setVariants((current) =>
            combinations.map((combination, index) => {
                const key = combinationKey(combination);
                const existing = current.find((variant) => variant.key === key);
                if (existing) return { ...existing, combination };

                const optionCode = combination
                    .map((item) => slugPart(item.value.name).slice(0, 4).toUpperCase())
                    .filter(Boolean)
                    .join("-");
                return {
                    key,
                    combination,
                    sku: [String(productSlug || "product").toUpperCase(), optionCode || index + 1]
                        .filter(Boolean)
                        .join("-"),
                    cost: defaultCost || "",
                    regularPrice: defaultRegularPrice || "",
                    salePrice: defaultSalePrice || "",
                    stock: "0",
                    barcode: "",
                    reorderPoint: "5",
                    weight: "",
                    image: "",
                    enabled: true,
                };
            })
        );
        // Combination changes intentionally reconcile rows while preserving existing values.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [combinationSignature]);

    const usedAttributeIds = new Set(attributeRows.map((row) => row.attributeId));
    const availableAttributes = variationAttributes.filter(
        (attribute) => !usedAttributeIds.has(attribute.id)
    );
    const updateAttribute = (index, attributeId) => {
        const attribute = variationAttributes.find((item) => item.id === attributeId);
        setAttributeRows((current) =>
            current.map((row, rowIndex) =>
                rowIndex === index
                    ? { attributeId, values: attribute?.options.slice(0, 1) || [] }
                    : row
            )
        );
    };
    const updateValues = (index, values) => {
        const uniqueValues = Array.from(
            new Map(values.map((value) => [valueIdentity(value), value])).values()
        );
        setAttributeRows((current) =>
            current.map((row, rowIndex) =>
                rowIndex === index ? { ...row, values: uniqueValues } : row
            )
        );
    };
    const addAttribute = () => {
        const attribute = availableAttributes[0];
        if (attribute)
            setAttributeRows((current) => [...current, { attributeId: attribute.id, values: [] }]);
    };
    const updateVariant = (key, field, value) =>
        setVariants((current) =>
            current.map((variant) =>
                variant.key === key ? { ...variant, [field]: value } : variant
            )
        );
    const applyBulkValues = () =>
        setVariants((current) =>
            current.map((variant) => ({
                ...variant,
                ...(bulk.cost !== "" ? { cost: bulk.cost } : {}),
                ...(bulk.regularPrice !== "" ? { regularPrice: bulk.regularPrice } : {}),
                ...(bulk.salePrice !== "" ? { salePrice: bulk.salePrice } : {}),
                ...(bulk.stock !== "" ? { stock: bulk.stock } : {}),
            }))
        );
    const generateSkus = () =>
        setVariants((current) =>
            current.map((variant, index) => ({
                ...variant,
                sku: [
                    String(productSlug || "product").toUpperCase(),
                    ...variant.combination.map((item) =>
                        slugPart(item.value.name).slice(0, 4).toUpperCase()
                    ),
                    index + 1,
                ]
                    .filter(Boolean)
                    .join("-"),
            }))
        );
    const selectVariantImage = (selection) => {
        if (!imageVariantKey) return;
        updateVariant(
            imageVariantKey,
            "image",
            Array.isArray(selection) ? selection[0] : selection
        );
        setImageVariantKey(null);
    };

    return (
        <div className="space-y-5">
            <div className="rounded-br8 border border-cGray100 bg-cGray50 p-4 dark:border-cDarkCharcoal dark:bg-cDarkView">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-cGray800 dark:text-white">
                            Attributes & options
                        </h3>
                        <p className="mt-1 text-xs text-cTextLightGray">
                            Select preset values or type a new value and press Enter.
                        </p>
                    </div>
                    {attributeRows.length ? (
                        <span className="rounded-full bg-cPrimary50 px-3 py-1 text-xs font-semibold text-cPrimary600">
                            {Math.min(totalCombinationCount, 100)} combinations
                        </span>
                    ) : null}
                </div>
                <div className="space-y-3">
                    {attributeRows.map((row, index) => {
                        const attribute = variationAttributes.find(
                            (item) => item.id === row.attributeId
                        );
                        const rowOptions = variationAttributes.filter(
                            (item) => item.id === row.attributeId || !usedAttributeIds.has(item.id)
                        );
                        return (
                            <div
                                key={`${row.attributeId}-${index}`}
                                className="flex flex-col gap-3 rounded-br8 border border-cGray100 bg-white p-3 dark:border-cDarkCharcoal dark:bg-cDarkBody md:flex-row md:items-start"
                            >
                                <div className="shrink-0 md:w-44">
                                    <label className="mb-1.5 block text-xs font-semibold">
                                        Attribute
                                    </label>
                                    <select
                                        className={inputClass}
                                        value={row.attributeId}
                                        onChange={(event) =>
                                            updateAttribute(index, event.target.value)
                                        }
                                    >
                                        {rowOptions.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {item.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <label className="mb-1.5 block text-xs font-semibold">
                                        Options
                                    </label>
                                    <TagsInput
                                        mode="inline"
                                        canEdit
                                        allowCreate
                                        options={attribute?.options || []}
                                        value={row.values}
                                        labelKey="name"
                                        valueKey="id"
                                        outputFormat="object"
                                        placeholder={`Select or add ${attribute?.name || "option"}...`}
                                        className="min-h-10 rounded-br8 border border-cGray200 bg-white px-2 py-1.5 dark:border-cDarkCharcoal dark:bg-cDarkView"
                                        onChange={(values) => updateValues(index, values)}
                                    />
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    title="Remove attribute"
                                    className="h-9 w-9 shrink-0 p-0 text-red-600"
                                    onClick={() =>
                                        setAttributeRows((current) =>
                                            current.filter((_, rowIndex) => rowIndex !== index)
                                        )
                                    }
                                >
                                    <Trash2 size={15} />
                                </Button>
                            </div>
                        );
                    })}
                </div>
                <Button
                    type="button"
                    variant="outline"
                    className="mt-3 gap-2"
                    disabled={!availableAttributes.length}
                    onClick={addAttribute}
                >
                    <Plus size={15} />{" "}
                    {attributeRows.length ? "Add another attribute" : "Add product attribute"}
                </Button>
            </div>

            {attributeRows.length ? (
                <div className="rounded-br8 border border-cGray100 bg-cGray50 p-4 dark:border-cDarkCharcoal dark:bg-cDarkView">
                    <div className="mb-3 flex flex-wrap items-end gap-3">
                        {[
                            { key: "cost", label: "Cost" },
                            { key: "regularPrice", label: "Regular price" },
                            { key: "salePrice", label: "Sale price" },
                            { key: "stock", label: "Stock" },
                        ].map((item) => (
                            <div key={item.key} className="min-w-32 flex-1">
                                <label className="mb-1 block text-xs font-medium">
                                    {item.label}
                                </label>
                                <input
                                    className={inputClass}
                                    type="number"
                                    min="0"
                                    value={bulk[item.key]}
                                    onChange={(event) =>
                                        setBulk((current) => ({
                                            ...current,
                                            [item.key]: event.target.value,
                                        }))
                                    }
                                    placeholder="Copy to all"
                                />
                            </div>
                        ))}
                        <Button
                            type="button"
                            variant="outline"
                            className="gap-2"
                            onClick={applyBulkValues}
                        >
                            <RefreshCw size={14} /> Apply to all
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            className="gap-2"
                            onClick={generateSkus}
                        >
                            <WandSparkles size={14} /> Generate SKUs
                        </Button>
                    </div>
                    <div className="space-y-3 md:hidden">
                        {!variants.length ? (
                            <div className="rounded-br8 border border-cGray200 bg-white px-4 py-10 text-center text-sm text-cTextLightGray dark:border-cDarkCharcoal dark:bg-cDarkBody">
                                Add at least one option to every selected attribute.
                            </div>
                        ) : (
                            variants.map((variant) => (
                                <div
                                    key={variant.key}
                                    className={
                                        variant.enabled
                                            ? "rounded-br8 border border-cGray200 bg-white p-3 dark:border-cDarkCharcoal dark:bg-cDarkBody"
                                            : "rounded-br8 border border-cGray200 bg-slate-50 p-3 opacity-60 dark:border-cDarkCharcoal dark:bg-cDarkBody"
                                    }
                                >
                                    <div className="mb-3 flex items-center gap-3">
                                        <button
                                            type="button"
                                            title="Choose variant image"
                                            onClick={() => setImageVariantKey(variant.key)}
                                            className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-br8 border border-dashed border-cGray200 text-cTextLightGray"
                                        >
                                            {mediaUrl(variant.image) ? (
                                                <img
                                                    src={mediaUrl(variant.image)}
                                                    alt="Variant"
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <ImagePlus size={16} />
                                            )}
                                        </button>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold">
                                                {productTitle || "Product"}
                                            </p>
                                            <p className="mt-0.5 text-xs text-cTextLightGray">
                                                {variant.combination
                                                    .map((item) => item.value.name)
                                                    .join(" / ")}
                                            </p>
                                        </div>
                                        <label className="flex shrink-0 items-center gap-1.5 text-xs">
                                            <input
                                                type="checkbox"
                                                checked={variant.enabled}
                                                onChange={(event) =>
                                                    updateVariant(
                                                        variant.key,
                                                        "enabled",
                                                        event.target.checked
                                                    )
                                                }
                                                className="accent-cPrimary600"
                                            />{" "}
                                            Active
                                        </label>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="col-span-2">
                                            <VariantField
                                                label="SKU"
                                                value={variant.sku}
                                                onChange={(event) =>
                                                    updateVariant(
                                                        variant.key,
                                                        "sku",
                                                        event.target.value
                                                    )
                                                }
                                            />
                                        </div>
                                        <VariantField
                                            label="Cost"
                                            type="number"
                                            value={variant.cost}
                                            onChange={(event) =>
                                                updateVariant(
                                                    variant.key,
                                                    "cost",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <VariantField
                                            label="Regular price"
                                            type="number"
                                            value={variant.regularPrice}
                                            onChange={(event) =>
                                                updateVariant(
                                                    variant.key,
                                                    "regularPrice",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <VariantField
                                            label="Sale price"
                                            type="number"
                                            value={variant.salePrice}
                                            error={variantSalePriceError(variant)}
                                            onChange={(event) =>
                                                updateVariant(
                                                    variant.key,
                                                    "salePrice",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <VariantField
                                            label="Stock"
                                            type="number"
                                            value={variant.stock}
                                            onChange={(event) =>
                                                updateVariant(
                                                    variant.key,
                                                    "stock",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <VariantField
                                            label="Barcode"
                                            value={variant.barcode}
                                            onChange={(event) =>
                                                updateVariant(
                                                    variant.key,
                                                    "barcode",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <VariantField
                                            label="Low stock"
                                            type="number"
                                            value={variant.reorderPoint}
                                            onChange={(event) =>
                                                updateVariant(
                                                    variant.key,
                                                    "reorderPoint",
                                                    event.target.value
                                                )
                                            }
                                        />
                                        <div className="col-span-2">
                                            <VariantField
                                                label="Weight override (kg)"
                                                type="number"
                                                value={variant.weight}
                                                onChange={(event) =>
                                                    updateVariant(
                                                        variant.key,
                                                        "weight",
                                                        event.target.value
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                    <div className="hidden overflow-x-auto rounded-br8 border border-cGray200 bg-white dark:border-cDarkCharcoal dark:bg-cDarkBody md:block">
                        <table className="w-full text-left text-xs" style={{ minWidth: "1540px" }}>
                            <thead className="bg-cGray50 text-cGray700 dark:bg-cDarkView dark:text-cGray300">
                                <tr>
                                    {[
                                        "Variant",
                                        "Image",
                                        "SKU",
                                        "Cost",
                                        "Regular",
                                        "Sale",
                                        "Stock",
                                        "Barcode",
                                        "Low stock",
                                        "Weight",
                                        "Active",
                                    ].map((label) => (
                                        <th key={label} className="px-3 py-2.5">
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {!variants.length ? (
                                    <tr>
                                        <td
                                            colSpan={11}
                                            className="px-4 py-10 text-center text-cTextLightGray"
                                        >
                                            Add at least one option to every selected attribute.
                                        </td>
                                    </tr>
                                ) : (
                                    variants.map((variant) => (
                                        <tr
                                            key={variant.key}
                                            className={
                                                variant.enabled
                                                    ? "border-t border-cGray100"
                                                    : "border-t border-cGray100 bg-slate-50 opacity-60"
                                            }
                                        >
                                            <td className="min-w-52 px-3 py-2 font-medium">
                                                {productTitle || "Product"} —{" "}
                                                {variant.combination
                                                    .map((item) => item.value.name)
                                                    .join(" / ")}
                                            </td>
                                            <td className="px-3 py-2">
                                                <button
                                                    type="button"
                                                    title="Choose variant image"
                                                    onClick={() => setImageVariantKey(variant.key)}
                                                    className="flex size-10 items-center justify-center overflow-hidden rounded-br8 border border-dashed border-cGray200 text-cTextLightGray"
                                                >
                                                    {mediaUrl(variant.image) ? (
                                                        <img
                                                            src={mediaUrl(variant.image)}
                                                            alt="Variant"
                                                            className="h-full w-full object-cover"
                                                        />
                                                    ) : (
                                                        <ImagePlus size={15} />
                                                    )}
                                                </button>
                                            </td>
                                            {[
                                                "sku",
                                                "cost",
                                                "regularPrice",
                                                "salePrice",
                                                "stock",
                                                "barcode",
                                                "reorderPoint",
                                                "weight",
                                            ].map((field) => (
                                                <td key={field} className="px-2 py-2">
                                                    <input
                                                        className={`${inputClass} min-w-28 ${field === "salePrice" && variantSalePriceError(variant) ? "border-red-400 focus:border-red-500" : ""}`}
                                                        type={
                                                            [
                                                                "cost",
                                                                "regularPrice",
                                                                "salePrice",
                                                                "stock",
                                                                "reorderPoint",
                                                                "weight",
                                                            ].includes(field)
                                                                ? "number"
                                                                : "text"
                                                        }
                                                        min={
                                                            [
                                                                "cost",
                                                                "regularPrice",
                                                                "salePrice",
                                                                "stock",
                                                                "reorderPoint",
                                                                "weight",
                                                            ].includes(field)
                                                                ? "0"
                                                                : undefined
                                                        }
                                                        value={variant[field]}
                                                        title={
                                                            field === "salePrice"
                                                                ? variantSalePriceError(variant)
                                                                : undefined
                                                        }
                                                        onChange={(event) =>
                                                            updateVariant(
                                                                variant.key,
                                                                field,
                                                                event.target.value
                                                            )
                                                        }
                                                    />
                                                </td>
                                            ))}
                                            <td className="px-3 py-2 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={variant.enabled}
                                                    onChange={(event) =>
                                                        updateVariant(
                                                            variant.key,
                                                            "enabled",
                                                            event.target.checked
                                                        )
                                                    }
                                                    className="accent-cPrimary600"
                                                />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    {totalCombinationCount > 100 ? (
                        <p className="mt-2 text-xs text-amber-600">
                            Preview is limited to the first 100 combinations.
                        </p>
                    ) : null}
                </div>
            ) : null}
            <MediaPicker
                isOpen={Boolean(imageVariantKey)}
                onClose={() => setImageVariantKey(null)}
                onSelect={selectVariantImage}
                fileType="image"
                multiSelect={false}
                multiUpload
                returnObject
            />
        </div>
    );
}
