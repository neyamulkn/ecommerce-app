import { Trash2 } from "lucide-react";

const fieldClass = "h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm";

export default function BundleComponentEditor({ items, onChange, onRemove, mixMatch = false }) {
    return items.map((item, index) => (
        <div
            key={item.component_product_id}
            className={`grid items-center gap-3 rounded-lg border p-3 ${mixMatch ? "sm:grid-cols-[1fr_150px_190px_30px]" : "sm:grid-cols-[1fr_150px_190px_85px_30px]"}`}
        >
            <strong className="text-sm">{item.product?.title}</strong>
            <select
                aria-label="Variant policy"
                className={fieldClass}
                value={item.variant_policy}
                onChange={(event) => onChange(index, "variant_policy", event.target.value)}
            >
                <option value="fixed">Fixed variant</option>
                {item.product?.variants?.length > 0 && (
                    <option value="customer_choice">Customer chooses</option>
                )}
            </select>
            <select
                aria-label="Component variant"
                className={fieldClass}
                disabled={
                    item.variant_policy === "customer_choice" || !item.product?.variants?.length
                }
                value={item.component_variant_id || ""}
                onChange={(event) => onChange(index, "component_variant_id", event.target.value)}
            >
                {!item.product?.variants?.length && <option value="">Default</option>}
                {item.product?.variants?.map((variant) => (
                    <option key={variant.id} value={variant.id}>
                        {variant.sku}
                    </option>
                ))}
            </select>
            {!mixMatch && (
                <input
                    aria-label="Component quantity"
                    type="number"
                    min="1"
                    max="1000"
                    className={fieldClass}
                    value={item.quantity}
                    onChange={(event) => onChange(index, "quantity", event.target.value)}
                />
            )}
            <button
                type="button"
                aria-label="Remove component"
                onClick={() => onRemove(index)}
                className="text-red-500"
            >
                <Trash2 size={17} />
            </button>
        </div>
    ));
}
