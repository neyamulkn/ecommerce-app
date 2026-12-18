import { formatCurrency } from "@backend/utils/currencyFormat";

export default function OfferProductRuleHint({ field, offer, source = null }) {
    if (!offer) return null;

    const stock = Number(source?.stock);
    const currentStock = Number.isFinite(stock) ? stock : 0;
    const quantityRule = offer.settings?.default_offer_quantity
        ? `Default: ${offer.settings.default_offer_quantity}.${source?.stock_tracked ? ` Regular stock: ${currentStock}.` : ""}`
        : source?.stock_tracked
          ? `Leave empty to use all ${currentStock} units from regular stock.`
          : "Leave empty to use regular product stock.";
    const backorderRule = source?.allow_backorders ? " Backorders allowed." : "";

    const text = {
        offer_price:
            offer.pricing_mode === "price_range"
                ? `Allowed price: ${formatCurrency(offer.minimum_offer_price)}–${formatCurrency(offer.maximum_offer_price)}. It must be below the current selling price.`
                : null,
        discount_percentage:
            offer.pricing_mode === "discount_range"
                ? `Allowed discount: ${offer.settings?.minimum_seller_discount_percent}%–${offer.settings?.maximum_seller_discount_percent}%.`
                : null,
        offer_quantity: `${quantityRule}${backorderRule}`,
        per_customer_limit: offer.settings?.per_customer_limit
            ? `Leave empty to use the offer-wide limit of ${offer.settings.per_customer_limit}. It cannot exceed this product’s offer quantity.`
            : "Optional. It cannot exceed this product’s offer quantity.",
    }[field];

    return text ? <p className="mt-1 text-xs leading-5 text-slate-500">{text}</p> : null;
}
