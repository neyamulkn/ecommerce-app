export const statusTone = {
    pending: "bg-amber-100 text-amber-800",
    confirmed: "bg-blue-100 text-blue-700",
    processing: "bg-violet-100 text-violet-700",
    ready_to_ship: "bg-amber-100 text-amber-800",
    partially_shipped: "bg-sky-100 text-sky-700",
    partially_returned: "bg-orange-100 text-orange-700",
    shipped: "bg-cyan-100 text-cyan-700",
    completed: "bg-emerald-100 text-emerald-700",
    cancelled: "bg-rose-100 text-rose-700",
    returned: "bg-slate-200 text-slate-700",
    unpaid: "bg-amber-100 text-amber-800",
    partial: "bg-sky-100 text-sky-700",
    paid: "bg-emerald-100 text-emerald-700",
    refunded: "bg-slate-200 text-slate-700",
    awaiting_payment: "bg-slate-100 text-slate-700",
    pending_review: "bg-amber-100 text-amber-800",
    verified: "bg-emerald-100 text-emerald-700",
    rejected: "bg-rose-100 text-rose-700",
};

export const titleCase = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export const firstError = (error, fallback) =>
    Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
    error.response?.data?.message ||
    fallback;
