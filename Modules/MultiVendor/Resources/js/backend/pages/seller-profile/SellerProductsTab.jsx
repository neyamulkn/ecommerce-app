import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import DataTable from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useCan from "@backend/hooks/useCan";
import { formatCurrency } from "@backend/utils/currencyFormat";

import { sellerService } from "../../services/sellerService";

const initialFilters = { search: "", status: "", per_page: 15 };

export default function SellerProductsTab({ sellerId }) {
    const can = useCan();
    const [filters, setFilters] = useState(initialFilters);
    const [query, setQuery] = useState(initialFilters);
    const [page, setPage] = useState(1);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerService
            .products(sellerId, { ...query, page })
            .then(({ data }) => active && setResult(data.data || { items: [], meta: {} }))
            .catch(() => active && setError("Unable to load seller products."))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [sellerId, query, page]);

    const applyFilters = (next = filters) => {
        setPage(1);
        setQuery({ ...next });
    };
    const changePerPage = (perPage) => {
        const next = { ...filters, per_page: Number(perPage) || 15 };
        setFilters(next);
        applyFilters(next);
    };

    return (
        <section>
            <DataTableFilters
                variant="compact"
                title="Seller products"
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
                        placeholder: "Search product or SKU…",
                        showInToolbar: true,
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        placeholder: "All statuses",
                        showInToolbar: true,
                        options: [
                            { value: "published", label: "Published" },
                            { value: "draft", label: "Draft" },
                            { value: "archived", label: "Archived" },
                        ],
                    },
                ]}
            />
            {error ? <p className="border-x border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p> : null}
            <DataTable
                className="rounded-b-xl rounded-t-none"
                columns={["Product", "Price", "Stock", "Variants", "Status"]}
                data={result.items || []}
                loading={loading}
                notFoundMessage="This seller has no matching products."
                renderRow={(product) => (
                    <tr key={product.id} className="border-t border-slate-100 text-sm">
                        <td className="p-4">
                            {can("ecommerce-products-edit") ? (
                                <Link
                                    to={`/admin/ecommerce/products/${product.id}/edit`}
                                    className="font-semibold text-slate-900 hover:text-cPrimary700 hover:underline"
                                >
                                    {product.title}
                                </Link>
                            ) : (
                                <strong>{product.title}</strong>
                            )}
                            <p className="text-xs text-slate-500">{product.sku || "—"}</p>
                        </td>
                        <td className="p-4">
                            {formatCurrency(product.sale_price || product.regular_price)}
                        </td>
                        <td className="p-4">{product.variant_stock || product.stock}</td>
                        <td className="p-4">{product.variants_count || 0}</td>
                        <td className="p-4 capitalize">{product.status}</td>
                    </tr>
                )}
                footer={
                    <DataTablePagination
                        type="paginate"
                        meta={result.meta || {}}
                        page={page}
                        setPage={setPage}
                        loading={loading}
                        perPage={filters.per_page}
                        perPageOptions={[15, 25, 50]}
                        onPerPageChange={changePerPage}
                    />
                }
            />
        </section>
    );
}
