const tabs = [
    { value: "", label: "All Orders", countKey: "total", badge: "bg-blue-600 text-white" },
    { value: "pending", label: "Pending", countKey: "pending", badge: "bg-amber-100 text-amber-700" },
    { value: "confirmed", label: "Confirmed", countKey: "confirmed", badge: "bg-blue-100 text-blue-700" },
    { value: "processing", label: "Processing", countKey: "processing", badge: "bg-violet-100 text-violet-700" },
    { value: "ready_to_ship", label: "Ready to Ship", countKey: "ready_to_ship", badge: "bg-amber-100 text-amber-700" },
    { value: "partially_shipped", label: "Partially Shipped", countKey: "partially_shipped", badge: "bg-sky-100 text-sky-700" },
    { value: "shipped", label: "Shipped", countKey: "shipped", badge: "bg-cyan-100 text-cyan-700" },
    { value: "completed", label: "Delivered", countKey: "delivered", badge: "bg-emerald-100 text-emerald-700" },
    { value: "returns", label: "Returns", countKey: "returns", badge: "bg-orange-100 text-orange-700" },
    { value: "cancelled", label: "Cancelled", countKey: "cancelled", badge: "bg-rose-100 text-rose-700" },
];

export default function OrderStatusTabs({ activeStatus, summary, onChange }) {
    return (
        <nav
            aria-label="Filter orders by status"
            className="overflow-x-auto border-b border-slate-200 pb-0"
        >
            <div className="flex min-w-max items-end gap-2">
                {tabs.map((tab) => {
                    const active = activeStatus === tab.value;

                    return (
                        <button
                            key={tab.value || "all"}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChange(tab.value)}
                            className={`flex h-11 items-center gap-2 rounded-t-lg border border-b-2 bg-white px-3 text-sm font-medium transition ${
                                active
                                    ? "border-blue-200 border-b-blue-600 text-blue-700 shadow-sm"
                                    : "border-slate-200 border-b-transparent text-slate-700 hover:border-slate-300 hover:border-b-slate-400 hover:text-slate-950"
                            }`}
                        >
                            {tab.label}
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tab.badge}`}>
                                {summary?.[tab.countKey] ?? 0}
                            </span>
                        </button>
                    );
                })}
            </div>
        </nav>
    );
}
