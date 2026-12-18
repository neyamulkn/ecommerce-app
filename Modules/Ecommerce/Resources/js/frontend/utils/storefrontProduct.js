export function productImageUrl(image) {
    if (typeof image === "string") return image;

    return image?.url || image?.full_url || image?.thumb_url || image?.path || "";
}

export function productPrice(product) {
    const resolvedPrice = finiteNumber(product?.pricing?.unit_price);
    if (resolvedPrice !== null) return resolvedPrice;

    const regularPrice = Number(product?.regular_price ?? 0);
    const salePrice = Number(product?.sale_price);

    return Number.isFinite(salePrice) && salePrice >= 0 && salePrice < regularPrice
        ? salePrice
        : regularPrice;
}

export function hasProductSale(product) {
    if (product?.pricing?.has_discount !== undefined) {
        return Boolean(product.pricing.has_discount);
    }

    const regularPrice = Number(product?.regular_price ?? 0);
    const salePrice = Number(product?.sale_price);

    return Number.isFinite(salePrice) && salePrice >= 0 && salePrice < regularPrice;
}

export function productPricingTiers(product, variant = null) {
    const defaultTiers = Array.isArray(product?.b2b_wholesale?.tiers)
        ? product.b2b_wholesale.tiers
        : [];
    const variantTiers = variant
        ? product?.b2b_wholesale?.variant_tiers?.[String(variant.id)]
        : null;

    return Array.isArray(variantTiers) ? variantTiers : defaultTiers;
}

export function resolveStorefrontPrice(product, variant = null, quantity = 1) {
    const priceSource = variant || product;
    const regularPrice = finiteNumber(priceSource?.regular_price) ?? 0;
    const salePrice = finiteNumber(priceSource?.sale_price);
    const hasStandardSale =
        salePrice !== null && salePrice >= 0 && salePrice < regularPrice;
    const standardUnitPrice = standardProductPrice(priceSource);
    const tiers = productPricingTiers(product, variant)
        .filter((tier) => Number(tier.unit_price) < standardUnitPrice)
        .sort((left, right) => Number(right.minimum_quantity) - Number(left.minimum_quantity));
    const activeTier = tiers.find((tier) => Number(quantity) >= Number(tier.minimum_quantity));
    const offer = variant
        ? product?.offer_variants?.[`variant_${variant.id}`] ||
          product?.offer_variants?.[String(variant.id)] ||
          null
        : product?.offer || null;
    const offerPrice = finiteNumber(offer?.unit_price);
    const eligibleOfferPrice =
        offerPrice !== null && offerPrice >= 0 && offerPrice < standardUnitPrice
            ? offerPrice
            : null;
    const tierPrice = finiteNumber(activeTier?.unit_price);
    const usesOffer =
        eligibleOfferPrice !== null && (tierPrice === null || eligibleOfferPrice < tierPrice);
    const serverPricing = variant
        ? product?.variant_pricing?.[`variant_${variant.id}`] ||
          product?.variant_pricing?.[String(variant.id)]
        : product?.pricing;
    const serverPrice = Number(quantity) === 1 ? finiteNumber(serverPricing?.unit_price) : null;
    const unitPrice =
        serverPrice ?? (usesOffer ? eligibleOfferPrice : (tierPrice ?? standardUnitPrice));
    const source =
        serverPrice !== null
            ? serverPricing?.source || "standard"
            : usesOffer
              ? "offer"
              : activeTier
                ? product?.b2b_wholesale?.source || "b2b"
                : "standard";
    const serverCompareAtPrice = finiteNumber(serverPricing?.compare_at_price);
    const fallbackCompareAtPrice =
        unitPrice < standardUnitPrice
            ? standardUnitPrice
            : hasStandardSale && unitPrice < regularPrice
              ? regularPrice
              : null;
    const compareAtPrice =
        serverCompareAtPrice !== null && serverCompareAtPrice > unitPrice
            ? serverCompareAtPrice
            : fallbackCompareAtPrice;

    return {
        unitPrice,
        standardUnitPrice,
        compareAtPrice,
        hasDiscount: compareAtPrice !== null && compareAtPrice > unitPrice,
        hasStandardSale,
        activeOffer: usesOffer || source === "offer" ? offer : null,
        activeTier: activeTier || null,
        tiers,
        source,
        ruleId:
            source === "offer"
                ? offer?.id || serverPricing?.rule_id || null
                : activeTier
                  ? product?.b2b_wholesale?.rule_id || null
                  : null,
    };
}

function standardProductPrice(product) {
    const regularPrice = Number(product?.regular_price ?? 0);
    const salePrice = Number(product?.sale_price);

    return Number.isFinite(salePrice) && salePrice >= 0 && salePrice < regularPrice
        ? salePrice
        : regularPrice;
}

function finiteNumber(value) {
    if (value === null || value === undefined || value === "") return null;

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

export function resolveStorefrontCurrency(frontendSettings) {
    return (
        frontendSettings?.currency ||
        frontendSettings?.settings?.default_currency ||
        frontendSettings?.site?.currency ||
        null
    );
}
