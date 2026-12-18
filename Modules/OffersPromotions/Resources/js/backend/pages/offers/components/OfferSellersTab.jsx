import { useEffect, useState } from "react";
import { Eye, MoreHorizontal } from "lucide-react";

import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { offerService } from "../../../services/offerService";

export default function OfferSellersTab({ offerId, onViewProducts }) {
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("");
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        offerService
            .sellers(offerId, { search: query, status, cursor, per_page: 20 })
            .then(({ data }) => {
                if (!active) return;
                setResult((current) => ({
                    items: cursor ? [...current.items, ...data.data.items] : data.data.items,
                    meta: data.data.meta || {},
                }));
            })
            .catch(() => active && setError("Unable to load participating sellers."))
            .finally(() => active && setLoading(false));

        return () => {
            active = false;
        };
    }, [offerId, query, status, cursor]);

    return (
        <div className="space-y-4">
            {error ? (
                <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                    {error}
                </p>
            ) : null}
            <DataTableFilters
                variant="compact"
                title="Participating sellers"
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: "Search seller...",
                        showInToolbar: true,
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Product status",
                        placeholder: "All statuses",
                        showInToolbar: true,
                        options: [
                            { value: "approved", label: "Approved" },
                            { value: "paused", label: "Paused" },
                            { value: "pending", label: "Pending" },
                            { value: "rejected", label: "Rejected" },
                        ],
                    },
                ]}
                filters={{ search, status }}
                setFilters={(next) => {
                    setSearch(next.search || "");
                    if ((next.status || "") !== status) {
                        setStatus(next.status || "");
                        setCursor(null);
                    }
                }}
                onSearch={() => {
                    setCursor(null);
                    setQuery(search.trim());
                }}
                onReset={() => {
                    setSearch("");
                    setQuery("");
                    setStatus("");
                    setCursor(null);
                }}
                debounceMs={400}
            />
            <DataTable
                className="rounded-b-xl rounded-t-none"
                columns={[
                    "Seller",
                    "Products",
                    "Approved",
                    "Pending",
                    "Orders",
                    "Offer sales",
                    "Actions",
                ]}
                data={result.items}
                loading={loading && !cursor}
                notFoundMessage="No sellers are participating in this offer yet."
                renderRow={(seller) => (
                    <tr key={seller.seller_id} className="border-t border-slate-100 text-sm">
                        <td className="p-4 font-medium text-slate-900">{seller.seller_name}</td>
                        <td className="p-4">{seller.product_count}</td>
                        <td className="p-4 text-emerald-700">{seller.approved_count}</td>
                        <td className="p-4 text-amber-700">{seller.pending_count}</td>
                        <td className="p-4">{seller.order_count}</td>
                        <td className="p-4 font-medium text-slate-900">
                            {formatCurrency(seller.sales_total)}
                        </td>
                        <td className="p-4">
                            <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        aria-label={`Manage ${seller.seller_name}`}
                                        className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                    >
                                        <MoreHorizontal size={18} />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="min-w-48">
                                    <DropdownMenuItem
                                        onClick={() => onViewProducts(Number(seller.seller_id), "")}
                                    >
                                        <Eye size={16} /> Manage products
                                    </DropdownMenuItem>
                                    {seller.pending_count > 0 ? (
                                        <DropdownMenuItem
                                            onClick={() =>
                                                onViewProducts(Number(seller.seller_id), "pending")
                                            }
                                        >
                                            <Eye size={16} /> Review pending
                                        </DropdownMenuItem>
                                    ) : null}
                                </DropdownMenuContent>
                            </DropdownMenu>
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
