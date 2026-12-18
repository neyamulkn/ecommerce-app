import { Heart, ImageOff, Star } from "lucide-react";
import { Link } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import { CARD_IMAGE_SIZES, CARD_IMAGE_WIDTHS, responsiveImageProps } from "@/shared/responsiveImage";

// Literal class names (Tailwind only keeps classes it can read in the source).
const RATIO = { square: "aspect-square", portrait: "aspect-[4/5]", landscape: "aspect-[4/3]" };
const CARD_CORNERS = { sharp: "rounded-none", rounded: "rounded-xl", soft: "rounded-3xl" };
const IMAGE_CORNERS = { sharp: "rounded-none", rounded: "rounded-lg", soft: "rounded-2xl" };
const SURFACE = {
    border: "border border-slate-200 bg-white p-2.5 sm:p-3",
    shadow: "border border-transparent bg-white p-2.5 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.18)] sm:p-3",
    plain: "border border-transparent",
};
const HOVER = {
    lift: "lg:hover:-translate-y-0.5 lg:hover:shadow-[0_12px_24px_-4px_rgba(15,23,42,0.12)]",
    zoom: "",
    none: "",
};
const BUTTON = {
    filled: "bg-[var(--theme-primary,#2563eb)] text-white hover:opacity-90",
    outline: "border border-slate-200 bg-white text-slate-800 hover:border-[var(--theme-primary,#2563eb)] hover:text-[var(--theme-primary,#2563eb)]",
};

function Rating({ rating, count, showCount }) {
    if (!rating) return null;

    return (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
            <span className="flex">
                {[1, 2, 3, 4, 5].map((value) => (
                    <Star key={value} size={11} className={value <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"} />
                ))}
            </span>
            <span className="font-semibold text-slate-700">{rating.toFixed(1)}</span>
            {showCount ? <span>({count})</span> : null}
        </div>
    );
}

/**
 * How a product card looks, driven by the admin's Product card settings. Pure: no requests and no app context,
 * so the storefront and the admin live preview render the very same card.
 *
 * - `price`, `compareAt`, `percent`, `stock` are resolved by the caller.
 * - `t(text, values)` translates; `wished`/`onWish` drive the heart.
 * - `action({ className, iconOnly })` renders the button (Add to cart, Select options…); `actionLabel` is its text.
 * - `showLowStock` is the caller's decision for this page (offer pages, or the "always" setting).
 * - `extra` is shown under the price (e.g. the flash deal progress bar).
 */
export default function ProductCardView({
    product, currency, settings, t, price, compareAt = 0, percent = 0, badge = "", stock = 0,
    showLowStock = false, wished = false, onWish = null, action = null, extra = null, buttonStyle = null,
}) {
    const url = `/products/${product.slug}`;
    const corners = settings.corners in CARD_CORNERS ? settings.corners : "rounded";
    const style = buttonStyle || settings.button_style;
    const iconOnly = style === "icon";
    const label = badge || (settings.show_discount_badge && percent > 0 ? `-${percent}%` : "");
    const rating = Number(product?.rating_average || 0);
    const lowStock = showLowStock && product?.manage_stock && stock > 0 && stock <= 15;
    const button = action && settings.show_add_to_cart
        ? action({
            iconOnly,
            className: iconOnly
                ? `grid size-9 shrink-0 place-items-center rounded-full transition active:scale-90 ${BUTTON.filled}`
                : `mt-2.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition active:scale-95 sm:mt-3 sm:gap-2 sm:text-xs ${BUTTON[style] || BUTTON.outline}`,
        })
        : null;

    return (
        <article className={`group relative flex h-full min-w-0 flex-col transition duration-200 ${CARD_CORNERS[corners]} ${SURFACE[settings.surface] || SURFACE.border} ${HOVER[settings.hover] || ""}`}>
            <Link to={url} className={`relative block overflow-hidden bg-slate-50 ${RATIO[settings.image_ratio] || RATIO.square} ${IMAGE_CORNERS[corners]}`} aria-label={product.title}>
                {product.thumbnail ? (
                    <img alt={product.feature_image_alt || product.title} loading="lazy" decoding="async"
                        {...responsiveImageProps(product.thumbnail, { sizes: CARD_IMAGE_SIZES, widths: CARD_IMAGE_WIDTHS })}
                        className={`h-full w-full transition duration-300 ${settings.image_fit === "contain" ? "object-contain p-2" : "object-cover"} ${settings.hover === "zoom" ? "group-hover:scale-105" : ""}`} />
                ) : (
                    <span className="grid h-full place-items-center text-slate-300"><ImageOff size={28} /></span>
                )}
                {label ? (
                    <span className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white ${percent > 0 ? "bg-rose-500" : "bg-slate-900"}`}>
                        {label}
                    </span>
                ) : null}
            </Link>
            {settings.show_wishlist && onWish ? (
                <button type="button" onClick={onWish} aria-pressed={wished} aria-label={wished ? t("Remove from wishlist") : t("Save to wishlist")}
                    className={`absolute grid h-8 w-8 place-items-center rounded-full bg-white/90 text-slate-500 shadow-sm active:scale-90 hover:text-rose-500 ${settings.surface === "plain" ? "right-2 top-2" : "right-4 top-4 sm:right-5 sm:top-5"}`}>
                    <Heart size={15} className={wished ? "fill-rose-500 text-rose-500" : ""} />
                </button>
            ) : null}

            <div className="mt-2.5 flex flex-1 flex-col sm:mt-3">
                {settings.show_brand && product.brand ? (
                    <span className="mb-1 truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">{product.brand}</span>
                ) : null}
                <Link to={url} className={`text-[12.5px] font-semibold leading-[18px] text-slate-900 sm:text-[13px] hover:text-[var(--theme-primary,#2563eb)] ${Number(settings.title_lines) === 1 ? "line-clamp-1" : "line-clamp-2 min-h-9"}`}>
                    {product.title}
                </Link>
                {settings.show_rating ? <Rating rating={rating} count={product.reviews_count} showCount={settings.show_review_count} /> : null}
                <div className="mt-2 flex items-end justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                        <span className="text-[15px] font-extrabold text-slate-950 sm:text-base">{formatCurrency(price, currency)}</span>
                        {settings.show_compare_price && compareAt > price ? (
                            <span className="text-xs text-slate-400 line-through">{formatCurrency(compareAt, currency)}</span>
                        ) : null}
                    </div>
                    {iconOnly ? button : null}
                </div>
                {settings.show_savings && compareAt > price ? (
                    <p className="mt-1 truncate text-[11px] font-semibold text-emerald-600">{t("You save {amount}", { amount: formatCurrency(compareAt - price, currency) })}</p>
                ) : null}
                {extra}
                {lowStock ? (
                    <p className="mt-1.5 truncate text-[11px] font-semibold text-amber-600">{t("Only {count} left in stock", { count: stock })}</p>
                ) : null}
                {!iconOnly && button ? <div className="mt-auto">{button}</div> : null}
            </div>
        </article>
    );
}
