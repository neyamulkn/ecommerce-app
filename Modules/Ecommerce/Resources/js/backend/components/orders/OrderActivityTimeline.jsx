import { Clock3 } from "lucide-react";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatOrderActivityText } from "./orderStatus";

const titleCase = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function OrderActivityTimeline({ items = [] }) {
    if (!items.length) return null;

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
                <Clock3 className="size-5 text-blue-600" />
                <div>
                    <h2 className="font-bold text-slate-900">Order history</h2>
                    <p className="text-xs text-slate-500">
                        A permanent record of order status changes.
                    </p>
                </div>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                    <article
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                        <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-bold text-slate-800">
                                {formatOrderActivityText(item.title || titleCase(item.type), item.group)}
                            </p>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                                {titleCase(item.source || "system")}
                            </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                            {formatDateTime(item.created_at)}
                        </p>
                        {item.description && (
                            <p className="mt-2 text-xs text-slate-600">
                                {formatOrderActivityText(item.description, item.group)}
                            </p>
                        )}
                        <p className="mt-2 text-xs text-slate-500">
                            {item.changed_by ? `By ${item.changed_by}` : "Automated update"}
                        </p>
                    </article>
                ))}
            </div>
        </section>
    );
}
