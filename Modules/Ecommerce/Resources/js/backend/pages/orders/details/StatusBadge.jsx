import { statusTone, titleCase } from "./detailHelpers";

export default function StatusBadge({ value }) {
    return (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone[value] || "bg-slate-100 text-slate-700"}`}>
            {titleCase(value === "completed" ? "delivered" : value)}
        </span>
    );
}
