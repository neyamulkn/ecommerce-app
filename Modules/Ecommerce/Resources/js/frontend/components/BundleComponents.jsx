import { formatVariant } from "../../formatVariant";
import BundleItemImage from "./BundleItemImage";

export default function BundleComponents({ bundle, selections, onSelect }) {
    if (!bundle) return null;
    return (
        <section className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-bold">What's included ({bundle.components.length} products)</h2>
            <div className="mt-3 divide-y divide-slate-200">
                {bundle.components.map((component) => (
                    <div
                        key={component.id}
                        className="flex flex-wrap items-center gap-3 py-3 text-sm"
                    >
                        <BundleItemImage item={component} />
                        <span className="min-w-0 flex-1">
                            {component.title} <strong>× {component.quantity}</strong>
                        </span>
                        {component.variant_policy === "customer_choice" &&
                        component.variants.length ? (
                            <select
                                aria-label={`${component.title} variant`}
                                className="max-w-full rounded-lg border border-slate-200 bg-white px-3 py-2"
                                value={selections[component.id] || ""}
                                onChange={(event) => onSelect(component.id, event.target.value)}
                            >
                                {component.variants.map((variant) => (
                                    <option key={variant.id} value={variant.id}>
                                        {formatVariant(variant.combination) || variant.sku}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <span className="text-xs text-slate-500">
                                {formatVariant(component.variant) || component.sku}
                            </span>
                        )}
                    </div>
                ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">
                Sold as one package. Quantity changes apply to all included products.
            </p>
        </section>
    );
}
