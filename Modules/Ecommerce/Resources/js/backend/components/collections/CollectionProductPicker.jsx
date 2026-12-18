import { useEffect, useState } from "react";

import DataTable from "@backend/components/table/DataTable";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";

import { ecommerceCollectionService } from "../../services/ecommerceCollectionService";

export default function CollectionProductPicker({ value = [], onChange, categories = [] }) {
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState([]);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [categoryId, setCategoryId] = useState("");
    const [minimumPrice, setMinimumPrice] = useState("");
    const [maximumPrice, setMaximumPrice] = useState("");
    const [reviewOnly, setReviewOnly] = useState(false);
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState({ items: [], meta: {} });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    const selectedKey = JSON.stringify(selected);

    useEffect(() => {
        if (!open) return undefined;

        let active = true;
        const timer = setTimeout(() => {
            setLoading(true);
            setError("");
            ecommerceCollectionService
                .productCandidates({
                    search,
                    status,
                    category_id: categoryId || undefined,
                    minimum_price: minimumPrice || undefined,
                    maximum_price: maximumPrice || undefined,
                    selected_only: reviewOnly ? 1 : 0,
                    selected_ids: JSON.parse(selectedKey),
                    cursor,
                })
                .then(({ data }) => {
                    if (active) setResult(data.data);
                })
                .catch(() => {
                    if (active) setError("Unable to load products.");
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        }, 250);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [
        open,
        search,
        status,
        categoryId,
        minimumPrice,
        maximumPrice,
        reviewOnly,
        cursor,
        selectedKey,
        revision,
    ]);

    const toggle = (id) =>
        setSelected((current) =>
            current.includes(id)
                ? current.filter((item) => item !== id)
                : current.length < 500
                  ? [...current, id]
                  : current
        );
    const allShown =
        result.items.length > 0 && result.items.every((item) => selected.includes(item.id));

    return (
        <div>
            <Button
                type="button"
                variant="outline"
                title="Select collection products"
                onClick={() => {
                    setSelected(value.map(Number));
                    setSearch("");
                    setStatus("");
                    setCategoryId("");
                    setMinimumPrice("");
                    setMaximumPrice("");
                    setReviewOnly(false);
                    setCursor(null);
                    setOpen(true);
                }}
            >
                {value.length ? `Manage ${value.length} selected products` : "Select products"}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="flex max-h-[90vh] w-[min(960px,calc(100vw-2rem))] max-w-none flex-col">
                    <DialogHeader>
                        <DialogTitle>Select products</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-slate-500">
                        Search and filter without loading the full catalog. You can select up to 500
                        products in a manual collection.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                        <input
                            aria-label="Search products"
                            placeholder="Search by product name or SKU..."
                            className="rounded-lg border px-3 py-2 lg:col-span-2"
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setCursor(null);
                            }}
                        />
                        <select
                            aria-label="Product status"
                            className="rounded-lg border px-3 py-2"
                            value={status}
                            onChange={(event) => {
                                setStatus(event.target.value);
                                setCursor(null);
                            }}
                        >
                            <option value="">All statuses</option>
                            <option value="published">Published</option>
                            <option value="draft">Draft</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="archived">Archived</option>
                        </select>
                        <select
                            aria-label="Product category"
                            className="rounded-lg border px-3 py-2"
                            value={categoryId}
                            onChange={(event) => {
                                setCategoryId(event.target.value);
                                setCursor(null);
                            }}
                        >
                            <option value="">All categories</option>
                            {categories.map((category) => (
                                <option key={category.id} value={category.id}>
                                    {category.name}
                                </option>
                            ))}
                        </select>
                        <input
                            aria-label="Minimum product price"
                            type="number"
                            min="0"
                            placeholder="Min price"
                            className="rounded-lg border px-3 py-2"
                            value={minimumPrice}
                            onChange={(event) => {
                                setMinimumPrice(event.target.value);
                                setCursor(null);
                            }}
                        />
                        <input
                            aria-label="Maximum product price"
                            type="number"
                            min="0"
                            placeholder="Max price"
                            className="rounded-lg border px-3 py-2"
                            value={maximumPrice}
                            onChange={(event) => {
                                setMaximumPrice(event.target.value);
                                setCursor(null);
                            }}
                        />
                        <Button
                            type="button"
                            variant={reviewOnly ? "default" : "outline"}
                            onClick={() => {
                                setReviewOnly((current) => !current);
                                setCursor(null);
                            }}
                        >
                            Review selection
                        </Button>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                        <strong>{selected.length} selected</strong>
                        <button
                            type="button"
                            title="Clear selected products"
                            onClick={() => setSelected([])}
                            className="text-blue-600"
                        >
                            Clear selection
                        </button>
                    </div>
                    {error ? (
                        <p role="alert" className="text-red-600">
                            {error}{" "}
                            <button
                                type="button"
                                title="Retry loading products"
                                className="underline"
                                onClick={() => setRevision((current) => current + 1)}
                            >
                                Retry
                            </button>
                        </p>
                    ) : null}
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        <DataTable
                            data={loading ? [] : result.items}
                            loading={loading}
                            columns={[
                                {
                                    key: "check",
                                    label: (
                                        <input
                                            aria-label="Select products on this page"
                                            type="checkbox"
                                            disabled={loading || !result.items.length}
                                            checked={allShown}
                                            onChange={() =>
                                                setSelected((current) =>
                                                    allShown
                                                        ? current.filter(
                                                              (id) =>
                                                                  !result.items.some(
                                                                      (item) => item.id === id
                                                                  )
                                                          )
                                                        : [
                                                              ...new Set([
                                                                  ...current,
                                                                  ...result.items.map(
                                                                      (item) => item.id
                                                                  ),
                                                              ]),
                                                          ].slice(0, 500)
                                                )
                                            }
                                        />
                                    ),
                                },
                                "Product",
                                "Category",
                                "Price",
                            ]}
                            renderRow={(product) => (
                                <tr key={product.id} className="border-t border-slate-100">
                                    <td className="p-3">
                                        <input
                                            aria-label={`Select ${product.title}`}
                                            type="checkbox"
                                            checked={selected.includes(product.id)}
                                            disabled={
                                                selected.length >= 500 &&
                                                !selected.includes(product.id)
                                            }
                                            onChange={() => toggle(product.id)}
                                        />
                                    </td>
                                    <td className="p-3">
                                        <strong>{product.title}</strong>
                                        <p className="text-xs text-slate-500">
                                            {product.sku || "No SKU"}
                                        </p>
                                    </td>
                                    <td className="p-3 text-sm text-slate-600">
                                        {product.categories?.map((category) => category.name).join(", ") ||
                                            "Uncategorized"}
                                    </td>
                                    <td className="p-3 text-sm font-semibold tabular-nums text-slate-800">
                                        {formatPrice(product.sale_price ?? product.regular_price)}
                                        {product.sale_price != null ? (
                                            <span className="ml-2 font-normal text-slate-400 line-through">
                                                {formatPrice(product.regular_price)}
                                            </span>
                                        ) : null}
                                    </td>
                                </tr>
                            )}
                        />
                    </div>
                    <DataTablePagination
                        meta={result.meta}
                        cursor={cursor}
                        setCursor={setCursor}
                        loading={loading}
                    />
                    <div className="flex justify-end gap-2 border-t pt-4">
                        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            onClick={() => {
                                onChange(selected);
                                setOpen(false);
                            }}
                        >
                            Use selection
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function formatPrice(value) {
    return Number(value || 0).toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    });
}
