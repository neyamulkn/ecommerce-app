import { formatCurrency } from '@backend/utils/currencyFormat';

export default function ProfileFinancialAmount({ totals = [], field, fallback = 0, currency }) {
    if (!totals.length) return formatCurrency(fallback, currency);

    return totals.map((total) => (
        <span key={total.currency} className="block">
            {formatCurrency(total[field], total.currency, { showCode: totals.length > 1 })}
        </span>
    ));
}
