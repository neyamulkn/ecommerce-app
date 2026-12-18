export function formatPaymentMethod(method) {
    if (!method) return "-";

    return String(method)
        .replace(/[_-]+/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
