import { formatCurrency } from "@backend/utils/currencyFormat";

const scopeLabels = {
  all: "All products",
  products: "Selected products",
  categories: "Selected categories",
  collections: "Selected collections",
};

const customerLabels = {
  everyone: "Everyone (including guests)",
  registered: "Signed-in customers",
  customers: "Selected customers",
  audiences: "Saved customer audiences",
  custom: "Custom customer conditions",
};

function pricingSummary(form) {
  const settings = form.settings || {};

  if (form.benefit_type === "buy_x_get_y") {
    return `Buy ${settings.buy_quantity || "?"}, get ${settings.reward_quantity || "?"} ${rewardDiscountSummary(settings)}`;
  }
  if (form.benefit_type === "cross_sell") {
    return `Buy qualifying products and get selected products ${rewardDiscountSummary(settings)}`;
  }
  if (form.benefit_type === "free_gift") {
    return `${settings.gift_quantity || 1} selected gift item(s) free`;
  }
  if (form.benefit_type === "free_shipping") {
    return settings.shipping_benefit === "capped"
      ? `Shipping discount up to ${formatCurrency(settings.maximum_shipping_discount)}`
      : "Full free shipping";
  }
  if (form.benefit_type === "cashback") {
    const value =
      settings.cashback_type === "percentage"
        ? `${settings.cashback_value || "?"}%`
        : formatCurrency(settings.cashback_value);
    const maximum = settings.maximum_cashback
      ? `, maximum ${formatCurrency(settings.maximum_cashback)}`
      : "";
    return `${value} cashback${maximum}`;
  }
  if (form.benefit_type === "tiered_discount") {
    const tiers = Array.isArray(settings.tiers) ? settings.tiers : [];
    if (!tiers.length) return "Add quantity discount tiers";
    return tiers
      .map((tier) =>
        form.discount_type === "percentage"
          ? `${tier.minimum_quantity || "?"}+ items: ${tier.value || "?"}% off`
          : `${tier.minimum_quantity || "?"}+ items: ${formatCurrency(tier.value)} off`,
      )
      .join("; ");
  }
  if (form.benefit_type === "quantity_discount") {
    return `Buy ${settings.minimum_quantity || "?"}+ items and get ${discountSummary(form)}`;
  }
  if (form.benefit_type === "spend_save") {
    return `Spend ${formatCurrency(form.minimum_purchase)} and get ${discountSummary(form)}`;
  }
  if (form.benefit_type === "bundle_price" && settings.bundle_price !== "") {
    return `Bundle price ${formatCurrency(settings.bundle_price)}`;
  }
  if (form.pricing_mode === "fixed_price") {
    return `Fixed offer price ${formatCurrency(form.fixed_offer_price)}`;
  }
  if (form.pricing_mode === "price_range") {
    return `Product price: ${formatCurrency(form.minimum_offer_price)}–${formatCurrency(form.maximum_offer_price)}`;
  }
  if (form.pricing_mode === "discount_range") {
    return `Product discount: ${settings.minimum_seller_discount_percent || "?"}%–${settings.maximum_seller_discount_percent || "?"}%`;
  }

  return discountSummary(form);
}

function discountSummary(form) {
  return form.discount_type === "percentage"
    ? `${form.discount_value || "?"}% off`
    : `${formatCurrency(form.discount_value)} off`;
}

function rewardDiscountSummary(settings) {
  if (
    settings.reward_discount_type === "percentage" &&
    Number(settings.reward_discount_value) === 100
  ) {
    return "free";
  }

  return settings.reward_discount_type === "fixed"
    ? `${formatCurrency(settings.reward_discount_value)} off`
    : `${settings.reward_discount_value || "?"}% off`;
}

function targetSummary(form) {
  if (form.product_scope === "products" && form.participation_required) {
    return "Add selected products after saving";
  }

  const key = {
    products: "product_ids",
    categories: "category_ids",
    collections: "collection_ids",
  }[form.product_scope];

  if (!key) {
    const excluded = form.targets.excluded_product_ids.length;
    return excluded
      ? `All products, except ${excluded} selected`
      : "All products";
  }

  return `${scopeLabels[form.product_scope]} (${form.targets[key].length})`;
}

function customerSummary(form) {
  const key = { customers: "customer_ids", audiences: "audience_ids" }[
    form.customer_scope
  ];

  return key
    ? `${customerLabels[form.customer_scope]} (${form.targets[key].length})`
    : customerLabels[form.customer_scope] || "Not selected";
}

export default function OfferFormPreview({ form, typeLabel }) {
  const rows = [
    ["Offer", form.name || "Unnamed offer"],
    ["Benefit", typeLabel || "Not selected"],
    ["Benefit summary", pricingSummary(form)],
    ["Products", targetSummary(form)],
    [
      "Product setup",
      form.participation_required ||
      ["price_range", "discount_range"].includes(form.pricing_mode)
        ? "Add products individually after saving"
        : "Automatically apply to matching products",
    ],
    ["Customers", customerSummary(form)],
    ["Starts", form.starts_at || "Choose a start time"],
    ["Ends", form.ends_at || "No end time"],
    [
      "Coupons",
      form.allow_coupons ? "Allowed" : "Not allowed on offer-priced items",
    ],
  ];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="font-semibold text-slate-900">Review offer</h2>
      <p className="mt-1 text-sm text-slate-500">
        Check the rules before saving. Final product prices are validated when
        products are added and at checkout.
      </p>
      <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {label}
            </dt>
            <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {form.participation_required ? (
        <p className="mt-5 rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">
          Add and approve products after saving. The offer stays hidden until
          you activate it.
        </p>
      ) : null}
      {form.customer_scope !== "everyone" ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Customer-restricted offers do not appear on the public offer list.
          Share the offer link with eligible customers.
        </p>
      ) : null}
    </section>
  );
}
