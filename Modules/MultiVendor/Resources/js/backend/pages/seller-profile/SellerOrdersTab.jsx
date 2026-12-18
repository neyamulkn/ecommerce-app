import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerService } from "../../services/sellerService";

const initialFilters = { search: "", status: "", payment_status: "" };
const money = (value, currency = null) =>
    formatCurrency(value, currency);
const dateTime = (value) => (value ? formatDateTime(value) : "—");

export default function SellerOrdersTab({ sellerId }) {
    const [filters, setFilters] = useState(initialFilters);
    const [query, setQuery] = useState(initialFilters);
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerService
            .orders(sellerId, { ...query, cursor, per_page: 20 })
            .then(({ data }) => {
                if (!active) return;
                const next = data.data || { items: [], meta: {} };
                setResult((current) => ({
                    items: cursor ? [...current.items, ...next.items] : next.items,
                    meta: next.meta,
                }));
            })
            .catch(() => active && setError("Unable to load seller orders."))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [sellerId, query, cursor]);

    const applyFilters = (next = filters) => {
        setCursor(null);
        setQuery({ ...next });
    };

    return (
        <section>
            <DataTableFilters
                variant="compact"
                title="Seller orders"
                filters={filters}
                setFilters={setFilters}
                manual={false}
                debounceMs={400}
                onSearch={applyFilters}
                onReset={() => {
                    setFilters(initialFilters);
                    applyFilters(initialFilters);
                }}
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: "Search order or customer…",
                        showInToolbar: true,
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Order status",
                        placeholder: "All statuses",
                        showInToolbar: true,
                        options: [
                            { value: "pending", label: "Pending" },
                            { value: "processing", label: "Processing" },
                            { value: "shipped", label: "Shipped" },
                            { value: "completed", label: "Completed" },
                            { value: "cancelled", label: "Cancelled" },
                        ],
                    },
                    {
                        name: "payment_status",
                        type: "select",
                        label: "Payment status",
                        placeholder: "All payments",
                        options: [
                            { value: "unpaid", label: "Unpaid" },
                            { value: "partial", label: "Partially paid" },
                            { value: "paid", label: "Paid" },
                            { value: "refunded", label: "Refunded" },
                        ],
                    },
                ]}
            />
            {error ? <p className="border-x border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p> : null}
            <DataTable
                className="rounded-b-xl rounded-t-none"
                columns={["Order", "Customer", "Items", "Total", "Payment", "Status", "Placed"]}
                data={result.items}
                loading={loading && !cursor}
                notFoundMessage="This seller has no matching orders."
                renderRow={(order) => (
                    <tr key={order.id} className="border-t border-slate-100 text-sm">
                        <td className="p-4">
                            <Link
                                to={`/admin/ecommerce/orders/${order.order_id}`}
                                className="font-semibold text-slate-900 hover:text-cPrimary700 hover:underline"
                            >
                                {order.seller_order_number}
                            </Link>
                            <p className="text-xs text-slate-500">{order.order_number}</p>
                        </td>
                        <td className="p-4">{order.customer?.name || "—"}</td>
                        <td className="p-4">{order.item_count || 0}</td>
                        <td className="p-4 font-medium">{money(order.grand_total, order.currency)}</td>
                        <td className="p-4 capitalize">{order.payment_status || "—"}</td>
                        <td className="p-4 capitalize">{order.status}</td>
                        <td className="p-4 text-slate-500">{dateTime(order.placed_at)}</td>
                    </tr>
                )}
                footer={
                    <DataTablePagination
                        type="loadMoreButton"
                        meta={result.meta}
                        loading={loading}
                        hasMore={Boolean(result.meta?.next_cursor)}
                        loadMore={() => setCursor(result.meta.next_cursor)}
                    />
                }
            />
        </section>
    );
}
