import { AlertTriangle, ArrowRight, Boxes, ClipboardList, PackageOpen, RotateCcw, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerApi } from "./sellerApi";
import useSellerDateTime from "./useSellerDateTime";

const STATUS_TONE = {
    completed: "bg-emerald-50 text-emerald-700",
    cancelled: "bg-red-50 text-red-700",
    partially_returned: "bg-amber-50 text-amber-700",
    returned: "bg-amber-50 text-amber-700",
};

/** Seller portal home: this month's numbers, what needs attention, and the latest orders. */
export default function SellerHome({ seller }) {
    const { formatDate } = useSellerDateTime();
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        sellerApi.dashboard()
            .then(({ data: response }) => active && setData(response.data))
            .catch(() => active && setFailed(true));
        return () => { active = false; };
    }, []);

    const orders = data?.orders;
    const currency = orders?.recent?.[0]?.currency || null;
    const attention = [
        orders?.open ? { to: "/seller/orders", icon: ClipboardList, text: `${orders.open} order${orders.open === 1 ? "" : "s"} waiting to be shipped` } : null,
        data?.returns?.open ? { to: "/seller/returns", icon: RotateCcw, text: `${data.returns.open} open return${data.returns.open === 1 ? "" : "s"}` } : null,
        data?.products?.low_stock ? { to: "/seller/products", icon: AlertTriangle, text: `${data.products.low_stock} product${data.products.low_stock === 1 ? "" : "s"} low on stock` } : null,
    ].filter(Boolean);

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950">Welcome, {seller.user.name}</h1>
                    <p className="mt-1 text-sm text-slate-600">Here is how your store is doing this month.</p>
                </div>
                <Link to="/seller/products" className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">
                    <Boxes className="size-4" /> Manage products
                </Link>
            </div>

            {failed ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">The dashboard could not be loaded. Refresh to try again.</p> : null}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {orders !== null ? (
                    <>
                        <Stat icon={Wallet} label="Sales this month" value={data ? formatCurrency(orders?.month_sales || 0, currency) : null} />
                        <Stat icon={Wallet} label="Your earnings" hint="After commission" value={data ? formatCurrency(orders?.month_earnings || 0, currency) : null} />
                        <Stat icon={ClipboardList} label="Orders this month" value={data ? orders?.month_count ?? 0 : null} />
                    </>
                ) : null}
                {data?.products !== null ? (
                    <Stat icon={PackageOpen} label="Live products" hint={data?.products?.unpublished ? `${data.products.unpublished} not published` : null} value={data ? data.products?.published ?? 0 : null} />
                ) : null}
            </div>

            {attention.length ? (
                <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <h2 className="text-sm font-bold text-amber-900">Needs your attention</h2>
                    <ul className="mt-2 divide-y divide-amber-100">
                        {attention.map(({ to, icon: Icon, text }) => (
                            <li key={text}>
                                <Link to={to} className="flex items-center gap-3 py-2.5 text-sm font-semibold text-amber-950 hover:text-amber-700">
                                    <Icon className="size-4 shrink-0" /> <span className="flex-1">{text}</span> <ArrowRight className="size-4" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}

            {orders !== null ? (
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                        <h2 className="font-bold text-slate-900">Latest orders</h2>
                        <Link to="/seller/orders" className="text-sm font-semibold text-blue-600 hover:text-blue-700">View all</Link>
                    </div>
                    {!data ? (
                        <div className="space-y-2 p-4">{[0, 1, 2].map((key) => <div key={key} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}</div>
                    ) : orders.recent.length ? (
                        <ul className="divide-y divide-slate-100">
                            {orders.recent.map((order) => (
                                <li key={order.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-semibold text-slate-900">{order.order_number}</p>
                                        <p className="text-xs text-slate-500">{order.customer_name || "Customer"} · {order.placed_at ? formatDate(order.placed_at) : "—"}</p>
                                    </div>
                                    <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${STATUS_TONE[order.status] || "bg-blue-50 text-blue-700"}`}>{order.status.replaceAll("_", " ")}</span>
                                    <span className="w-24 text-right font-bold text-slate-900">{formatCurrency(order.grand_total, order.currency)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="px-4 py-8 text-center text-sm text-slate-500">No orders yet. They will show up here as soon as a customer buys your products.</p>
                    )}
                </section>
            ) : null}
        </div>
    );
}

function Stat({ icon: Icon, label, value, hint }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Icon className="size-4" /> {label}</p>
            {value === null ? <div className="mt-2 h-7 w-20 animate-pulse rounded bg-slate-100" /> : <p className="mt-1.5 text-xl font-black text-slate-950 sm:text-2xl">{value}</p>}
            {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
        </div>
    );
}
