const offerLabel = (offer, savingPercentage = 0) => {
    const customLabel = offer?.display?.badge_text
        || offer?.badge_text
        || offer?.badgeText
        || offer?.label;

    if (customLabel) {
        return customLabel;
    }

    const type = String(offer?.sale_mode || offer?.type || offer?.offer_type || "").toLowerCase();
    const prefix = type.includes("flash")
        ? "Flash deal"
        : type.includes("clearance")
            ? "Clearance"
            : "Offer";

    return savingPercentage > 0 ? `${savingPercentage}% off` : prefix;
};

export default function OfferBadge({
    offer,
    context = "card",
    savingPercentage,
    savingPercent,
    className = "",
}) {
    if (!offer) {
        return null;
    }

    const isVisible = offer?.display?.show_offer_badge
        ?? offer?.show_offer_badge
        ?? offer?.show_badge
        ?? offer?.showBadge
        ?? offer?.display_badge
        ?? true;
    const resolvedSavingPercentage = Number(savingPercentage ?? savingPercent ?? 0);
    const isAllowedInContext = context === "details"
        ? offer?.display?.show_on_product_details
            ?? offer?.show_on_product_details
            ?? true
        : offer?.display?.show_on_product_card
            ?? offer?.show_on_product_card
            ?? true;

    if (!isVisible || !isAllowedInContext) {
        return null;
    }

    return (
        <span
            className={`inline-flex items-center rounded-md bg-rose-500 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white ${className}`}
        >
            {offerLabel(offer, resolvedSavingPercentage)}
        </span>
    );
}

export { offerLabel };
