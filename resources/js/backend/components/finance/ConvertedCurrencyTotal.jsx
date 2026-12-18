import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { convertToBusinessCurrency, formatBusinessAmount } from "@backend/utils/documentCurrency";

export default function ConvertedCurrencyTotal({ amount, currency, businessCurrency = getDefaultCurrencyCode(), exchangeRate }) {
    if (currency === businessCurrency || !(Number(exchangeRate) > 0) || !(Number(amount) > 0)) return null;

    return (
        <div className="flex items-center justify-between gap-4 text-xs text-slate-500">
            <span>Total in {businessCurrency}</span>
            <span className="font-medium tabular-nums">{formatBusinessAmount(convertToBusinessCurrency(amount, exchangeRate), businessCurrency)}</span>
        </div>
    );
}
