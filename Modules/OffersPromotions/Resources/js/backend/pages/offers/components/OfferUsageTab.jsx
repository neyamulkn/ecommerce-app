import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import DataTable from "@backend/components/table/DataTable";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { offerService } from "../../../services/offerService";

export default function OfferUsageTab({ offerId }) {
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: {}, summary: null });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        offerService
            .usages(offerId, { cursor, per_page: 20 })
            .then(({ data }) => {
                if (!active) return;
                setResult((current) => ({
                    items: cursor ? [...current.items, ...data.data.items] : data.data.items,
                    meta: data.data.meta,
                    summary: data.data.summary || current.summary,
                }));
            })
            .catch(() => active && setError("Unable to load offer usage."))
            .finally(() => active && setLoading(false));

        return () => {
            active = false;
        };
    }, [offerId, cursor]);

    const summary = result.summary;

    return (
        <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
                {[
                    ["Orders", summary?.order_count ?? "—"],
                    ["Offer units", summary?.units_used ?? "—"],
                    ["Discount given", summary ? formatCurrency(summary.discount_total) : "—"],
                ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-slate-200 bg-white p-5">
                        <p className="text-sm text-slate-500">{label}</p>
                        <p className="mt-1 text-xl font-semibold text-slate-900">{value}</p>
                    </div>
                ))}
            </div>
            {error ? (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            ) : null}
            <DataTable
                columns={["Order", "Status", "Units", "Discount", "Used at"]}
                data={result.items}
                loading={loading && !cursor}
                notFoundMessage="No orders have used this offer yet."
                renderRow={(usage) => (
                    <tr key={usage.id} className="border-t border-slate-100 text-sm">
                        <td className="p-4">
                            {usage.order_number ? (
                                <Link
                                    className="font-medium text-blue-600 hover:underline"
                                    to={`/admin/ecommerce/orders/${usage.order_id}`}
                                >
                                    {usage.order_number}
                                </Link>
                            ) : (
                                `Order #${usage.order_id}`
                            )}
                        </td>
                        <td className="p-4 capitalize">{usage.order_status || "—"}</td>
                        <td className="p-4">{usage.quantity}</td>
                        <td className="p-4">{formatCurrency(usage.discount_amount)}</td>
                        <td className="p-4">
                            {usage.created_at ? formatDateTime(usage.created_at) : "—"}
                        </td>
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
        </div>
    );
}
