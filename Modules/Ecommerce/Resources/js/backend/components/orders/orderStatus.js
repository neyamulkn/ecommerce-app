const orderStatusLabels = {
    completed: "Delivered",
};

export const formatOrderStatus = (value) =>
    orderStatusLabels[value] ||
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export const formatOrderActivityText = (value, group) =>
    group === "order_status" ? String(value || "").replace(/\bCompleted\b/g, "Delivered") : value;
