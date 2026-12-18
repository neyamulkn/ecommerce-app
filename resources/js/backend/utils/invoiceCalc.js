import {
    calculateCommercialLine,
    calculateCommercialTotals,
} from "@backend/utils/commercialCalc";

export function lineTotal(item) {
    return calculateCommercialLine(item).total;
}

export function calculateInvoiceTotals(
    items,
    {
        discountType,
        discountValue,
        taxType,
        taxValue,
        additionalCharge = 0,
        roundOff = 0,
    }
) {
    const totals = calculateCommercialTotals(items, additionalCharge, {
        discountType,
        discountValue,
        taxType,
        taxValue,
        roundOff,
    });

    return {
        ...totals,
        discountAmount: totals.discountAmount + totals.extraDiscount,
        taxAmount: totals.taxAmount + totals.extraTax,
    };
}
