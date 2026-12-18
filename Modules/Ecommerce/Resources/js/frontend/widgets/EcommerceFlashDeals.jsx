import { Zap } from "lucide-react";
import { useMemo } from "react";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useStoreText from "@frontend/hooks/useStoreText";

import Countdown from "../components/storefront/Countdown";
import DealProductCard, { ProductCardSkeleton } from "../components/storefront/DealProductCard";
import StoreSection, { ProductRail, StoreSectionHeading } from "../components/storefront/StoreSection";
import useProductFeed from "../components/storefront/useProductFeed";
import { dealEndsAt } from "../utils/storefrontDeals";
import { resolveStorefrontCurrency } from "../utils/storefrontProduct";

/** Page-builder section: on-sale products with the biggest discounts and a countdown to the end of the deal. */
export default function EcommerceFlashDeals({ data = {} }) {
    const t = useStoreText();
    const currency = resolveStorefrontCurrency(useOptionalFrontendSettings());
    const limit = Math.max(2, Math.min(Number(data.limit) || 10, 12));
    const { items, loading } = useProductFeed({ on_sale: 1, sort: "discount", category: data.category || undefined, per_page: limit });
    const endsAt = useMemo(() => dealEndsAt(data.endsAt), [data.endsAt]);

    if (!loading && items.length === 0) return null;

    return (
        <StoreSection>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
                <StoreSectionHeading icon={Zap} title={data.title || "Flash Deals"} badge={data.badge} subtitle={data.subtitle}
                    linkText={data.linkText} linkUrl={data.linkUrl} stretch>
                    <Countdown target={endsAt} label={data.countdownLabel || t("Ending in")} />
                </StoreSectionHeading>
                <ProductRail columns={5}>
                    {loading
                        ? Array.from({ length: limit }, (_, index) => <ProductCardSkeleton key={index} />)
                        : items.map((product) => <DealProductCard key={product.id} product={product} currency={currency} variant="deal" />)}
                </ProductRail>
            </div>
        </StoreSection>
    );
}
