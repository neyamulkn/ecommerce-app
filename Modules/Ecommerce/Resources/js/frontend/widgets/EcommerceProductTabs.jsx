import { Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";

import DealProductCard, { ProductCardSkeleton } from "../components/storefront/DealProductCard";
import StoreSection, { ProductGrid, StoreSectionHeading } from "../components/storefront/StoreSection";
import useProductFeed from "../components/storefront/useProductFeed";
import { resolveStorefrontCurrency } from "../utils/storefrontProduct";

const DEFAULT_TABS = [{ label: "All products", sort: "latest" }];

const tabParams = (tab, perPage) => ({
    sort: tab?.sort || "latest",
    category: tab?.category || undefined,
    on_sale: tab?.onSale ? 1 : undefined,
    featured: tab?.featured ? 1 : undefined,
    per_page: perPage,
});

/** Page-builder section: product tabs (each a sort, category or filter) with a "load more" button. */
export default function EcommerceProductTabs({ data = {} }) {
    const currency = resolveStorefrontCurrency(useOptionalFrontendSettings());
    const tabs = Array.isArray(data.tabs) && data.tabs.length ? data.tabs : DEFAULT_TABS;
    const [active, setActive] = useState(0);
    const perPage = Math.max(4, Math.min(Number(data.perPage) || 12, 48));
    const { items, meta, loading, loadingMore, hasMore, loadMore } = useProductFeed(tabParams(tabs[active] || tabs[0], perPage));

    return (
        <StoreSection>
            <StoreSectionHeading title={data.title || "Picks for you"} badge={data.badge} subtitle={data.subtitle}>
                {tabs.length > 1 ? (
                    <div className="flex flex-wrap gap-2" role="tablist">
                        {tabs.map((tab, index) => (
                            <button key={`${tab.label}-${index}`} type="button" role="tab" aria-selected={index === active} onClick={() => setActive(index)}
                                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${index === active
                                    ? "border-[var(--theme-primary,#2563eb)] bg-[var(--theme-primary,#2563eb)] text-white"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
                                {tab.label}
                            </button>
                        ))}
                    </div>
                ) : null}
            </StoreSectionHeading>

            <ProductGrid columns={Number(data.columns) || 6}>
                {loading
                    ? Array.from({ length: Math.min(perPage, 12) }, (_, index) => <ProductCardSkeleton key={index} />)
                    : items.map((product) => <DealProductCard key={product.id} product={product} currency={currency} />)}
            </ProductGrid>
            {!loading && items.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">No products here yet.</p> : null}

            {!loading && items.length > 0 ? (
                <div className="mt-8 flex flex-col items-center gap-2">
                    {hasMore ? (
                        <button type="button" onClick={loadMore} disabled={loadingMore}
                            className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-7 text-xs font-extrabold uppercase tracking-wide text-slate-800 hover:border-slate-400 disabled:opacity-60">
                            {data.loadMoreText || "Load more products"}
                            {loadingMore ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} className="text-[var(--theme-primary,#2563eb)]" />}
                        </button>
                    ) : null}
                    {meta ? <p className="text-[11px] text-slate-400">Showing {items.length} of {meta.total} items</p> : null}
                </div>
            ) : null}
        </StoreSection>
    );
}
