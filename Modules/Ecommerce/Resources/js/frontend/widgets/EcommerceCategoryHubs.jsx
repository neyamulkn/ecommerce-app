import { ArrowRight, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import FrontendLink from "@frontend/components/navigation/FrontendLink";
import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useNearViewport from "@frontend/hooks/useNearViewport";
import useStoreText from "@frontend/hooks/useStoreText";
import { formatCurrency } from "@/shared/utils/currencyFormat";

import StoreSection, { StoreSectionHeading } from "../components/storefront/StoreSection";
import useProductFeed from "../components/storefront/useProductFeed";
import { resolveStorefrontCurrency, resolveStorefrontPrice } from "../utils/storefrontProduct";
import { responsiveImageProps } from "@/shared/responsiveImage";

const unitPrice = (product) => Number(resolveStorefrontPrice(product)?.unitPrice || 0);

function FeaturedHub({ data }) {
    const t = useStoreText();
    const tags = String(data.featuredTags || "").split(",").map((tag) => tag.trim()).filter(Boolean);

    return (
        <FrontendLink href={data.featuredLink || "/products"}
            className="relative flex h-full min-h-[230px] flex-col overflow-hidden rounded-2xl active:scale-[0.99] bg-gradient-to-br from-indigo-600 to-[var(--theme-primary,#2563eb)] p-5 text-white">
            <span className="pointer-events-none absolute -bottom-16 -right-16 h-48 w-48 rounded-full bg-white/10" />
            {data.featuredBadge ? <span className="w-fit rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">{data.featuredBadge}</span> : null}
            <h3 className="mt-3 text-2xl font-extrabold leading-tight">{data.featuredTitle}</h3>
            {data.featuredText ? <p className="mt-2 text-xs leading-5 text-white/75">{data.featuredText}</p> : null}
            {tags.length ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                    {tags.map((tag) => <span key={tag} className="rounded-md bg-white/15 px-2 py-1 text-[10px] font-semibold">{tag}</span>)}
                </div>
            ) : null}
            <div className="mt-auto flex items-end justify-between pt-5">
                {data.featuredPrice ? (
                    <span className="text-[11px] font-semibold text-white/70">{data.featuredPriceLabel || t("Starting at")}
                        <span className="block text-lg font-extrabold text-amber-300">{data.featuredPrice}</span>
                    </span>
                ) : <span />}
                <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-[var(--theme-primary,#2563eb)]"><ArrowRight size={18} /></span>
            </div>
        </FrontendLink>
    );
}

function HubCard({ hub, currency, enabled }) {
    const t = useStoreText();
    const { items, loading } = useProductFeed({ category: hub.category || undefined, sort: "discount", per_page: 3 }, { enabled });
    const link = hub.category ? `/products?category=${encodeURIComponent(hub.category)}` : "/products";
    const from = items.length ? Math.min(...items.map(unitPrice)) : null;

    return (
        <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-baseline justify-between gap-2">
                <h3 className="truncate text-sm font-extrabold text-slate-900">{hub.title}</h3>
                {from !== null ? <span className="shrink-0 text-[11px] font-bold text-rose-500">{t("From {price}", { price: formatCurrency(from, currency) })}</span> : null}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
                {(loading ? Array.from({ length: 3 }, () => null) : items).map((product, index) => (
                    product ? (
                        <Link key={product.id} to={`/products/${product.slug}`} className="group text-center">
                            <span className="block aspect-square overflow-hidden rounded-lg bg-slate-50">
                                {product.thumbnail ? <img alt={product.title} loading="lazy" {...responsiveImageProps(product.thumbnail, { sizes: "160px", widths: [320] })} className="h-full w-full object-cover transition group-hover:scale-105" /> : null}
                            </span>
                            <span className="mt-1.5 block text-[11px] font-bold text-slate-700">{formatCurrency(unitPrice(product), currency)}</span>
                        </Link>
                    ) : <span key={index} className="aspect-square animate-pulse rounded-lg bg-slate-100" />
                ))}
            </div>
            <Link to={link} className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold text-slate-600 hover:text-[var(--theme-primary,#2563eb)]">
                {hub.linkText || t("Explore {name}", { name: hub.title })} <ChevronRight size={15} />
            </Link>
        </div>
    );
}

/** Page-builder section: a featured category banner beside category cards that preview their top products. */
export default function EcommerceCategoryHubs({ data = {} }) {
    const t = useStoreText();
    const currency = resolveStorefrontCurrency(useOptionalFrontendSettings());
    const hubs = (Array.isArray(data.hubs) ? data.hubs : []).filter((hub) => hub?.title).slice(0, 3);
    const { ref, enabled } = useNearViewport();

    return (
        <StoreSection sectionRef={ref}>
            <StoreSectionHeading title={data.title || t("Explore popular hubs")} subtitle={data.subtitle} linkText={data.linkText} linkUrl={data.linkUrl} />
            {/* Phones: swipe through the hubs; wide screens: one row. */}
            <div className="store-rail -mx-4 px-4 sm:-mx-5 sm:px-5 lg:mx-0 lg:grid lg:grid-cols-[1.15fr_repeat(3,minmax(0,1fr))] lg:gap-4 lg:overflow-visible lg:px-0 [&>*]:w-[82%] sm:[&>*]:w-[46%] lg:[&>*]:w-auto">
                {data.featuredTitle ? <FeaturedHub data={data} /> : null}
                {hubs.map((hub, index) => <HubCard key={`${hub.category}-${index}`} hub={hub} currency={currency} enabled={enabled} />)}
            </div>
        </StoreSection>
    );
}
