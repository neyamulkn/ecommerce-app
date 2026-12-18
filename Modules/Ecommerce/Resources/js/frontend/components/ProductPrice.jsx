import { formatCurrency } from "@/shared/utils/currencyFormat";

export default function ProductPrice({
    price,
    compareAtPrice = null,
    currency = null,
    className = "flex flex-wrap items-end gap-x-2 gap-y-1",
    priceClassName = "text-xl font-extrabold text-slate-950",
    compareClassName = "pb-0.5 text-sm text-slate-400 line-through",
}) {
    const current = finitePrice(price, 0);
    const compareAt = finitePrice(compareAtPrice);

    return (
        <div className={className}>
            <span className={priceClassName}>{formatCurrency(current, currency)}</span>
            {compareAt !== null && compareAt > current ? (
                <span className={compareClassName}>{formatCurrency(compareAt, currency)}</span>
            ) : null}
        </div>
    );
}

function finitePrice(value, fallback = null) {
    if (value === null || value === undefined || value === "") return fallback;

    const number = Number(value);

    return Number.isFinite(number) ? number : fallback;
}
