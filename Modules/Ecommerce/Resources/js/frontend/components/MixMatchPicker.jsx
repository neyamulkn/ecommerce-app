import { Minus, Plus } from "lucide-react";
import { formatVariant } from "../../formatVariant";
import { useState } from "react";
import { Link } from "react-router-dom";
import BundleItemImage from "./BundleItemImage";
import BundleProductQuickView from "./BundleProductQuickView";
import { formatCurrency } from "@/shared/utils/currencyFormat";
import BundleProductFilters from "./BundleProductFilters";
import { defaultBundleFilters, filterBundleChoices } from "./bundleProductFilterHelpers";
import LoadMoreButton from "@backend/components/pagination/ui/LoadMoreButton";

const PRODUCTS_PER_BATCH = 12;

export default function MixMatchPicker({ bundle, quantities, variants, onQuantity, onVariant, currency }) {
    const [filters, setFilters] = useState({ ...defaultBundleFilters });
    const [quickView, setQuickView] = useState(null);
    const [visibleLimit, setVisibleLimit] = useState(PRODUCTS_PER_BATCH);
    const selected = Object.values(quantities).reduce((sum, value) => sum + Number(value), 0);
    const choices = filterBundleChoices(bundle.choices || [], filters, quantities);
    const visibleChoices = choices.slice(0, visibleLimit);
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">Choose any {bundle.required_items} items</h2>
                <span
                    aria-live="polite"
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${selected === bundle.required_items ? "bg-green-100 text-green-800" : "bg-blue-100 text-blue-800"}`}
                >
                    {selected} / {bundle.required_items} selected
                </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
                {bundle.allow_repeated_items
                    ? "You can repeat a product using the same chosen variant."
                    : "Choose different products. Each product can be selected once."}
            </p>
            <BundleProductFilters choices={bundle.choices || []} filters={filters} onChange={(next) => {
                setFilters(next);
                setVisibleLimit(PRODUCTS_PER_BATCH);
            }} count={choices.length} shownCount={visibleChoices.length} currency={currency} />
            <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3 2xl:grid-cols-4">
                {visibleChoices.map((choice) => {
                    const quantity = Number(quantities[choice.id] || 0);
                    const variant = choice.variants?.find(
                        (option) => Number(option.id) === Number(variants[choice.id])
                    );
                    const available =
                        choice.manage_stock && !choice.allow_backorders
                            ? Number(variant?.stock ?? choice.available_quantity)
                            : bundle.required_items;
                    const limit = bundle.allow_repeated_items
                        ? Math.min(bundle.required_items, available)
                        : Math.min(1, available);
                    const chooseVariant = choice.variant_policy === "customer_choice" && choice.variants?.length > 0;
                    const canChoose = !choice.manage_stock || choice.allow_backorders || (chooseVariant
                        ? choice.variants.some((option) => Number(option.stock) > 0)
                        : available > 0);
                    const selectProduct = () => {
                        if (chooseVariant && !quantity) setQuickView(choice);
                        else onQuantity(choice.id, quantity + 1);
                    };
                    return (
                        <div
                            key={choice.id}
                            className={`min-w-0 rounded-xl border bg-white p-2 sm:p-3 ${quantity ? "border-blue-400 ring-1 ring-blue-100" : "border-slate-200"}`}
                        >
                            <div className="relative mb-3">
                                <button type="button" aria-label={`Quick view ${choice.title}`} onClick={() => setQuickView(choice)} className="block w-full rounded-xl focus-visible:outline-2 focus-visible:outline-blue-600"><BundleItemImage item={choice} className="aspect-[4/3] w-full" /></button>
                                <input type="checkbox" aria-label={`Select or deselect ${choice.title}`} checked={quantity > 0} disabled={!quantity && (selected >= bundle.required_items || !canChoose)} onChange={() => quantity ? onQuantity(choice.id, 0) : selectProduct()} className="absolute right-2 top-2 size-5 cursor-pointer accent-blue-600 disabled:cursor-not-allowed" />
                            </div>
                            <div className="min-w-0">
                                <div className="min-w-0">
                                    {choice.slug ? <Link to={`/products/${choice.slug}`} className="line-clamp-2 min-h-10 text-sm font-semibold hover:text-blue-600">{choice.title}</Link> : <p className="line-clamp-2 min-h-10 text-sm font-semibold">{choice.title}</p>}
                                    <p className="mt-1 text-xs text-slate-500">
                                        {available > 0
                                            ? formatVariant(variant?.combination || choice.variant)
                                            : "Out of stock"}
                                    </p>
                                    <p className="mt-2 text-xs font-semibold text-slate-700">From {formatCurrency(choice.unit_price, currency)}</p>
                                </div>
                                <div className="mt-3 flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        aria-label={`Remove ${choice.title}`}
                                        className="rounded-lg border p-2 disabled:opacity-30"
                                        disabled={!quantity}
                                        onClick={() => onQuantity(choice.id, quantity - 1)}
                                    >
                                        <Minus size={15} />
                                    </button>
                                    <span className="min-w-4 text-center text-sm font-bold">
                                        {quantity}
                                    </span>
                                    <button
                                        type="button"
                                        aria-label={`Select ${choice.title}`}
                                        className="rounded-lg bg-blue-600 p-2 text-white disabled:opacity-30"
                                        disabled={
                                            selected >= bundle.required_items || !canChoose || (quantity > 0 && quantity >= limit)
                                        }
                                        onClick={selectProduct}
                                    >
                                        <Plus size={15} />
                                    </button>
                                </div>
                            </div>
                            <button type="button" onClick={() => setQuickView(choice)} className="mt-3 min-h-9 w-full rounded-lg border border-slate-200 px-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">View Details</button>
                        </div>
                    );
                })}
            </div>
            {!choices.length && <p className="py-6 text-center text-sm text-slate-500">No products match your search.</p>}
            {visibleChoices.length < choices.length && <div className="mt-5">
                <LoadMoreButton loading={false} hasMore={true} loadMore={() => setVisibleLimit((current) => current + PRODUCTS_PER_BATCH)} />
            </div>}
            <p className="mt-3 text-xs text-slate-500">
                {selected === bundle.required_items
                    ? "Selection complete. Add the whole bundle to your cart."
                    : `Choose ${bundle.required_items - selected} more to continue.`}
            </p>
            {quickView && <BundleProductQuickView key={quickView.id} choice={quickView} variantId={variants[quickView.id]} quantity={Number(quantities[quickView.id] || 0)} remaining={bundle.required_items - selected} currency={currency} onClose={() => setQuickView(null)} onConfirm={(variantId) => {
                if (quickView.variant_policy === "customer_choice") onVariant(quickView.id, variantId);
                onQuantity(quickView.id, Math.max(1, Number(quantities[quickView.id] || 0)));
            }} />}
        </section>
    );
}
