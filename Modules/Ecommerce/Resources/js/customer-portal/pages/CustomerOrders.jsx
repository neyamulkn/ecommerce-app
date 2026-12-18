import { useEffect, useRef, useState } from "react";
import {
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock3,
    PackageCheck,
    ShoppingBag,
} from "lucide-react";
import { Link } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import { formatDate } from "@frontend/utils/frontendDateTimeFormat";

import { customerOrderService } from "../services/customerOrderService";

const statusLabels = {
    pending: "Pending review",
    confirmed: "Confirmed",
    processing: "Processing",
    ready_to_ship: "Ready to ship",
    partially_shipped: "Partially shipped",
    partially_returned: "Partially returned",
    shipped: "Shipped",
    completed: "Delivered",
    cancelled: "Cancelled",
    returned: "Returned",
};

export default function CustomerOrders() {
    const [orders, setOrders] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, summary: {} });
    const [status, setStatus] = useState("");
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const summaryLoaded = useRef(false);

    useEffect(() => {
        setLoading(true);
        setError("");
        customerOrderService
            .list({
                page,
                order_status: status || undefined,
                per_page: 10,
                include_summary: summaryLoaded.current ? undefined : 1,
            })
            .then((response) => {
                setOrders(response.items || []);
                setMeta((current) => ({ ...current, ...(response.meta || {}) }));
                if (response.meta?.summary) summaryLoaded.current = true;
            })
            .catch(() => setError("Your orders could not be loaded. Please try again."))
            .finally(() => setLoading(false));
    }, [page, status]);

    const changeStatus = (value) => {
        setStatus(value);
        setPage(1);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-950">My orders</h2>
                    <p className="mt-1 text-sm text-slate-500">
                        Review purchases and follow their latest progress.
                    </p>
                </div>
                <select
                    value={status}
                    onChange={(event) => changeStatus(event.target.value)}
                    className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500"
                >
                    <option value="">All orders</option>
                    {Object.entries(statusLabels).map(([value, label]) => (
                        <option key={value} value={value}>
                            {label}
                        </option>
                    ))}
                </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
                <SummaryCard
                    icon={ShoppingBag}
                    label="Total orders"
                    value={meta.summary?.total || 0}
                    tone="blue"
                />
                <SummaryCard
                    icon={Clock3}
                    label="In progress"
                    value={meta.summary?.active || 0}
                    tone="amber"
                />
                <SummaryCard
                    icon={PackageCheck}
                    label="Completed"
                    value={meta.summary?.completed || 0}
                    tone="emerald"
                />
            </div>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {loading ? (
                    <OrderSkeleton />
                ) : error ? (
                    <div className="p-8 text-center text-sm text-rose-600">{error}</div>
                ) : orders.length === 0 ? (
                    <div className="px-6 py-16 text-center">
                        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                            <ShoppingBag size={25} />
                        </span>
                        <h3 className="mt-4 font-bold text-slate-900">No orders found</h3>
                        <p className="mt-1 text-sm text-slate-500">
                            Your matching purchases will appear here.
                        </p>
                        <a
                            href="/products"
                            className="mt-5 inline-flex rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white"
                        >
                            Browse products
                        </a>
                    </div>
                ) : (
                    <>
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="px-5 py-3.5">Order</th>
                                        <th className="px-5 py-3.5">Date</th>
                                        <th className="px-5 py-3.5">Total</th>
                                        <th className="px-5 py-3.5">Status</th>
                                        <th className="px-5 py-3.5 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {orders.map((order) => (
                                        <OrderRow key={order.id} order={order} />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="divide-y divide-slate-100 md:hidden">
                            {orders.map((order) => (
                                <OrderCard key={order.id} order={order} />
                            ))}
                        </div>
                    </>
                )}
                {!loading && meta.last_page > 1 ? (
                    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
                        <span className="text-xs font-medium text-slate-500">
                            Page {meta.current_page} of {meta.last_page}
                        </span>
                        <div className="flex gap-2">
                            <PageButton
                                disabled={meta.current_page <= 1}
                                onClick={() => setPage((value) => value - 1)}
                                icon={ChevronLeft}
                                title="Previous page"
                            />
                            <PageButton
                                disabled={meta.current_page >= meta.last_page}
                                onClick={() => setPage((value) => value + 1)}
                                icon={ChevronRight}
                                title="Next page"
                            />
                        </div>
                    </div>
                ) : null}
            </section>
        </div>
    );
}

const money = (value, currency) => formatCurrency(value, currency);
const date = (value) => (value ? formatDate(value) : "—");
const statusClass = (status) =>
    ["completed", "delivered"].includes(status)
        ? "bg-emerald-50 text-emerald-700"
        : status === "returned"
          ? "bg-slate-100 text-slate-700"
          : status === "partially_returned"
            ? "bg-orange-50 text-orange-700"
        : status === "cancelled"
          ? "bg-rose-50 text-rose-700"
          : ["pending", "ready_to_ship"].includes(status)
            ? "bg-amber-50 text-amber-700"
            : ["partially_shipped", "shipped"].includes(status)
              ? "bg-cyan-50 text-cyan-700"
            : "bg-blue-50 text-blue-700";

function OrderRow({ order }) {
    return (
        <tr className="hover:bg-slate-50/60">
            <td className="px-5 py-4">
                <span className="block font-bold text-slate-900">#{order.order_number}</span>
                <span className="text-xs text-slate-500">
                    {order.items_count} item{order.items_count === 1 ? "" : "s"}
                </span>
            </td>
            <td className="px-5 py-4 text-slate-600">{date(order.placed_at)}</td>
            <td className="px-5 py-4 font-bold text-slate-900">
                {money(order.grand_total, order.currency)}
            </td>
            <td className="px-5 py-4">
                <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass(order.order_status)}`}
                >
                    {statusLabels[order.order_status] || order.order_status}
                </span>
            </td>
            <td className="px-5 py-4 text-right">
                <Link
                    to={`/account/orders/${order.id}`}
                    className="font-bold text-blue-600 hover:text-blue-700"
                >
                    View details
                </Link>
            </td>
        </tr>
    );
}
function OrderCard({ order }) {
    return (
        <Link to={`/account/orders/${order.id}`} className="block p-4 hover:bg-slate-50">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="font-bold text-slate-900">#{order.order_number}</p>
                    <p className="mt-1 text-xs text-slate-500">
                        {date(order.placed_at)} · {order.items_count} items
                    </p>
                </div>
                <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass(order.order_status)}`}
                >
                    {statusLabels[order.order_status] || order.order_status}
                </span>
            </div>
            <p className="mt-3 font-bold text-slate-900">
                {money(order.grand_total, order.currency)}
            </p>
        </Link>
    );
}
function SummaryCard({ icon: Icon, label, value, tone }) {
    const colors = {
        blue: "bg-blue-50 text-blue-700",
        amber: "bg-amber-50 text-amber-700",
        emerald: "bg-emerald-50 text-emerald-700",
    };
    return (
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className={`grid h-11 w-11 place-items-center rounded-xl ${colors[tone]}`}>
                <Icon size={21} />
            </span>
            <div>
                <p className="text-2xl font-bold text-slate-950">{value}</p>
                <p className="text-sm text-slate-500">{label}</p>
            </div>
        </div>
    );
}
function PageButton({ icon: Icon, ...props }) {
    return (
        <button
            type="button"
            {...props}
            className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
            <Icon size={17} />
        </button>
    );
}
function OrderSkeleton() {
    return (
        <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-100" />
            ))}
        </div>
    );
}
