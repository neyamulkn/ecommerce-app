import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import useStoreText from "@frontend/hooks/useStoreText";

import { formatVariant } from "../../../formatVariant";
import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { productImageUrl } from "../../utils/storefrontProduct";
import BundleItemSummary from "../../../components/bundles/BundleItemSummary";

const errorMessage = (error) =>
    Object.values(error?.response?.data?.errors || {})?.[0]?.[0] ||
    error?.response?.data?.message ||
    "Something went wrong. Please try again.";

export default function CartPage() {
    const t = useStoreText();
    const navigate = useNavigate();
    const [cart, setCart] = useState(null);
    const [selectedIds, setSelectedIds] = useState([]);
    const [busyId, setBusyId] = useState(null);
    const [checkingOut, setCheckingOut] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        ecommerceStorefrontService
            .cart()
            .then(({ data }) => {
                const nextCart = data.data.cart;
                setCart(nextCart);
                setSelectedIds(
                    nextCart.items
                        .filter((item) => item.can_purchase && item.in_stock)
                        .map((item) => item.id)
                );
            })
            .catch((requestError) => setError(errorMessage(requestError)));
    }, []);

    const selectedItems = useMemo(
        () => cart?.items.filter((item) => selectedIds.includes(item.id)) || [],
        [cart, selectedIds]
    );
    const selectedSubtotal = selectedItems.reduce(
        (total, item) => total + Number(item.line_total),
        0
    );
    const allSelectableIds =
        cart?.items.filter((item) => item.can_purchase && item.in_stock).map((item) => item.id) ||
        [];
    const allSelected =
        allSelectableIds.length > 0 && allSelectableIds.every((id) => selectedIds.includes(id));

    const replaceCart = (response) => {
        const nextCart = response.data.data.cart;
        setCart(nextCart);
        setSelectedIds((ids) => ids.filter((id) => nextCart.items.some((item) => item.id === id)));
    };

    const changeQuantity = async (item, quantity) => {
        if (quantity < 1 || busyId) return;
        setBusyId(item.id);
        setError("");
        try {
            replaceCart(await ecommerceStorefrontService.updateCartItem(item.id, quantity));
        } catch (requestError) {
            setError(errorMessage(requestError));
        } finally {
            setBusyId(null);
        }
    };

    const removeItem = async (itemId) => {
        setBusyId(itemId);
        setError("");
        try {
            replaceCart(await ecommerceStorefrontService.removeCartItem(itemId));
        } catch (requestError) {
            setError(errorMessage(requestError));
        } finally {
            setBusyId(null);
        }
    };

    const checkout = async () => {
        if (!selectedIds.length) return;
        setCheckingOut(true);
        setError("");
        try {
            await ecommerceStorefrontService.startCheckout({
                source: "cart",
                cart_item_ids: selectedIds,
            });
            navigate("/checkout");
        } catch (requestError) {
            setError(errorMessage(requestError));
        } finally {
            setCheckingOut(false);
        }
    };

    if (!cart) {
        return (
            <div className="min-h-screen animate-pulse bg-slate-50 px-4 pb-20 pt-6">
                <div className="mx-auto h-80 max-w-6xl rounded-3xl bg-white" />
            </div>
        );
    }

    const selectedCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0);

    return (
        <div className="min-h-screen bg-slate-50 pb-36 text-slate-900 lg:pb-20">
            <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-8 lg:px-8">
                <Link
                    to="/products"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-600"
                >
                    <ArrowLeft size={17} /> {t("Continue shopping")}
                </Link>
                <div className="mt-3 flex items-end justify-between gap-4 sm:mt-5">
                    <h1 className="text-2xl font-black sm:text-4xl">{t("Shopping cart")}</h1>
                    <span className="text-sm text-slate-500">
                        {cart.items_count === 1 ? t("1 item") : t("{count} items", { count: cart.items_count })}
                    </span>
                </div>

                {error && (
                    <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                        {error}
                    </div>
                )}

                {!cart.items.length ? (
                    <div className="mt-6 rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm sm:mt-8 sm:py-16">
                        <ShoppingBag className="mx-auto text-slate-300" size={52} />
                        <h2 className="mt-4 text-xl font-bold">{t("Your cart is empty")}</h2>
                        <p className="mt-2 text-slate-500">
                            {t("Products you add will stay here while you continue shopping.")}
                        </p>
                        <Link
                            to="/products"
                            className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700"
                        >
                            {t("Browse products")}
                        </Link>
                    </div>
                ) : (
                    <div className="mt-4 grid gap-4 sm:mt-8 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                            <label className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">
                                <input
                                    type="checkbox"
                                    checked={allSelected}
                                    onChange={() => setSelectedIds(allSelected ? [] : allSelectableIds)}
                                    className="h-5 w-5 rounded border-slate-300 text-blue-600"
                                />
                                <span className="text-sm font-bold">{t("Select all available items")}</span>
                            </label>
                            {cart.items.map((item) => {
                                const unavailable = !item.can_purchase || !item.in_stock || !item.quantity_valid;
                                const variant = formatVariant(item.variant, { includeLabels: true });
                                return (
                                    // One layout for every device: on phones the price and quantity sit under the title.
                                    <article
                                        key={item.id}
                                        className="grid grid-cols-[auto_72px_minmax(0,1fr)] gap-x-3 gap-y-2 border-b border-slate-100 p-3.5 last:border-0 sm:grid-cols-[auto_104px_minmax(0,1fr)_auto] sm:gap-x-5 sm:p-6"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.includes(item.id)}
                                            disabled={unavailable}
                                            aria-label={t("Select {name}", { name: item.title })}
                                            onChange={() =>
                                                setSelectedIds((ids) =>
                                                    ids.includes(item.id)
                                                        ? ids.filter((id) => id !== item.id)
                                                        : [...ids, item.id]
                                                )
                                            }
                                            className="mt-1 h-5 w-5 rounded border-slate-300 text-blue-600 disabled:opacity-40 sm:row-span-2"
                                        />
                                        <Link
                                            to={`/products/${item.slug}`}
                                            className="aspect-square overflow-hidden rounded-2xl bg-slate-100 sm:row-span-2"
                                        >
                                            {productImageUrl(item.image) ? (
                                                <img
                                                    src={productImageUrl(item.image)}
                                                    alt=""
                                                    loading="lazy"
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <div className="grid h-full place-items-center text-xs text-slate-400">
                                                    {t("No image")}
                                                </div>
                                            )}
                                        </Link>
                                        <div className="min-w-0 sm:row-span-2">
                                            <Link
                                                to={`/products/${item.slug}`}
                                                className="line-clamp-2 text-sm font-bold hover:text-blue-600 sm:text-base"
                                            >
                                                {item.title}
                                            </Link>
                                            <BundleItemSummary bundle={item.bundle} />
                                            {variant && <p className="mt-1 text-xs text-slate-500 sm:text-sm">{variant}</p>}
                                            <p className="mt-1.5 text-sm font-black text-slate-900 sm:mt-2 sm:text-base">
                                                {formatCurrency(item.unit_price, cart.currency)}
                                            </p>
                                            {unavailable && (
                                                <p className="mt-1.5 text-xs font-semibold text-red-600 sm:text-sm">
                                                    {!item.in_stock
                                                        ? t("Not enough stock")
                                                        : !item.quantity_valid
                                                          ? t("Quantity is outside the allowed range")
                                                          : t("Not available for your account")}
                                                </p>
                                            )}
                                        </div>
                                        <div className="col-start-3 flex items-center justify-between gap-2 sm:col-start-4 sm:row-span-2 sm:row-start-1 sm:min-w-40 sm:flex-col sm:items-end">
                                            <p className="order-last text-base font-black sm:order-none sm:text-lg">
                                                {formatCurrency(item.line_total, cart.currency)}
                                            </p>
                                            <div className="flex items-center gap-1 sm:gap-2">
                                                <Quantity
                                                    value={item.quantity}
                                                    disabled={busyId === item.id}
                                                    onChange={(value) => changeQuantity(item, value)}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(item.id)}
                                                    className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                                                    aria-label={t("Remove item")}
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </section>

                        <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:sticky lg:top-28">
                            <h2 className="text-lg font-black sm:text-xl">{t("Order summary")}</h2>
                            <div className="mt-4 flex justify-between text-sm text-slate-600 sm:mt-5">
                                <span>{t("Selected items")}</span>
                                <span>{selectedCount}</span>
                            </div>
                            <div className="mt-3 flex justify-between border-slate-100 text-sm text-slate-600 lg:border-b lg:pb-5">
                                <span>{t("Shipping")}</span>
                                <span>{t("Calculated at checkout")}</span>
                            </div>
                            {/* Total and checkout: a bar above the tab bar on phones, part of the card on desktop. */}
                            <div className="flex items-center gap-3 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-lg:z-[55] max-lg:border-t border-slate-200 bg-white max-lg:px-4 max-lg:py-3 max-lg:shadow-[0_-6px_20px_-12px_rgba(15,23,42,0.3)] lg:block">
                                <div className="flex flex-1 flex-col lg:flex-row lg:justify-between lg:py-5">
                                    <span className="text-xs text-slate-500 lg:text-lg lg:font-black lg:text-[var(--theme-heading)]">{t("Subtotal")}</span>
                                    <span className="text-lg font-black">{formatCurrency(selectedSubtotal, cart.currency)}</span>
                                </div>
                                <button
                                    type="button"
                                    disabled={!selectedIds.length || checkingOut}
                                    onClick={checkout}
                                    className="h-12 shrink-0 rounded-xl bg-blue-600 px-5 font-bold text-white hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 lg:w-full"
                                >
                                    {checkingOut
                                        ? t("Preparing checkout...")
                                        : t("Checkout ({count})", { count: selectedIds.length })}
                                </button>
                            </div>
                            <p className="mt-3 text-center text-xs leading-5 text-slate-500">
                                {t("Prices and availability are verified again before the order is placed.")}
                            </p>
                        </aside>
                    </div>
                )}
            </div>
        </div>
    );
}
function Quantity({ value, disabled, onChange }) {
    return (
        <div className="flex items-center rounded-xl border border-slate-200 bg-white">
            <button
                type="button"
                disabled={disabled || value <= 1}
                onClick={() => onChange(value - 1)}
                className="grid size-8 place-items-center disabled:opacity-30 sm:size-9"
                aria-label="Decrease quantity"
            >
                <Minus size={15} />
            </button>
            <span className="min-w-7 text-center text-sm font-bold sm:min-w-9">{value}</span>
            <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(value + 1)}
                className="grid size-8 place-items-center disabled:opacity-30 sm:size-9"
                aria-label="Increase quantity"
            >
                <Plus size={15} />
            </button>
        </div>
    );
}
