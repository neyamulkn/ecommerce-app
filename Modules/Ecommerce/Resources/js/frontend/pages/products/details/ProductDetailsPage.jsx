import {
    BadgePercent,
    Check,
    ChevronRight,
    ImageOff,
    Maximize2,
    Minus,
    PackageCheck,
    Play,
    Plus,
    ShieldCheck,
    ShoppingCart,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import MediaLightbox from "@backend/components/media/MediaLightbox";
import VideoPlayer from "@backend/components/media/video/VideoPlayer";
import { formatCurrency } from "@/shared/utils/currencyFormat";
import { useOptionalFrontendSettings } from "@frontend/context/FrontendSettingsContext";
import useStoreText from "@frontend/hooks/useStoreText";

import OfferAvailability from "../../../components/OfferAvailability";
import BundleComponents from "../../../components/BundleComponents";
import MixMatchPicker from "../../../components/MixMatchPicker";
import OfferBadge from "../../../components/OfferBadge";
import ProductPrice from "../../../components/ProductPrice";
import { ecommerceStorefrontService } from "../../../services/ecommerceStorefrontService";
import {
    productImageUrl,
    resolveStorefrontPrice,
    resolveStorefrontCurrency,
} from "../../../utils/storefrontProduct";
import ProductDescriptionSections from "./ProductDescriptionSections";
import ProductPurchasePolicies from "./ProductPurchasePolicies";
import ProductDeliveryEstimate from "../../../components/delivery/ProductDeliveryEstimate";
import BundleHowItWorks from "./BundleHowItWorks";
import BundleSelectionSummary from "./BundleSelectionSummary";
import BundleMobileBar from "./BundleMobileBar";
import { ProductDetailsError, ProductDetailsLoading } from "./ProductDetailsStates";
import { titleCase, valueId } from "./productDetailsHelpers";
import { responsiveImageProps } from "@/shared/responsiveImage";

// Phones and tablets: the purchase row is a fixed bottom bar, like a shopping app. Desktop: inline.
const PURCHASE_BAR = "mt-6 flex gap-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[60] max-lg:border-t border-slate-200 bg-white max-lg:px-3 max-lg:pt-2.5 max-lg:pb-[calc(0.625rem+env(safe-area-inset-bottom))] max-lg:shadow-[0_-6px_20px_-12px_rgba(15,23,42,0.3)] lg:gap-3";

export default function ProductDetailsPage() {
    const t = useStoreText();
    const navigate = useNavigate();
    const { slug } = useParams();
    const swipeStartX = useRef(null);
    const frontendSettings = useOptionalFrontendSettings();
    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [errorStatus, setErrorStatus] = useState(null);
    const [selections, setSelections] = useState({});
    const [activeMediaIndex, setActiveMediaIndex] = useState(0);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [quantity, setQuantity] = useState(1);
    const [cartMessage, setCartMessage] = useState("");
    const [cartMessageError, setCartMessageError] = useState(false);
    const [addingToCart, setAddingToCart] = useState(false);
    const [bundleSelections, setBundleSelections] = useState({});
    const [bundleItemQuantities, setBundleItemQuantities] = useState({});
    const [bundleQuote, setBundleQuote] = useState(null);
    const [quotingBundle, setQuotingBundle] = useState(false);
    const [bundleError, setBundleError] = useState("");
    const currency = resolveStorefrontCurrency(frontendSettings);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setErrorStatus(null);

        ecommerceStorefrontService
            .show(slug, { signal: controller.signal })
            .then((response) => setProduct(response.data?.data || null))
            .catch((error) => {
                if (error?.code !== "ERR_CANCELED") {
                    setProduct(null);
                    setErrorStatus(error.response?.status || 500);
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [slug]);

    const attributes = useMemo(
        () =>
            (product?.variation_attributes || []).filter(
                (attribute) => (attribute.values || []).length
            ),
        [product?.variation_attributes]
    );

    useEffect(() => {
        if (!product) return;

        const firstVariant = product.variants?.[0];
        const defaults = {};
        attributes.forEach((attribute) => {
            const combinationValue = firstVariant?.combination?.find(
                (item) => String(item.attributeId) === String(attribute.attributeId)
            )?.value;
            defaults[attribute.attributeId] = valueId(combinationValue || attribute.values?.[0]);
        });
        setSelections(defaults);
        setQuantity(Math.max(1, Number(product.minimum_order_quantity || 1)));
        setCartMessage("");
        setBundleSelections(Object.fromEntries((product.bundle?.choices || product.bundle?.components || [])
            .filter((component) => component.variant_policy === "customer_choice")
            .map((component) => [component.id, component.variant_id])));
        setBundleQuote(null);
        setBundleItemQuantities({});
    }, [attributes, product]);

    useEffect(() => {
        if (product?.product_structure !== "bundle") return;
        const mixMatch = product.bundle?.bundle_type === "mix_match";
        if (mixMatch && Object.values(bundleItemQuantities).reduce((sum, value) => sum + Number(value), 0) !== product.bundle.required_items) {
            setBundleQuote(null);
            setQuotingBundle(false);
            setBundleError("");
            return;
        }
        const controller = new AbortController();
        setQuotingBundle(true);
        setBundleError("");
        const timer = setTimeout(() => ecommerceStorefrontService.bundleQuote(product.id, {
            configuration: { bundle_variants: bundleSelections, ...(mixMatch ? { bundle_items: bundleItemQuantities } : {}) }, quantity,
        }, { signal: controller.signal }).then(({ data }) => setBundleQuote(data.data))
            .catch((error) => { if (error.code !== "ERR_CANCELED") setBundleError(error.response?.data?.message || "This bundle selection is unavailable."); })
            .finally(() => { if (!controller.signal.aborted) setQuotingBundle(false); }), mixMatch ? 200 : 0);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [product?.id, bundleSelections, bundleItemQuantities, quantity]);

    const selectedVariant = useMemo(() => {
        if (!attributes.length) return null;

        return (
            (product?.variants || []).find((variant) =>
                attributes.every((attribute) => {
                    const chosen = selections[attribute.attributeId];
                    const option = variant.combination?.find(
                        (item) => String(item.attributeId) === String(attribute.attributeId)
                    );
                    return chosen && valueId(option?.value) === chosen;
                })
            ) || null
        );
    }, [attributes, product?.variants, selections]);

    // An option is sold out when no variant with it (and the other options already picked) has stock left.
    const tracksStock = Boolean(product?.manage_stock && !product?.allow_backorders);
    const isOptionSoldOut = (attributeId, optionKey) => {
        if (!tracksStock) return false;
        const wanted = { ...selections, [attributeId]: optionKey };

        return !(product?.variants || []).some((variant) => Number(variant.stock || 0) > 0
            && attributes.every((attribute) => {
                const chosen = wanted[attribute.attributeId];
                if (!chosen) return true;
                const option = variant.combination?.find((item) => String(item.attributeId) === String(attribute.attributeId));
                return valueId(option?.value) === chosen;
            }));
    };

    useEffect(() => {
        if (!product) return;

        const minimum = Math.max(1, Number(product.minimum_order_quantity || 1));
        const selectedStock = attributes.length
            ? Number(selectedVariant?.stock || 0)
            : Number(product.stock_quantity || 0);
        const maximum = Number(product.maximum_order_quantity || 0)
            || (product.manage_stock && !product.allow_backorders
                ? Math.max(selectedStock, minimum)
                : 999);

        setQuantity((current) => Math.min(Math.max(current, minimum), maximum));
        setCartMessage("");
    }, [
        attributes.length,
        product?.allow_backorders,
        product?.id,
        product?.manage_stock,
        product?.maximum_order_quantity,
        product?.minimum_order_quantity,
        product?.stock_quantity,
        selectedVariant?.id,
        selectedVariant?.stock,
    ]);

    const mediaItems = useMemo(() => {
        if (!product) return [];

        const imageItems = [selectedVariant?.image, product.thumbnail, ...(product.gallery || [])]
            .map((image, index) => {
                const url = productImageUrl(image);
                if (!url) return null;

                return {
                    id: `image-${index}-${url}`,
                    type: "image",
                    url,
                    thumbUrl: typeof image === "object" ? image?.thumb_url || "" : "",
                    alt: product.feature_image_alt || product.title,
                    title: product.title,
                };
            })
            .filter(Boolean)
            .filter(
                (item, index, list) =>
                    list.findIndex((candidate) => candidate.url === item.url) === index
            );

        const videoItem = product.video_url
            ? {
                  id: "product-video",
                  type: "video",
                  source: product.video_source || "url",
                  url: product.video_url,
                  title: product.title,
              }
            : null;

        return videoItem ? [...imageItems, videoItem] : imageItems;
    }, [product, selectedVariant?.image]);

    useEffect(() => {
        if (!cartMessage || cartMessageError) return undefined;
        const timer = setTimeout(() => setCartMessage(""), 4000);
        return () => clearTimeout(timer);
    }, [cartMessage, cartMessageError]);

    useEffect(() => {
        setActiveMediaIndex(0);
        setLightboxOpen(false);
    }, [product?.id, selectedVariant?.id]);

    useEffect(() => {
        if (!product) return undefined;

        const previousTitle = document.title;
        const descriptionMeta = document.querySelector('meta[name="description"]');
        const previousDescription = descriptionMeta?.getAttribute("content");
        document.title = product.meta_title || product.title;
        if (descriptionMeta && (product.meta_description || product.short_description)) {
            descriptionMeta.setAttribute(
                "content",
                product.meta_description || product.short_description
            );
        }

        return () => {
            document.title = previousTitle;
            if (descriptionMeta && previousDescription !== null) {
                descriptionMeta.setAttribute("content", previousDescription);
            }
        };
    }, [product]);

    if (loading) return <ProductDetailsLoading />;
    if (!product) return <ProductDetailsError notFound={errorStatus === 404} />;

    const priceSource = selectedVariant || product;
    const pricing = bundleQuote ? {
        ...resolveStorefrontPrice(product, selectedVariant, quantity),
        unitPrice: Number(bundleQuote.pricing.unit_price),
        standardUnitPrice: Number(bundleQuote.pricing.standard_price),
        compareAtPrice: bundleQuote.pricing.compare_at_price,
        activeOffer: bundleQuote.pricing.offer,
    } : resolveStorefrontPrice(product, selectedVariant, quantity);
    const standardUnitPrice = pricing.standardUnitPrice;
    const wholesaleTiers = pricing.tiers;
    const activeWholesaleTier = pricing.activeTier;
    const activeOffer = pricing.activeOffer;
    const displayedUnitPrice = pricing.unitPrice;
    const hasSale = !activeOffer && !activeWholesaleTier && pricing.hasStandardSale;
    const stock = attributes.length
        ? Number(selectedVariant?.stock || 0)
        : Number(bundleQuote?.bundle?.stock_quantity ?? product.stock_quantity ?? 0);
    const inStock = !product.manage_stock || stock > 0 || product.allow_backorders;
    const hasValidVariant = !attributes.length || Boolean(selectedVariant);
    const minimumQuantity = Math.max(1, Number(bundleQuote?.bundle?.minimum_order_quantity ?? product.minimum_order_quantity ?? 1));
    const maximumQuantity =
        Number(bundleQuote?.bundle?.maximum_order_quantity ?? product.maximum_order_quantity ?? 0) ||
        (product.manage_stock && !product.allow_backorders
            ? Math.max(stock, minimumQuantity)
            : 999);
    const canPurchase = product.purchasable && inStock && hasValidVariant && !quotingBundle && !bundleError
        && quantity >= minimumQuantity && quantity <= maximumQuantity
        && (product.product_structure !== "bundle" || quantity <= stock)
        && (product.bundle?.bundle_type !== "mix_match" || Boolean(bundleQuote?.bundle?.selection_complete));
    const discount = product.product_structure === "bundle"
        ? (bundleQuote?.bundle?.regular_total > displayedUnitPrice ? Math.round((1 - displayedUnitPrice / bundleQuote.bundle.regular_total) * 100) : 0)
        : hasSale && Number(priceSource.regular_price) > 0
            ? Math.round(
                  (1 - Number(priceSource.sale_price) / Number(priceSource.regular_price)) * 100
              )
            : 0;
    const offerSaving =
        activeOffer && standardUnitPrice > displayedUnitPrice
            ? Math.round((1 - displayedUnitPrice / standardUnitPrice) * 100)
            : 0;
    const wholesaleSaving =
        activeWholesaleTier && standardUnitPrice > displayedUnitPrice
            ? Math.round((1 - displayedUnitPrice / standardUnitPrice) * 100)
            : 0;
    const compareAtPrice = product.bundle?.bundle_type === "mix_match" && !bundleQuote ? null : pricing.compareAtPrice;
    const activeMedia = mediaItems[activeMediaIndex] || null;
    const isBundle = product.product_structure === "bundle";
    const isMixMatch = product.bundle?.bundle_type === "mix_match";
    const updateBundleQuantity = (id, value) => setBundleItemQuantities((current) => {
        const next = { ...current, [id]: value };
        if (!value) delete next[id];
        return next;
    });
    const updateBundleVariant = (id, value) => setBundleSelections((current) => ({ ...current, [id]: value }));
    const videoMediaIndex = mediaItems.findIndex((item) => item.type === "video");

    const cartPayload = () => ({
        product_id: product.id,
        variant_id: selectedVariant?.id || null,
        quantity,
        ...(product.product_structure === "bundle" ? { configuration: {
            bundle_variants: product.bundle?.bundle_type === "mix_match" ? Object.fromEntries(Object.entries(bundleSelections).filter(([id]) => bundleItemQuantities[id])) : bundleSelections,
            ...(product.bundle?.bundle_type === "mix_match" ? { bundle_items: bundleItemQuantities } : {}),
        } } : {}),
    });

    const addToCart = async () => {
        setAddingToCart(true);
        setCartMessage("");
        try {
            await ecommerceStorefrontService.addToCart(cartPayload());
            setCartMessageError(false);
            setCartMessage(quantity === 1 ? t("1 item added to your cart.") : t("{count} items added to your cart.", { count: quantity }));
            window.dispatchEvent(new CustomEvent("ecommerce:cart-updated", { detail: { added: true } }));
        } catch (requestError) {
            setCartMessageError(true);
            setCartMessage(requestError.response?.data?.message || t("Unable to update your cart."));
        } finally {
            setAddingToCart(false);
        }
    };

    const buyNow = async () => {
        setAddingToCart(true);
        setCartMessage("");
        try {
            await ecommerceStorefrontService.startCheckout({ source: "buy_now", ...cartPayload() });
            navigate("/checkout");
        } catch (requestError) {
            setCartMessageError(true);
            setCartMessage(requestError.response?.data?.message || t("Unable to start checkout."));
            setAddingToCart(false);
        }
    };

    return (
        <div className={`min-h-screen bg-slate-50 text-slate-900 ${isMixMatch ? "pb-44 xl:pb-20" : "pb-24 lg:pb-20"}`}>
            <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-8 lg:px-8">
                <nav
                    className="mb-3 flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-slate-500 sm:mb-7 sm:gap-2 sm:text-sm"
                    aria-label="Breadcrumb"
                >
                    <Link to="/products" className="hover:text-blue-600">
                        {t("Products")}
                    </Link>
                    <ChevronRight size={14} />
                    {product.category ? (
                        <>
                            <Link
                                to={`/products?category=${product.category.slug}`}
                                className="hover:text-blue-600"
                            >
                                {product.category.name}
                            </Link>
                            <ChevronRight size={14} />
                        </>
                    ) : null}
                    <span className="min-w-0 max-w-64 truncate font-medium text-slate-700">
                        {product.title}
                    </span>
                </nav>

                <section className={isMixMatch ? "grid items-start gap-6 xl:grid-cols-[300px_minmax(0,1fr)_320px] xl:gap-y-8" : isBundle ? "grid items-start gap-6 rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(280px,0.85fr)]" : "grid gap-4 sm:gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(380px,0.95fr)]"}>
                    <div className={isMixMatch ? "flex min-w-0 flex-col gap-3" : isBundle ? "flex min-w-0 flex-col gap-3 sm:flex-row" : "min-w-0"}>
                        <div
                            onTouchStart={(event) => { swipeStartX.current = event.touches[0].clientX; }}
                            onTouchEnd={(event) => {
                                const distance = event.changedTouches[0].clientX - (swipeStartX.current ?? event.changedTouches[0].clientX);
                                if (Math.abs(distance) > 40 && mediaItems.length > 1) {
                                    setActiveMediaIndex((index) => (index + (distance < 0 ? 1 : -1) + mediaItems.length) % mediaItems.length);
                                }
                            }}
                            className={`relative flex ${isMixMatch ? "aspect-[16/10] xl:aspect-square" : "aspect-square"} items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm ${isBundle ? `min-w-0 ${isMixMatch ? "" : "flex-1"}` : ""}`}>
                            {activeMedia?.type === "image" ? (
                                <button
                                    type="button"
                                    onClick={() => setLightboxOpen(true)}
                                    className="group h-full w-full cursor-zoom-in"
                                    aria-label="Open full-screen product image"
                                >
                                    <img
                                        {...responsiveImageProps(activeMedia.url, { sizes: "(max-width: 1023px) 100vw, 560px", widths: [640, 960, 1280] })}
                                        alt={activeMedia.alt}
                                        className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.02]"
                                    />
                                </button>
                            ) : activeMedia?.type === "video" ? (
                                lightboxOpen ? (
                                    <div className="h-full w-full bg-slate-950" />
                                ) : (
                                    <VideoPlayer
                                        source={activeMedia.source}
                                        url={activeMedia.url}
                                        title={`${activeMedia.title} video`}
                                        className="h-full w-full border-0 bg-black object-contain"
                                        fallback={
                                            <span className="flex flex-col items-center gap-3 text-slate-400">
                                                <Play size={52} />
                                                <span className="text-sm font-semibold">
                                                    Video preview is unavailable
                                                </span>
                                            </span>
                                        }
                                    />
                                )
                            ) : (
                                <span className="flex flex-col items-center gap-3 text-slate-400">
                                    <ImageOff size={52} />
                                    <span className="text-sm font-semibold">No product image</span>
                                </span>
                            )}
                            {activeMedia?.type === "image" && videoMediaIndex >= 0 ? (
                                <button
                                    type="button"
                                    onClick={() => setActiveMediaIndex(videoMediaIndex)}
                                    className="absolute bottom-4 left-4 z-10 grid size-12 place-items-center rounded-full border border-white/60 bg-slate-950/55 pl-0.5 text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:border-blue-400 hover:bg-blue-600/90 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                                    aria-label={`Play ${product.title} video`}
                                    title="Play product video"
                                >
                                    <Play size={19} fill="currentColor" />
                                </button>
                            ) : null}
                            {mediaItems.length > 1 ? (
                                <span className="absolute bottom-3 right-3 rounded-full bg-slate-950/60 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur sm:hidden">
                                    {activeMediaIndex + 1} / {mediaItems.length}
                                </span>
                            ) : null}
                            {activeMedia?.type === "video" ? (
                                <button
                                    type="button"
                                    onClick={() => setLightboxOpen(true)}
                                    className="absolute right-4 top-4 grid size-11 place-items-center rounded-full border border-white/70 bg-white/95 text-slate-700 shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-white hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    aria-label="Open video in full-screen preview"
                                    title="Open large video preview"
                                >
                                    <Maximize2 size={19} />
                                </button>
                            ) : null}
                        </div>
                        {mediaItems.length > 1 ? (
                            <div className={isMixMatch ? "flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]" : isBundle ? "flex shrink-0 gap-2 overflow-auto pb-2 [scrollbar-width:thin] sm:order-first sm:max-h-96 sm:flex-col" : "mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:mt-4 sm:gap-3 sm:pb-2"}>
                                {mediaItems.map((item, index) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setActiveMediaIndex(index)}
                                        className={`relative grid ${isBundle ? "size-14" : "size-14 sm:size-20"} shrink-0 place-items-center overflow-hidden rounded-xl border-2 bg-white p-1 transition ${activeMediaIndex === index ? "border-blue-600 ring-2 ring-blue-100" : "border-slate-200 hover:border-blue-300"}`}
                                        aria-label={`View ${item.type} ${index + 1}`}
                                    >
                                        {item.type === "video" ? (
                                            <span className="flex flex-col items-center gap-1 text-blue-600">
                                                <span className="grid size-8 place-items-center rounded-full bg-blue-50">
                                                    <Play size={15} fill="currentColor" />
                                                </span>
                                                <span className="text-[10px] font-bold uppercase tracking-wide">
                                                    Video
                                                </span>
                                            </span>
                                        ) : (
                                            <img
                                                alt=""
                                                loading="lazy"
                                                {...responsiveImageProps(item.thumbUrl || item.url, { sizes: "80px", widths: [320] })}
                                                className="h-full w-full rounded-lg object-cover"
                                            />
                                        )}
                                    </button>
                                ))}
                            </div>
                        ) : null}
                    </div>

                    <div className={isBundle ? "contents" : "self-start rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7"}>
                        <div className={isMixMatch ? "min-w-0 xl:col-span-2" : isBundle ? "min-w-0" : "contents"}>
                        <div className={isMixMatch ? "grid gap-5 xl:grid-cols-[minmax(0,1fr)_240px]" : "contents"}>
                        <div className={isMixMatch ? "min-w-0" : "contents"}>
                        {isBundle && <span className="inline-flex rounded-lg bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{isMixMatch ? "Mix & Match bundle" : "Fixed bundle"}</span>}
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide">
                            {product.brand ? (
                                <span className="text-blue-600">{product.brand}</span>
                            ) : null}
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
                                {titleCase(product.condition)}
                            </span>
                            {product.product_type === "digital" ? (
                                <span className="rounded-full bg-violet-50 px-2.5 py-1 text-violet-700">
                                    {t("Digital")}
                                </span>
                            ) : null}
                        </div>
                        <h1 className="mt-2 text-xl font-black leading-tight tracking-tight sm:mt-3 sm:text-3xl lg:text-4xl">
                            {product.title}
                        </h1>
                        <p className="mt-2 text-sm leading-6 text-slate-600 sm:mt-4 sm:text-base sm:leading-7">{product.short_description}</p>

                        <div className="mt-4 flex flex-wrap items-end gap-2 border-y border-slate-100 py-4 sm:mt-6 sm:gap-3 sm:py-5">
                            <ProductPrice
                                price={displayedUnitPrice}
                                compareAtPrice={compareAtPrice}
                                currency={currency}
                                className="flex flex-wrap items-end gap-3"
                                priceClassName="text-2xl font-black text-slate-950 sm:text-3xl"
                                compareClassName="pb-1 text-lg text-slate-400 line-through"
                            />
                            {discount > 0 ? (
                                <span className="mb-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-600">
                                    {t("Save {percent}%", { percent: discount })}
                                </span>
                            ) : null}
                            {activeOffer ? (
                                <>
                                    <OfferBadge
                                        offer={activeOffer}
                                        context="details"
                                        savingPercent={offerSaving}
                                        className="mb-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-600"
                                    />
                                    <OfferAvailability
                                        offer={activeOffer}
                                        className="mb-1 text-xs font-semibold text-slate-500"
                                    />
                                </>
                            ) : null}
                            {activeWholesaleTier ? (
                                <span className="mb-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                                    {t("Bulk price")}
                                    {wholesaleSaving > 0 ? ` · ${t("Save {percent}%", { percent: wholesaleSaving })}` : ""}
                                </span>
                            ) : null}
                        </div>

                        {wholesaleTiers.length ? (
                            <section className="mt-5 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-4">
                                <div className="flex items-start gap-3">
                                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
                                        <BadgePercent size={18} />
                                    </span>
                                    <div>
                                        <h2 className="text-sm font-black text-slate-900">
                                            {product.b2b_wholesale.label || "Bulk pricing"}
                                        </h2>
                                        <p className="mt-0.5 text-xs leading-5 text-slate-500">
                                            Buy more and the matching price applies automatically.
                                        </p>
                                    </div>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                    {wholesaleTiers.map((tier) => {
                                        const minimum = Number(tier.minimum_quantity);
                                        const isActive =
                                            Number(activeWholesaleTier?.minimum_quantity) ===
                                            minimum;
                                        const isUnavailable = minimum > maximumQuantity;

                                        return (
                                            <button
                                                key={minimum}
                                                type="button"
                                                disabled={isUnavailable}
                                                onClick={() => {
                                                    setQuantity(Math.max(minimumQuantity, minimum));
                                                    setCartMessage("");
                                                }}
                                                className={`rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${isActive ? "border-blue-600 bg-blue-600 text-white shadow-md" : "border-blue-100 bg-white hover:border-blue-300 hover:shadow-sm"}`}
                                            >
                                                <span
                                                    className={`block text-xs font-bold ${isActive ? "text-blue-100" : "text-slate-500"}`}
                                                >
                                                    {minimum}+ items
                                                </span>
                                                <strong className="mt-0.5 block text-sm">
                                                    {formatCurrency(tier.unit_price, currency)} each
                                                </strong>
                                            </button>
                                        );
                                    })}
                                </div>
                            </section>
                        ) : null}

                        {!isMixMatch && <BundleComponents bundle={product.bundle} selections={bundleSelections} onSelect={updateBundleVariant} />}
                        {bundleError && <p role="alert" className="mt-3 text-sm text-red-600">{bundleError}</p>}
                        {attributes.map((attribute) => (
                            <fieldset key={attribute.attributeId} className="mt-6">
                                <legend className="text-sm font-bold text-slate-800">
                                    {titleCase(attribute.name || attribute.attributeId)}
                                </legend>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {(attribute.values || []).map((option) => {
                                        const optionKey = valueId(option);
                                        const selected =
                                            selections[attribute.attributeId] === optionKey;
                                        const soldOut = isOptionSoldOut(attribute.attributeId, optionKey);
                                        return (
                                            <button
                                                key={optionKey}
                                                type="button"
                                                aria-pressed={selected}
                                                aria-label={soldOut ? `${option.name || option.label || option.id} – ${t("Out of stock")}` : undefined}
                                                title={soldOut ? t("Out of stock") : undefined}
                                                onClick={() => {
                                                    setSelections((current) => ({
                                                        ...current,
                                                        [attribute.attributeId]: optionKey,
                                                    }));
                                                    setCartMessage("");
                                                }}
                                                className={`min-w-12 rounded-xl border px-3 py-2 text-sm font-semibold transition ${selected ? "border-blue-600 bg-blue-50 text-blue-700 ring-1 ring-blue-600" : "border-slate-200 hover:border-blue-300"} ${soldOut ? "border-dashed text-slate-400 line-through decoration-slate-400" : ""}`}
                                            >
                                                {option.name || option.label || option.id}
                                            </button>
                                        );
                                    })}
                                </div>
                            </fieldset>
                        ))}

                        </div>
                        {isMixMatch && <BundleHowItWorks requiredItems={product.bundle.required_items} />}
                        </div>
                        </div>
                        {isMixMatch && <div className="min-w-0 xl:col-span-2 xl:col-start-1 xl:row-start-2"><MixMatchPicker currency={currency} bundle={product.bundle} quantities={bundleItemQuantities} variants={bundleSelections} onQuantity={updateBundleQuantity} onVariant={updateBundleVariant} /></div>}
                        <div id={isMixMatch ? "bundle-purchase" : undefined} className={isBundle ? `min-w-0 scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:sticky xl:top-28 ${isMixMatch ? "xl:col-start-3 xl:row-start-2 xl:max-h-[calc(100dvh-8rem)] xl:overflow-y-auto" : ""}` : "contents"}>
                        {isMixMatch && <BundleSelectionSummary bundle={product.bundle} quantities={bundleItemQuantities} variants={bundleSelections} onRemove={(id) => updateBundleQuantity(id, 0)} price={displayedUnitPrice} regularTotal={bundleQuote?.bundle?.regular_total || 0} currency={currency} quoting={quotingBundle} />}
                        {product.purchase_access?.restricted &&
                        !product.purchase_access?.can_purchase ? (
                            <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                                <div className="flex items-start gap-3">
                                    <ShieldCheck
                                        className="mt-0.5 shrink-0 text-amber-700"
                                        size={20}
                                    />
                                    <div>
                                        <h2 className="text-sm font-bold text-amber-950">
                                            Business customer access required
                                        </h2>
                                        <p className="mt-1 text-sm text-amber-800">
                                            {product.purchase_access.message}
                                        </p>
                                        {product.purchase_access.application_url ? (
                                            <Link
                                                to={product.purchase_access.application_url}
                                                className="mt-3 inline-flex rounded-xl bg-amber-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-amber-800"
                                            >
                                                Apply for wholesale access
                                            </Link>
                                        ) : null}
                                    </div>
                                </div>
                            </section>
                        ) : null}

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3 sm:mt-6 sm:p-4">
                            <div>
                                <p
                                    className={`inline-flex items-center gap-1.5 text-sm font-bold ${inStock && hasValidVariant ? "text-emerald-600" : "text-rose-600"}`}
                                >
                                    <PackageCheck size={17} />
                                    {hasValidVariant
                                        ? inStock
                                            ? t("Available")
                                            : t("Out of stock")
                                        : t("Combination unavailable")}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                    {t("SKU")}: {selectedVariant?.sku || product.sku || t("Not assigned")}
                                </p>
                            </div>
                            {product.manage_stock && hasValidVariant && stock > 0 && (!isMixMatch || bundleQuote?.bundle?.selection_complete) ? (
                                <span className="text-sm font-semibold text-slate-600">
                                    {t("{count} {unit} available", { count: stock, unit: product.unit || t("items") })}
                                </span>
                            ) : null}
                        </div>

                        <div className={isMixMatch ? "mt-5 flex flex-col gap-3 xl:sticky xl:bottom-0 xl:z-10 xl:bg-[var(--theme-surface)] xl:py-3" : `${PURCHASE_BAR} ${isBundle ? "lg:flex-col" : "lg:flex-row"}`}>
                            <div className="flex h-11 shrink-0 items-center rounded-xl border border-slate-200 bg-white lg:h-12">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setQuantity((current) =>
                                            Math.max(minimumQuantity, current - 1)
                                        )
                                    }
                                    disabled={quantity <= minimumQuantity}
                                    className="flex size-9 items-center justify-center disabled:opacity-30 lg:size-11"
                                    aria-label={t("Decrease quantity")}
                                >
                                    <Minus size={17} />
                                </button>
                                <span className="min-w-8 text-center font-bold lg:min-w-12">{quantity}</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setQuantity((current) =>
                                            Math.min(maximumQuantity, current + 1)
                                        )
                                    }
                                    disabled={quantity >= maximumQuantity}
                                    className="flex size-9 items-center justify-center disabled:opacity-30 lg:size-11"
                                    aria-label={t("Increase quantity")}
                                >
                                    <Plus size={17} />
                                </button>
                            </div>
                            <button
                                type="button"
                                disabled={!canPurchase || addingToCart}
                                onClick={addToCart}
                                className={`inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 text-sm font-bold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 lg:h-12 lg:px-6 lg:text-base ${isBundle ? "lg:flex-none" : ""}`}
                            >
                                <ShoppingCart size={18} className="hidden sm:block" />
                                {product.purchasable
                                    ? addingToCart
                                        ? t("Please wait…")
                                        : t("Add to cart")
                                    : t("Catalog item")}
                            </button>
                            <button
                                type="button"
                                disabled={!canPurchase || addingToCart}
                                onClick={buyNow}
                                className={`inline-flex h-11 min-w-0 flex-1 items-center justify-center rounded-xl border border-blue-600 bg-white px-3 text-sm font-bold text-blue-700 transition hover:bg-blue-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:border-slate-300 disabled:text-slate-400 lg:h-12 lg:px-6 lg:text-base ${isBundle ? "lg:flex-none" : ""}`}
                            >
                                {t("Buy now")}
                            </button>
                        </div>
                        {minimumQuantity > 1 ? (
                            <p className="mt-2 text-xs text-slate-500">
                                {t("Minimum order: {count} {unit}", { count: minimumQuantity, unit: product.unit || t("items") })}
                            </p>
                        ) : null}
                        {cartMessage ? (
                            <p
                                role="status"
                                className={`mt-3 flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-lg:z-[61] text-white shadow-lg ring-1 ring-white/10 animate-in slide-in-from-bottom-4 ${cartMessageError ? "bg-red-600" : "bg-slate-900"}`}
                            >
                                <Check size={17} />
                                {cartMessage}
                                {!cartMessageError ? (
                                    <Link to="/cart" className="ml-auto underline">
                                        {t("View cart")}
                                    </Link>
                                ) : null}
                            </p>
                        ) : null}

                        {product.product_type !== "digital" ? <ProductDeliveryEstimate payload={hasValidVariant ? cartPayload() : null} currency={currency} /> : null}
                        <ProductPurchasePolicies product={product} bundle={isBundle} compact={isMixMatch} />
                        </div>
                    </div>
                </section>

                <ProductDescriptionSections product={product} />
            </div>
            {isMixMatch && !lightboxOpen && <BundleMobileBar bundle={product.bundle} quantities={bundleItemQuantities} variants={bundleSelections} onRemove={(id) => updateBundleQuantity(id, 0)} price={displayedUnitPrice} regularTotal={bundleQuote?.bundle?.regular_total || 0} currency={currency} canPurchase={canPurchase} busy={addingToCart} quoting={quotingBundle} onAdd={addToCart} message={cartMessage} messageError={cartMessageError} error={bundleError} />}
            {lightboxOpen ? (
                <MediaLightbox
                    items={mediaItems}
                    activeIndex={activeMediaIndex}
                    onSelect={setActiveMediaIndex}
                    onClose={() => setLightboxOpen(false)}
                />
            ) : null}
        </div>
    );
}
