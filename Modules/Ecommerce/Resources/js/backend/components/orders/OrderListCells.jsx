import { CreditCard, MapPin, Package } from "lucide-react";

import Avatar from "@backend/components/common/Avatar";
import { formatVariant } from "../../../formatVariant";

const imageUrl = (image) =>
    typeof image === "string" ? image : image?.thumb_url || image?.url || image?.path || "";

export function OrderCustomerCell({ order }) {
    return (
        <div className="flex items-center gap-3">
            <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{order.customer_name}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                    {order.customer_phone || order.customer_email || "Guest customer"}
                </p>
                {order.shipping_city && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="size-3" /> {order.shipping_city}
                    </p>
                )}
            </div>
        </div>
    );
}

export function OrderProductCell({ order }) {
    const item = order.item_preview;
    const image = imageUrl(item?.image);

    if (!item) return <span className="text-xs text-slate-400">No item details</span>;

    return (
        <div className="flex items-center gap-3">
            {image ? (
                <img
                    src={image}
                    alt=""
                    loading="lazy"
                    className="size-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                />
            ) : (
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                    <Package className="size-5" />
                </span>
            )}
            <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{item.product_name}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                    {[formatVariant(item.variant, { includeLabels: true }), `Qty ${item.quantity}`].filter(Boolean).join(" · ")}
                </p>
                {order.items_count > 1 && (
                    <p className="mt-0.5 text-xs font-semibold text-blue-600">
                        +{order.items_count - 1} more item{order.items_count > 2 ? "s" : ""}
                    </p>
                )}
            </div>
        </div>
    );
}

export function OrderPaymentCell({ order, children }) {
    return (
        <div>
            {children}
            <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                <CreditCard className="size-3.5" />
                {order.payment_method_name || String(order.payment_method || "Not selected")}
            </p>
        </div>
    );
}
