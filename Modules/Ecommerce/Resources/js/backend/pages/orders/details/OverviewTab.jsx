import { Mail, MapPin, MessageSquareText, Package, Phone, ReceiptText, Truck, UserRound } from "lucide-react";

import { formatCurrency as money } from "@backend/utils/currencyFormat";

import { formatVariant } from "../../../../formatVariant";
import BundleItemSummary from "../../../../components/bundles/BundleItemSummary";
import { titleCase } from "./detailHelpers";

const imageUrl = (image) =>
    typeof image === "string" ? image : image?.thumb_url || image?.url || image?.path || "";

export default function OverviewTab({ order }) {
    return (
        <div className="space-y-5">
            <div className="grid gap-5 xl:grid-cols-3">
                <OrderItems order={order} />
                <OrderTotal order={order} />
            </div>
            <div className="grid gap-5 lg:grid-cols-3">
                <InfoCard icon={UserRound} title="Customer" tone="text-blue-600">
                    <p className="font-semibold text-slate-900">{order.customer_name}</p>
                    <div className="mt-2 space-y-2 text-sm text-slate-600">
                        {order.customer_email ? <p className="flex items-center gap-2"><Mail className="size-4" /> {order.customer_email}</p> : null}
                        {order.customer_phone ? <p className="flex items-center gap-2"><Phone className="size-4" /> {order.customer_phone}</p> : null}
                        {!order.customer_email && !order.customer_phone ? <p>No contact information supplied.</p> : null}
                        <p className="border-t border-slate-100 pt-2"><span className="text-slate-500">Assigned staff: </span><span className="font-semibold text-slate-800">{order.assigned_staff?.name || "Not assigned"}</span></p>
                    </div>
                </InfoCard>
                <InfoCard icon={Truck} title="Shipping address" tone="text-cyan-600"><Address value={order.shipping_address} emptyText="No shipping required for this order." /></InfoCard>
                <InfoCard icon={MapPin} title="Billing address" tone="text-emerald-600"><Address value={order.billing_address} emptyText="No billing address supplied." /></InfoCard>
            </div>
            {order.customer_note ? (
                <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                    <div className="flex items-center gap-2 text-amber-900"><MessageSquareText className="size-5" /><h2 className="font-bold">Customer note</h2></div>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-amber-800">{order.customer_note}</p>
                </section>
            ) : null}
        </div>
    );
}

