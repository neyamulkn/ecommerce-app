import { ArrowLeft, LockKeyhole, ShoppingBag, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import CartCouponField from "@frontend/components/cart/CartCouponField";
import CartLine from "@frontend/components/cart/CartLine";
import FreeShippingProgress from "@frontend/components/cart/FreeShippingProgress";
import useNearViewport from "@frontend/hooks/useNearViewport";
import useDocumentTitle from "@frontend/hooks/useDocumentTitle";
import useStoreText from "@frontend/hooks/useStoreText";
import {
    cartErrorMessage,
    removeCartItem,
    startCartCheckout,
    updateCartItem,
    useCart,
} from "@frontend/hooks/useStorefrontCart";
import { formatCurrency } from "@/shared/utils/currencyFormat";

import DeliveryAreaPicker from "../../components/delivery/DeliveryAreaPicker";
import useDeliveryArea from "../../hooks/useDeliveryArea";
import useShippingQuote from "../../hooks/useShippingQuote";

import { formatVariant } from "../../../formatVariant";
import BundleItemSummary from "../../../components/bundles/BundleItemSummary";
import DealProductCard, { ProductCardSkeleton } from "../../components/storefront/DealProductCard";
import StoreSection, { ProductRail, StoreSectionHeading } from "../../components/storefront/StoreSection";
import useProductFeed from "../../components/storefront/useProductFeed";

const isSelectable = (item) => item.can_purchase && item.in_stock && item.quantity_valid !== false;

function SummaryRow({ label, value, accent = false }) {
    return (
        <div className={`flex justify-between gap-3 text-sm ${accent ? "font-semibold text-emerald-600" : "text-slate-600"}`}>
            <span>{label}</span>
            <span>{value}</span>
        </div>
    );
}

/** "You may also like": loads only when the visitor scrolls near it. */
function CartSuggestions({ productIds, currency }) {
    const t = useStoreText();
    const { ref, enabled } = useNearViewport();
    const { items, loading } = useProductFeed({ sort: "discount", per_page: 10 }, { enabled });
    const suggestions = items.filter((product) => !productIds.includes(product.id)).slice(0, 6);

    if (!loading && !suggestions.length) return null;

    return (
        <StoreSection sectionRef={ref} className="mt-4" innerClassName="!px-0">
            <StoreSectionHeading icon={Sparkles} title={t("You may also like")} />
            <ProductRail columns={5}>
                {loading
                    ? Array.from({ length: 6 }).map((_, index) => <ProductCardSkeleton key={index} />)
                    : suggestions.map((product) => (
                          <DealProductCard key={product.id} product={product} currency={currency} variant="pick" />
                      ))}
            </ProductRail>
        </StoreSection>
    );
}

export default function CartPage() {
    const t = useStoreText();
    const navigate = useNavigate();
    const { cart, loaded } = useCart();
    const [selectedIds, setSelectedIds] = useState([]);
    const [busyId, setBusyId] = useState(null);
    const [checkingOut, setCheckingOut] = useState(false);
    const [error, setError] = useState("");
    const knownIds = useRef(new Set());
    const items = useMemo(() => cart?.items || [], [cart]);
    const currency = cart?.currency;

    useDocumentTitle(t("Shopping cart"));

    // New items start selected; items the visitor unticked stay unticked; removed items drop out.
    useEffect(() => {
        setSelectedIds((current) => {
            const next = items
                .filter((item) => isSelectable(item) && (current.includes(item.id) || !knownIds.current.has(item.id)))
                .map((item) => item.id);
            knownIds.current = new Set(items.map((item) => item.id));
            return next;
        });
    }, [items]);

    const selectableIds = useMemo(() => items.filter(isSelectable).map((item) => item.id), [items]);
    const selectedItems = items.filter((item) => selectedIds.includes(item.id));
    const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.includes(id));
    const selectedCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = selectedItems.reduce((sum, item) => sum + Number(item.line_total), 0);
    const savings = selectedItems.reduce(
        (sum, item) => sum + Math.max(0, (Number(item.regular_unit_price) - Number(item.unit_price)) * item.quantity),
        0
    );
    // The coupon is worked out on the whole cart; with only some items selected, checkout recalculates it.
    const couponDiscount = allSelected && !cart?.coupon_error ? Number(cart?.coupon_discount || 0) : 0;
    const freeShipping = cart?.free_shipping;
    const shipsFree = Boolean(freeShipping) && Number(freeShipping.remaining) <= 0;
    const delivery = useDeliveryArea();
    // `lines` only makes the estimate refresh when a quantity changes.
    const shippingQuote = useShippingQuote(
        selectedItems.length && delivery.countries.length
            ? { cart_item_ids: selectedIds, lines: selectedItems.map((item) => item.quantity).join() }
            : null,
        delivery.areaId
    );
    const shipping = shipsFree ? 0 : shippingQuote?.total ?? null;
    const total = Math.max(0, subtotal - couponDiscount) + Number(shipping || 0);

    const run = async (itemId, action) => {
        setBusyId(itemId);
        setError("");
        try {
            await action();
        } catch (requestError) {
            setError(cartErrorMessage(requestError));
        } finally {
            setBusyId(null);
        }
    };

    const checkout = async () => {
        if (!selectedIds.length) return;
        setCheckingOut(true);
        setError("");
        try {
            await startCartCheckout(selectedIds);
            navigate("/checkout");
        } catch (requestError) {
            setError(cartErrorMessage(requestError));
            setCheckingOut(false);
        }
    };

    if (!loaded) {
        return (
            <div className="mx-auto min-h-[70svh] max-w-7xl animate-pulse px-4 pt-6 sm:px-6 lg:px-8">
                <div className="h-8 w-48 rounded-lg bg-slate-200" />
                <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
                    <div className="h-72 rounded-3xl bg-slate-100" />
                    <div className="h-72 rounded-3xl bg-slate-100" />
                </div>
            </div>
        );
    }

    if (!items.length) {
        return (
            <div className="mx-auto min-h-[70svh] max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:px-8">
                <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
                    <span className="mx-auto grid size-20 place-items-center rounded-full bg-blue-50 text-blue-600">
                        <ShoppingBag size={36} />
                    </span>
                    <h1 className="mt-5 text-xl font-black">{t("Your cart is empty")}</h1>
                    <p className="mt-2 text-sm text-slate-500">
                        {t("Products you add will stay here while you continue shopping.")}
                    </p>
                    <Link to="/products" className="mt-6 inline-flex h-12 items-center rounded-xl bg-blue-600 px-6 font-bold text-white hover:bg-blue-700">
                        {t("Start shopping")}
                    </Link>
                </div>
                <CartSuggestions productIds={[]} currency={currency} />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 pb-36 text-slate-900 lg:pb-16">
            <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-8 lg:px-8">
                <div className="flex items-center justify-between gap-3">
                    <h1 className="text-2xl font-black sm:text-3xl">
                        {t("Shopping cart")} <span className="text-base font-semibold text-slate-400">({cart.items_count})</span>
                    </h1>
                    <Link to="/products" aria-label={t("Continue shopping")} className="inline-flex shrink-0 items-center gap-1.5 rounded-full p-2 text-sm font-semibold text-slate-600 hover:text-blue-600 sm:p-0">
                        <ArrowLeft size={16} /> <span className="hidden sm:inline">{t("Continue shopping")}</span>
                    </Link>
                </div>

                {error ? (
                    <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>
                ) : null}

                <div className="mt-4 grid items-start gap-4 sm:mt-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6">
                    <div className="space-y-4">
                        <FreeShippingProgress freeShipping={freeShipping} currency={currency} />

                        <section className="rounded-3xl border border-slate-200 bg-white shadow-sm">
                            <label className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
                                <input type="checkbox" checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : selectableIds)}
                                    className="h-5 w-5 rounded border-slate-300 text-blue-600" />
                                <span className="text-sm font-bold">{t("Select all ({count})", { count: selectableIds.length })}</span>
                            </label>
                            <div className="divide-y divide-slate-100">
                                {items.map((item) => (
                                    <div key={item.id} className="p-4 sm:p-5">
                                        <CartLine
                                            item={item}
                                            currency={currency}
                                            busy={busyId === item.id}
                                            variantText={formatVariant(item.variant, { includeLabels: true })}
                                            details={<BundleItemSummary bundle={item.bundle} />}
                                            onQuantity={(line, quantity) => run(line.id, () => updateCartItem(line.id, quantity))}
                                            onRemove={(line) => run(line.id, () => removeCartItem(line.id))}
                                            selection={{
                                                checked: selectedIds.includes(item.id),
                                                disabled: !isSelectable(item),
                                                onToggle: () =>
                                                    setSelectedIds((ids) =>
                                                        ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id]
                                                    ),
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>

                    <aside className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:sticky lg:top-40">
                        <CartCouponField cart={cart} />
                        <div className="space-y-2.5 border-t border-slate-100 pt-4">
                            <h2 className="text-base font-black">{t("Order summary")}</h2>
                            <SummaryRow label={t("Subtotal ({count} items)", { count: selectedCount })} value={formatCurrency(subtotal + savings, currency)} />
                            {savings > 0 ? <SummaryRow accent label={t("Product discounts")} value={`-${formatCurrency(savings, currency)}`} /> : null}
                            {cart.coupon_code && !cart.coupon_error ? (
                                <SummaryRow
                                    accent
                                    label={t("Coupon discount ({code})", { code: cart.coupon_code })}
                                    value={couponDiscount > 0 ? `-${formatCurrency(couponDiscount, currency)}` : t("At checkout")}
                                />
                            ) : null}
                            <SummaryRow
                                label={t("Shipping")}
                                value={shipping === null
                                    ? t("Calculated at checkout")
                                    : Number(shipping) > 0
                                        ? formatCurrency(shipping, currency)
                                        : <span className="font-semibold text-emerald-600">{t("Free")}</span>}
                            />
                            {delivery.countries.length && !shipsFree ? (
                                <DeliveryAreaPicker compact countries={delivery.countries} defaultCountryId={delivery.defaultCountryId}
                                    value={delivery.areaId} onChange={delivery.setAreaId} />
                            ) : null}
                        </div>
                        {savings + couponDiscount > 0 ? (
                            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm font-bold text-emerald-700">
                                {t("You save {amount} on this order", { amount: formatCurrency(savings + couponDiscount, currency) })}
                            </p>
                        ) : null}

                        {/* Total and checkout: a bar above the tab bar on phones, part of the card on desktop. */}
                        <div className="flex items-center gap-3 border-slate-200 bg-white max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-lg:z-[55] max-lg:border-t max-lg:px-4 max-lg:py-3 max-lg:shadow-[0_-6px_20px_-12px_rgba(15,23,42,0.3)] lg:block lg:border-t lg:pt-4">
                            <div className="flex flex-1 flex-col lg:flex-row lg:items-baseline lg:justify-between">
                                <span className="text-xs text-slate-500 lg:text-base lg:font-black lg:text-[var(--theme-heading)]">{t("Total")}</span>
                                <span className="text-lg font-black lg:text-xl">{formatCurrency(total, currency)}</span>
                            </div>
                            <button type="button" disabled={!selectedIds.length || checkingOut} onClick={checkout}
                                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 font-bold text-white hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 lg:mt-4 lg:w-full">
                                <LockKeyhole size={16} className="hidden sm:block" />
                                {checkingOut ? t("Preparing checkout...") : t("Checkout ({count})", { count: selectedIds.length })}
                            </button>
                        </div>
                        <p className="hidden text-center text-xs leading-5 text-slate-500 lg:block">
                            {t("Prices and availability are verified again before the order is placed.")}
                        </p>
                    </aside>
                </div>

                <CartSuggestions productIds={items.map((item) => item.product_id)} currency={currency} />
            </div>
        </div>
    );
}
