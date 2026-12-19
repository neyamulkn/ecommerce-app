import { Ban, Download, PackageCheck, RefreshCw, Truck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import PageTitle from "@backend/components/PageTitle";
import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { AddButton } from "@backend/components/ui/buttons";
import { Button } from "@backend/components/ui/button";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import {
    OrderCustomerCell,
    OrderPaymentCell,
    OrderProductCell,
} from "../../components/orders/OrderListCells";
import QuickOrderDrawer from "../../components/orders/QuickOrderDrawer";
import OrderRowActions from "../../components/orders/OrderRowActions";
import OrderStatusTabs from "../../components/orders/OrderStatusTabs";
import CourierSendResult from "../../components/orders/CourierSendResult";
import { ecommerceCourierService } from "../../services/ecommerceCourierService";
import { ecommerceOrderService } from "../../services/ecommerceOrderService";

const emptyMeta = { current_page: 1, last_page: 1, per_page: 15, total: 0, from: 0, to: 0 };
const emptySummary = {
    total: 0,
    pending: 0,
    confirmed: 0,
    processing: 0,
    ready_to_ship: 0,
    partially_shipped: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
    returns: 0,
};
const defaultFilters = {
    search: "",
    order_status: "",
    payment_status: "",
    payment_method: "",
    date_from: "",
    date_to: "",
    sort: "newest",
    per_page: 15,
};
const paymentStatuses = ["unpaid", "partial", "paid", "overdue", "refunded"];
const titleCase = (value) =>
    String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
export default function EcommerceOrders() {
    const navigate = useNavigate();
    const can = useCan();
    const canCreate = can('ecommerce-orders-create');
    const canEdit = can("ecommerce-orders-edit");
    const canCancel = can("ecommerce-orders-cancel");
    const canAssign = can("ecommerce-orders-assign");
    const canViewInvoice = can("invoice");
    const [orders, setOrders] = useState([]);
    const [meta, setMeta] = useState(emptyMeta);
    const [summary, setSummary] = useState(emptySummary);
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters);
    const [loading, setLoading] = useState(true);
    const [updatingId, setUpdatingId] = useState(null);
    const [quickOrderId, setQuickOrderId] = useState(null);
    const [couriers, setCouriers] = useState([]);
    const [unsent, setUnsent] = useState([]);
    const metaLoaded = useRef(false);
    const selection = useBulkSelection(orders);

    const columns = useMemo(
        () => [
            { key: "order", label: "Order", minWidth: "170px" },
            { key: "customer", label: "Customer", minWidth: "175px" },
            { key: "products", label: "Products", minWidth: "210px" },
            { key: "total", label: "Total", minWidth: "100px" },
            { key: "payment", label: "Payment", minWidth: "120px" },
            { key: "status", label: "Status", minWidth: "110px" },
            { key: "action", label: "Action", width: "140px", className: "text-right" },
        ],
        []
    );
    const fields = useMemo(
        () => [
            {
                name: "search",
                type: "search",
                placeholder: "Search order ID, customer, phone...",
                toolbarClassName: "xl:min-w-72",
            },
            {
                name: "payment_status",
                type: "select",
                placeholder: "All payment statuses",
                toolbarClassName: "xl:w-48",
                showInToolbar: true,
                options: paymentStatuses.map((value) => ({ value, label: titleCase(value) })),
            },
            {
                name: "placed_range",
                type: "date-range",
                startName: "date_from",
                endName: "date_to",
                placeholder: "Date range",
                toolbarClassName: "xl:w-56",
                showInToolbar: true,
                
            },
            {
                name: "payment_method",
                type: "select",
                placeholder: "All payment methods",
                toolbarClassName: "xl:w-48",
                options: paymentMethods,
            },
            {
                name: "sort",
                type: "select",
                placeholder: "Sort orders",
                toolbarClassName: "xl:w-44",
                options: [
                    { value: "newest", label: "Newest first" },
                    { value: "oldest", label: "Oldest first" },
                ],
            },
        ],
        [paymentMethods]
    );

    const load = async (nextFilters = filters, nextPage = page, refreshMeta = false) => {
        setLoading(true);
        try {
            const includeMeta = refreshMeta || !metaLoaded.current;
            const { data } = await ecommerceOrderService.list({
                ...nextFilters,
                page: nextPage,
                include_meta: includeMeta ? 1 : undefined,
            });
            setOrders(data.data || []);
            setMeta(data.meta || emptyMeta);
            if (data.meta?.summary) {
                setSummary(data.meta.summary);
                setPaymentMethods(data.meta?.filter_options?.payment_methods || []);
                metaLoaded.current = true;
            }
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load orders.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load(filters, page);
    }, [page]);

    useEffect(() => {
        if (!canEdit) return;
        ecommerceCourierService
            .options()
            .then(({ data }) => setCouriers(data.data || []))
            .catch(() => setCouriers([]));
    }, [canEdit]);

    const sendToCourier = async ({ selectedIds, values }) => {
        try {
            const { data } = await ecommerceCourierService.sendOrders(selectedIds, values.courier);
            toastNotify[data.data.sent ? "success" : "error"](data.message);
            setUnsent(data.data.failed);
            await load(filters, page, true);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to send these orders.");
            throw error;
        }
    };

    const update = async (order, patch) => {
        setUpdatingId(order.id);
        try {
            const { data } = await ecommerceOrderService.update(order.id, {
                order_status: order.order_status,
                ...patch,
            });
            await load(filters, page, true);
            toastNotify.success(data.message || "Order updated.");
            return data.data;
        } catch (error) {
            toastNotify.error(
                Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
                    error.response?.data?.message ||
                    "Unable to update order."
            );
        } finally {
            setUpdatingId(null);
        }
        return null;
    };

    const assignStaff = async (order, staffId) => {
        setUpdatingId(order.id);
        try {
            const { data } = await ecommerceOrderService.assignStaff(order.id, staffId);
            toastNotify.success(data.message || "Order assignment updated.");
            await load(filters, page);
            return true;
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to assign this order.");
            return false;
        } finally {
            setUpdatingId(null);
        }
    };

    const reset = () => {
        setFilters(defaultFilters);
        setPage(1);
        load(defaultFilters, 1);
    };

    const filterByStatus = (status) => {
        const next = status
            ? { ...filters, order_status: status }
            : { ...defaultFilters, per_page: filters.per_page };
        setFilters(next);
        setPage(1);
        load(next, 1);
    };

    const executeBulkAction = async ({ selectedIds, values, action }) => {
        try {
            const status = action.key === "cancel" ? "cancelled" : values.status;
            const { data } = await ecommerceOrderService.bulkStatus(selectedIds, status);
            toastNotify.success(data.message || "Selected orders updated.");
            await load(filters, page, true);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to update selected orders.");
            throw error;
        }
    };

    const bulkActions = [
        {
            key: "change_status",
            label: "Change status",
            dialogTitle: "Change order status",
            icon: RefreshCw,
            permission: "ecommerce-orders-edit",
            confirm: (count) =>
                `Choose the new status for ${count} selected order${count === 1 ? "" : "s"}. Orders that cannot make this transition will be skipped.`,
            confirmLabel: "Update orders",
            fields: [
                {
                    name: "status",
                    type: "select",
                    label: "New status",
                    placeholder: "Select status",
                    required: true,
                    options: [
                        { value: "confirmed", label: "Confirmed" },
                        { value: "completed", label: "Completed" },
                    ],
                    helpText: (values) =>
                        ({
                            confirmed:
                                "Only pending orders will be confirmed. All other order statuses will be skipped.",
                            completed:
                                "Only confirmed orders that do not require shipping will be completed. Physical, pending and final-state orders will be skipped.",
                        })[values.status] ||
                        "Only orders eligible for the selected status will change; the rest will be skipped.",
                },
            ],
            handler: executeBulkAction,
        },
        ...(couriers.length
            ? [
                  {
                      key: "courier",
                      label: "Send to courier",
                      dialogTitle: "Send to courier",
                      icon: Truck,
                      permission: "ecommerce-orders-edit",
                      confirm: (count) =>
                          `Book a parcel for everything left to send in ${count} order${count === 1 ? "" : "s"} (30 at most). Only confirmed orders are sent.`,
                      confirmLabel: "Send orders",
                      fields: [
                          {
                              name: "courier",
                              type: "select",
                              label: "Courier",
                              placeholder: "Select courier",
                              required: true,
                              options: couriers.map(({ key, name }) => ({ value: key, label: name })),
                          },
                      ],
                      handler: sendToCourier,
                  },
              ]
            : []),
        {
            key: "cancel",
            label: "Cancel",
            dialogTitle: "Cancel selected orders",
            icon: Ban,
            permission: "ecommerce-orders-cancel",
            variant: "danger",
            confirm: (count) =>
                `Cancel ${count} selected order${count === 1 ? "" : "s"}? Paid orders and orders that cannot be cancelled will be skipped.`,
            confirmLabel: "Cancel orders",
            handler: executeBulkAction,
        },
    ];

    const openOrderFromRow = (event, orderId) => {
        if (event.target.closest("button, a, input, select, [role='checkbox'], [role='menuitem']")) {
            return;
        }

        setQuickOrderId(orderId);
    };

    const openOrderFromKeyboard = (event, orderId) => {
        if (event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;

        event.preventDefault();
        setQuickOrderId(orderId);
    };

    const activeFilterCount = [
        filters.search,
        filters.order_status,
        filters.payment_status,
        filters.payment_method,
        filters.date_from || filters.date_to,
        filters.sort !== "newest" ? filters.sort : "",
    ].filter(Boolean).length;

    return (
        <div className="space-y-4 p-4 md:p-6">
            <PageTitle title="Orders" />
            <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950">Orders</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Manage and process customer orders. Track payments, shipping, and delivery.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() => toastNotify.info("Order export will be available soon.")}
                    >
                        <Download className="size-4" /> Export
                    </Button>
                    <AddButton
                        disabled={!canCreate}
                        type="button"
                        onClick={() => navigate('/admin/ecommerce/orders/create')}
                    >
                        Add Order
                    </AddButton>
                </div>
            </header>

            <CourierSendResult failed={unsent} onClose={() => setUnsent([])} />

            <OrderStatusTabs
                summary={summary}
                activeStatus={filters.order_status}
                onChange={filterByStatus}
            />
            <div>
                <div className="relative z-20">
                    <DataTableFilters
                        title={
                            <div className="flex items-center gap-3">
                                <div>
                                    <p className="text-sm font-semibold leading-5 text-slate-800">
                                        Order List
                                    </p>
                                    {activeFilterCount ? (
                                        <p className="text-xs font-normal leading-4 text-slate-500">
                                            {activeFilterCount}{" "}
                                            {activeFilterCount === 1 ? "filter" : "filters"} applied
                                        </p>
                                    ) : null}
                                </div>
                            </div>
                        }
                        variant="dropdown"
                        fields={fields}
                        filters={filters}
                        setFilters={setFilters}
                        onSearch={() => {
                            setPage(1);
                            load(filters, 1);
                        }}
                        manual={false}
                        onReset={reset}
                        resetVisible={activeFilterCount > 0}
                        compactReset
                        debounceMs={500}
                    />
                    <BulkActions
                        actions={bulkActions}
                        selectedIds={selection.selectedIds}
                        onClear={selection.clearSelection}
                        onCompleted={selection.clearSelection}
                        can={can}
                        entityName="order"
                        floating
                    />
                </div>
                <div className="overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report dark:bg-cDarkView">
                    
                <DataTable
                    columns={columns}
                    data={orders}
                    loading={loading}
                    className="border-0 shadow-none"
                    selection={{ ...selection, disabled: loading, entityName: "order" }}
                    notFoundMessage={
                        <div>
                            <PackageCheck className="mx-auto mb-2 size-8 text-slate-300" />
                            <p className="text-sm text-slate-500">No orders found.</p>
                        </div>
                    }
                    renderRow={(order) => (
                        <DataTableRow
                            key={order.id}
                            onClick={(event) => openOrderFromRow(event, order.id)}
                            onKeyDown={(event) => openOrderFromKeyboard(event, order.id)}
                            tabIndex={0}
                            data-state={selection.isSelected(order.id) ? "selected" : undefined}
                            aria-label={`Quick review ${order.order_number}`}
                            className="cursor-pointer hover:bg-slate-50/60 data-[state=selected]:bg-blue-50/60 focus-visible:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                        >
                            <DataTableCell>
                                <button
                                    type="button"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        setQuickOrderId(order.id);
                                    }}
                                    className="font-semibold text-slate-900 hover:text-blue-600 hover:underline"
                                >
                                    {order.order_number}
                                </button>
                                <p className="mt-1 text-xs text-slate-500">
                                    {order.placed_at
                                        ? formatDateTime(order.placed_at)
                                        : "Not recorded"}
                                </p>
                                {order.sales_channel && (
                                    <span className="mt-1 inline-flex rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                        {titleCase(order.sales_channel)}
                                    </span>
                                )}
                            </DataTableCell>
                            <DataTableCell>
                                <OrderCustomerCell order={order} />
                            </DataTableCell>
                            <DataTableCell>
                                <OrderProductCell order={order} />
                            </DataTableCell>
                            <DataTableCell>
                                <strong>{money(order.grand_total, order.currency)}</strong>
                                <p className="mt-1 text-xs text-slate-500">
                                    {order.items_count} item{order.items_count === 1 ? "" : "s"}
                                </p>
                            </DataTableCell>
                            <DataTableCell>
                                <OrderPaymentCell order={order}>
                                    <Status value={order.payment_status} />
                                </OrderPaymentCell>
                            </DataTableCell>
                            <DataTableCell>
                                <Status value={order.order_status} />
                            </DataTableCell>
                            <DataTableCell className="text-right">
                                <OrderRowActions
                                    order={order}
                                    canEdit={canEdit}
                                    canCancel={canCancel}
                                    canAssign={canAssign}
                                    canViewInvoice={canViewInvoice}
                                    updating={updatingId === order.id}
                                    onOpenQuick={() => setQuickOrderId(order.id)}
                                    onViewFull={(section) =>
                                        navigate(
                                            `/admin/ecommerce/orders/${order.id}${section ? `#${section}` : ""}`
                                        )
                                    }
                                    onOpenInvoice={() =>
                                        navigate(`/admin/invoices/${order.invoice.id}`)
                                    }
                                    onStatusChange={(status, note = null) =>
                                        update(order, { order_status: status, note })
                                    }
                                    onAssignStaff={(staffId) => assignStaff(order, staffId)}
                                />
                            </DataTableCell>
                        </DataTableRow>
                    )}
                />
                <DataTablePagination
                    type="paginate"
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={filters.per_page}
                    perPageOptions={[15, 25, 50, 100]}
                    onPerPageChange={(value) => {
                        const next = { ...filters, per_page: value };
                        setFilters(next);
                        setPage(1);
                        load(next, 1);
                    }}
                />
                </div>
            </div>

            <QuickOrderDrawer
                open={Boolean(quickOrderId)}
                orderId={quickOrderId}
                canEdit={canEdit}
                canCancel={canCancel}
                onClose={() => setQuickOrderId(null)}
                onStatusChange={(order, status, note = null) => update(order, { order_status: status, note })}
                onViewFull={(orderId) => {
                    setQuickOrderId(null);
                    navigate(`/admin/ecommerce/orders/${orderId}`);
                }}
            />
        </div>
    );
}

function Status({ value }) {
    const styles = {
        pending: "bg-amber-50 text-amber-700 ring-amber-200",
        confirmed: "bg-blue-50 text-blue-700 ring-blue-200",
        processing: "bg-violet-50 text-violet-700 ring-violet-200",
        ready_to_ship: "bg-amber-50 text-amber-700 ring-amber-200",
        partially_shipped: "bg-sky-50 text-sky-700 ring-sky-200",
        partially_returned: "bg-orange-50 text-orange-700 ring-orange-200",
        shipped: "bg-cyan-50 text-cyan-700 ring-cyan-200",
        completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
        cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
        returned: "bg-slate-100 text-slate-700 ring-slate-200",
        unpaid: "bg-amber-50 text-amber-700 ring-amber-200",
        partial: "bg-orange-50 text-orange-700 ring-orange-200",
        paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
        overdue: "bg-rose-50 text-rose-700 ring-rose-200",
        refunded: "bg-slate-100 text-slate-700 ring-slate-200",
    };

    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                styles[value] || "bg-slate-100 text-slate-700 ring-slate-200"
            }`}
        >
            {value === "completed" ? "Delivered" : titleCase(value)}
        </span>
    );
}
