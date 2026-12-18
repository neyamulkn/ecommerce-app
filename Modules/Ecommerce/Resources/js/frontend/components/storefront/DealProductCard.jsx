import { Check, Loader2, ShoppingCart } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useStoreText from "@frontend/hooks/useStoreText";
import useWishlist from "@frontend/hooks/useWishlist";

import ProductCardView from "../../../components/ProductCardView";
import { resolveProductCardSettings } from "../../../productCardSettings";
import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { claimedPercent, discountPercent } from "../../utils/storefrontDeals";
import { resolveStorefrontPrice } from "../../utils/storefrontProduct";

/** The admin's Product card settings, from the site settings the page already loaded (no extra request). */
export function useProductCardSettings() {
    return resolveProductCardSettings(useOptionalFrontendSettings()?.settings?.ecommerce?.product_card);
}

function QuickAdd({ product, className, iconOnly, text }) {
    const t = useStoreText();
    const [state, setState] = useState("idle");
    const needsChoice = Number(product?.variants_count || 0) > 0 || product?.product_structure === "bundle";
    const unavailable = product?.purchasable === false || product?.in_stock === false;

    if (needsChoice || unavailable) {
        const label = unavailable ? t("View details") : t("Select options");

        return (
            <Link to={`/products/${product.slug}`} className={className} aria-label={label}>
                {iconOnly ? <ShoppingCart size={15} /> : label}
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
    const label = state === "done" ? t("Added") : state === "error" ? t("Try again") : text;
    const icon = state === "busy" ? <Loader2 size={14} className="animate-spin" /> : state === "done" ? <Check size={14} /> : <ShoppingCart size={14} />;

    return (
        <button type="button" onClick={add} disabled={state === "busy"} aria-label={iconOnly ? label : undefined} className={`${className} disabled:opacity-70`}>
            {icon}
            {iconOnly ? null : label}
        </button>
    );
}

/**
 * Storefront product card. Its look follows Ecommerce settings → Product card.
 * "deal" (homepage flash deals) adds the claimed bar and a filled button.
 * `showStock` marks pages where low stock is worth telling (offer pages); the "always"/"never" setting overrides it.
 */
export default function DealProductCard({ product, currency = null, variant = "pick", badge = "", showStock = false }) {
    const t = useStoreText();
    const settings = useProductCardSettings();
    const { wished, toggle } = useWishlist("product", product.id);
    const pricing = resolveStorefrontPrice(product);
    const price = Number(pricing?.unitPrice || 0);
    const compareAt = Number(pricing?.compareAtPrice || 0);
    const percent = discountPercent(price, compareAt);
    const stock = Number(product?.stock_quantity || 0);
    const isDeal = variant === "deal";
    const claimed = claimedPercent(product);
    const showLowStock = settings.low_stock === "always" || (settings.low_stock === "offers" && showStock);
    const buttonText = settings.button_text?.trim() ? t(settings.button_text.trim()) : isDeal ? t("Quick Add") : t("Add to Cart");

    return (
        <ProductCardView
            product={product}
            currency={currency}
            settings={settings}
            t={t}
            price={price}
            compareAt={compareAt}
            percent={percent}
            badge={badge || (percent === 0 && product?.is_featured ? t("Best seller") : "")}
            stock={stock}
            showLowStock={!isDeal && showLowStock}
            wished={wished}
            onWish={toggle}
            buttonStyle={isDeal && settings.button_style !== "icon" ? "filled" : null}
            action={({ className, iconOnly }) => <QuickAdd product={product} className={className} iconOnly={iconOnly} text={buttonText} />}
            extra={isDeal ? (
                <div className="mt-2">
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-500" style={{ width: `${claimed}%` }} />
                    </div>
                    <p className="mt-1 truncate text-[11px] font-semibold text-rose-500">
                        {t("{percent}% claimed", { percent: claimed })}{stock > 0 && product.manage_stock ? ` · ${t("{count} left", { count: stock })}` : ""}
                    </p>
                </div>
            ) : null}
        />
    );
}

export function ProductCardSkeleton() {
    return (
        <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
            <div className="aspect-square rounded-lg bg-slate-100" />
            <div className="mt-3 h-3 w-full rounded bg-slate-100" />
            <div className="mt-1.5 h-3 w-2/3 rounded bg-slate-100" />
            <div className="mt-3 h-9 rounded-lg bg-slate-100" />
        </div>
    );
}
