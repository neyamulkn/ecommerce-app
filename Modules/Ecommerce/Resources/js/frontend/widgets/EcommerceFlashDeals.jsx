import { Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useStoreText from "@frontend/hooks/useStoreText";

import DealProductCard, { ProductCardSkeleton } from "../components/storefront/DealProductCard";
import StoreSection, { ProductRail, StoreSectionHeading } from "../components/storefront/StoreSection";
import useProductFeed from "../components/storefront/useProductFeed";
import { dealEndsAt } from "../utils/storefrontDeals";
import { resolveStorefrontCurrency } from "../utils/storefrontProduct";

const pad = (value) => String(value).padStart(2, "0");

function Countdown({ endsAt, label }) {
    const target = useMemo(() => dealEndsAt(endsAt), [endsAt]);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);

        return () => window.clearInterval(timer);
    }, []);

    const left = Math.max(0, Math.floor((target.getTime() - now) / 1000));
    const parts = [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60];

    return (
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500" aria-label={`${label} ${parts.map(pad).join(":")}`}>
            {label}
            {parts.map((part, index) => (
                <span key={index} className="flex items-center gap-1">
                    <span className="grid h-7 min-w-7 place-items-center rounded-md bg-slate-900 px-1 text-xs font-extrabold tabular-nums text-white sm:h-8 sm:min-w-8 sm:px-1.5 sm:text-sm">{pad(part)}</span>
                    {index < 2 ? <span className="font-extrabold text-slate-900">:</span> : null}
                </span>
            ))}
        </div>
    );
}

/** Page-builder section: on-sale products with the biggest discounts and a countdown to the end of the deal. */
export default function EcommerceFlashDeals({ data = {} }) {
    const t = useStoreText();
    const currency = resolveStorefrontCurrency(useOptionalFrontendSettings());
    const limit = Math.max(2, Math.min(Number(data.limit) || 6, 12));
    const { items, loading } = useProductFeed({ on_sale: 1, sort: "discount", category: data.category || undefined, per_page: limit });

    if (!loading && items.length === 0) return null;

    return (
        <StoreSection>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
                <StoreSectionHeading icon={Zap} title={data.title || "Flash Deals"} badge={data.badge} subtitle={data.subtitle}
                    linkText={data.linkText} linkUrl={data.linkUrl} stretch>
                    <Countdown endsAt={data.endsAt} label={data.countdownLabel || t("Ending in")} />
                </StoreSectionHeading>
                <ProductRail columns={6}>
                    {loading
                        ? Array.from({ length: limit }, (_, index) => <ProductCardSkeleton key={index} />)
                        : items.map((product) => <DealProductCard key={product.id} product={product} currency={currency} variant="deal" />)}
                </ProductRail>
            </div>
        </StoreSection>
    );
}
