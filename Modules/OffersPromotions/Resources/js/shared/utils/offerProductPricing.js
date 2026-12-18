import { formatCurrency } from "@backend/utils/currencyFormat";

const priceRangeMessage = (offer) =>
    `Please enter a price between ${formatCurrency(offer.minimum_offer_price)} and ${formatCurrency(offer.maximum_offer_price)}.`;

const discountRangeMessage = (offer) =>
    `Please enter a discount between ${offer.settings?.minimum_seller_discount_percent}% and ${offer.settings?.maximum_seller_discount_percent}%.`;

export function currentUnitPrice(source) {
    if (!source) return null;
    const regular = Number(source.regular_price);
    const sale = source.sale_price == null ? null : Number(source.sale_price);
    return sale !== null && sale < regular ? sale : regular;
}

export function pricePreview(offer, source, entry) {
    const current = currentUnitPrice(source);
    if (!offer || !current || offer.pricing_mode === "automatic") return null;

    let price;
    if (offer.pricing_mode === "fixed_price") {
        price = Number(offer.fixed_offer_price);
    } else if (offer.pricing_mode === "price_range") {
        if (entry.offer_price === "") return null;
        price = Number(entry.offer_price);
    } else {
        if (entry.discount_percentage === "") return null;
        price = Math.round(current * (1 - Number(entry.discount_percentage) / 100) * 100) / 100;
    }

    if (!Number.isFinite(price) || price <= 0 || price >= current) {
        return { error: `Enter a price below ${formatCurrency(current)}.` };
    }
    if (
        offer.pricing_mode === "price_range" &&
        (price < Number(offer.minimum_offer_price) || price > Number(offer.maximum_offer_price))
    ) {
        return { error: priceRangeMessage(offer) };
    }
    if (
        offer.pricing_mode === "discount_range" &&
        (Number(entry.discount_percentage) <
            Number(offer.settings?.minimum_seller_discount_percent) ||
            Number(entry.discount_percentage) >
                Number(offer.settings?.maximum_seller_discount_percent))
    ) {
        return { error: discountRangeMessage(offer) };
    }
    if (
        Number(offer.settings?.minimum_discount_percent) > 0 &&
        ((current - price) / current) * 100 + 0.0001 <
            Number(offer.settings.minimum_discount_percent)
    ) {
        return {
            error: `Use at least ${offer.settings.minimum_discount_percent}% discount.`,
        };
    }
    if (
        Number(offer.settings?.maximum_price_cap) > 0 &&
        price > Number(offer.settings.maximum_price_cap)
    ) {
        return {
            error: `Enter ${formatCurrency(offer.settings.maximum_price_cap)} or less.`,
        };
    }

    return { price, saving: current - price };
}

export function validateOfferProductEntry(offer, source, entry) {
    if (!offer || !source) return {};

    const errors = {};
    const preview = pricePreview(offer, source, entry);

    if (offer.pricing_mode === "price_range" && entry.offer_price === "") {
        errors.offer_price = priceRangeMessage(offer);
    } else if (offer.pricing_mode === "discount_range" && entry.discount_percentage === "") {
        errors.discount_percentage = discountRangeMessage(offer);
    } else if (preview?.error) {
        errors[offer.pricing_mode === "discount_range" ? "discount_percentage" : "offer_price"] =
            preview.error;
    }

    const positiveIntegerError = (value, label) => {
        if (value === "" || value === null || value === undefined) return null;
        const number = Number(value);
        return Number.isInteger(number) && number > 0
            ? null
            : `${label} must be a positive whole number.`;
    };

    const quantityError = positiveIntegerError(entry.offer_quantity, "Offer quantity");
    const customerError = positiveIntegerError(entry.per_customer_limit, "Per-customer limit");
    if (quantityError) errors.offer_quantity = quantityError;
    if (customerError) errors.per_customer_limit = customerError;

    if (
        !quantityError &&
        !customerError &&
        entry.offer_quantity !== "" &&
        entry.per_customer_limit !== "" &&
        Number(entry.per_customer_limit) > Number(entry.offer_quantity)
    ) {
        errors.per_customer_limit = "Per-customer limit cannot exceed offer quantity.";
    }

    return errors;
}
