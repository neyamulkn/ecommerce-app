import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import SearchableSelect from "@backend/components/input/SearchableSelect";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { inputClass } from "../expenseFormUtils";

export default function ExpenseItemsSection({ form, categories, quickCategories, errors, onAdd, onRemove, onUpdate, onCategoryChange }) {
    const [activeRow, setActiveRow] = useState(0);
    const [openRow, setOpenRow] = useState(null);
    const sectionRef = useRef(null);
    const selectableCategories = categories.filter((category) => !category.is_other);
    const directCustom = selectableCategories.length === 0;
    const focusQuickItemField = (index, isOther) => {
        requestAnimationFrame(() => {
            const field = sectionRef.current?.querySelector(
                isOther ? `[data-expense-item-name="${index}"]` : `[data-expense-rate="${index}"]`,
            );
            field?.focus();
            field?.select?.();
        });
    };
    const chooseQuickCategory = (category) => {
        const currentIndex = Math.min(activeRow, form.items.length - 1);
        if (!form.items[currentIndex]?.category_id && !form.items[currentIndex]?.item_name?.trim()) {
            onCategoryChange(currentIndex, category.value, category);
            focusQuickItemField(currentIndex, category.is_other);
            return;
        }

        let emptyIndex = -1;
        for (let index = form.items.length - 1; index >= 0; index -= 1) {
            if (!form.items[index]?.category_id && !form.items[index]?.item_name?.trim()) {
                emptyIndex = index;
                break;
            }
        }

        if (emptyIndex >= 0) {
            setActiveRow(emptyIndex);
            onCategoryChange(emptyIndex, category.value, category);
            focusQuickItemField(emptyIndex, category.is_other);
            return;
        }

        const newIndex = form.items.length;
        setActiveRow(newIndex);
        onAdd({
            category_id: category.value,
            item_name: category.is_other ? "" : category.label || "",
            is_other: Boolean(category.is_other),
        });
        focusQuickItemField(newIndex, category.is_other);
    };
    const addCustomItem = (index, name = "") => {
        onUpdate(index, { category_id: "", is_other: false, is_custom: true, item_name: name });
        setActiveRow(index);
        focusQuickItemField(index, !name);
    };

    return (
        <section ref={sectionRef} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4">
                <h2 className="font-bold text-slate-900">Expense Items</h2>
                <p className="text-xs text-slate-500">Choose an expense item or enter a custom name to create a reusable category when saved.</p>
                {errors.items ? <p className="mt-2 text-sm text-rose-600">{errors.items}</p> : null}
            </div>

            {quickCategories.length ? (
                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase text-slate-400">Quick Items</span>
                    {quickCategories.map((category) => (
                        <button key={category.value} type="button" title={`Select ${category.label}`} onClick={() => chooseQuickCategory(category)} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-rose-300 hover:bg-rose-50">
                            {category.label}
                        </button>
                    ))}
                </div>
            ) : null}

            <div className="">
                <table className="w-full min-w-[950px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                        <tr>
                            <th className="p-3">Expense Item <RequiredMark /></th>
                            <th className="p-3">Description</th>
                            <th className="w-24 p-3">Qty <RequiredMark /></th>
                            <th className="w-36 p-3">Rate ({form.currency}) <RequiredMark /></th>
                            <th className="w-36 p-3 text-right">Total ({form.currency})</th>
                            <th className="w-16 p-3" />
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {form.items.map((item, index) => (
                            <tr key={index} className={activeRow === index ? "bg-cPrimary50/30" : ""} onFocus={() => setActiveRow(index)}>
                                <td className="p-3 align-top">
                                    {!directCustom && !item.is_custom && !item.is_other ? <SearchableSelect name={`items.${index}.category_id`} validationLabel={`Item ${index + 1}: Expense category`} required value={item.category_id} options={selectableCategories} className={errors[`items.${index}.category_id`] ? "border-rose-300" : ""} placeholder="Search expense item..." searchPlaceholder="Search categories..." clearable={false} autoOpen={openRow === index} onChange={(value, option) => { setOpenRow(null); onCategoryChange(index, value, option); }} onAddCustom={(name) => { setOpenRow(null); addCustomItem(index, name); }} /> : null}
                                    {errors[`items.${index}.category_id`] ? <p className="mt-1 text-xs text-rose-600">{errors[`items.${index}.category_id`]}</p> : null}
                                    {directCustom || item.is_other || item.is_custom ? <input name={`items.${index}.item_name`} data-expense-item-name={index} data-label={`Item ${index + 1}: Item name`} required maxLength={255} className={inputClass(errors[`items.${index}.item_name`])} value={item.item_name} placeholder="Custom expense name" onChange={(event) => onUpdate(index, { item_name: event.target.value, ...(directCustom || item.is_custom ? { category_id: "", is_other: false, is_custom: true } : {}) })} /> : null}
                                    {errors[`items.${index}.item_name`] || errors[`items.${index}.custom_category_name`] ? <p className="mt-1 text-xs text-rose-600">{errors[`items.${index}.item_name`] || errors[`items.${index}.custom_category_name`]}</p> : null}
                                </td>
                                <td className="p-3 align-top"><input name={`items.${index}.description`} data-label={`Item ${index + 1}: Description`} maxLength={2000} value={item.description} className={inputClass()} placeholder="Optional description" onChange={(event) => onUpdate(index, { description: event.target.value })} /></td>
                                <td className="p-3 align-top"><input type="number" name={`items.${index}.quantity`} data-label={`Item ${index + 1}: Quantity`} placeholder="E.g. 1" required min="1" step="1" value={item.quantity} className={inputClass(errors[`items.${index}.quantity`])} onChange={(event) => onUpdate(index, { quantity: event.target.value })} /></td>
                                <td className="p-3 align-top"><input type="number" name={`items.${index}.unit_price`} data-expense-rate={index} data-label={`Item ${index + 1}: Unit price`} placeholder="E.g. 100" required min="0" step="0.01" value={item.unit_price || null} className={inputClass(errors[`items.${index}.unit_price`])} onChange={(event) => onUpdate(index, { unit_price: event.target.value })} />
                                {errors[`items.${index}.unit_price`] ? <p className="mt-1 text-xs text-rose-600">{errors[`items.${index}.unit_price`]}</p> : null}
                                </td>
                                <td className="p-3 text-right align-top font-semibold tabular-nums">{formatCurrency(Number(item.quantity || 0) * Number(item.unit_price || 0), form.currency)}</td>
                                <td className="p-3 align-top"><button type="button" title="Remove item" disabled={form.items.length === 1} onClick={() => onRemove(index)} className="rounded p-2 text-rose-600 disabled:opacity-30"><Trash2 size={16} /></button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="border-t border-slate-100 pt-3">
            <button type="button" title="Add another expense item" onClick={() => { onAdd(directCustom ? { is_custom: true } : {}); setActiveRow(form.items.length); if (directCustom) focusQuickItemField(form.items.length, true); else setOpenRow(form.items.length); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">
                <Plus size={16} /> Add More Item
            </button> </div>
        </section>
    );
}

function RequiredMark() {
    return <span className="text-rose-500" aria-hidden="true">*</span>;
}
