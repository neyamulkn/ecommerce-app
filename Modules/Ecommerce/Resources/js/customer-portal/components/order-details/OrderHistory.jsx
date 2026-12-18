import { Clock3 } from "lucide-react";
import { formatDateTime } from "@frontend/utils/frontendDateTimeFormat";

export default function OrderHistory({ items = [] }) {
    if (!items.length) return null;

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 font-bold text-slate-900">
                <Clock3 size={19} className="text-blue-600" /> Order history
            </h3>
            <div className="mt-5 space-y-4">
                {items.map((item, index) => (
                    <div key={item.id} className="relative flex gap-3">
                        {index < items.length - 1 && (
                            <span className="absolute bottom-[-18px] left-[5px] top-4 w-px bg-slate-200" />
                        )}
                        <span className="mt-1.5 size-3 shrink-0 rounded-full border-2 border-blue-600 bg-white" />
                        <div>
                            <p className="text-sm font-semibold text-slate-800">
                                {customerFacingText(item.title, item.group)}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                                {formatDateTime(item.created_at)}
                            </p>
                            {item.description && (
                                <p className="mt-1 text-xs text-slate-600">
                                    {customerFacingText(item.description, item.group)}
                                </p>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

const customerFacingText = (value, group) =>
    group === "order_status" ? String(value || "").replace(/\bCompleted\b/g, "Delivered") : value;
