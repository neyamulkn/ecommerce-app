import { ArrowLeft, CreditCard, History, Package, RotateCcw, ShoppingBag, Truck } from "lucide-react";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { titleCase } from "./detailHelpers";
import StatusBadge from "./StatusBadge";

export const orderDetailTabs = [
    { key: "overview", label: "Overview", icon: Package },
    { key: "fulfillment", label: "Fulfillment", icon: Truck },
    { key: "payments", label: "Payments", icon: CreditCard },
    { key: "returns", label: "Returns", icon: RotateCcw },
    { key: "timeline", label: "Timeline", icon: History },
];

export default function OrderDetailsShell({ order, activeTab, onTabChange, onBack, actions, children }) {
    return (
        <div className="min-h-screen space-y-5 bg-slate-50/70 p-4 md:p-6">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <header className="flex flex-col gap-4 p-4 md:p-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                        <button type="button" aria-label="Back to orders" onClick={onBack} className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50">
                            <ArrowLeft className="size-4" />
                        </button>
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><ShoppingBag className="size-5" /></span>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="break-all text-xl font-bold text-slate-950 md:text-2xl">{order.order_number}</h1>
                                <StatusBadge value={order.order_status} />
                                <StatusBadge value={order.payment_status} />
                            </div>
                            <p className="mt-1 text-sm text-slate-500">
                                {titleCase(order.sales_channel)} order · {order.placed_at ? formatDateTime(order.placed_at) : "Recently placed"}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">{actions}</div>
                </header>
                <nav className="overflow-x-auto border-t border-slate-200" aria-label="Order details sections">
                    <div className="flex min-w-max px-3">
                        {orderDetailTabs.map(({ key, label, icon: Icon }) => (
                            <button key={key} type="button" onClick={() => onTabChange(key)} className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${activeTab === key ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
                                <Icon className="size-4" /> {label}
                            </button>
                        ))}
                    </div>
                </nav>
            </section>
            {children}
        </div>
    );
}
