import { ArrowRight, ChevronRight, Gift, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import FrontendLink from "@frontend/components/navigation/FrontendLink";
import { storeIcon } from "@frontend/components/storefront/storeIcons";
import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import { formatCurrency } from "@/shared/utils/currencyFormat";

import useProductFeed from "../components/storefront/useProductFeed";
import { ecommerceStorefrontService } from "../services/ecommerceStorefrontService";
import { claimedPercent, discountPercent } from "../utils/storefrontDeals";
import { resolveStorefrontCurrency, resolveStorefrontPrice } from "../utils/storefrontProduct";

let categoriesRequest = null;

function useTopCategories(limit) {
    const [categories, setCategories] = useState([]);

    useEffect(() => {
        let active = true;
        categoriesRequest ??= ecommerceStorefrontService.catalogOptions()
            .then((response) => (response.data?.data?.categories || []).filter((category) => !category.parent_id))
            .catch(() => {
                categoriesRequest = null;

                return [];
            });
        categoriesRequest.then((list) => active && setCategories(list));

        return () => {
            active = false;
        };
    }, []);

    return categories.slice(0, limit);
}

function CategorySidebar({ data }) {
    const categories = useTopCategories(Math.max(4, Math.min(Number(data.categoriesLimit) || 8, 14)));

    return (
        <aside className="hidden flex-col rounded-2xl border border-slate-200 bg-white p-2 lg:flex">
            <nav aria-label="Shop by category" className="flex-1">
                {categories.map((category) => {
                    const Icon = storeIcon(category.icon);

                    return (
                        <Link key={category.id} to={`/products?category=${encodeURIComponent(category.slug)}`}
                            className="group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-[var(--theme-primary,#2563eb)]">
                            <span className="grid h-7 w-7 place-items-center rounded-md bg-slate-50 text-slate-500 group-hover:bg-white group-hover:text-[var(--theme-primary,#2563eb)]"><Icon size={15} /></span>
                            <span className="flex-1 truncate">{category.name}</span>
                            <ChevronRight size={14} className="text-slate-300" />
                        </Link>
                    );
                })}
            </nav>
            {data.promoTitle ? (
                <FrontendLink href={data.promoLink || "/products"} className="mt-2 block rounded-xl bg-slate-950 p-4 text-white hover:bg-slate-900">
                    {data.promoEyebrow ? <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">{data.promoEyebrow}</span> : null}
                    <p className="mt-1 text-sm font-extrabold">{data.promoTitle}</p>
                    {data.promoText ? <p className="mt-1 text-[11px] text-slate-400">{data.promoText}</p> : null}
                </FrontendLink>
            ) : null}
        </aside>
    );
}

function HeroSlider({ slides }) {
    const [index, setIndex] = useState(0);
    const count = slides.length;

    useEffect(() => {
        if (count < 2) return undefined;
        const timer = window.setInterval(() => setIndex((value) => (value + 1) % count), 6500);

        return () => window.clearInterval(timer);
    }, [count]);

    if (count === 0) return null;
    const slide = slides[Math.min(index, count - 1)];

    return (
        <div className="relative min-h-[360px] overflow-hidden rounded-2xl p-7 text-white sm:p-10"
            style={{ background: `linear-gradient(120deg, ${slide.colorFrom || "#0f172a"} 0%, ${slide.colorTo || "#4338ca"} 100%)` }}>
            <span className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
            <span className="pointer-events-none absolute -bottom-28 right-24 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
            {slide.image ? <img src={slide.image} alt="" className="pointer-events-none absolute bottom-0 right-0 hidden h-[88%] max-w-[46%] object-contain md:block" /> : null}

            <div key={index} className="relative max-w-xl">
                <div className="flex flex-wrap gap-2">
                    {slide.badge ? <span className="rounded-full bg-rose-500 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider">{slide.badge}</span> : null}
                    {slide.tag ? <span className="rounded-full border border-white/25 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/80">{slide.tag}</span> : null}
                </div>
                <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight sm:text-[40px] sm:leading-[1.1]">{slide.title}</h2>
                {slide.subtitle ? <p className="mt-3 max-w-lg text-sm leading-6 text-white/75">{slide.subtitle}</p> : null}
                {slide.highlight ? (
                    <p className="mt-5 flex items-baseline gap-3">
                        <span className="text-4xl font-black tracking-tight text-amber-300 sm:text-5xl">{slide.highlight}</span>
                        {slide.highlightSuffix ? <span className="text-xs font-bold uppercase tracking-wider text-white/80">{slide.highlightSuffix}</span> : null}
                    </p>
                ) : null}
                <div className="mt-7 flex flex-wrap gap-3">
                    {slide.primaryText ? (
                        <FrontendLink href={slide.primaryLink || "/products"} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--theme-primary,#2563eb)] px-5 text-xs font-extrabold uppercase tracking-wide text-white hover:opacity-90">
                            {slide.primaryText} <ArrowRight size={15} />
                        </FrontendLink>
                    ) : null}
                    {slide.secondaryText ? (
                        <FrontendLink href={slide.secondaryLink || "/products"} className="inline-flex h-11 items-center rounded-lg border border-white/25 bg-white/10 px-5 text-xs font-bold text-white hover:bg-white/20">
                            {slide.secondaryText}
                        </FrontendLink>
                    ) : null}
                </div>
            </div>

            {count > 1 ? (
                <div className="absolute bottom-5 left-7 flex gap-1.5 sm:left-10">
                    {slides.map((item, dot) => (
                        <button key={dot} type="button" onClick={() => setIndex(dot)} aria-label={`Show slide ${dot + 1}`}
                            className={`h-1.5 rounded-full transition-all ${dot === index ? "w-7 bg-white" : "w-1.5 bg-white/40"}`} />
                    ))}
                </div>
            ) : null}
        </div>
    );
}

function WelcomeCard({ data }) {
    if (!data.giftTitle) return null;

    return (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 p-5 text-slate-950">
            <Gift className="absolute -right-3 -top-3 h-24 w-24 text-white/20" />
            <div className="flex items-center justify-between gap-2">
                {data.giftEyebrow ? <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider">{data.giftEyebrow}</span> : null}
                {data.giftNote ? <span className="text-[10px] font-bold uppercase">{data.giftNote}</span> : null}
            </div>
            <p className="mt-3 text-base font-extrabold">{data.giftTitle}</p>
            {data.giftAmount ? <p className="mt-1 text-3xl font-black tracking-tight text-white drop-shadow-sm">{data.giftAmount}</p> : null}
            {data.giftText ? <p className="mt-1 text-[11px] font-medium text-slate-900/70">{data.giftText}</p> : null}
            {data.giftButtonText ? (
                <FrontendLink href={data.giftButtonLink || "/register"} className="mt-4 flex h-10 items-center justify-center rounded-lg bg-slate-950 text-xs font-extrabold uppercase tracking-wide text-white hover:bg-slate-800">
                    {data.giftButtonText}
                </FrontendLink>
            ) : null}
        </div>
    );
}

function DealOfTheHour({ data, currency }) {
    const { items } = useProductFeed({ on_sale: 1, sort: "discount", featured: 1, per_page: 1 });
    const product = items[0];
    if (!product) return null;

    const pricing = resolveStorefrontPrice(product);
    const price = Number(pricing?.unitPrice || 0);
    const compareAt = Number(pricing?.compareAtPrice || 0);
    const percent = discountPercent(price, compareAt);
    const claimed = claimedPercent(product);

    return (
        <div className="flex flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-500">
                <Timer size={14} /> {data.dealTitle || "Deal of the hour"}
            </p>
            <Link to={`/products/${product.slug}`} className="mt-3 flex gap-3">
                <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-50">
                    {product.thumbnail ? <img src={product.thumbnail} alt={product.title} className="h-full w-full object-cover" /> : null}
                    {percent ? <span className="absolute left-1 top-1 rounded bg-rose-500 px-1 text-[9px] font-extrabold text-white">-{percent}%</span> : null}
                </span>
                <span className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{product.brand}</span>
                    <span className="line-clamp-2 text-xs font-semibold text-slate-900">{product.title}</span>
                    <span className="mt-1 flex items-baseline gap-2">
                        <span className="text-base font-extrabold text-slate-950">{formatCurrency(price, currency)}</span>
                        {compareAt > price ? <span className="text-[11px] text-slate-400 line-through">{formatCurrency(compareAt, currency)}</span> : null}
                    </span>
                </span>
            </Link>
            <div className="mt-4">
                <div className="flex justify-between text-[11px] font-semibold">
                    <span className="text-rose-500">{claimed}% claimed</span>
                    {product.manage_stock && product.stock_quantity > 0 ? <span className="text-slate-400">Only {product.stock_quantity} left</span> : null}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-500" style={{ width: `${claimed}%` }} />
                </div>
                {product.short_description ? <p className="mt-3 line-clamp-3 text-[11px] leading-4 text-slate-500">{product.short_description}</p> : null}
            </div>
            <Link to={`/products/${product.slug}`} className="mt-auto flex h-9 items-center justify-center rounded-lg bg-blue-50 text-xs font-extrabold text-[var(--theme-primary,#2563eb)] hover:bg-blue-100">
                {data.dealButtonText || "Grab the deal"}
            </Link>
        </div>
    );
}

/** Page-builder section: category sidebar, a promo slider, and a welcome offer with the deal of the hour. */
export default function EcommerceHeroShowcase({ data = {} }) {
    const currency = resolveStorefrontCurrency(useOptionalFrontendSettings());
    const slides = Array.isArray(data.slides) ? data.slides.filter((slide) => slide?.title) : [];

    return (
        <section className="pb-2 pt-5 lg:pt-6">
            <div className="mx-auto grid w-full max-w-[var(--theme-container,1320px)] gap-4 px-4 sm:px-5 lg:grid-cols-[250px_minmax(0,1fr)_280px]">
                <CategorySidebar data={data} />
                <HeroSlider slides={slides} />
                <div className="hidden flex-col gap-4 lg:flex">
                    <WelcomeCard data={data} />
                    <DealOfTheHour data={data} currency={currency} />
                </div>
            </div>
        </section>
    );
}
