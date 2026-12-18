import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

import InvoiceItemRow from "./InvoiceItemRow";

export function emptyInvoiceItem() {
    return { title: "", description: "", quantity: 1, unit_price: "" };
}

export default function InvoiceItemsTable({ items, quickItems = [], errors = {}, currency = getDefaultCurrencyCode(), readOnly = false, onChange }) {
    const [activeRow, setActiveRow] = useState(0);
    const tableRef = useRef(null);
    const updateItem = (index, next) => {
        const nextItems = items.slice();
        nextItems[index] = next;
        onChange?.(nextItems);
    };

    const removeItem = (index) => {
        onChange?.(items.filter((_, itemIndex) => itemIndex !== index));
    };

    const addItem = () => {
        onChange?.([...items, emptyInvoiceItem()]);
    };

    const focusUnitPrice = (index) => {
        requestAnimationFrame(() => {
            const field = tableRef.current?.querySelector(`[data-invoice-unit-price="${index}"]`);
            field?.focus();
            field?.select?.();
        });
    };

    const chooseQuickItem = (quickItem) => {
        const currentIndex = Math.min(activeRow, items.length - 1);
        let targetIndex = !items[currentIndex]?.title?.trim() ? currentIndex : -1;

        if (targetIndex < 0) {
            for (let index = items.length - 1; index >= 0; index -= 1) {
                if (!items[index]?.title?.trim()) {
                    targetIndex = index;
                    break;
                }
            }
        }

        const nextItem = {
            title: quickItem.label,
            description: quickItem.description || "",
            quantity: 1,
            unit_price: quickItem.unit_price ?? "",
        };

        if (targetIndex >= 0) {
            const nextItems = items.slice();
            nextItems[targetIndex] = nextItem;
            setActiveRow(targetIndex);
            onChange?.(nextItems);
            focusUnitPrice(targetIndex);
            return;
        }

        const newIndex = items.length;
        setActiveRow(newIndex);
        onChange?.([...items, nextItem]);
        focusUnitPrice(newIndex);
    };

    return (
        <div ref={tableRef} className="rounded-lg border border-slate-200 bg-white shadow-sm">
            {!readOnly && quickItems.length ? (
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Quick Items</span>
                    {quickItems.map((quickItem) => (
                        <button
                            key={quickItem.value}
                            type="button"
                            title={`Add ${quickItem.label} using its most recent price`}
                            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-cPrimary200 hover:bg-cPrimary50 hover:text-cPrimary700"
                            onClick={() => chooseQuickItem(quickItem)}
                        >
                            {quickItem.label}
                        </button>
                    ))}
                </div>
            ) : null}
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                            <th className="px-3 py-3 sm:px-4">Item Name <RequiredMark /></th>
                            <th className="px-3 py-3 sm:px-4">Description</th>
                            <th className="w-24 p-3">Qty <RequiredMark /></th>
                            <th className="w-36 p-3">Unit Price <RequiredMark /></th>
                            <th className="w-36 p-3 text-right">Total</th>
                            {readOnly ? null : <th className="px-3 py-3 sm:px-4" />}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {items.length === 0 ? (
                            <tr>
                                <td colSpan={readOnly ? 5 : 6} className="px-4 py-8 text-center text-slate-400">
                                    No invoice items added yet.
                                </td>
                            </tr>
                        ) : (
                            items.map((item, index) => (
                                <InvoiceItemRow
                                    key={index}
                                    index={index}
                                    item={item}
                                    errors={errors}
                                    currency={currency}
                                    readOnly={readOnly}
                                    active={activeRow === index}
                                    canRemove={items.length > 1}
                                    onFocus={() => setActiveRow(index)}
                                    onChange={(next) => updateItem(index, next)}
                                    onRemove={() => removeItem(index)}
                                />
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {readOnly ? null : (
                <div className="border-t border-slate-100 p-3">
                    <button
                        type="button"
                        onClick={addItem}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Plus size={16} /> Add More Item
                    </button>
                </div>
            )}
        </div>
    );
}

function RequiredMark() {
    return <span className="text-rose-500" aria-hidden="true">*</span>;
}
