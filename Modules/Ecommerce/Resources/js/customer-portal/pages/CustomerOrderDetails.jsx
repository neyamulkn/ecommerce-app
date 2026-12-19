import { useEffect, useState } from "react";
import { ArrowLeft, CreditCard, MapPin, Package, Truck } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import { formatDateTime } from "@frontend/utils/frontendDateTimeFormat";
import OrderSupport from "@customerPortal/components/OrderSupport";

import { customerOrderService } from "../services/customerOrderService";
import OrderHistory from "../components/order-details/OrderHistory";
import OrderProgress from "../components/order-details/OrderProgress";
import PaymentSubmissionCard from "../components/order-details/PaymentSubmissionCard";
import PayOnlineCard from "../components/order-details/PayOnlineCard";
import CustomerReturns from "../components/order-details/CustomerReturns";
import CustomerPaymentHistory from "../components/order-details/CustomerPaymentHistory";
import CustomerCancellation from "../components/order-details/CustomerCancellation";
import { formatVariant } from "../../formatVariant";
import BundleItemSummary from "../../components/bundles/BundleItemSummary";
import { responsiveImageProps } from "@/shared/responsiveImage";

const labels = {
    pending: "Pending review",
    confirmed: "Confirmed",
    processing: "Processing",
    shipped: "Shipped",
    ready_to_ship: "Ready to ship",
    partially_shipped: "Partially shipped",
    completed: "Delivered",
    cancelled: "Cancelled",
    partially_returned: "Partially returned",
    returned: "Returned",
};

