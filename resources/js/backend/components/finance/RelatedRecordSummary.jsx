import { formatCurrency } from "@backend/utils/currencyFormat";

export default function RelatedRecordSummary({ option, totalLabel = "Total" }) {
    const financial = (option?.raw || option)?.meta?.financial;
    if (!financial) return null;

    return (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-cGray400">
            <span>{totalLabel}: <span className="font-medium tabular-nums text-slate-700 dark:text-cGray200">{formatCurrency(financial.total, financial.currency)}</span></span>
        </div>
    );
}
