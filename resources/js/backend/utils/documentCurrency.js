import { formatCurrency, getDefaultCurrencyCode, resolveCurrencyFormat } from "@backend/utils/currencyFormat";

export function conversionRate(value, businessCurrency = getDefaultCurrencyCode(), options = []) {
    if (value === businessCurrency) return 1;
    const selected = options.find((option) => (option.value || option.code) === value);
    const business = options.find((option) => (option.value || option.code) === businessCurrency);
    if (selected?.reference_currency === "USD") {
        const selectedReference = value === "USD" ? 1 : Number(selected.reference_rate ?? (selected.rate_currency ? null : selected.exchange_rate));
        const businessReference = businessCurrency === "USD" ? 1 : Number(business?.reference_rate ?? (business?.rate_currency ? null : business?.exchange_rate));
        return selectedReference > 0 && businessReference > 0
            ? Math.round(businessReference / selectedReference * 100000000) / 100000000 : "";
    }
    return selected?.exchange_rate || "";
}

export function convertToBusinessCurrency(amount, rate) {
    return Math.round((Number(amount) * Number(rate) + Number.EPSILON) * 100) / 100;
}

/** Keep ledger cents visible even when the currency's general display uses whole numbers. */
export function formatBusinessAmount(amount, currency) {
    return formatCurrency(amount, currency, {
        decimal_places: Math.max(2, resolveCurrencyFormat(currency).decimal_places),
    });
}

/** Apply server-projected document amounts while retaining IDs, source links and labels. */
export function customerDocument(record) {
    if (!record?.document_values) return record;
    const { items, payments, ...values } = record.document_values;
    return {
        ...record,
        ...values,
        items: (record.items || []).map((item) => ({ ...item, ...items?.find((value) => value.id === item.id) })),
        payments: (record.payments || []).map((payment) => ({
            ...payment,
            currency: values.currency,
            amount: Number(payment.amount) / Number(record.currency_snapshot?.rate || 1),
            ...payments?.find((value) => value.id === payment.id),
        })),
    };
}
