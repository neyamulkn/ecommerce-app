import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { sellerApi } from "./sellerApi";
import useSellerCan from "./useSellerCan";

const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Something went wrong. Please try again.";

export function SellerProductList() {
    const can = useSellerCan();
    const canManage = can("seller-products-manage");
    const location = useLocation();
    const [products, setProducts] = useState([]);
    const [cursor, setCursor] = useState(null);
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setLoading(true);
        setError("");
        sellerApi
            .products({ search: query, status, cursor, per_page: 20 })
            .then(({ data }) => {
                if (!active) return;
                setProducts((current) => (cursor ? [...current, ...data.data] : data.data));
                setNextCursor(data.meta?.next_cursor || null);
            })
            .catch((requestError) => active && setError(errorMessage(requestError)))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [query, status, cursor]);

    const [nextCursor, setNextCursor] = useState(null);
    const filter = (event) => {
        event.preventDefault();
        setProducts([]);
        setCursor(null);
        setQuery(search.trim());
    };

    return (
        <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950">My products</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Create products as drafts for admin review.
                    </p>
                </div>
                {canManage ? (
                    <Link
                        to="/seller/products/new"
                        className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                        Add product
                    </Link>
                ) : null}
            </div>
            {location.state?.notice ? (
                <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800" role="status">
                    {location.state.notice}
                </p>
            ) : null}
            <form className="flex flex-wrap gap-2" onSubmit={filter}>
                <input
                    className={`${inputClass} mt-0 min-w-52 flex-1`}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name or SKU"
                    aria-label="Search products"
                />
                <select
                    className={`${inputClass} mt-0 w-auto`}
                    value={status}
                    onChange={(event) => {
                        setProducts([]);
                        setCursor(null);
                        setStatus(event.target.value);
                    }}
                    aria-label="Filter by status"
                >
                    <option value="">All statuses</option>
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                </select>
                <button className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-100">
                    Search
                </button>
            </form>
            {error ? (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </p>
            ) : null}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Product</th>
                            <th className="px-4 py-3">Price</th>
                            <th className="px-4 py-3">Stock</th>
                            <th className="px-4 py-3">Status</th>
                            {canManage ? <th className="px-4 py-3">Action</th> : null}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {products.map((product) => (
                            <tr key={product.id}>
                                <td className="px-4 py-3">
                                    <div className="flex items-center gap-3">
                                        {product.thumbnail ? (
                                            <img
                                                className="size-11 rounded-lg object-cover"
                                                src={product.thumbnail}
                                                alt=""
                                            />
                                        ) : (
                                            <span className="size-11 rounded-lg bg-slate-100" />
                                        )}
                                        <div>
                                            <p className="font-semibold text-slate-900">
                                                {product.title}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {product.sku ||
                                                    product.categories?.primary?.name ||
                                                    "No SKU"}
                                            </p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-3">
                                    {product.sale_price || product.regular_price}
                                </td>
                                <td className="px-4 py-3">{product.stock}</td>
                                <td className="px-4 py-3 capitalize">{product.status}</td>
                                {canManage ? <td className="px-4 py-3">
                                    <Link
                                        className="font-semibold text-blue-700 hover:underline"
                                        to={product.product_structure === "bundle" ? `/seller/bundles/${product.id}/edit` : `/seller/products/${product.id}/edit`}
                                    >
                                        Edit
                                    </Link>
                                </td> : null}
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!products.length && !loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                        No products found. Add your first product to get started.
                    </p>
                ) : null}
            </div>
            {loading ? <p className="text-sm text-slate-500">Loading products...</p> : null}
            {nextCursor && !loading ? (
                <button
                    type="button"
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50"
                    onClick={() => setCursor(nextCursor)}
                >
                    Load more
                </button>
            ) : null}
        </section>
    );
}

