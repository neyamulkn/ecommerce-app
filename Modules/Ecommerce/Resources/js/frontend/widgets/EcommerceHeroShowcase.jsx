import { ArrowRight, ChevronRight, Gift, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import FrontendLink from "@frontend/components/navigation/FrontendLink";
import { storeIcon } from "@frontend/components/storefront/storeIcons";
import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useStoreText from "@frontend/hooks/useStoreText";
import useStorefrontCatalog from "@frontend/hooks/useStorefrontCatalog";
import { formatCurrency } from "@/shared/utils/currencyFormat";

import useProductFeed from "../components/storefront/useProductFeed";
import { claimedPercent, discountPercent } from "../utils/storefrontDeals";
import { resolveStorefrontCurrency, resolveStorefrontPrice } from "../utils/storefrontProduct";
import { responsiveImageProps } from "@/shared/responsiveImage";

function useTopCategories(limit) {
    const { categories } = useStorefrontCatalog();

    return categories.slice(0, limit);
}

/** Phones and tablets: round category shortcuts in a swipe rail, like a shopping app's home screen. */
function MobileCategoryStrip({ data }) {
    const t = useStoreText();
    const categories = useTopCategories(Math.max(4, Math.min(Number(data.categoriesLimit) || 8, 14)));
    if (categories.length === 0) return <div className="flex gap-4 lg:hidden">{Array.from({ length: 5 }, (_, i) => <span key={i} className="h-16 w-14 shrink-0 animate-pulse rounded-2xl bg-slate-100" />)}</div>;

    return (
        <nav aria-label={t("Shop by category")} className="store-rail -mx-4 gap-1 px-4 sm:-mx-5 sm:px-5 lg:hidden">
            {categories.map((category) => {
                const Icon = storeIcon(category.icon);

                return (
                    <Link key={category.id} to={`/products?category=${encodeURIComponent(category.slug)}`}
                        className="flex w-[72px] flex-col items-center gap-1.5 text-center text-[11px] font-semibold leading-tight text-slate-700 active:scale-95">
                        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-100 text-[var(--theme-primary,#2563eb)]"><Icon size={24} /></span>
                        <span className="line-clamp-2">{category.name}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
function CategorySidebar({ data }) {
    const t = useStoreText();
    const categories = useTopCategories(Math.max(4, Math.min(Number(data.categoriesLimit) || 8, 14)));

    return (
        <aside className="hidden flex-col rounded-2xl border border-slate-200 bg-white p-2 lg:flex">
            <nav aria-label={t("Shop by category")} className="flex-1">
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
    const t = useStoreText();
    const [index, setIndex] = useState(0);
    const touchX = useRef(null);
    const count = slides.length;

    useEffect(() => {
        if (count < 2) return undefined;
        const timer = window.setInterval(() => setIndex((value) => (value + 1) % count), 6500);

        return () => window.clearInterval(timer);
    }, [count, index]);

    if (count === 0) return null;
    // Swipe left/right on touch screens.
    const onTouchStart = (event) => {
        touchX.current = event.touches[0].clientX;
    };
    const onTouchEnd = (event) => {
        if (touchX.current === null || count < 2) return;
        const delta = event.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(delta) > 40) setIndex((value) => (value + (delta < 0 ? 1 : count - 1)) % count);
    };
    const slide = slides[Math.min(index, count - 1)];

    return (
        <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className="relative min-h-[236px] touch-pan-y overflow-hidden rounded-2xl p-5 pb-10 text-white sm:min-h-[300px] sm:p-8 lg:min-h-[360px] lg:p-10"
            style={{ background: `linear-gradient(120deg, ${slide.colorFrom || "#0f172a"} 0%, ${slide.colorTo || "#4338ca"} 100%)` }}>
            <span className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
            <span className="pointer-events-none absolute -bottom-28 right-24 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
            {slide.image ? <img alt="" {...responsiveImageProps(slide.image, { sizes: "(max-width: 767px) 0px, 45vw", widths: [640, 960] })} className="pointer-events-none absolute bottom-0 right-0 hidden h-[88%] max-w-[46%] object-contain md:block" /> : null}

            <div key={index} className="relative max-w-xl animate-in fade-in slide-in-from-right-4 duration-500">
                <div className="flex flex-wrap gap-2">
                    {slide.badge ? <span className="rounded-full bg-rose-500 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider sm:px-3 sm:text-[10px]">{slide.badge}</span> : null}
                    {slide.tag ? <span className="hidden rounded-full border border-white/25 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/80 sm:inline">{slide.tag}</span> : null}
                </div>
                <h2 className="mt-3 text-[22px] font-extrabold leading-tight tracking-tight sm:mt-5 sm:text-3xl lg:text-[40px] lg:leading-[1.1]">{slide.title}</h2>
                {slide.subtitle ? <p className="mt-2 line-clamp-2 max-w-lg text-xs leading-5 text-white/75 sm:mt-3 sm:text-sm sm:leading-6">{slide.subtitle}</p> : null}
                {slide.highlight ? (
                    <p className="mt-3 flex flex-wrap items-baseline gap-x-3 sm:mt-5">
                        <span className="text-3xl font-black tracking-tight text-amber-300 sm:text-4xl lg:text-5xl">{slide.highlight}</span>
                        {slide.highlightSuffix ? <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 sm:text-xs">{slide.highlightSuffix}</span> : null}
                    </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2 sm:mt-7 sm:gap-3">
                    {slide.primaryText ? (
                        <FrontendLink href={slide.primaryLink || "/products"} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--theme-primary,#2563eb)] px-4 text-[11px] font-extrabold uppercase tracking-wide text-white hover:opacity-90 active:scale-95 sm:h-11 sm:px-5 sm:text-xs">
                            {slide.primaryText} <ArrowRight size={15} />
                        </FrontendLink>
                    ) : null}
                    {slide.secondaryText ? (
                        <FrontendLink href={slide.secondaryLink || "/products"} className="hidden h-11 items-center rounded-lg border border-white/25 bg-white/10 px-5 text-xs font-bold text-white hover:bg-white/20 sm:inline-flex">
                            {slide.secondaryText}
                        </FrontendLink>
                    ) : null}
                </div>
            </div>

            {count > 1 ? (
                <div className="absolute bottom-4 left-5 flex gap-1.5 sm:bottom-5 sm:left-8 lg:left-10">
                    {slides.map((item, dot) => (
                        <button key={dot} type="button" onClick={() => setIndex(dot)} aria-label={t("Show slide {number}", { number: dot + 1 })}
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
        <div className="relative h-full overflow-hidden rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 p-4 text-slate-950 lg:h-auto lg:p-5">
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
    const t = useStoreText();
    const { items } = useProductFeed({ on_sale: 1, sort: "discount", featured: 1, per_page: 1 });
    const product = items[0];
    if (!product) return null;

    const pricing = resolveStorefrontPrice(product);
    const price = Number(pricing?.unitPrice || 0);
    const compareAt = Number(pricing?.compareAtPrice || 0);
    const percent = discountPercent(price, compareAt);
    const claimed = claimedPercent(product);

    return (
        <div className="flex h-full flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-500">
                <Timer size={14} /> {data.dealTitle || t("Deal of the hour")}
            </p>
            <Link to={`/products/${product.slug}`} className="mt-3 flex gap-3">
                <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-50">
                    {product.thumbnail ? <img alt={product.title} {...responsiveImageProps(product.thumbnail, { sizes: "120px", widths: [320] })} className="h-full w-full object-cover" /> : null}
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
                    <span className="text-rose-500">{t("{percent}% claimed", { percent: claimed })}</span>
                    {product.manage_stock && product.stock_quantity > 0 ? <span className="text-slate-400">{t("Only {count} left", { count: product.stock_quantity })}</span> : null}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-500" style={{ width: `${claimed}%` }} />
                </div>
                {product.short_description ? <p className="mt-3 hidden line-clamp-3 lg:block text-[11px] leading-4 text-slate-500">{product.short_description}</p> : null}
            </div>
            <Link to={`/products/${product.slug}`} className="mt-auto flex h-9 items-center justify-center rounded-lg bg-blue-50 text-xs active:scale-95 font-extrabold text-[var(--theme-primary,#2563eb)] hover:bg-blue-100">
                {data.dealButtonText || t("Grab the deal")}
            </Link>
        </div>
    );
}

/** Page-builder section: category sidebar, a promo slider, and a welcome offer with the deal of the hour. */
export default function EcommerceHeroShowcase({ data = {} }) {
    const currency = resolveStorefrontCurrency(useOptionalFrontendSettings());
    const slides = Array.isArray(data.slides) ? data.slides.filter((slide) => slide?.title) : [];

    return (
        <section className="pb-1 pt-3 lg:pb-2 lg:pt-6">
            <div className="mx-auto grid w-full max-w-[var(--theme-container,1320px)] gap-3 px-4 sm:px-5 lg:grid-cols-[250px_minmax(0,1fr)_280px] lg:gap-4">
                <MobileCategoryStrip data={data} />
                <CategorySidebar data={data} />
                <HeroSlider slides={slides} />
                {/* Phones: the welcome offer and the deal of the hour side by side in a swipe rail. */}
                <div className="store-rail -mx-4 px-4 sm:-mx-5 sm:px-5 lg:mx-0 lg:flex lg:flex-col lg:gap-4 lg:overflow-visible lg:px-0 [&>*]:w-[80%] sm:[&>*]:w-[46%] lg:[&>*]:w-auto">
                    <WelcomeCard data={data} />
                    <DealOfTheHour data={data} currency={currency} />
                </div>
            </div>
        </section>
    );
}
