const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export function calculateCommercialLine(item) {
    const quantity = Math.max(0, Number(item.quantity || 0));
    const unitPrice = Math.max(0, Number(item.unit_price || 0));
    const subtotal = round2(quantity * unitPrice);
    const discountValue = Math.max(0, Number(item.discount_value || 0));
    const discountAmount =
        item.discount_type === "percentage"
            ? round2((subtotal * Math.min(discountValue, 100)) / 100)
            : round2(Math.min(discountValue, subtotal));
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxValue = Math.max(0, Number(item.tax_value || 0));
    const taxAmount =
        item.tax_type === "fixed" ? round2(taxValue) : round2((taxable * taxValue) / 100);

    return { subtotal, discountAmount, taxAmount, total: round2(taxable + taxAmount) };
}

export function calculateCommercialTotals(items, additionalCharge = 0, adjustments = {}) {
    const lines = items.map(calculateCommercialLine);
    const subtotal = round2(lines.reduce((sum, line) => sum + line.subtotal, 0));
    const discountAmount = round2(lines.reduce((sum, line) => sum + line.discountAmount, 0));
    const taxAmount = round2(lines.reduce((sum, line) => sum + line.taxAmount, 0));
    const charge = Math.max(0, round2(additionalCharge || 0));
    const lineTotal = round2(subtotal - discountAmount + taxAmount);
    const extraDiscountValue = Math.max(0, Number(adjustments.discountValue || 0));
    const extraDiscount =
        adjustments.discountType === "percentage"
            ? round2((lineTotal * Math.min(extraDiscountValue, 100)) / 100)
            : round2(Math.min(extraDiscountValue, lineTotal));
    const afterDiscount = Math.max(0, lineTotal - extraDiscount);
    const extraTaxValue = Math.max(0, Number(adjustments.taxValue || 0));
    const extraTax =
        adjustments.taxType === "percentage"
            ? round2((afterDiscount * extraTaxValue) / 100)
            : round2(extraTaxValue);
    const roundOff = Number(adjustments.roundOff || 0);

    return {
        subtotal,
        discountAmount,
        taxAmount,
        lineTotal,
        extraDiscount,
        extraTax,
        total: round2(Math.max(0, afterDiscount + extraTax + charge + roundOff)),
    };
}

export function validateCommercialItemDiscounts(items = []) {
    return items.flatMap((item, index) => {
        const value = Number(item.discount_value || 0);
        const subtotal = round2(
            Math.max(0, Number(item.quantity || 0)) *
            Math.max(0, Number(item.unit_price || 0))
        );

        if (item.discount_type === "percentage" && value > 100) {
            return [`Item ${index + 1}: Discount percentage cannot exceed 100%.`];
        }

        if (item.discount_type !== "percentage" && value > subtotal) {
            return [`Item ${index + 1}: Discount cannot exceed the item amount.`];
        }

        return [];
    });
}
