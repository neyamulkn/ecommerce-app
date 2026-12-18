import { Trash2 } from "lucide-react";

import { formatCurrency, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { lineTotal } from "@backend/utils/invoiceCalc";

function cellInputClass(error) {
    return `w-full rounded-md border px-2 py-2 text-sm outline-none focus:ring-2 ${error ? "border-rose-300 focus:ring-rose-500/20" : "border-slate-200 focus:ring-cPrimary500/20"}`;
}

export default function InvoiceItemRow({ item, index, errors = {}, currency = getDefaultCurrencyCode(), readOnly = false, active = false, canRemove = true, onChange, onFocus, onRemove }) {
    const set = (field, value) => onChange?.({ ...item, [field]: value });
    const error = (field) => {
        const messages = errors[`items.${index}.${field}`];
        return Array.isArray(messages) ? messages[0] : messages;
    };

    if (readOnly) {
        const total = item.total !== undefined && item.total !== null ? Number(item.total) : lineTotal(item);

        return (
            <tr>
                <td className="px-4 py-3 font-medium text-slate-900">{item.title}</td>
                <td className="px-4 py-3 text-slate-600">{item.description || "-"}</td>
                <td className="px-4 py-3 text-slate-600">{Number(item.quantity || 0).toLocaleString()}</td>
                <td className="px-4 py-3 text-slate-600">{formatCurrency(item.unit_price, currency)}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {formatCurrency(total, currency)}
                </td>
            </tr>
        );
    }

    return (
        <tr className={active ? "bg-cPrimary50/30" : ""} onFocus={onFocus}>
            <td className="px-3 py-2">
                <input
                    name={`items.${index}.title`}
                    data-label={`Item ${index + 1}: Item name`}
                    required
                    maxLength={255}
                    value={item.title || ""}
                    className={cellInputClass(error("title"))}
                    placeholder="Item name"
                    onChange={(event) => set("title", event.target.value)}
                />
                {error("title") ? <p className="mt-1 text-xs text-rose-600">{error("title")}</p> : null}
            </td>
            <td className="px-3 py-2">
                <input
                    name={`items.${index}.description`}
                    data-label={`Item ${index + 1}: Description`}
                    maxLength={2000}
                    value={item.description || ""}
                    className={cellInputClass(error("description"))}
                    placeholder="Description"
                    onChange={(event) => set("description", event.target.value)}
                />
                {error("description") ? <p className="mt-1 text-xs text-rose-600">{error("description")}</p> : null}
            </td>
            <td className="px-3 py-2">
                <input
                    type="number"
                    name={`items.${index}.quantity`}
                    data-label={`Item ${index + 1}: Quantity`}
                    required
                    min="1"
                    step="1"
                    value={item.quantity ?? 1}
                    className={cellInputClass(error("quantity"))}
                    placeholder="E.g. 1"
                    onChange={(event) => set("quantity", event.target.value)}
                />
                {error("quantity") ? <p className="mt-1 text-xs text-rose-600">{error("quantity")}</p> : null}
            </td>
            <td className="px-3 py-2">
                <input
                    type="number"
                    name={`items.${index}.unit_price`}
                    data-invoice-unit-price={index}
                    data-label={`Item ${index + 1}: Unit price`}
                    required
                    min="0"
                    step="1"
                    value={item.unit_price ?? ""}
                    placeholder="E.g. 100"
                    className={cellInputClass(error("unit_price"))}
                    onChange={(event) => set("unit_price", event.target.value)}
                />
                {error("unit_price") ? <p className="mt-1 text-xs text-rose-600">{error("unit_price")}</p> : null}
            </td>
            <td className="px-3 py-2 text-right font-semibold text-slate-900">
                {formatCurrency(lineTotal(item), currency)}
            </td>
            <td className="px-3 py-2 text-center">
                <button
                    type="button"
                    disabled={!canRemove}
                    onClick={onRemove}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-rose-500 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
                    title="Remove item"
                >
                    <Trash2 size={16} />
                </button>
            </td>
        </tr>
    );
}
