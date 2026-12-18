import { ChevronLeft, ChevronRight, PackageSearch, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useStoreText from "@frontend/hooks/useStoreText";

import ProductCard from "../../components/ProductCard";
import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { resolveStorefrontCurrency } from "../../utils/storefrontProduct";

const SORT_OPTIONS = [
    ["latest", "Newest first"],
    ["discount", "Biggest discount"],
    ["name", "Product name"],
    ["price_low", "Price: low to high"],
    ["price_high", "Price: high to low"],
];

const FIELD =
    "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 lg:w-auto";

// Same grid for skeletons and products: 2 columns on phones, up to 5 on wide screens.
const GRID = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5";

const pagesAround = (current, last) =>
    [...new Set([1, current - 1, current, current + 1, last])]
        .filter((page) => page > 0 && page <= last)
        .sort((first, second) => first - second);

function ProductCardSkeleton() {
    return (
        <div className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="aspect-square bg-slate-100 sm:aspect-[4/3]" />
            <div className="space-y-2.5 p-2.5 sm:p-3.5">
                <div className="h-4 w-full rounded bg-slate-200" />
                <div className="h-4 w-2/3 rounded bg-slate-100" />
                <div className="h-6 w-20 rounded bg-slate-200" />
            </div>
        </div>
    );
}

export default function ProductListPage() {
    const t = useStoreText();
    const frontendSettings = useOptionalFrontendSettings();
    const [searchParams, setSearchParams] = useSearchParams();
    const [searchDraft, setSearchDraft] = useState(searchParams.get("search") || "");
    const [products, setProducts] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [filterOptions, setFilterOptions] = useState({ categories: [], brands: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [filtersOpen, setFiltersOpen] = useState(false);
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
                    setError(requestError.response?.data?.message || t("Unable to load products."));
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [paramsKey, t]);

    useEffect(() => {
        setSearchDraft(searchParams.get("search") || "");
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [paramsKey, searchParams]);

    useEffect(() => {
        document.title = t("Shop products");
    }, [t]);

    // The filter bottom sheet (phones) locks the page behind it and closes with Escape.
    useEffect(() => {
        if (!filtersOpen) return undefined;
        const close = (event) => event.key === "Escape" && setFiltersOpen(false);
        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", close);
        return () => {
            document.body.style.overflow = "";
            window.removeEventListener("keydown", close);
        };
    }, [filtersOpen]);

    const categoryName = useMemo(
        () =>
            (filterOptions.categories || []).find(
                (category) => category.slug === searchParams.get("category")
            )?.name,
        [filterOptions.categories, searchParams]
    );

    const activeFilters = [
        ["search", searchParams.get("search")],
        ["category", categoryName || searchParams.get("category")],
        ["brand", searchParams.get("brand")],
    ].filter(([, label]) => Boolean(label));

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
        setFiltersOpen(false);
    };

    const clearFilters = () => {
        setSearchDraft("");
        setSearchParams({});
        setFiltersOpen(false);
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
    const total = Number(meta.total || 0);

    return (
        <div className="min-h-screen bg-slate-50 pb-10 text-slate-900 lg:pb-20">
            <section className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-8 lg:px-8">
                <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="truncate text-xl font-black tracking-tight sm:text-3xl">
                            {categoryName || t("Explore our products")}
                        </h1>
                        <p className="mt-0.5 text-xs font-semibold text-slate-500 sm:mt-1 sm:text-sm">
                            {loading ? t("Loading products…") : t("{count} products found", { count: total })}
                        </p>
                    </div>
                </div>

                {/* Toolbar. The filter panel is one markup: a bottom sheet on phones, an inline row on desktop. */}
                <div className="mt-3 flex items-center gap-2 sm:mt-5 lg:rounded-2xl lg:border lg:border-[var(--theme-border)] lg:bg-[var(--theme-surface)] lg:p-3 lg:shadow-sm">
                    <button
                        type="button"
                        onClick={() => setFiltersOpen(true)}
                        className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 active:scale-95 lg:hidden"
                    >
                        <SlidersHorizontal size={16} /> {t("Filters")}
                        {activeFilters.length ? (
                            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-blue-600 px-1 text-[11px] text-white">
                                {activeFilters.length}
                            </span>
                        ) : null}
                    </button>

                    <div
                        className={`${filtersOpen ? "max-lg:fixed" : "max-lg:hidden"} inset-0 z-[80] lg:contents`}
                        role={filtersOpen ? "dialog" : undefined}
                        aria-modal={filtersOpen || undefined}
                        aria-label={t("Filters")}
                    >
                        <button
                            type="button"
                            aria-label={t("Close")}
                            onClick={() => setFiltersOpen(false)}
                            className="absolute inset-0 bg-slate-950/50 animate-in fade-in duration-200 lg:hidden"
                        />
                        <form
                            onSubmit={submitSearch}
                            className="absolute inset-x-0 bottom-0 grid gap-3 rounded-t-3xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl animate-in slide-in-from-bottom duration-300 lg:static lg:flex lg:flex-1 lg:items-center lg:gap-2 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none lg:animate-none"
                        >
                            <div className="flex items-center justify-between lg:hidden">
                                <span className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-slate-200" />
                            </div>
                            <div className="flex items-center justify-between lg:hidden">
                                <h2 className="text-lg font-black">{t("Filters")}</h2>
                                <button
                                    type="button"
                                    onClick={() => setFiltersOpen(false)}
                                    aria-label={t("Close")}
                                    className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                            <label className="relative block lg:flex-1">
                                <Search
                                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                    size={18}
                                />
                                <input
                                    type="search"
                                    enterKeyHint="search"
                                    value={searchDraft}
                                    onChange={(event) => setSearchDraft(event.target.value)}
                                    placeholder={t("Search products, brands or SKU")}
                                    aria-label={t("Search products")}
                                    className={`${FIELD} pl-10 lg:w-full`}
                                />
                            </label>
                            <select
                                value={searchParams.get("category") || ""}
                                onChange={(event) => updateFilter("category", event.target.value)}
                                aria-label={t("Category")}
                                className={`${FIELD} lg:max-w-56`}
                            >
                                <option value="">{t("All categories")}</option>
                                {(filterOptions.categories || []).map((category) => (
                                    <option key={category.id} value={category.slug}>
                                        {category.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={searchParams.get("brand") || ""}
                                onChange={(event) => updateFilter("brand", event.target.value)}
                                aria-label={t("Brand")}
                                className={`${FIELD} lg:max-w-48`}
                            >
                                <option value="">{t("All brands")}</option>
                                {(filterOptions.brands || []).map((brand) => (
                                    <option key={brand} value={brand}>
                                        {brand}
                                    </option>
                                ))}
                            </select>
                            <div className="grid grid-cols-2 gap-2 pt-1 lg:contents">
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="h-11 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 lg:hidden"
                                >
                                    {t("Clear all")}
                                </button>
                                <button
                                    type="submit"
                                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white transition hover:bg-blue-700"
                                >
                                    <Search size={16} className="hidden lg:block" />
                                    <span className="lg:hidden">{t("Show {count} results", { count: total })}</span>
                                    <span className="hidden lg:inline">{t("Search")}</span>
                                </button>
                            </div>
                        </form>
                    </div>

                    <select
                        value={searchParams.get("sort") || "latest"}
                        onChange={(event) =>
                            updateFilter("sort", event.target.value === "latest" ? "" : event.target.value)
                        }
                        aria-label={t("Sort products")}
                        className="ml-auto h-10 min-w-0 max-w-[55%] rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500 lg:ml-0 lg:h-11 lg:max-w-none lg:rounded-xl"
                    >
                        {SORT_OPTIONS.map(([value, label]) => (
                            <option key={value} value={value}>
                                {t(label)}
                            </option>
                        ))}
                    </select>
                </div>

                {activeFilters.length ? (
                    <div className="store-rail mt-3 gap-2 lg:flex-wrap">
                        {activeFilters.map(([name, label]) => (
                            <button
                                key={name}
                                type="button"
                                onClick={() => updateFilter(name, "")}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-blue-50 px-3 text-xs font-bold text-blue-700 active:scale-95"
                            >
                                {label} <X size={14} />
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="h-8 px-2 text-xs font-bold text-slate-500 hover:text-slate-900"
                        >
                            {t("Clear all")}
                        </button>
                    </div>
                ) : null}
            </section>

            <section className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8">
                {error ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-700">
                        {error}
                    </div>
                ) : loading ? (
                    <div className={GRID}>
                        {Array.from({ length: 10 }).map((_, index) => (
                            <ProductCardSkeleton key={index} />
                        ))}
                    </div>
                ) : products.length ? (
                    <div className={GRID}>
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
                        <h2 className="mt-4 text-xl font-bold">{t("No products found")}</h2>
                        <p className="mt-2 text-sm text-slate-500">
                            {t("Try changing your search or filters.")}
                        </p>
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
                        >
                            {t("View all products")}
                        </button>
                    </div>
                )}

                {!loading && !error && lastPage > 1 ? (
                    <nav
                        className="mt-8 flex items-center justify-center gap-1.5 sm:mt-10 sm:gap-2"
                        aria-label={t("Product pages")}
                    >
                        <button
                            type="button"
                            disabled={currentPage <= 1}
                            onClick={() => goToPage(currentPage - 1)}
                            aria-label={t("Previous page")}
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
                            aria-label={t("Next page")}
                            className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </nav>
                ) : null}
            </section>
        </div>
    );
}
