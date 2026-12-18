import { useCallback, useEffect, useState } from "react";

import OrderActivityTimeline from "../../../components/orders/OrderActivityTimeline";
import { ecommerceOrderService } from "../../../services/ecommerceOrderService";
import { firstError } from "./detailHelpers";
import { OrderTabError, OrderTabLoading } from "./OrderTabState";

export default function TimelineTab({ orderId, refreshKey }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const { data: response } = await ecommerceOrderService.timeline(orderId);
            setData(response.data);
        } catch (requestError) {
            setError(firstError(requestError, "Unable to load order timeline."));
        } finally {
            setLoading(false);
        }
    }, [orderId, refreshKey]);
    useEffect(() => { load(); }, [load]);
    if (loading) return <OrderTabLoading label="timeline" />;
    if (error || !data) return <OrderTabError message={error} onRetry={load} />;
    return data.activity_history?.length ? <OrderActivityTimeline items={data.activity_history} /> : <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No activity has been recorded yet.</div>;
}
