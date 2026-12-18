import { FileText, LoaderCircle } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceOrderService } from "../../services/ecommerceOrderService";
import { firstError } from "./details/detailHelpers";
import OrderCancellationDialog from "./details/OrderCancellationDialog";
import OrderDetailsShell, { orderDetailTabs } from "./details/OrderDetailsShell";
import OverviewTab from "./details/OverviewTab";

const FulfillmentTab = lazy(() => import("./details/FulfillmentTab"));
const PaymentsTab = lazy(() => import("./details/PaymentsTab"));
const ReturnsTab = lazy(() => import("./details/ReturnsTab"));
const TimelineTab = lazy(() => import("./details/TimelineTab"));

const tabFromHash = (hash = "") => {
    const value = hash.replace("#", "");
    if (value === "payment") return "payments";
    return orderDetailTabs.some((tab) => tab.key === value) ? value : "overview";
};

const hashTab = () => tabFromHash(window.location.hash);

const availableStatuses = (order, canEdit, canCancel) => {
    const statuses = [order.order_status];
    if (canEdit && order.order_status === "pending") statuses.push("confirmed");
    if (canEdit && order.order_status === "confirmed" && !order.requires_shipping) statuses.push("completed");
    if (
        canCancel &&
        !["paid", "partial"].includes(order.payment_status) &&
        !["partially_shipped", "shipped", "completed", "partially_returned", "returned", "cancelled"].includes(order.order_status)
    ) statuses.push("cancelled");
    return [...new Set(statuses)];
};

export default function EcommerceOrderDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const can = useCan();
    const [workspace, setWorkspace] = useState(null);
    const [activeTab, setActiveTab] = useState(hashTab);
    const [openedTabs, setOpenedTabs] = useState(() => new Set([hashTab()]));
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [tabVersions, setTabVersions] = useState({
        fulfillment: 0,
        payments: 0,
        returns: 0,
        timeline: 0,
    });

    const loadWorkspace = useCallback(async () => {
        try {
            const { data } = await ecommerceOrderService.workspace(id);
            setWorkspace(data.data);
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to load order details."));
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { loadWorkspace(); }, [loadWorkspace]);

    useEffect(() => {
        const requestedTab = tabFromHash(location.hash);
        setActiveTab(requestedTab);
        setOpenedTabs((current) => new Set(current).add(requestedTab));
    }, [id, location.hash]);

    const refreshOrder = useCallback(async (tabs = []) => {
        await loadWorkspace();
        if (tabs.length) {
            setTabVersions((current) => {
                const next = { ...current };
                tabs.forEach((tab) => { next[tab] = (next[tab] || 0) + 1; });
                return next;
            });
        }
    }, [loadWorkspace]);

    const changeTab = (tab) => {
        setActiveTab(tab);
        setOpenedTabs((current) => new Set(current).add(tab));
        navigate({ pathname: location.pathname, search: location.search, hash: `#${tab}` }, { replace: true });
    };

    const updateStatus = async (status, note = null) => {
        if (!workspace?.summary || status === workspace.summary.order_status) return;
        if (status === "cancelled" && !note) {
            setCancelOpen(true);
            return;
        }
        setSaving(true);
        try {
            const { data } = await ecommerceOrderService.update(id, { order_status: status, note });
            toastNotify.success(data.message || "Order status updated.");
            setCancelOpen(false);
            await refreshOrder(["fulfillment", "returns", "timeline"]);
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to update order status."));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <OrderDetailsSkeleton />;
    if (!workspace?.summary) return <div className="p-6 text-sm text-slate-500">Order details could not be loaded.</div>;

    const order = workspace.summary;
    const canEdit = can("ecommerce-orders-edit");
    const canCancel = can("ecommerce-orders-cancel");
    const statusOptions = availableStatuses(order, canEdit, canCancel);

    return (
        <OrderDetailsShell
            order={order}
            activeTab={activeTab}
            onTabChange={changeTab}
            onBack={() => navigate("/admin/ecommerce/orders")}
            actions={
                <>
                    {order.invoice && can("invoice") ? <button type="button" onClick={() => navigate(`/admin/invoices/${order.invoice.id}`)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 hover:bg-blue-100"><FileText className="size-4" /> View invoice</button> : null}
                    {(canEdit || canCancel) && statusOptions.length > 1 ? (
                        <span className="relative inline-flex items-center">
                            <select value={order.order_status} disabled={saving} aria-busy={saving} onChange={(event) => updateStatus(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500 disabled:opacity-60">
                                {statusOptions.map((status) => <option key={status} value={status}>{status === "completed" ? "Delivered" : status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}</option>)}
                            </select>
                            {saving ? <span className="ml-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500"><LoaderCircle className="size-4 animate-spin" /> Updating…</span> : null}
                        </span>
                    ) : null}
                </>
            }
        >
            <PageTitle title={`Order ${order.order_number}`} />
            {["paid", "partial"].includes(order.payment_status) && !["partially_shipped", "shipped", "completed", "partially_returned", "returned", "cancelled"].includes(order.order_status) ? <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Refund before cancellation.</strong> Open Payments, refund the received amount, then Cancel order will become available.</div> : null}
            {order.order_status === "cancelled" ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><strong>This order is cancelled.</strong> Tracked stock has been returned automatically.</div> : null}

            <Suspense fallback={<TabFallback />}>
                <div hidden={activeTab !== "overview"}><OverviewTab order={workspace.overview} /></div>
                {openedTabs.has("fulfillment") ? <div hidden={activeTab !== "fulfillment"}><FulfillmentTab orderId={id} canEdit={canEdit} canCancel={canCancel} refreshKey={tabVersions.fulfillment} onOrderChanged={() => refreshOrder(["fulfillment", "payments", "returns", "timeline"])} /></div> : null}
                {openedTabs.has("payments") ? <div hidden={activeTab !== "payments"}><PaymentsTab orderId={id} canManage={can("ecommerce-orders-payment")} canRefund={can("ecommerce-orders-refund")} canViewInvoice={can("invoice")} refreshKey={tabVersions.payments} onOrderChanged={() => refreshOrder(["payments", "timeline"])} /></div> : null}
                {openedTabs.has("returns") ? <div hidden={activeTab !== "returns"}><ReturnsTab orderId={id} canManage={can("ecommerce-orders-returns")} canRefund={can("ecommerce-orders-refund")} refreshKey={tabVersions.returns} onOrderChanged={() => refreshOrder(["returns", "fulfillment", "payments", "timeline"])} /></div> : null}
                {openedTabs.has("timeline") ? <div hidden={activeTab !== "timeline"}><TimelineTab orderId={id} refreshKey={tabVersions.timeline} /></div> : null}
            </Suspense>

            <OrderCancellationDialog open={cancelOpen} orderNumber={order.order_number} saving={saving} onClose={() => setCancelOpen(false)} onConfirm={(reason) => updateStatus("cancelled", reason)} />
        </OrderDetailsShell>
    );
}

function TabFallback() {
    return <div className="grid min-h-56 place-items-center rounded-2xl border border-slate-200 bg-white"><LoaderCircle className="size-5 animate-spin text-blue-600" /></div>;
}

function OrderDetailsSkeleton() {
    return <div className="space-y-5 bg-slate-50/70 p-4 md:p-6"><div className="h-36 animate-pulse rounded-2xl bg-slate-200/70" /><div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" /></div>;
}
