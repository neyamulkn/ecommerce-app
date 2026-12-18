import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

export default function CurrencyBadge({ currency = getDefaultCurrencyCode(), label = "Business Currency" }) {
    return (
        <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-right dark:border-cDarkCharcoal dark:bg-cDarkBody">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-700 dark:text-cGray200">{currency}</p>
        </div>
    );
}
