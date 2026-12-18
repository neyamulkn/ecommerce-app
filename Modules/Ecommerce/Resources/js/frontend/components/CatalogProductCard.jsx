import { ArrowRight, ImageOff, PackageCheck, Star } from "lucide-react";
import { Link } from "react-router-dom";

import OfferBadge from "./OfferBadge";
import ProductPrice from "./ProductPrice";
import { resolveStorefrontPrice } from "../utils/storefrontProduct";

const firstValue = (...values) => values.find((value) => value !== null && value !== undefined && value !== "");

const productImage = (product) => firstValue(
    product?.primary_image_url,
    product?.thumbnail_url,
    product?.image_url,
    typeof product?.thumbnail === "string" ? product.thumbnail : null,
    product?.thumbnail?.url,
    product?.image?.url,
    product?.media?.[0]?.url,
);

const productRating = (product) => {
    const value = Number(firstValue(
        product?.rating_average,
        product?.average_rating,
        product?.reviews_avg_rating,
        product?.rating,
    ));

    return Number.isFinite(value) && value > 0 ? Math.min(value, 5) : null;
};

const reviewCount = (product) => Number(firstValue(
    product?.reviews_count,
    product?.review_count,
    product?.ratings_count,
    0,
));

const stockQuantity = (product) => Number(firstValue(
    product?.variant_stock,
    product?.available_stock,
    product?.stock_quantity,
    product?.stock,
    0,
));

function CatalogProductCard({ product, currency = null, variant = "default", className = "" }) {
    const pricing = resolveStorefrontPrice(product);
    const imageUrl = productImage(product);
    const rating = productRating(product);
    const ratingsTotal = reviewCount(product);
    const variantsCount = Number(product?.variants_count || 0);
    const hasVariants = variantsCount > 0;
    const stock = stockQuantity(product);
    const productName = product?.title || product?.name || "Untitled product";
    const tracksStock = Boolean(product?.track_stock || product?.manage_stock);
    const isOutOfStock = product?.in_stock === false
        || (tracksStock && stock <= 0 && !product?.allow_backorders);
    const compareAtPrice = Number(pricing?.compareAtPrice || 0);
    const unitPrice = Number(pricing?.unitPrice || 0);
    const savingPercentage = compareAtPrice > unitPrice && compareAtPrice > 0
        ? Math.round(((compareAtPrice - unitPrice) / compareAtPrice) * 100)
        : 0;
    const productUrl = `/products/${product?.slug || product?.id}`;
    const isCompact = variant === "minimal" || variant === "compact";

    return (
        <article
            className={`group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg ${className}`}
        >
            <Link
                to={productUrl}
                aria-label={`View ${productName}`}
                className="relative block aspect-[4/3] overflow-hidden bg-slate-100"
            >
                {imageUrl ? (
                    <img
                        src={imageUrl}
                        alt={product?.feature_image_alt || productName}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
                        <ImageOff className="h-8 w-8" aria-hidden="true" />
                        <span className="text-xs font-medium">Image coming soon</span>
                    </span>
                )}

                {pricing?.source === "offer" ? (
                    <OfferBadge
                        offer={pricing.activeOffer}
                        savingPercentage={savingPercentage}
                        className="absolute left-3 top-3 max-w-[calc(100%-1.5rem)] shadow-sm"
                    />
                ) : savingPercentage > 0 ? (
                    <span className="absolute left-3 top-3 rounded-md bg-rose-500 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
                        {savingPercentage}% off
                    </span>
                ) : null}
            </Link>

            <div className={`flex flex-1 flex-col ${isCompact ? "p-3.5" : "p-4"}`}>
                <Link
                    to={productUrl}
                    className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900 transition hover:text-blue-600"
                >
                    {productName}
                </Link>

                {rating ? (
                    <div className="mt-2 flex items-center gap-1.5 text-xs">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                        <span className="font-semibold text-slate-700">{rating.toFixed(1)}</span>
                        {ratingsTotal > 0 ? <span className="text-slate-400">({ratingsTotal})</span> : null}
                    </div>
                ) : null}

                <div className="mt-2.5">
                    <ProductPrice
                        price={unitPrice}
                        compareAtPrice={compareAtPrice > unitPrice ? compareAtPrice : null}
                        currency={currency}
                        className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
                        priceClassName="text-lg font-bold text-slate-950"
                        compareClassName="text-xs text-slate-400 line-through"
                    />
                </div>

                <div className="mt-2 min-h-6">
                    {hasVariants ? (
                        <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700">
                            {variantsCount} {variantsCount === 1 ? "option" : "options"}
                        </span>
                    ) : isOutOfStock ? (
                        <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-600">
                            Out of stock
                        </span>
                    ) : stock > 0 && stock <= 10 ? (
                        <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700">
                            Only {stock} left
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                            <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Available
                        </span>
                    )}
                </div>

                <Link
                    to={productUrl}
                    className={`mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition ${
                        isOutOfStock
                            ? "bg-slate-100 text-slate-500 hover:bg-slate-200"
                            : "bg-slate-900 text-white hover:bg-blue-600"
                    }`}
                >
                    {product?.product_structure === "bundle" ? "View bundle" : hasVariants ? "Choose options" : "View product"}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
            </div>
        </article>
    );
}

export { CatalogProductCard };
export default CatalogProductCard;
