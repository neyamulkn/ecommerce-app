import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import OrderReturnsPanel from "../../../components/orders/OrderReturnsPanel";
import { ecommerceOrderService } from "../../../services/ecommerceOrderService";
import { firstError } from "./detailHelpers";
import { OrderTabError, OrderTabLoading } from "./OrderTabState";

export default function ReturnsTab({ orderId, canManage, canRefund, refreshKey, onOrderChanged }) {
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const { data } = await ecommerceOrderService.returns(orderId);
            setOrder(data.data);
        } catch (requestError) {
            setError(firstError(requestError, "Unable to load return details."));
        } finally {
            setLoading(false);
        }
    }, [orderId, refreshKey]);

    useEffect(() => { load(); }, [load]);
    if (loading) return <OrderTabLoading label="returns" />;
    if (error || !order) return <OrderTabError message={error} onRetry={load} />;

    const changed = async () => {
        await onOrderChanged?.();
    };

    const hasReturns = Boolean(order.returns?.items?.length);
    const hasReturnableItems = Object.values(order.returns?.returnable_quantities || {})
        .some((quantity) => Number(quantity) > 0);

    if (!hasReturns && !hasReturnableItems) {
        return (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                <RotateCcw className="mx-auto size-8 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-700">Nothing is eligible for return yet</p>
                <p className="mt-1 text-xs text-slate-500">Delivered items and return requests will appear here.</p>
            </div>
        );
    }

    return <OrderReturnsPanel order={order} canManage={canManage} canRefund={canRefund} onChanged={changed} />;
}
