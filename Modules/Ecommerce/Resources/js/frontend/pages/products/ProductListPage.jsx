import { ChevronLeft, ChevronRight, PackageSearch, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";

import ProductCard from "../../components/ProductCard";
import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { resolveStorefrontCurrency } from "../../utils/storefrontProduct";

const pagesAround = (current, last) =>
    [...new Set([1, current - 1, current, current + 1, last])]
        .filter((page) => page > 0 && page <= last)
        .sort((first, second) => first - second);

function ProductCardSkeleton() {
    return (
        <div className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="aspect-[4/3] bg-slate-100" />
            <div className="space-y-3 p-3.5">
                <div className="h-5 w-full rounded bg-slate-200" />
                <div className="h-4 w-2/3 rounded bg-slate-100" />
                <div className="h-7 w-28 rounded bg-slate-200" />
                <div className="h-9 w-full rounded-xl bg-slate-100" />
            </div>
        </div>
    );
}

export default function ProductListPage() {
    const frontendSettings = useOptionalFrontendSettings();
    const [searchParams, setSearchParams] = useSearchParams();
    const [searchDraft, setSearchDraft] = useState(searchParams.get("search") || "");
    const [products, setProducts] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [filterOptions, setFilterOptions] = useState({ categories: [], brands: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const filtersLoaded = useRef(false);
    const paramsKey = searchParams.toString();
    const currency = resolveStorefrontCurrency(frontendSettings);

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(new URLSearchParams(paramsKey).entries());

        setLoading(true);
        setError("");
        ecommerceStorefrontService
            .list(
                {
                    ...params,
                    per_page: 12,
                    include_filters: filtersLoaded.current ? undefined : 1,
                },
                { signal: controller.signal }
            )
            .then((response) => {
                setProducts(response.data?.data || []);
                setMeta(response.data?.meta || {});
                if (response.data?.filters) {
                    setFilterOptions(response.data.filters);
                    filtersLoaded.current = true;
                }
            })
            .catch((requestError) => {
                if (requestError?.code !== "ERR_CANCELED") {
                    setError(requestError.response?.data?.message || "Unable to load products.");
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [paramsKey]);

    useEffect(() => {
        setSearchDraft(searchParams.get("search") || "");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [paramsKey, searchParams]);

    useEffect(() => {
        document.title = "Shop Products";
    }, []);

    const activeFilterCount = useMemo(
        () =>
            [
                searchParams.get("search"),
                searchParams.get("category"),
                searchParams.get("brand"),
            ].filter(Boolean).length,
        [paramsKey, searchParams]
    );

    const updateFilter = (name, value) => {
        const next = new URLSearchParams(searchParams);
        if (value) next.set(name, value);
        else next.delete(name);
        next.delete("page");
        setSearchParams(next);
    };

    const submitSearch = (event) => {
        event.preventDefault();
        updateFilter("search", searchDraft.trim());
    };

    const clearFilters = () => {
        setSearchDraft("");
        setSearchParams({});
    };

    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        if (page > 1) next.set("page", String(page));
        else next.delete("page");
        setSearchParams(next);
    };

    const currentPage = Number(meta.current_page || 1);
    const lastPage = Number(meta.last_page || 1);
    const pages = pagesAround(currentPage, lastPage);

    return (
        <main className="min-h-screen bg-slate-50 pb-20 pt-28 text-slate-900">
            <section className="border-b border-slate-200 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
                    <p className="text-sm font-bold uppercase tracking-[0.2em] text-blue-600">
                        Online store
                    </p>
                    <div className="mt-2 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                        <div>
                            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                                Explore our products
                            </h1>
                            <p className="mt-2 max-w-2xl text-slate-500">
                                Search and compare available physical and digital products.
                            </p>
                        </div>
                        <p className="text-sm font-semibold text-slate-500">
                            {loading ? "Loading products…" : `${meta.total || 0} products found`}
                        </p>
                    </div>
                </div>
            </section>

            <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <div className="mb-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <form
                        onSubmit={submitSearch}
                        className="grid gap-3 lg:grid-cols-[1fr_220px_200px_190px_auto]"
                    >
                        <label className="relative block">
                            <Search
                                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                size={18}
                            />
                            <input
                                value={searchDraft}
                                onChange={(event) => setSearchDraft(event.target.value)}
                                placeholder="Search products, brands or SKU"
                                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                        </label>
                        <select
                            value={searchParams.get("category") || ""}
                            onChange={(event) => updateFilter("category", event.target.value)}
                            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                        >
                            <option value="">All categories</option>
                            {(filterOptions.categories || []).map((category) => (
                                <option key={category.id} value={category.slug}>
                                    {category.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={searchParams.get("brand") || ""}
                            onChange={(event) => updateFilter("brand", event.target.value)}
                            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                        >
                            <option value="">All brands</option>
                            {(filterOptions.brands || []).map((brand) => (
                                <option key={brand} value={brand}>
                                    {brand}
                                </option>
                            ))}
                        </select>
                        <select
                            value={searchParams.get("sort") || "latest"}
                            onChange={(event) =>
                                updateFilter(
                                    "sort",
                                    event.target.value === "latest" ? "" : event.target.value
                                )
                            }
                            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500"
                        >
                            <option value="latest">Newest first</option>
                            <option value="discount">Biggest discount</option>
                            <option value="name">Product name</option>
                            <option value="price_low">Price: low to high</option>
                            <option value="price_high">Price: high to low</option>
                        </select>
                        <button
                            type="submit"
                            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white transition hover:bg-blue-700"
                        >
                            <SlidersHorizontal size={16} /> Search
                        </button>
                    </form>
                    {activeFilterCount ? (
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="mt-3 text-sm font-semibold text-blue-600 hover:underline"
                        >
                            Clear {activeFilterCount} active filter
                            {activeFilterCount === 1 ? "" : "s"}
                        </button>
                    ) : null}
                </div>

                {error ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-700">
                        {error}
                    </div>
                ) : loading ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                        {Array.from({ length: 10 }).map((_, index) => (
                            <ProductCardSkeleton key={index} />
                        ))}
                    </div>
                ) : products.length ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                        {products.map((product) => (
                            <ProductCard
                                key={product.id}
                                product={product}
                                currency={currency}
                                variant="minimal"
                            />
                        ))}
                    </div>
                ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                        <PackageSearch className="mx-auto text-slate-300" size={48} />
                        <h2 className="mt-4 text-xl font-bold">No products found</h2>
                        <p className="mt-2 text-sm text-slate-500">
                            Try changing your search or filters.
                        </p>
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
                        >
                            View all products
                        </button>
                    </div>
                )}

                {!loading && !error && lastPage > 1 ? (
                    <nav
                        className="mt-10 flex items-center justify-center gap-2"
                        aria-label="Product pages"
                    >
                        <button
                            type="button"
                            disabled={currentPage <= 1}
                            onClick={() => goToPage(currentPage - 1)}
                            className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        {pages.map((page, index) => (
                            <span key={page} className="contents">
                                {index > 0 && page - pages[index - 1] > 1 ? (
                                    <span className="px-1 text-slate-400">…</span>
                                ) : null}
                                <button
                                    type="button"
                                    aria-current={page === currentPage ? "page" : undefined}
                                    onClick={() => goToPage(page)}
                                    className={`size-10 rounded-xl text-sm font-bold ${page === currentPage ? "bg-blue-600 text-white" : "border border-slate-200 bg-white hover:border-blue-300"}`}
                                >
                                    {page}
                                </button>
                            </span>
                        ))}
                        <button
                            type="button"
                            disabled={currentPage >= lastPage}
                            onClick={() => goToPage(currentPage + 1)}
                            className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </nav>
                ) : null}
            </section>
        </main>
    );
}
