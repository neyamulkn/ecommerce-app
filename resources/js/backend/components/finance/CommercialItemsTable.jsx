import { Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";

import CommercialCatalogPicker from "@backend/components/finance/CommercialCatalogPicker";
import { calculateCommercialLine } from "@backend/utils/commercialCalc";
import {
    formatCurrency,
    getDefaultCurrencyCode,
    resolveCurrencyFormat,
} from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

export function emptyCommercialItem(overrides = {}) {
    return {
        title: "",
        description: "",
        quantity: 1,
        unit: "",
        unit_price: "",
        discount_type: "fixed",
        discount_value: 0,
        tax_type: "percentage",
        tax_value: 0,
        source_type: null,
        source_id: null,
        ...overrides,
    };
}

const inputClass = (error) =>
    `w-full rounded-md border px-2 py-2 text-sm outline-none focus:ring-2 ${error ? "border-rose-300 focus:ring-rose-500/20" : "border-slate-200 focus:ring-cPrimary500/20"}`;

export default function CommercialItemsTable({
    items,
    providers = [],
    catalogEndpoint,
    contextParams = {},
    contextLabel = "related record",
    documentLabel = "document",
    errors = {},
    currency = getDefaultCurrencyCode(),
    exchangeRate = 1,
    readOnly = false,
    addActionDisabled = false,
    onChange,
}) {
    const titleInputs = useRef(new Map());
    const focusRowRef = useRef(null);
    const hasOnlyBlankItem = items.length === 1 && isBlankItem(items[0]);
    const currencySymbol = resolveCurrencyFormat(currency).symbol;
    const pickerProps = {
        providers,
        endpoint: catalogEndpoint,
        contextParams,
        contextLabel,
        currency,
    };

    const focusNewCustomRow = () => {
        if (focusRowRef.current === null) return;
        titleInputs.current.get(focusRowRef.current)?.focus();
        focusRowRef.current = null;
    };

    // Without catalogs "Add Item" is a plain button, so there is no menu to report that it has closed.
    useEffect(() => {
        if (providers.length === 0) focusNewCustomRow();
    }, [items, providers.length]);

    const update = (index, field, value) => {
        const next = items.slice();
        next[index] = { ...next[index], [field]: value };
        onChange(next);
    };
    // Typing marks the row as custom, so clearing the name keeps the text box instead of swapping to the picker.
    const updateTitle = (index, title) => {
        const next = items.slice();
        next[index] = { ...next[index], title, custom_entry: true };
        onChange(next);
    };
    const customizeRow = (index, title) => {
        const next = items.slice();
        next[index] = { ...next[index], title, custom_entry: true };
        focusRowRef.current = index;
        onChange(next);
    };
    const addCustom = (title = "") => {
        if (hasOnlyBlankItem) {
            customizeRow(0, title);
            return;
        }
        focusRowRef.current = items.length;
        onChange([...items, emptyCommercialItem({ title, custom_entry: true })]);
    };
    const remove = (index) => {
        onChange(items.filter((_, itemIndex) => itemIndex !== index));
    };
    const addResolvedItem = (item, replaceIndex = null) => {
        const catalogCurrency = String(item.currency || "").toUpperCase();
        if (catalogCurrency && catalogCurrency !== String(currency).toUpperCase() && catalogCurrency !== getDefaultCurrencyCode()) {
            toastNotify.warning(
                `Catalog price is in ${catalogCurrency}. Review the rate before sending this ${currency} ${documentLabel.toLowerCase()}.`
            );
        }
        const catalogPrice = catalogCurrency === getDefaultCurrencyCode() && Number(exchangeRate) > 0
            ? Math.round(Number(item.unit_price || 0) / Number(exchangeRate) * 100) / 100
            : item.unit_price;
        const nextItem = emptyCommercialItem({
            title: item.label,
            description: item.description || "",
            unit: item.unit || "Item",
            unit_price: catalogPrice ?? "",
            source_type: item.source_type || null,
            source_id: item.source_id || null,
        });
        if (replaceIndex !== null) {
            const next = items.slice();
            next[replaceIndex] = nextItem;
            onChange(next);
        } else {
            onChange(hasOnlyBlankItem ? [nextItem] : [...items, nextItem]);
        }
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
                <table className="min-w-[1040px] w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                            <th className="min-w-44 px-3 py-3">Item / Service *</th>
                            <th className="min-w-48 px-3 py-3">Description</th>
                            <th className="w-24 px-3 py-3">Qty *</th>
                            <th className="w-32 px-3 py-3">Unit</th>
                            <th className="w-32 px-3 py-3">Rate *</th>
                            <th className="w-40 px-3 py-3">Discount</th>
                            <th className="w-32 px-3 py-3 text-right">Amount</th>
                            {readOnly ? null : <th className="w-12" />}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {items.map((item, index) => {
                            const line = calculateCommercialLine(item);
                            const linkedService = Boolean(item.source_type && item.source_id);
                            return (
                                <tr key={index} className="align-top">
                                    <td className="p-3">
                                        {linkedService && !readOnly && providers.length > 0 ? (
                                            <CommercialCatalogPicker
                                                {...pickerProps}
                                                currentSourceType={item.source_type}
                                                selectedTitle={item.title}
                                                hasError={Boolean(errors[`items.${index}.title`])}
                                                onSelect={(selected) => addResolvedItem(selected, index)}
                                            />
                                        ) : linkedService ? (
                                            <div className={`${inputClass(errors[`items.${index}.title`])} flex min-h-10 items-center gap-2 bg-slate-50`}>
                                                <span className="min-w-0 flex-1 truncate font-medium text-slate-700" title={item.title}>
                                                    {item.title}
                                                </span>
                                            </div>
                                        ) : !readOnly && providers.length > 0 && !item.custom_entry && !item.expense_id && !String(item.title || "").trim() ? (
                                            <CommercialCatalogPicker
                                                {...pickerProps}
                                                variant="field"
                                                hasError={Boolean(errors[`items.${index}.title`])}
                                                onSelect={(selected) => addResolvedItem(selected, index)}
                                                onCustom={(title) => customizeRow(index, title)}
                                                onCustomFocus={focusNewCustomRow}
                                            />
                                        ) : (
                                            <>
                                                <input
                                                    ref={(element) => {
                                                        if (element) titleInputs.current.set(index, element);
                                                        else titleInputs.current.delete(index);
                                                    }}
                                                    className={inputClass(errors[`items.${index}.title`])}
                                                    value={item.title}
                                                    disabled={readOnly}
                                                    maxLength={255}
                                                    placeholder="Product or service name"
                                                    onChange={(event) => updateTitle(index, event.target.value)}
                                                />
                                                {!readOnly && item.custom_entry && !item.expense_id && providers.length > 0 ? (
                                                    <CommercialCatalogPicker
                                                        {...pickerProps}
                                                        variant="link"
                                                        onSelect={(selected) => addResolvedItem(selected, index)}
                                                    />
                                                ) : null}
                                            </>
                                        )}
                                        {errors[`items.${index}.title`]?.[0] ? (
                                            <p className="mt-1 text-xs text-rose-600">
                                                {errors[`items.${index}.title`][0]}
                                            </p>
                                        ) : null}
                                    </td>
                                    <td className="p-3">
                                        <textarea
                                            rows={1}
                                            className={`${inputClass()} min-h-10 resize-y`}
                                            value={item.description || ""}
                                            disabled={readOnly}
                                            placeholder="Write description"
                                            onChange={(event) =>
                                                update(index, "description", event.target.value)
                                            }
                                        />
                                    </td>
                                    <td className="p-3">
                                        <input
                                            type="number"
                                            min="0.01"
                                            step="0.01"
                                            className={inputClass()}
                                            value={item.quantity}
                                            placeholder="E.g. 1"
                                            disabled={readOnly || Boolean(item.expense_id)}
                                            onChange={(event) =>
                                                update(index, "quantity", event.target.value)
                                            }
                                        />
                                    </td>
                                    <td className="p-3">
                                        <input
                                            className={inputClass()}
                                            value={item.unit || ""}
                                            maxLength={30}
                                            placeholder="E.g. Item"
                                            disabled={readOnly}
                                            onChange={(event) =>
                                                update(index, "unit", event.target.value)
                                            }
                                        />
                                    </td>
                                    <td className="p-3">
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className={inputClass()}
                                            value={item.unit_price}
                                            disabled={readOnly || Boolean(item.expense_id)}
                                            placeholder="E.g. 100"
                                            onChange={(event) =>
                                                update(index, "unit_price", event.target.value)
                                            }
                                        />
                                    </td>
                                    <td className="p-3">
                                        {readOnly || item.expense_id ? (
                                            <span className="inline-flex min-h-10 items-center text-slate-700">
                                                {Number(item.discount_value || 0) > 0
                                                    ? item.discount_type === "percentage"
                                                        ? `${item.discount_value}%`
                                                        : formatCurrency(item.discount_value, currency)
                                                    : "-"}
                                            </span>
                                        ) : (
                                            <>
                                                <div className="flex min-w-36">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max={item.discount_type === "percentage" ? 100 : undefined}
                                                        step="0.01"
                                                        aria-label={`Item ${index + 1} discount`}
                                                        className={`${inputClass(errors[`items.${index}.discount_value`])} rounded-r-none text-right`}
                                                        value={item.discount_value ?? 0}
                                                        onChange={(event) =>
                                                            update(index, "discount_value", event.target.value)
                                                        }
                                                    />
                                                    <select
                                                        aria-label={`Item ${index + 1} discount type`}
                                                        className="w-12 rounded-l-none rounded-r-md border border-l-0 border-slate-200 bg-slate-50 px-1 text-xs outline-none focus:ring-2 focus:ring-cPrimary500/20"
                                                        value={item.discount_type || "fixed"}
                                                        onChange={(event) =>
                                                            update(index, "discount_type", event.target.value)
                                                        }
                                                    >
                                                        <option value="fixed">{currencySymbol}</option>
                                                        <option value="percentage">%</option>
                                                    </select>
                                                </div>
                                                {errors[`items.${index}.discount_value`]?.[0] ? (
                                                    <p className="mt-1 text-xs text-rose-600">
                                                        {errors[`items.${index}.discount_value`][0]}
                                                    </p>
                                                ) : null}
                                            </>
                                        )}
                                    </td>
                                    <td className="p-3 text-right font-semibold text-slate-800">
                                        {formatCurrency(line.total, currency)}
                                    </td>
                                    {readOnly ? null : <td className="p-3">
                                        <button
                                            type="button"
                                            title="Remove item"
                                            className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                            onClick={() => remove(index)}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </td>}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {readOnly ? null : (
                <div className="flex flex-wrap gap-2 border-t border-slate-100 p-3">
                    <CommercialCatalogPicker
                        {...pickerProps}
                        disabled={addActionDisabled}
                        onSelect={addResolvedItem}
                        onCustom={addCustom}
                        onCustomFocus={focusNewCustomRow}
                    />
                </div>
            )}
        </div>
    );
}

function isBlankItem(item = {}) {
    return (
        !String(item.title || "").trim() &&
        !String(item.description || "").trim() &&
        (item.unit_price === "" || item.unit_price == null) &&
        Number(item.quantity ?? 1) === 1 &&
        ["", "Item"].includes(String(item.unit || "")) &&
        Number(item.discount_value || 0) === 0 &&
        Number(item.tax_value || 0) === 0 &&
        !item.source_type &&
        !item.source_id
    );
}
