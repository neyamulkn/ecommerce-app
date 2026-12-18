export default function OfferAvailability({
    offer,
    className = "text-xs font-semibold text-slate-500",
}) {
    const remaining = finiteQuantity(offer?.remaining_quantity);
    const perOrder = finiteQuantity(offer?.max_quantity_per_order);

    if (remaining !== null) {
        return <span className={className}>{remaining} left at this offer price</span>;
    }

    if (perOrder !== null && perOrder > 0) {
        return <span className={className}>Offer applies to {perOrder} per order</span>;
    }

    return null;
}

function finiteQuantity(value) {
    if (value === null || value === undefined || value === "") return null;

    const number = Number(value);

    return Number.isFinite(number) && number >= 0 ? Math.floor(number) : null;
}
