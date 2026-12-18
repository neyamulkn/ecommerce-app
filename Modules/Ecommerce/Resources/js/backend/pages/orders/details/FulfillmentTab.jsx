import { useCallback, useEffect, useState } from "react";

import OrderFulfillmentPanel from "../../../components/orders/OrderFulfillmentPanel";
import { ecommerceOrderService } from "../../../services/ecommerceOrderService";
import { firstError } from "./detailHelpers";
import InventoryHistory from "./InventoryHistory";
import { OrderTabError, OrderTabLoading } from "./OrderTabState";

export default function FulfillmentTab({ orderId, canEdit, canCancel, refreshKey, onOrderChanged }) {
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const { data } = await ecommerceOrderService.fulfillment(orderId);
            setOrder(data.data);
        } catch (requestError) {
            setError(firstError(requestError, "Unable to load fulfillment details."));
        } finally {
            setLoading(false);
        }
    }, [orderId, refreshKey]);

    useEffect(() => { load(); }, [load]);

    if (loading) return <OrderTabLoading label="fulfillment" />;
    if (error || !order) return <OrderTabError message={error} onRetry={load} />;

    const changed = async () => {
        await onOrderChanged?.();
    };

    return (
        <div className="space-y-5">
            {order.order_status !== "cancelled" ? <OrderFulfillmentPanel order={order} canEdit={canEdit} canCancel={canCancel} onChanged={changed} /> : <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">This order is cancelled. Its tracked stock has already been returned.</div>}
            <InventoryHistory movements={order.stock_movements} />
        </div>
    );
}
