import { CreditCard, Mail, MapPin, Package, Phone, UserRound } from "lucide-react";

import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money } from "@backend/utils/currencyFormat";
import { formatVariant } from "../../../../formatVariant";
import { formatOrderStatus } from "../orderStatus";

const tone = {
    pending: "bg-amber-50 text-amber-700",
    confirmed: "bg-blue-50 text-blue-700",
    processing: "bg-violet-50 text-violet-700",
    ready_to_ship: "bg-amber-50 text-amber-700",
    partially_shipped: "bg-sky-50 text-sky-700",
    partially_returned: "bg-orange-50 text-orange-700",
    shipped: "bg-cyan-50 text-cyan-700",
    completed: "bg-emerald-50 text-emerald-700",
    cancelled: "bg-rose-50 text-rose-700",
    returned: "bg-slate-100 text-slate-700",
    paid: "bg-emerald-50 text-emerald-700",
    partial: "bg-sky-50 text-sky-700",
    unpaid: "bg-amber-50 text-amber-700",
    refunded: "bg-slate-100 text-slate-600",
};

const titleCase = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
const imageUrl = (image) =>
    typeof image === "string" ? image : image?.thumb_url || image?.url || image?.path || "";

export default function QuickOrderContent({ order }) {
    const address = order.shipping_address;

    return (
        <div className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-500">Placed</p>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                            {order.placed_at
                                ? formatDateTime(order.placed_at)
                                : "Not recorded"}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <Status value={order.order_status} />
                        <Status value={order.payment_status} />
                    </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                    <Metric label="Items" value={order.items_count} />
                    <Metric label="Order total" value={money(order.grand_total, order.currency)} />
                </div>
            </section>

            <InfoSection icon={UserRound} title="Customer">
                <p className="font-semibold text-slate-900">{order.customer_name}</p>
                <div className="mt-2 space-y-1.5 text-sm text-slate-500">
                    {order.customer_email && (
                        <p className="flex items-center gap-2">
                            <Mail size={15} /> {order.customer_email}
                        </p>
                    )}
                    {order.customer_phone && (
                        <p className="flex items-center gap-2">
                            <Phone size={15} /> {order.customer_phone}
                        </p>
                    )}
                </div>
                <div className="mt-3 border-t border-slate-100 pt-3 text-sm">
                    <span className="text-slate-500">Assigned staff: </span>
                    <span className="font-semibold text-slate-800">
                        {order.assigned_staff?.name || "Not assigned"}
                    </span>
                </div>
            </InfoSection>

            <InfoSection icon={Package} title={`Items (${order.items_count})`}>
                <div className="divide-y divide-slate-100">
                    {(order.items || []).slice(0, 4).map((item) => (
                        <div
                            key={item.id}
                            className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                        >
                            {imageUrl(item.image) ? (
                                <img
                                    src={imageUrl(item.image)}
                                    alt=""
                                    className="size-11 rounded-lg border border-slate-200 object-cover"
                                />
                            ) : (
                                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                                    <Package size={18} />
                                </span>
                            )}
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-slate-800">
                                    {item.product_name}
                                </p>
                                {formatVariant(item.variant, { includeLabels: true }) && (
                                    <p className="mt-0.5 truncate text-xs text-slate-500">
                                        {formatVariant(item.variant, { includeLabels: true })}
                                    </p>
                                )}
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Qty {item.quantity} × {money(item.unit_price, order.currency)}
                                </p>
                            </div>
                            <strong className="text-sm text-slate-800">
                                {money(item.line_total, order.currency)}
                            </strong>
                        </div>
                    ))}
                </div>
                {order.items_count > 4 && (
                    <p className="mt-3 text-center text-xs font-semibold text-blue-600">
                        +{order.items_count - 4} more items on full order
                    </p>
                )}
            </InfoSection>

            <div className="grid gap-4 sm:grid-cols-2">
                <InfoSection icon={CreditCard} title="Payment">
                    <Detail
                        label="Method"
                        value={order.payment_method_name || titleCase(order.payment_method)}
                    />
                    <Detail label="Status" value={titleCase(order.payment_status)} />
                    {order.payment_submission && (
                        <Detail
                            label="Customer submission"
                            value={titleCase(order.payment_submission.status)}
                        />
                    )}
                    {order.payment_submission?.reference && (
                        <Detail label="Reference" value={order.payment_submission.reference} />
                    )}
                </InfoSection>
                <InfoSection icon={MapPin} title="Delivery">
                    <Detail
                        label="Courier"
                        value={order.fulfilment?.courier || "Not assigned yet"}
                    />
                    {order.fulfilment?.tracking_number && (
                        <Detail label="Tracking" value={order.fulfilment.tracking_number} />
                    )}
                    <p className="text-sm leading-6 text-slate-600">
                        {address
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
                            : "No shipping address required."}
                    </p>
                </InfoSection>
            </div>

            {order.customer_note && (
                <InfoSection icon={Package} title="Customer note">
                    <p className="whitespace-pre-line text-sm leading-6 text-slate-600">
                        {order.customer_note}
                    </p>
                </InfoSection>
            )}
        </div>
    );
}

function InfoSection({ icon: Icon, title, children }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-slate-900">
                <Icon size={18} className="text-blue-600" /> {title}
            </h3>
            {children}
        </section>
    );
}
function Metric({ label, value }) {
    return (
        <div>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 font-bold text-slate-900">{value}</p>
        </div>
    );
}
function Detail({ label, value }) {
    return (
        <div className="flex justify-between gap-3 py-1 text-sm">
            <span className="text-slate-500">{label}</span>
            <span className="break-all text-right font-semibold text-slate-800">{value}</span>
        </div>
    );
}
function Status({ value }) {
    return (
        <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone[value] || "bg-slate-100 text-slate-600"}`}
        >
            {formatOrderStatus(value)}
        </span>
    );
}