export default function CustomerOrderDetails() {
    const { id } = useParams();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        customerOrderService
            .show(id)
            .then(setOrder)
            .catch(() => setError("This order could not be found."))
            .finally(() => setLoading(false));
    }, [id]);

    if (loading)
        return (
            <div className="space-y-4">
                {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
                ))}
            </div>
        );
    if (error || !order)
        return (
            <div className="rounded-2xl border border-rose-100 bg-rose-50 p-8 text-center text-sm text-rose-700">
                {error}
            </div>
        );

    const submitPayment = async (values) => {
        const response = await customerOrderService.submitPayment(order.id, values);
        setOrder(response.data);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <Link
                        to="/account/orders"
                        className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-blue-600"
                    >
                        <ArrowLeft size={17} />
                        Back to orders
                    </Link>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-950">
                        Order #{order.order_number}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                        Placed {formatDate(order.placed_at)}
                    </p>
                </div>
                <span className="w-fit rounded-full bg-blue-50 px-3 py-1.5 text-sm font-bold text-blue-700">
                    {labels[order.order_status] || humanize(order.order_status)}
                </span>
            </div>

            <OrderProgress orderStatus={order.order_status} />

            <CustomerCancellation order={order} onChanged={setOrder} />

            {(order.shipments || []).length > 0 && <ShipmentTracking shipments={order.shipments} />}

            <CustomerReturns order={order} onChanged={setOrder} />

            <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-5 py-4">
                        <h3 className="flex items-center gap-2 font-bold text-slate-900">
                            <Package size={19} className="text-blue-600" />
                            Items ({order.items_count})
                        </h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {(order.items || []).map((item) => (
                            <div key={item.id} className="flex gap-4 p-5">
                                <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                                    {item.image ? (
                                        <img
                                            alt=""
                                            loading="lazy"
                                            {...responsiveImageProps(item.image, { sizes: "64px", widths: [320] })}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <Package size={23} />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold text-slate-900">{item.product_name}</p>
                                    <BundleItemSummary bundle={item.bundle} />
                                    {(!item.is_cancellable || !item.is_returnable) && (
                                        <div className="mt-1 flex flex-wrap gap-1.5">
                                            {!item.is_cancellable && !item.is_returnable ? (
                                                <PolicyBadge>Final sale</PolicyBadge>
                                            ) : (
                                                <>
                                                    {!item.is_cancellable && <PolicyBadge>No cancellation</PolicyBadge>}
                                                    {!item.is_returnable && <PolicyBadge>No returns</PolicyBadge>}
                                                </>
                                            )}
                                        </div>
                                    )}
                                    <p className="mt-1 text-xs text-slate-500">
                                        {item.sku || "No SKU"}
                                        {formatVariant(item.variant, { includeLabels: true })
                                            ? ` · ${formatVariant(item.variant, { includeLabels: true })}`
                                            : ""}
                                    </p>
                                    <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                                        <span className="text-slate-500">
                                            Qty {item.active_quantity ?? item.quantity} ×{" "}
                                            {money(item.unit_price, order.currency)}
                                        </span>
                                        <span className="font-bold text-slate-900">
                                            {money(item.active_line_total ?? item.line_total, order.currency)}
                                        </span>
                                    </div>
                                    {Number(item.cancelled_quantity) > 0 && (
                                        <p className="mt-2 text-xs font-bold text-rose-600">
                                            {item.cancelled_quantity} item(s) cancelled
                                        </p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <div className="space-y-5">
                    <PayOnlineCard order={order} />
                    <PaymentSubmissionCard order={order} onSubmit={submitPayment} />
                    <InfoCard icon={CreditCard} title="Payment">
                        <InfoRow
                            label="Method"
                            value={order.payment_method_name || humanize(order.payment_method)}
                        />
                        <InfoRow label="Status" value={humanize(order.payment_status)} />
                        {order.invoice && (
                            <>
                                <InfoRow
                                    label="Paid"
                                    value={money(order.invoice.paid_amount, order.currency)}
                                />
                                <InfoRow
                                    label="Due"
                                    value={money(order.invoice.due_amount, order.currency)}
                                />
                            </>
                        )}
                        {order.payment_submission && (
                            <InfoRow
                                label="Verification"
                                value={humanize(order.payment_submission.status)}
                            />
                        )}
                        {order.payment_submission?.reference && (
                            <InfoRow label="Reference" value={order.payment_submission.reference} />
                        )}
                    </InfoCard>
                    <CustomerPaymentHistory order={order} />
                    <InfoCard icon={MapPin} title="Delivery address">
                        <p className="text-sm leading-6 text-slate-600">
                            {addressText(order.shipping_address) || "No delivery address recorded."}
                        </p>
                    </InfoCard>
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h3 className="flex items-center gap-2 font-bold text-slate-900">
                            <Truck size={19} className="text-blue-600" />
                            Order total
                        </h3>
                        <dl className="mt-5 space-y-3">
                            <InfoRow
                                label="Subtotal"
                                value={money(order.subtotal, order.currency)}
                            />
                            <InfoRow
                                label="Discount"
                                value={`− ${money(order.discount_total, order.currency)}`}
                            />
                            <InfoRow
                                label="Shipping"
                                value={money(order.shipping_total, order.currency)}
                            />
                            {Number(order.payment_fee) > 0 ? (
                                <InfoRow
                                    label="Cash on delivery charge"
                                    value={money(order.payment_fee, order.currency)}
                                />
                            ) : null}
                            <InfoRow label="Tax" value={money(order.tax_total, order.currency)} />
                            <div className="flex justify-between border-t border-slate-100 pt-4 text-base">
                                <dt className="font-bold text-slate-900">Total</dt>
                                <dd className="font-bold text-slate-950">
                                    {money(order.grand_total, order.currency)}
                                </dd>
                            </div>
                        </dl>
                    </section>
                    <OrderHistory items={order.activity_history} />
                </div>
            </div>

            <OrderSupport orderId={order.id} reference={order.order_number} />
        </div>
    );
}

const money = (value, currency) => formatCurrency(value, currency);
const formatDate = (value) => (value ? formatDateTime(value) : "—");
const humanize = (value) =>
    String(value || "Not available")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
const addressText = (address) =>
    address
        ? [
              address.address,
              address.area,
              address.city,
              address.state,
              address.postal_code,
              address.country,
          ]
              .filter(Boolean)
              .join(", ")
        : "";
function InfoCard({ icon: Icon, title, children }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
                <Icon size={19} className="text-blue-600" />
                {title}
            </h3>
            <div className="space-y-3">{children}</div>
        </section>
    );
}

function ShipmentTracking({ shipments }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 font-bold text-slate-900">
                <Truck size={19} className="text-blue-600" /> Shipment tracking
            </h3>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {shipments.map((shipment) => (
                    <article key={shipment.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold text-slate-900">{shipment.shipment_number}</p>
                            <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-700">
                                {humanize(shipment.status)}
                            </span>
                        </div>
                        <p className="mt-2 text-sm text-slate-600">
                            {shipment.courier_name || "Courier will be added soon"}
                            {shipment.tracking_number ? ` · ${shipment.tracking_number}` : ""}
                        </p>
                        {shipment.tracking_url && (
                            <a
                                href={shipment.tracking_url}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-3 inline-flex text-sm font-bold text-blue-600 hover:underline"
                            >
                                Track shipment
                            </a>
                        )}
                    </article>
                ))}
            </div>
        </section>
    );
}

function InfoRow({ label, value }) {
    return (
        <div className="flex items-start justify-between gap-4 text-sm">
            <dt className="text-slate-500">{label}</dt>
            <dd className="text-right font-semibold text-slate-800">{value}</dd>
        </div>
    );
}

function PolicyBadge({ children }) {
    return (
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
            {children}
        </span>
    );
}
