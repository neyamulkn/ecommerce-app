import { Edit3, Package, Plus, Search, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";
import { businessShowcaseProductService } from "../../services/businessShowcaseService";

const statusClasses = {
    published: "bg-emerald-100 text-emerald-700",
    draft: "bg-amber-100 text-amber-700",
    archived: "bg-slate-100 text-slate-600",
};

export default function BusinessShowcaseProductList() {
    const can = useCan();
    const [products, setProducts] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [filters, setFilters] = useState({ search: "", status: "", page: 1 });
    const [loading, setLoading] = useState(true);

    const loadProducts = useCallback(async () => {
        setLoading(true);
        try {
            const response = await businessShowcaseProductService.list(filters);
            setProducts(response.data?.data || []);
            setMeta(response.data?.meta || { current_page: 1, last_page: 1, total: 0 });
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Products could not be loaded.");
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        const timer = setTimeout(loadProducts, 250);
        return () => clearTimeout(timer);
    }, [loadProducts]);

    const removeProduct = async (product) => {
        if (!window.confirm(`Delete “${product.name}”?`)) return;
        try {
            await businessShowcaseProductService.destroy(product.id);
            toastNotify.success("Product deleted successfully.");
            loadProducts();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Product could not be deleted.");
        }
    };

    const changeStatus = async (product, status) => {
        try {
            await businessShowcaseProductService.updateStatus(product.id, status);
            toastNotify.success("Product status updated.");
            loadProducts();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Status could not be updated.");
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Products</h1>
                    <p className="text-sm text-slate-500">Manage catalog products, specifications and inquiry details.</p>
                </div>
                {can("business-showcase-products-create") ? (
                    <Button asChild className="gap-2">
                        <Link to="/admin/business-showcase/products/create"><Plus size={16} /> Add Product</Link>
                    </Button>
                ) : null}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4 dark:border-cDarkCharcoal">
                    <label className="relative min-w-64 flex-1">
                        <Search className="absolute left-3 top-2.5 text-slate-400" size={17} />
                        <input className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" placeholder="Search name, SKU or model" value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value, page: 1 }))} />
                    </label>
                    <select className="h-10 rounded-lg border border-slate-200 px-3 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))}>
                        <option value="">All statuses</option>
                        <option value="published">Published</option>
                        <option value="draft">Draft</option>
                        <option value="archived">Archived</option>
                    </select>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[850px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900/30"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Category / Brand</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-cDarkCharcoal">
                            {products.map((product) => (
                                <tr key={product.id}>
                                    <td className="px-4 py-3"><div className="flex items-center gap-3">{product.thumbnail ? <a href={`/products/${product.slug}`} target="_blank" rel="noreferrer"><img src={product.thumbnail} alt="" className="size-12 rounded-lg border object-cover" /></a> : <div className="flex size-12 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><Package size={20} /></div>}<div><div className="font-semibold"><a className="text-slate-800 hover:text-cPrimary600 hover:underline dark:text-white" href={`/products/${product.slug}`} target="_blank" rel="noreferrer">{product.name}</a> {product.is_featured ? <Star className="inline text-amber-400" size={14} fill="currentColor" /> : null}</div><div className="text-xs text-slate-400">{product.sku || product.slug}</div></div></div></td>
                                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300"><div>{product.category?.name || "—"}</div><div className="text-xs text-slate-400">{product.brand?.name || "No brand"}</div></td>
                                    <td className="px-4 py-3 font-medium">{product.show_price && product.price !== null ? formatCurrency(product.price) : "Contact for price"}</td>
                                    <td className="px-4 py-3">{can("business-showcase-products-status") ? <select value={product.status} onChange={(event) => changeStatus(product, event.target.value)} className={`rounded-full border-0 px-2.5 py-1 text-xs font-semibold ${statusClasses[product.status] || statusClasses.draft}`}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select> : <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[product.status] || statusClasses.draft}`}>{product.status}</span>}</td>
                                    <td className="px-4 py-3"><div className="flex justify-end gap-2">{can("business-showcase-products-edit") ? <Button asChild size="sm" variant="outline"><Link to={`/admin/business-showcase/products/${product.id}/edit`}><Edit3 size={14} /> Edit</Link></Button> : null}{can("business-showcase-products-delete") ? <Button size="sm" variant="outline" className="text-red-600" onClick={() => removeProduct(product)}><Trash2 size={14} /> Delete</Button> : null}</div></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {!loading && products.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No products found. Add the first catalog product.</div> : null}
                    {loading ? <div className="p-10 text-center text-sm text-slate-500">Loading products…</div> : null}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 p-4 text-sm dark:border-cDarkCharcoal"><span className="text-slate-500">{meta.total || 0} products</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={meta.current_page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Previous</Button><Button variant="outline" size="sm" disabled={meta.current_page >= meta.last_page} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Next</Button></div></div>
            </div>
        </div>
    );
}
