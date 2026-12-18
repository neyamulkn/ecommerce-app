import { Filter, PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import ProductCard from '../../components/ProductCard';
import { getCatalogProducts } from '../../services/businessShowcaseCatalogService';

const pageNumbers = (current, last) => [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page >= 1 && page <= last)
    .sort((left, right) => left - right);

function LoadingGrid() {
    return <div className="grid gap-5 grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="animate-pulse overflow-hidden rounded-3xl border border-slate-100 bg-white"><div className="aspect-square bg-slate-100" /><div className="space-y-3 p-5"><div className="h-3 w-24 rounded bg-slate-100" /><div className="h-6 rounded bg-slate-100" /><div className="h-4 w-2/3 rounded bg-slate-100" /></div></div>)}</div>;
}

export default function ProductListPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [search, setSearch] = useState(searchParams.get('search') || '');
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [filters, setFilters] = useState({ categories: [], brands: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [mobileFilters, setMobileFilters] = useState(false);
    const queryString = searchParams.toString();

    const activeFilters = useMemo(() => [
        searchParams.get('category') ? 'category' : null,
        searchParams.get('brand') ? 'brand' : null,
        searchParams.get('search') ? 'search' : null,
    ].filter(Boolean), [queryString]);

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(new URLSearchParams(queryString).entries());

        setLoading(true);
        setError('');
        getCatalogProducts({ ...params, per_page: 12 }, { signal: controller.signal })
            .then((response) => {
                const data = response?.data || {};
                setItems(data.items || []);
                setMeta(data.meta || { current_page: 1, last_page: 1, total: 0 });
                setFilters(data.filters || { categories: [], brands: [] });
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setError(requestError?.response?.data?.message || 'Products are temporarily unavailable.');
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [queryString]);

    useEffect(() => {
        setSearch(searchParams.get('search') || '');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [queryString]);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = 'Products';
        return () => { document.title = previousTitle; };
    }, []);

    const updateFilter = (key, value) => {
        const next = new URLSearchParams(searchParams);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete('page');
        setMobileFilters(false);
        setSearchParams(next);
    };

    const submitSearch = (event) => {
        event.preventDefault();
        updateFilter('search', search.trim());
    };

    const reset = () => {
        setSearch('');
        setMobileFilters(false);
        setSearchParams({});
    };

    const goToPage = (page) => {
        const next = new URLSearchParams(searchParams);
        if (page > 1) next.set('page', String(page));
        else next.delete('page');
        setSearchParams(next);
    };

    const totalProducts = Number(meta.total || 0);
    const currentPage = Math.max(1, Number(meta.current_page || 1));
    const productsPerPage = Math.max(1, Number(meta.per_page || 12));
    const showingFrom = Number(meta.from || (totalProducts ? ((currentPage - 1) * productsPerPage) + 1 : 0));
    const showingTo = Number(meta.to || (totalProducts ? Math.min(showingFrom + items.length - 1, totalProducts) : 0));
    const catalogueCount = totalProducts
        ? `Showing ${showingFrom}–${showingTo} of ${totalProducts} products`
        : '0 products';

    return (
        <div className="bs-catalog-page">
            <header className="bs-catalog-intro">
                <div className="bs-shell">
                    <h1>All Products</h1>
                    <p>Browse products by category or brand and compare the details that matter to your business.</p>
                </div>
            </header>

            <main className="bs-shell bs-catalog-main">
                <form onSubmit={submitSearch} className="bs-mobile-catalog-search">
                    <Search size={18} aria-hidden="true" />
                    <label htmlFor="mobile-product-catalog-search" className="sr-only">Search products</label>
                    <input id="mobile-product-catalog-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products, SKU or model" />
                    <button type="submit">Search</button>
                </form>
                <div className="bs-catalog-layout">
                    
                    <aside id="mobile-product-filters" className={`bs-filter-panel ${mobileFilters ? 'is-open' : ''}`}>
                        <div className="bs-filter-panel__title"><span><SlidersHorizontal size={17} /> Refine products</span>{activeFilters.length ? <button type="button" onClick={reset}>Reset</button> : null}</div>
                        <div className="bs-filter-group"><h2>Categories</h2><button type="button" className={!searchParams.get('category') ? 'is-active' : ''} onClick={() => updateFilter('category', '')}><span>All categories</span><span>{meta.total || 0}</span></button>{(filters.categories || []).map((category) => <button type="button" key={category.id} className={searchParams.get('category') === category.slug ? 'is-active' : ''} onClick={() => updateFilter('category', category.slug)}><span>{category.name}</span><span>{category.products_count}</span></button>)}</div>
                        {(filters.brands || []).length ? <div className="bs-filter-group"><h2>Brands</h2><button type="button" className={!searchParams.get('brand') ? 'is-active' : ''} onClick={() => updateFilter('brand', '')}><span>All brands</span></button>{filters.brands.map((brand) => <button type="button" key={brand.id} className={searchParams.get('brand') === brand.slug ? 'is-active' : ''} onClick={() => updateFilter('brand', brand.slug)}><span>{brand.name}</span><span>{brand.products_count}</span></button>)}</div> : null}
                    </aside>

                    <section aria-live="polite">
                        <div className="bs-catalog-toolbar">
                            <div><p className="bs-catalog-count" aria-live="polite">{loading ? 'Loading catalogue...' : catalogueCount}</p>{activeFilters.length ? <button type="button" onClick={reset} className="bs-clear-filters"><X size={14} /> Clear filters</button> : null}</div>
                            <button
                                type="button"
                                className="bs-mobile-filter-button"
                                aria-controls="mobile-product-filters"
                                aria-expanded={mobileFilters}
                                onClick={() => setMobileFilters((open) => !open)}
                            ><Filter size={17} /> Filters {activeFilters.length ? <span>{activeFilters.length}</span> : null}</button>
                        </div>
                        {loading ? <LoadingGrid /> : null}
                        {!loading && error ? <div className="bs-empty-state"><PackageSearch size={38} /><h2>Unable to load products</h2><p>{error}</p></div> : null}
                        {!loading && !error && items.length === 0 ? <div className="bs-empty-state"><PackageSearch size={38} /><h2>No matching products</h2><p>Try another category, brand, or search term.</p><button type="button" onClick={reset}>View all products</button></div> : null}
                        {!loading && !error && items.length ? <div className="grid gap-5 grid-cols-2 xl:grid-cols-3">{items.map((product) => <ProductCard key={product.id} product={product} showPrice={false} showDetails={false} />)}</div> : null}
                        {!loading && Number(meta.last_page || 1) > 1 ? <nav className="bs-pagination" aria-label="Product pages"><button type="button" disabled={meta.current_page <= 1} onClick={() => goToPage(meta.current_page - 1)}>Previous</button>{pageNumbers(Number(meta.current_page), Number(meta.last_page)).map((page, index, pages) => <span key={page}>{index > 0 && page - pages[index - 1] > 1 ? <i>…</i> : null}<button type="button" className={page === meta.current_page ? 'is-active' : ''} onClick={() => goToPage(page)}>{page}</button></span>)}<button type="button" disabled={meta.current_page >= meta.last_page} onClick={() => goToPage(meta.current_page + 1)}>Next</button></nav> : null}
                    </section>
                </div>
            </main>
        </div>
    );
}
