import { ChevronLeft, ChevronRight, PackageSearch, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useDocumentTitle from "@frontend/hooks/useDocumentTitle";
import useStoreText from "@frontend/hooks/useStoreText";
import { formatCurrency } from "@/shared/utils/currencyFormat";

import { resolveStorefrontCurrency } from "../../utils/storefrontProduct";
import DealProductCard, { ProductCardSkeleton } from "./DealProductCard";
import ProductFilterPanel, { listParam } from "./ProductFilterPanel";

const PER_PAGE = 24;

const SORT_OPTIONS = [
    ["latest", "Newest first"],
    ["discount", "Biggest discount"],
    ["rating", "Top rated"],
    ["price_low", "Price: low to high"],
    ["price_high", "Price: high to low"],
    ["name", "Product name"],
];


// 2 columns on phones, 3 on tablets and next to the sidebar, 4 on wide screens.
const GRID = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4";

const pagesAround = (current, last) =>
    [...new Set([1, current - 1, current, current + 1, last])]
        .filter((page) => page > 0 && page <= last)
        .sort((first, second) => first - second);

function Pagination({ current, last, onPage }) {
    const t = useStoreText();
    const pages = pagesAround(current, last);
    const button = "inline-flex size-10 items-center justify-center rounded-xl text-sm font-bold";

    return (
        <nav className="flex items-center justify-center gap-1.5 sm:gap-2" aria-label={t("Product pages")}>
            <button type="button" disabled={current <= 1} onClick={() => onPage(current - 1)} aria-label={t("Previous page")}
                className={`${button} border border-slate-200 bg-white disabled:opacity-40`}>
                <ChevronLeft size={18} />
            </button>
            {pages.map((page, index) => (
                <span key={page} className="contents">
                    {index > 0 && page - pages[index - 1] > 1 ? <span className="px-1 text-slate-400">…</span> : null}
                    <button type="button" aria-current={page === current ? "page" : undefined} onClick={() => onPage(page)}
                        className={`${button} ${page === current ? "bg-[var(--theme-primary,#2563eb)] text-white" : "border border-slate-200 bg-white hover:border-slate-300"}`}>
                        {page}
                    </button>
                </span>
            ))}
            <button type="button" disabled={current >= last} onClick={() => onPage(current + 1)} aria-label={t("Next page")}
                className={`${button} border border-slate-200 bg-white disabled:opacity-40`}>
                <ChevronRight size={18} />
            </button>
        </nav>
    );
}

/**
 * Product grid with filters, sort, removable filter chips and pagination, all kept in the URL.
 *
 * `load(params, { signal })` fetches one page and resolves to { products, meta, filters? } (filters only when
 * `params.include_filters` is set). `title(params, categoryNames)` returns the page heading, or null for none.
 * `showStock` shows "Only N left" on low-stock cards.
 */
export default function FilterableProductList({ load, title: makeTitle = null, emptyTitle = "No products found", showStock = false }) {
    const t = useStoreText();
    const frontendSettings = useOptionalFrontendSettings();
    const [searchParams, setSearchParams] = useSearchParams();
    const [products, setProducts] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [filterOptions, setFilterOptions] = useState({ categories: [], brands: [], price: null });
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
        load({ ...params, per_page: PER_PAGE, include_filters: filtersLoaded.current ? undefined : 1 }, { signal: controller.signal })
            .then((result) => {
                setProducts(result.products || []);
                setMeta(result.meta || {});
                if (result.filters) {
                    setFilterOptions(result.filters);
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
    }, [paramsKey, load, t]);

    // A new page of results starts at the top; filter changes keep the scroll where the visitor is.
    const page = searchParams.get("page");
    useEffect(() => {
        if (page) window.scrollTo({ top: 0, behavior: "smooth" });
    }, [page]);

    const categoryNames = useMemo(
        () => Object.fromEntries((filterOptions.categories || []).map((category) => [category.slug, category.name])),
        [filterOptions.categories]
    );

    const update = useCallback((changes) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            Object.entries(changes).forEach(([name, value]) => {
                if (value === "" || value === null || value === undefined) next.delete(name);
                else next.set(name, String(value));
            });
            next.delete("page");
            return next;
        });
    }, [setSearchParams]);

    const reset = () => {
        const next = new URLSearchParams();
        if (searchParams.get("sort")) next.set("sort", searchParams.get("sort"));
        setSearchParams(next);
    };

    const goToPage = (target) => {
        const next = new URLSearchParams(searchParams);
        if (target > 1) next.set("page", String(target));
        else next.delete("page");
        setSearchParams(next);
    };

    const closeFilters = useCallback(() => setFiltersOpen(false), []);

    // Removable chips for every active filter; list filters get one chip per value.
    const chips = [];
    if (searchParams.get("search")) chips.push({ key: "search", label: `“${searchParams.get("search")}”`, remove: { search: "" } });
    for (const name of ["category", "brand"]) {
        const values = listParam(searchParams, name);
        values.forEach((value) => chips.push({
            key: `${name}-${value}`,
            label: name === "category" ? categoryNames[value] || value : value,
            remove: { [name]: values.filter((item) => item !== value).join(",") },
        }));
    }
    const minPrice = searchParams.get("min_price");
    const maxPrice = searchParams.get("max_price");
    if (minPrice || maxPrice) {
        chips.push({
            key: "price",
            label: minPrice && maxPrice ? `${formatCurrency(minPrice, currency)} – ${formatCurrency(maxPrice, currency)}`
                : minPrice ? t("{amount} & above", { amount: formatCurrency(minPrice, currency) })
                    : t("Under {amount}", { amount: formatCurrency(maxPrice, currency) }),
            remove: { min_price: "", max_price: "" },
        });
    }
    if (searchParams.get("min_discount")) chips.push({ key: "discount", label: t("{percent}% off or more", { percent: searchParams.get("min_discount") }), remove: { min_discount: "" } });
    if (searchParams.get("min_rating")) chips.push({ key: "rating", label: t("{rating}★ & up", { rating: searchParams.get("min_rating") }), remove: { min_rating: "" } });
    if (searchParams.get("in_stock") === "1") chips.push({ key: "stock", label: t("In stock only"), remove: { in_stock: "" } });
    if (searchParams.get("on_sale") === "1") chips.push({ key: "sale", label: t("On sale"), remove: { on_sale: "" } });

    const activeCount = chips.length;


    const title = makeTitle ? makeTitle(searchParams, categoryNames) : null;

    useDocumentTitle(title);

    const currentPage = Number(meta.current_page || 1);
    const lastPage = Number(meta.last_page || 1);
    const total = Number(meta.total || 0);

    return (
        <div className="mx-auto max-w-[var(--theme-container,1320px)] px-4 pt-4 sm:px-5 sm:pt-6">
                {title ? <h1 className="mb-3 truncate text-xl font-black tracking-tight sm:mb-5 sm:text-3xl">{title}</h1> : null}

                <div className="grid gap-5 lg:grid-cols-[264px_minmax(0,1fr)] lg:items-start">
                    <ProductFilterPanel
                        options={filterOptions}
                        params={searchParams}
                        currency={currency}
                        total={total}
                        open={filtersOpen}
                        onClose={closeFilters}
                        onChange={update}
                        onReset={reset}
                        activeCount={activeCount}
                    />

                    <section className="min-w-0">
                        {/* Toolbar: Filters button (phones and tablets), result count and sort. */}
                        <div className="flex items-center gap-2 sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-white sm:px-3 sm:py-2.5 sm:shadow-sm">
                            <button type="button" onClick={() => setFiltersOpen(true)}
                                className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 active:scale-95 lg:hidden">
                                <SlidersHorizontal size={16} /> {t("Filters")}
                                {activeCount ? (
                                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--theme-primary,#2563eb)] px-1 text-[11px] text-white">{activeCount}</span>
                                ) : null}
                            </button>
                            <p className="hidden text-sm text-slate-500 sm:block">
                                {loading ? t("Loading products…") : t("{count} products found", { count: total })}
                            </p>
                            <label className="ml-auto flex min-w-0 items-center gap-2">
                                <span className="hidden whitespace-nowrap text-xs font-semibold text-slate-500 md:inline">{t("Sort by")}</span>
                                <select value={searchParams.get("sort") || "latest"}
                                    onChange={(event) => update({ sort: event.target.value === "latest" ? "" : event.target.value })}
                                    aria-label={t("Sort products")}
                                    className="h-10 min-w-0 max-w-[60vw] rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-[var(--theme-primary,#2563eb)] sm:rounded-xl">
                                    {SORT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                                </select>
                            </label>
                        </div>

                        <p className="mt-1 text-xs font-semibold text-slate-500 sm:hidden">
                            {loading ? t("Loading products…") : t("{count} products found", { count: total })}
                        </p>

                        {chips.length ? (
                            <div className="store-rail mt-3 gap-2 sm:flex-wrap">
                                {chips.map((chip) => (
                                    <button key={chip.key} type="button" onClick={() => update(chip.remove)}
                                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-blue-50 px-3 text-xs font-bold text-blue-700 active:scale-95">
                                        {chip.label} <X size={13} />
                                    </button>
                                ))}
                                <button type="button" onClick={reset} className="h-8 shrink-0 px-2 text-xs font-bold text-slate-500 hover:text-slate-900">
                                    {t("Clear all")}
                                </button>
                            </div>
                        ) : null}

                        <div className="mt-3 sm:mt-4">
                            {error ? (
                                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-700">{error}</div>
                            ) : loading && !products.length ? (
                                <div className={GRID}>{Array.from({ length: 8 }).map((_, index) => <ProductCardSkeleton key={index} />)}</div>
                            ) : products.length ? (
                                <div className={`${GRID} transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading || undefined}>
                                    {products.map((product) => <DealProductCard key={product.id} product={product} currency={currency} variant="pick" showStock={showStock} />)}
                                </div>
                            ) : (
                                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                                    <PackageSearch className="mx-auto text-slate-300" size={48} />
                                    <h2 className="mt-4 text-xl font-bold">{t(emptyTitle)}</h2>
                                    <p className="mt-2 text-sm text-slate-500">{t("Try changing your search or filters.")}</p>
                                    <button type="button" onClick={reset}
                                        className="mt-5 rounded-xl bg-[var(--theme-primary,#2563eb)] px-5 py-2.5 text-sm font-bold text-white">
                                        {t("View all products")}
                                    </button>
                                </div>
                            )}
                        </div>

                        {!error && lastPage > 1 ? (
                            <div className="mt-8 flex flex-col items-center gap-3 sm:mt-10">
                                <Pagination current={currentPage} last={lastPage} onPage={goToPage} />
                                <p className="text-xs text-slate-500">
                                    {t("Showing {from}–{to} of {total}", { from: meta.from || 0, to: meta.to || 0, total })}
                                </p>
                            </div>
                        ) : null}
                    </section>
                </div>
        </div>
    );
}
