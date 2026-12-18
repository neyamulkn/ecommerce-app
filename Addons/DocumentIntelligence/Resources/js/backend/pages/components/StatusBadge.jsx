export default function StatusBadge({ status }) {
    const toneClass = {
        completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
        reviewed: "bg-blue-50 text-blue-700 border-blue-200",
        processing: "bg-amber-50 text-amber-700 border-amber-200",
        pending: "bg-slate-50 text-slate-600 border-slate-200",
        failed: "bg-red-50 text-red-700 border-red-200",
    }[status] || "bg-slate-50 text-slate-600 border-slate-200";

    return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${toneClass}`}>{status}</span>;
}
