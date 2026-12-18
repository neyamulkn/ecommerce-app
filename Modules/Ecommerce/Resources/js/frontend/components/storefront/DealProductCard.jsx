import { Check, Heart, ImageOff, Loader2, ShoppingCart, Star } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import useStoreText from "@frontend/hooks/useStoreText";
import useWishlist from "@frontend/hooks/useWishlist";
import { formatCurrency } from "@/shared/utils/currencyFormat";

import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { claimedPercent, discountPercent } from "../../utils/storefrontDeals";
import { resolveStorefrontPrice } from "../../utils/storefrontProduct";

function Rating({ product }) {
    const rating = Number(product?.rating_average || 0);
    if (!rating) return <div className="h-4" />;

    return (
        <div className="flex items-center gap-1 text-[11px] text-slate-500">
            <span className="flex text-amber-400">
                {[1, 2, 3, 4, 5].map((value) => (
                    <Star key={value} size={11} className={value <= Math.round(rating) ? "fill-amber-400" : "fill-slate-200 text-slate-200"} />
                ))}
            </span>
            <span className="font-semibold text-slate-700">{rating.toFixed(1)}</span>
            <span>({product.reviews_count})</span>
        </div>
    );
}

function QuickAdd({ product, highlight }) {
    const t = useStoreText();
    const [state, setState] = useState("idle");
    const needsChoice = Number(product?.variants_count || 0) > 0 || product?.product_structure === "bundle";
    const unavailable = product?.purchasable === false || product?.in_stock === false;
    const base = "mt-2.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition active:scale-95 sm:mt-3 sm:gap-2 sm:text-xs";
    const style = highlight
        ? "bg-[var(--theme-primary,#2563eb)] text-white hover:opacity-90"
        : "border border-slate-200 bg-white text-slate-800 hover:border-[var(--theme-primary,#2563eb)] hover:text-[var(--theme-primary,#2563eb)]";

    if (needsChoice || unavailable) {
        return (
            <Link to={`/products/${product.slug}`} className={`${base} ${style}`}>
                {unavailable ? t("View details") : t("Select options")}
            </Link>
        );
    }

    const add = async () => {
        setState("busy");
        try {
            await ecommerceStorefrontService.addToCart({ product_id: product.id, quantity: 1 });
            window.dispatchEvent(new CustomEvent("ecommerce:cart-updated", { detail: { added: true } }));
            setState("done");
            window.setTimeout(() => setState("idle"), 1800);
        } catch {
            setState("error");
            window.setTimeout(() => setState("idle"), 2500);
        }
    };

    return (
        <button type="button" onClick={add} disabled={state === "busy"} className={`${base} ${style} disabled:opacity-70`}>
            {state === "busy" ? <Loader2 size={14} className="animate-spin" /> : state === "done" ? <Check size={14} /> : <ShoppingCart size={14} />}
            {state === "done" ? t("Added") : state === "error" ? t("Try again") : highlight ? t("Quick Add") : t("Add to Cart")}
        </button>
    );
}

/**
 * Product card for homepage sections. "deal" shows how much of the deal is claimed and a filled button;
 * "pick" shows stock or savings and an outlined button.
 */
export default function DealProductCard({ product, currency = null, variant = "pick", badge = "" }) {
    const t = useStoreText();
    const { wished, toggle } = useWishlist("product", product.id);
    const pricing = resolveStorefrontPrice(product);
    const price = Number(pricing?.unitPrice || 0);
    const compareAt = Number(pricing?.compareAtPrice || 0);
    const percent = discountPercent(price, compareAt);
    const stock = Number(product?.stock_quantity || 0);
    const url = `/products/${product.slug}`;
    const label = badge || (percent > 0 ? `-${percent}%` : product?.is_featured ? t("Best seller") : "");
    const isDeal = variant === "deal";
    const claimed = claimedPercent(product);

    return (
        <article className="group relative flex h-full min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-2.5 transition duration-200 sm:p-3 lg:hover:-translate-y-0.5 lg:hover:border-slate-300 lg:hover:shadow-[0_12px_24px_-4px_rgba(15,23,42,0.1)]">
            <Link to={url} className="relative block aspect-square overflow-hidden rounded-lg bg-slate-50" aria-label={product.title}>
                {product.thumbnail ? (
                    <img src={product.thumbnail} alt={product.feature_image_alt || product.title} loading="lazy" decoding="async"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                ) : (
                    <span className="grid h-full place-items-center text-slate-300"><ImageOff size={28} /></span>
                )}
                {label ? (
                    <span className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white ${percent > 0 ? "bg-rose-500" : "bg-slate-900"}`}>
                        {label}
                    </span>
                ) : null}
            </Link>
            <button type="button" onClick={toggle} aria-pressed={wished} aria-label={wished ? t("Remove from wishlist") : t("Save to wishlist")}
                className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-slate-500 shadow-sm active:scale-90 hover:text-rose-500 sm:right-5 sm:top-5">
                <Heart size={15} className={wished ? "fill-rose-500 text-rose-500" : ""} />
            </button>

            <div className="mt-2.5 flex flex-1 flex-col sm:mt-3">
                <span className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {product.category?.name || product.brand || "\u00a0"}
                </span>
                <Link to={url} className="mt-1 line-clamp-2 min-h-9 text-[12.5px] font-semibold leading-[18px] text-slate-900 sm:text-[13px] hover:text-[var(--theme-primary,#2563eb)]">
                    {product.title}
                </Link>
                <div className="mt-1.5"><Rating product={product} /></div>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[15px] font-extrabold text-slate-950 sm:text-base">{formatCurrency(price, currency)}</span>
                    {compareAt > price ? <span className="text-xs text-slate-400 line-through">{formatCurrency(compareAt, currency)}</span> : null}
                </div>

                {isDeal ? (
                    <div className="mt-2">
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-500" style={{ width: `${claimed}%` }} />
                        </div>
                        <p className="mt-1 truncate text-[11px] font-semibold text-rose-500">{t("{percent}% claimed", { percent: claimed })}{stock > 0 && product.manage_stock ? ` · ${t("{count} left", { count: stock })}` : ""}</p>
                    </div>
                ) : (
                    <p className="mt-1.5 truncate text-[11px] font-semibold">
                        {product.manage_stock && stock > 0 && stock <= 15
                            ? <span className="text-amber-600">{t("Only {count} left in stock", { count: stock })}</span>
                            : compareAt > price
                                ? <span className="text-emerald-600">{t("You save {amount}", { amount: formatCurrency(compareAt - price, currency) })}</span>
                                : <span className="text-slate-400">{t("In stock")}</span>}
                    </p>
                )}
                <div className="mt-auto"><QuickAdd product={product} highlight={isDeal} /></div>
            </div>
        </article>
    );
}

export function ProductCardSkeleton() {
    return (
        <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
            <div className="aspect-square rounded-lg bg-slate-100" />
            <div className="mt-3 h-2.5 w-1/3 rounded bg-slate-100" />
            <div className="mt-2 h-3 w-full rounded bg-slate-100" />
            <div className="mt-1.5 h-3 w-2/3 rounded bg-slate-100" />
            <div className="mt-3 h-9 rounded-lg bg-slate-100" />
        </div>
    );
}
