import ConvertedCurrencyTotal from "@backend/components/finance/ConvertedCurrencyTotal";
import { formatCurrency as money, getDefaultCurrencyCode, resolveCurrencyFormat } from "@backend/utils/currencyFormat";
import { calculateInvoiceTotals } from "@backend/utils/invoiceCalc";

function inputClass(hasError = false) {
    return `w-20 rounded-md border px-3 py-2 text-right text-sm outline-none focus:z-10 focus:ring-2 ${
        hasError
            ? "border-rose-300 focus:ring-rose-500/20"
            : "border-slate-200 focus:ring-cPrimary500/20"
    }`;
}

function adjustmentInputClass(hasError = false) {
    return `w-20 rounded-l-md border border-r-0 px-3 py-2 text-right text-sm outline-none focus:z-10 focus:ring-2 ${
        hasError
            ? "border-rose-300 focus:ring-rose-500/20"
            : "border-slate-300 focus:ring-cPrimary500/20"
    }`;
}

const adjustmentTypeClass = "w-18 shrink-0 rounded-r-md border border-slate-300 bg-white px-2 py-2 text-sm font-medium text-slate-700 outline-none focus:z-10 focus:ring-2 focus:ring-cPrimary500/20";

export default function InvoiceTotalsPanel({ items, totals, calculatedTotals = null, currency = getDefaultCurrencyCode(), businessCurrency = getDefaultCurrencyCode(), exchangeRate, readOnly = false, summary = null, fullWidth = false, variant = "invoice", onChange }) {
    const { discount_type: discountType, discount_value: discountValue, tax_type: taxType, tax_value: taxValue, additional_charge: additionalCharge, round_off: roundOff } = totals;
    const currencySymbol = resolveCurrencyFormat(currency).symbol;

    const preview = calculatedTotals || calculateInvoiceTotals(items, {
            discountType,
            discountValue,
            taxType,
            taxValue,
            additionalCharge,
            roundOff,
        });

    const set = (field, value) => onChange?.(field, value);
    const wrapperClass = fullWidth ? "w-full space-y-3" : "ml-auto w-full max-w-md space-y-3";
    const rawDiscountAmount = discountType === "percentage"
        ? (preview.lineTotal * Number(discountValue || 0)) / 100
        : Number(discountValue || 0);
    const discountExceedsSubtotal = (discountType === "percentage" && Number(discountValue || 0) > 100)
        || rawDiscountAmount > preview.lineTotal;

    if (summary) {
        return (
            <div className={`${wrapperClass} rounded-lg border border-slate-200 bg-slate-50 p-5 text-sm`}>
                <Row label="Subtotal" value={money(summary.subtotal, currency)} />
                <Row label="Discount" value={money(summary.discount, currency)} />
                <Row label="Tax" value={money(summary.tax, currency)} />
                {Number(summary.serviceFee || 0) ? <Row label="Service Fee" value={money(summary.serviceFee, currency)} /> : null}
                {Number(summary.additionalCharge || 0) ? <Row label="Additional Charge" value={money(summary.additionalCharge, currency)} /> : null}
                <div className="flex justify-end border-t border-slate-200 pt-3">
                    <span className="font-bold text-slate-900">Grand Total</span>
                    <span className="font-bold text-slate-900">{money(summary.total, currency)}</span>
                </div>
                <Row label="Paid" value={<span className="text-emerald-600">{money(summary.paidAmount, currency)}</span>} />
                <div className="flex justify-between border-t border-slate-200 pt-3 text-lg">
                    <span className="font-bold text-slate-900">Due</span>
                    <span className="font-bold text-rose-600">{money(summary.dueAmount, currency)}</span>
                </div>
            </div>
        );
    }

    if (variant === "expense" && !readOnly) {
        return (
            <div className={`${wrapperClass} rounded-lg border border-slate-200 bg-slate-50 p-5 text-right text-sm`}>
                <Row label="Subtotal" value={money(preview.subtotal, currency)} />

                <AdjustmentRow
                    name="tax_value"
                    label="Tax"
                    type={taxType}
                    value={taxValue}
                    amount={`+${money(preview.taxAmount, currency)}`}
                    currency={currency}
                    hasError={false}
                    onTypeChange={(value) => set("tax_type", value)}
                    onValueChange={(value) => set("tax_value", value)}
                />

                <div className="flex justify-between border-t border-slate-200 pt-3 text-lg">
                    <span className="font-bold text-slate-900">Grand Total</span>
                    <span className="font-bold text-emerald-700">{money(preview.total, currency)}</span>
                </div>
            </div>
        );
    }

    return (
        <div className={`${wrapperClass} text-right rounded-lg border border-slate-200 bg-slate-50 p-5 text-sm`}>
            <Row label="Subtotal" value={money(preview.subtotal, currency)} />
            {preview.discountAmount - preview.extraDiscount > 0 ? (
                <Row
                    label="Item Discounts"
                    value={`- ${money(preview.discountAmount - preview.extraDiscount, currency)}`}
                />
            ) : null}

            {readOnly ? (
                Number(preview.extraDiscount || 0) ? (
                    <Row label={`Additional Discount (${discountType === "percentage" ? `${discountValue}%` : "fixed"})`} value={`- ${money(preview.extraDiscount, currency)}`} />
                ) : null
            ) : (
                <AdjustmentRow
                    name="discount_value"
                    label="Additional Discount"
                    type={discountType}
                    value={discountValue}
                    amount={`-${money(preview.extraDiscount, currency)}`}
                    currency={currency}
                    hasError={discountExceedsSubtotal}
                    max={discountType === "percentage" ? 100 : preview.lineTotal}
                    onTypeChange={(value) => set("discount_type", value)}
                    onValueChange={(value) => set("discount_value", value)}
                />
            )}
            {readOnly ? null : discountExceedsSubtotal ? (
                <p className="text-right text-xs font-medium text-rose-600">
                    {discountType === "percentage" ? "Discount cannot exceed 100%." : "Discount cannot exceed the item total."}
                </p>
            ) : null}

            {readOnly ? (
                <Row label={`Tax (${taxType === "percentage" ? `${taxValue}%` : "fixed"})`} value={`+ ${money(preview.taxAmount, currency)}`} />
            ) : (
                <AdjustmentRow
                    name="tax_value"
                    label="Tax"
                    type={taxType}
                    value={taxValue}
                    amount={`+${money(preview.taxAmount, currency)}`}
                    currency={currency}
                    onTypeChange={(value) => set("tax_type", value)}
                    onValueChange={(value) => set("tax_value", value)}
                />
            )}

            {readOnly ? (
                <Row label="Additional Charge" value={money(additionalCharge, currency)} />
            ) : (
                <div className="flex justify-end gap-2 text-right">
                    <label className="font-medium text-slate-500">
                        Additional Charge:
                        +{currencySymbol} <input type="number" name="additional_charge" min="0" step="0.01" value={additionalCharge ?? 0} className={inputClass()} onChange={(event) => set("additional_charge", event.target.value)} />
                    </label>
                </div>
            )}

            <div className="flex justify-between border-t border-slate-200 pt-3 text-lg">
                <span className="font-bold text-slate-900">Grand Total</span>
                <span className="font-bold text-emerald-700">{money(preview.total, currency)}</span>
            </div>
            <ConvertedCurrencyTotal amount={preview.total} currency={currency} businessCurrency={businessCurrency} exchangeRate={exchangeRate} />

        </div>
    );
}

