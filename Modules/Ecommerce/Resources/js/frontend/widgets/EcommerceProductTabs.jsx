import { Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useNearViewport from "@frontend/hooks/useNearViewport";
import useStoreText from "@frontend/hooks/useStoreText";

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
    const t = useStoreText();
    const currency = resolveStorefrontCurrency(useOptionalFrontendSettings());
    const tabs = Array.isArray(data.tabs) && data.tabs.length ? data.tabs : DEFAULT_TABS;
    const [active, setActive] = useState(0);
    const perPage = Math.max(4, Math.min(Number(data.perPage) || 12, 48));
    // Below the fold: fetch only when the section comes near the screen.
    const { ref, enabled } = useNearViewport();
    const { items, meta, loading, loadingMore, hasMore, loadMore } = useProductFeed(tabParams(tabs[active] || tabs[0], perPage), { enabled });

    return (
        <StoreSection sectionRef={ref}>
            <StoreSectionHeading title={data.title || t("Picks for you")} badge={data.badge} subtitle={data.subtitle} stretch>
                {tabs.length > 1 ? (
                    <div className="store-rail -mx-4 w-[calc(100%+2rem)] gap-2 px-4 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0" role="tablist">
                        {tabs.map((tab, index) => (
                            <button key={`${tab.label}-${index}`} type="button" role="tab" aria-selected={index === active} onClick={() => setActive(index)}
                                className={`whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold transition active:scale-95 sm:py-1.5 ${index === active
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
            {!loading && items.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">{t("No products here yet.")}</p> : null}

            {!loading && items.length > 0 ? (
                <div className="mt-6 flex flex-col items-center gap-2 lg:mt-8">
                    {hasMore ? (
                        <button type="button" onClick={loadMore} disabled={loadingMore}
                            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-7 text-xs active:scale-[0.98] sm:w-auto font-extrabold uppercase tracking-wide text-slate-800 hover:border-slate-400 disabled:opacity-60">
                            {data.loadMoreText || t("Load more products")}
                            {loadingMore ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} className="text-[var(--theme-primary,#2563eb)]" />}
                        </button>
                    ) : null}
                    {meta ? <p className="text-[11px] text-slate-400">{t("Showing {count} of {total} items", { count: items.length, total: meta.total })}</p> : null}
                </div>
            ) : null}
        </StoreSection>
    );
}
