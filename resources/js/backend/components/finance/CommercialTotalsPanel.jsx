import ConvertedCurrencyTotal from "@backend/components/finance/ConvertedCurrencyTotal";
import {
    formatCurrency,
    getDefaultCurrencyCode,
    resolveCurrencyFormat,
} from "@backend/utils/currencyFormat";


export default function CommercialTotalsPanel({
    totals,
    additionalCharge,
    adjustments = null,
    showRoundOff = true,
    currency = getDefaultCurrencyCode(),
    businessCurrency = getDefaultCurrencyCode(),
    exchangeRate,
    onAdditionalChargeChange,
    onAdjustmentChange,
}) {
    const currencySymbol = resolveCurrencyFormat(currency).symbol;

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-bold text-slate-900">Pricing Summary</h3>
            <div className="mt-4 space-y-3 text-sm">
                <SummaryRow label="Subtotal" value={formatCurrency(totals.subtotal, currency)} />
                {totals.discountAmount > 0 ? (
                    <SummaryRow
                        label="Item Discounts"
                        value={`- ${formatCurrency(totals.discountAmount, currency)}`}
                    />
                ) : null}
                {adjustments ? (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                        <AdjustmentRow
                            label="Additional Discount"
                            type={adjustments.discount_type}
                            value={adjustments.discount_value}
                            currencySymbol={currencySymbol}
                            onTypeChange={(value) => onAdjustmentChange("discount_type", value)}
                            onValueChange={(value) => onAdjustmentChange("discount_value", value)}
                        />
                        <AdjustmentRow
                            label="Tax"
                            type={adjustments.tax_type}
                            value={adjustments.tax_value}
                            currencySymbol={currencySymbol}
                            onTypeChange={(value) => onAdjustmentChange("tax_type", value)}
                            onValueChange={(value) => onAdjustmentChange("tax_value", value)}
                        />
                    </div>
                ) : null}
                <label className="flex items-center justify-between gap-4">
                    <span className="text-slate-500">Additional Charge</span>
                    <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="w-36 rounded-md border border-slate-200 px-2 py-1.5 text-right"
                        value={additionalCharge}
                        onChange={(event) => onAdditionalChargeChange(event.target.value)}
                    />
                </label>
                {adjustments && showRoundOff ? (
                    <label className="flex items-center justify-between gap-4">
                        <span className="text-slate-500">Round Off</span>
                        <input
                            type="number"
                            step="0.01"
                            className="w-36 rounded-md border border-slate-200 px-2 py-1.5 text-right"
                            value={adjustments.round_off}
                            onChange={(event) =>
                                onAdjustmentChange("round_off", event.target.value)
                            }
                        />
                    </label>
                ) : null}
                <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-lg font-bold">
                    <span>Total</span>
                    <span>{formatCurrency(totals.total, currency)}</span>
                </div>
                <ConvertedCurrencyTotal amount={totals.total} currency={currency} businessCurrency={businessCurrency} exchangeRate={exchangeRate} />
            </div>
        </section>
    );
}

function AdjustmentRow({
    label,
    type,
    value,
    currencySymbol,
    onTypeChange,
    onValueChange,
}) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">{label}</span>
            <div className="flex w-36">
                <select
                    className="w-12 rounded-l-md border border-slate-200 bg-slate-50 px-1 text-xs"
                    value={type}
                    onChange={(event) => onTypeChange(event.target.value)}
                >
                    <option value="fixed">{currencySymbol}</option>
                    <option value="percentage">%</option>
                </select>
                <input
                    type="number"
                    min="0"
                    max={type === "percentage" ? 100 : undefined}
                    step="0.01"
                    className="min-w-0 flex-1 rounded-r-md border border-l-0 border-slate-200 px-2 py-1.5 text-right"
                    value={value}
                    onChange={(event) => onValueChange(event.target.value)}
                />

            </div>
        </div>
    );
}

function SummaryRow({ label, value }) {
    return (
        <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500">{label}</span>
            <span className="font-medium text-slate-800">{value}</span>
        </div>
    );
}