function AdjustmentRow({ name, label, type, value, amount, currency, hasError = false, max, onTypeChange, onValueChange }) {
    const currencySymbol = resolveCurrencyFormat(currency).symbol;

    return (
        <div className="flex justify-end items-center gap-3 border-t border-slate-200 pt-3 text-left">
            <label htmlFor={`invoice-${label.toLowerCase()}-value`} className="font-medium text-slate-500">
                {label} :
            </label>
            <div className="flex justify-end min-w-0">
                <input
                    id={`invoice-${label.toLowerCase()}-value`}
                    type="number"
                    name={name}
                    required
                    min="0"
                    max={max}
                    step="0.01"
                    value={value ?? 0}
                    className={adjustmentInputClass(hasError)}
                    aria-invalid={hasError}
                    onChange={(event) => onValueChange(event.target.value)}
                />
                <select
                    key={`${name}-${type || "fixed"}`}
                    name={name?.replace(/_value$/, "_type")}
                    required
                    defaultValue={type || "fixed"}
                    className={adjustmentTypeClass}
                    aria-label={`${label} type`}
                    title={`Choose ${label.toLowerCase()} type`}
                    onChange={(event) => onTypeChange(event.target.value)}
                >
                    <option value="fixed">{currencySymbol}</option>
                    <option value="percentage">%</option>
                </select>
            </div>
            <span className="text-right font-semibold tabular-nums text-slate-700">{amount}</span>
        </div>
    );
}

function Row({ label, value }) {
    return (
        <div className="flex justify-end gap-3 text-right">
            <span className="text-slate-700">{label} : </span>
            <span className="font-semibold text-slate-700">{value}</span>
        </div>
    );
}