function OrderItems({ order }) {
    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
            <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-4 md:px-5">
                <span className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-700"><Package className="size-4" /></span>
                <div><h2 className="font-bold text-slate-900">Ordered products</h2><p className="text-xs text-slate-500">{order.items_count} product line{order.items_count === 1 ? "" : "s"}</p></div>
            </header>
            <div className="divide-y divide-slate-100">
                {(order.items || []).map((item) => {
                    const image = imageUrl(item.image);
                    const variant = formatVariant(item.variant, { includeLabels: true });
                    const activeQuantity = Math.max(0, Number(item.quantity) - Number(item.cancelled_quantity || 0));
                    const activeTotal = Number(item.unit_price || 0) * activeQuantity;
                    return (
                        <article key={item.id} className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center md:p-5">
                            <div className="flex min-w-0 gap-3">
                                {image ? <img src={image} alt="" className="size-16 shrink-0 rounded-xl border border-slate-200 object-cover" /> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400"><Package className="size-6" /></span>}
                                <div className="min-w-0">
                                    <h3 className="font-semibold text-slate-900">{item.product_name}</h3>
                                    {item.seller ? <p className="mt-0.5 text-xs font-medium text-slate-600">Sold by {item.seller}</p> : null}
                                    <BundleItemSummary bundle={item.bundle} />
                                    <p className="mt-1 text-xs text-slate-500">{item.sku ? `SKU: ${item.sku}` : "No SKU"}{variant ? ` / ${variant}` : ""}</p>
                                    {item.pricing_source && item.pricing_source !== "regular" ? <span className="mt-2 inline-flex rounded-md bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700">{titleCase(item.pricing_source)} price applied</span> : null}
                                    {(!item.is_cancellable || !item.is_returnable) ? (
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                            {!item.is_cancellable && !item.is_returnable ? <PolicyBadge>Final sale</PolicyBadge> : null}
                                            {!item.is_cancellable && item.is_returnable ? <PolicyBadge>No cancellation</PolicyBadge> : null}
                                            {item.is_cancellable && !item.is_returnable ? <PolicyBadge>No returns</PolicyBadge> : null}
                                        </div>
                                    ) : null}
                                </div>
                            </div>
                            <div className="flex items-end justify-between gap-5 sm:block sm:text-right">
                                <p className="text-xs text-slate-500">{activeQuantity} × {money(item.unit_price, order.currency)}</p>
                                <p className="mt-1 font-bold text-slate-900">{money(activeTotal, order.currency)}</p>
                                {Number(item.cancelled_quantity) > 0 ? <p className="mt-1 text-xs font-medium text-rose-600">{item.cancelled_quantity} cancelled</p> : null}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

function OrderTotal({ order }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><ReceiptText className="size-5 text-blue-600" /><h2 className="font-bold text-slate-900">Order total</h2></div>
            <div className="mt-4 space-y-2.5 text-sm">
                <MoneyRow label="Subtotal" value={money(order.subtotal, order.currency)} />
                {Number(order.discount_total) > 0 ? <MoneyRow label="Discount" value={`-${money(order.discount_total, order.currency)}`} tone="text-emerald-600" /> : null}
                <MoneyRow label="Shipping" value={money(order.shipping_total, order.currency)} />
                {(order.parcels || []).length > 1 && Number(order.shipping_total) > 0 ? (
                    <ul className="space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                        {order.parcels.map((parcel) => (
                            <li key={parcel.seller_id || 0} className="flex justify-between gap-3"><span className="truncate">{parcel.seller || "Store"} · {Number(parcel.weight)} kg</span><span>{money(parcel.charge, order.currency)}</span></li>
                        ))}
                    </ul>
                ) : null}
                {Number(order.payment_fee) > 0 ? <MoneyRow label="Cash on delivery charge" value={money(order.payment_fee, order.currency)} /> : null}
                {Number(order.tax_total) > 0 ? <MoneyRow label="Tax" value={money(order.tax_total, order.currency)} /> : null}
                <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold text-slate-950"><span>Total</span><span>{money(order.grand_total, order.currency)}</span></div>
                {Number(order.cod_advance) > 0 ? (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                        Advance to pay before shipping: <strong>{money(order.cod_advance, order.currency)}</strong>. Check the transaction number and record it in Payments; the courier collects what is still due.
                    </p>
                ) : null}
            </div>
        </section>
    );
}

function MoneyRow({ label, value, tone = "text-slate-600" }) {
    return <div className={`flex justify-between ${tone}`}><span>{label}</span><span>{value}</span></div>;
}

function PolicyBadge({ children }) {
    return <span className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700">{children}</span>;
}

function InfoCard({ icon: Icon, title, tone, children }) {
    return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2"><Icon className={`size-5 ${tone}`} /><h2 className="font-bold text-slate-900">{title}</h2></div><div className="mt-4">{children}</div></section>;
}

function Address({ value, emptyText }) {
    if (!value || typeof value !== "object") return <p className="text-sm text-slate-500">{emptyText}</p>;
    const lines = [value.address, [value.area, value.city, value.district, value.state].filter(Boolean).join(", "), [value.postal_code, value.country].filter(Boolean).join(", ")].filter(Boolean);
    return lines.length ? <div className="space-y-1 text-sm leading-6 text-slate-600">{lines.map((line) => <p key={line}>{line}</p>)}</div> : <p className="text-sm text-slate-500">{emptyText}</p>;
}
