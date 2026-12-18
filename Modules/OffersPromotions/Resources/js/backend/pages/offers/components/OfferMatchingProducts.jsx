import { useEffect, useState } from "react";

import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { offerService } from "../../../services/offerService";

export default function OfferMatchingProducts({ offer }) {
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState("");
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        offerService
            .targets({ type: "products", offer_id: offer.id, search: query, cursor })
            .then(({ data }) => {
                if (!active) return;
                setResult((current) => ({
                    items: cursor ? [...current.items, ...data.data.items] : data.data.items,
                    meta: data.data.meta,
                }));
            })
            .catch(() => active && setError("Unable to load matching products."))
            .finally(() => active && setLoading(false));

        return () => {
            active = false;
        };
    }, [offer.id, query, cursor]);

    return (
        <div>
            <DataTableFilters
                variant="compact"
                title="Matching products"
                fields={[
                    {
                        name: "search",
                        type: "search",
                        placeholder: "Search name or SKU…",
                        showInToolbar: true,
                    },
                ]}
                filters={{ search }}
                setFilters={(next) => setSearch(next.search || "")}
                manual={false}
                onSearch={() => {
                    setCursor(null);
                    setQuery(search.trim());
                }}
                onReset={() => {
                    setSearch("");
                    setQuery("");
                    setCursor(null);
                }}
                debounceMs={400}
            />
            {error ? (
                <p role="alert" className="p-4 text-sm text-red-600">
                    {error}
                </p>
            ) : null}
            <DataTable
                className="rounded-b-xl rounded-t-none"
                columns={["Product", "Category", "Current price"]}
                data={result.items}
                loading={loading && !cursor}
                notFoundMessage="No published products match these offer rules."
                renderRow={(product) => (
                    <tr key={product.id} className="border-t border-slate-100 text-sm">
                        <td className="p-4">
                            <strong>{product.title}</strong>
                            <p className="text-slate-500">{product.sku || `#${product.id}`}</p>
                        </td>
                        <td className="p-4">{product.category_name || "—"}</td>
                        <td className="p-4">
                            {formatCurrency(product.sale_price || product.regular_price)}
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
