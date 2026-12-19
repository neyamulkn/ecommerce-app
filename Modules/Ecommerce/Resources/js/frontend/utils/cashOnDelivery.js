import { formatCurrency } from "@/shared/utils/currencyFormat";

/** Why cash on delivery cannot be used, in the visitor's language: the API sends the phrase and its values. */
export const codReasonText = (t, reason, currency) =>
    reason
        ? t(reason.text, {
              ...reason.values,
              ...(reason.values?.amount !== undefined
                  ? { amount: formatCurrency(reason.values.amount, currency) }
                  : {}),
          })
        : "";

/** A method the customer can pick now. */
export const isUsableMethod = (method) => !method.cod || method.cod.available;
