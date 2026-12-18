export function getPaymentDisplayStatus(payment) {
    if (payment?.status !== "completed") return payment?.status;

    if (payment.type === "refund") return "refund_completed";

    if (["payment", "deposit"].includes(payment.type)) {
        if (["partially_refunded", "refunded"].includes(payment.refund_status)) {
            return payment.refund_status;
        }

        return "paid";
    }

    return payment.status;
}
