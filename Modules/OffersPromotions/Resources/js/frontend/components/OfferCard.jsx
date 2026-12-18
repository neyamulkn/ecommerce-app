import { ArrowRight, Clock3, ShoppingBag } from "lucide-react";
import DOMPurify from "dompurify";
import { Link } from "react-router-dom";
import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import { formatCurrency } from "@/shared/utils/currencyFormat";

const modeStyles = {
  standard: "from-blue-600 to-indigo-700",
  flash: "from-rose-500 to-orange-500",
  clearance: "from-violet-600 to-fuchsia-600",
};

export default function OfferCard({
  offer,
  showDescription = true,
  showCountdown = true,
}) {
  const frontendSettings = useOptionalFrontendSettings();
  const currency =
    frontendSettings?.currencyCode ||
    frontendSettings?.site?.currency ||
    "USD";
  const gradient = modeStyles[offer.sale_mode] || "from-slate-700 to-slate-900";
  const discount = discountLabel(offer, currency);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <div
        className={`relative min-h-40 overflow-hidden bg-gradient-to-br ${gradient} p-5 text-white`}
      >
        <div className="absolute -right-8 -top-10 size-32 rounded-full bg-white/10" />
        <div className="absolute -bottom-12 -left-8 size-36 rounded-full bg-black/10" />
        {offer.show_offer_badge ? (
          <span className="relative inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
            {offer.badge_text || offer.benefit_label || "Special offer"}
          </span>
        ) : null}
        <p className="relative mt-7 text-3xl font-black tracking-tight">
          {discount}
        </p>
        {Number(offer.minimum_purchase) > 0 ? (
          <p className="relative mt-1 text-xs font-medium text-white/80">
            Minimum spend {money(offer.minimum_purchase, currency)}
          </p>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700">
          {offer.name}
        </h3>
        {showDescription && offer.description ? (
          <p
            className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600"
            dangerouslySetInnerHTML={{
              __html: DOMPurify.sanitize(offer.description, {
                ALLOWED_TAGS: [],
                ALLOWED_ATTR: [],
              }),
            }}
          />
        ) : null}
        {offer.account_required ? (
          <p className="mt-2 text-xs font-semibold text-blue-700">
            Customer account required for this discount
          </p>
        ) : null}
        <div className="mt-auto pt-5">
          {showCountdown &&
          offer.sale_mode === "flash" &&
          offer.countdown &&
          offer.ends_at ? (
            <p className="mb-4 flex items-center gap-2 text-xs font-semibold text-amber-700">
              <Clock3 size={15} /> {remainingLabel(offer.ends_at)}
            </p>
          ) : null}
          <Link
            to={offer.href || `/offers/${offer.slug}`}
            className="inline-flex items-center gap-2 text-sm font-bold text-blue-600 hover:text-blue-800"
          >
            <ShoppingBag size={17} /> Shop offer <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function discountLabel(offer, currency) {
  if (offer.benefit_type === "bundle_price" && offer.bundle_price) {
    return `${Number(offer.bundle_product_count)} products for ${money(offer.bundle_price, currency)}`;
  }
  if (offer.pricing_mode === "fixed_price") {
    return `Offer price ${money(offer.fixed_offer_price, currency)}`;
  }
  if (offer.pricing_mode === "price_range") {
    return `${money(offer.minimum_offer_price, currency)}–${money(offer.maximum_offer_price, currency)}`;
  }
  if (offer.pricing_mode === "discount_range") {
    return `${Number(offer.minimum_seller_discount_percent)}–${Number(offer.maximum_seller_discount_percent)}% off`;
  }
  const value = Number(offer.discount_value || 0);
  if (offer.discount_type === "percentage")
    return `${value.toLocaleString()}% off`;
  return `${money(value, currency)} off`;
}

function money(value, currency) {
  return formatCurrency(value, currency, { symbol: Boolean(currency) });
}

function remainingLabel(value) {
  const milliseconds = new Date(value).getTime() - Date.now();
  if (milliseconds <= 0) return "Ending soon";
  const hours = Math.ceil(milliseconds / 3_600_000);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} left`;
  const days = Math.ceil(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} left`;
}
