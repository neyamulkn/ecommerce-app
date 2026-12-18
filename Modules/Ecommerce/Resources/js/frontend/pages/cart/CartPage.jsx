import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { formatCurrency } from "@/shared/utils/currencyFormat";

import { formatVariant } from "../../../formatVariant";
import { ecommerceStorefrontService } from "../../services/ecommerceStorefrontService";
import { productImageUrl } from "../../utils/storefrontProduct";
import BundleItemSummary from "../../../components/bundles/BundleItemSummary";

const errorMessage = (error) =>
    Object.values(error?.response?.data?.errors || {})?.[0]?.[0] ||
    error?.response?.data?.message ||
    "Something went wrong. Please try again.";

export default function CartPage() {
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
            <main className="min-h-screen animate-pulse bg-slate-50 px-4 pb-20 pt-32">
                <div className="mx-auto h-80 max-w-6xl rounded-3xl bg-white" />
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-slate-50 pb-20 pt-24 text-slate-900">
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <Link
                    to="/products"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-600"
                >
                    <ArrowLeft size={17} /> Continue shopping
                </Link>
                <div className="mt-5 flex items-end justify-between gap-4">
                    <div>
                        <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
                            Your basket
                        </p>
                        <h1 className="mt-1 text-3xl font-black sm:text-4xl">Shopping cart</h1>
                    </div>
                    <span className="text-sm text-slate-500">
                        {cart.items_count} item{cart.items_count === 1 ? "" : "s"}
                    </span>
                </div>

                {error && (
                    <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                        {error}
                    </div>
                )}

                {!cart.items.length ? (
                    <div className="mt-8 rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
                        <ShoppingBag className="mx-auto text-slate-300" size={52} />
                        <h2 className="mt-4 text-xl font-bold">Your cart is empty</h2>
                        <p className="mt-2 text-slate-500">
                            Products you add will stay here while you continue shopping.
                        </p>
                        <Link
                            to="/products"
                            className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-700"
                        >
                            Browse products
                        </Link>
                    </div>
                ) : (
                    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 sm:px-6">
                                <input
                                    type="checkbox"
                                    checked={allSelected}
                                    onChange={() =>
                                        setSelectedIds(allSelected ? [] : allSelectableIds)
                                    }
                                    className="h-5 w-5 rounded border-slate-300 text-blue-600"
                                />
                                <span className="text-sm font-bold">
                                    Select all available items
                                </span>
                            </div>
                            {cart.items.map((item) => {
                                const unavailable =
                                    !item.can_purchase || !item.in_stock || !item.quantity_valid;
                                return (
                                    <article
                                        key={item.id}
                                        className="grid grid-cols-[auto_76px_minmax(0,1fr)] gap-3 border-b border-slate-100 p-4 last:border-0 sm:grid-cols-[auto_104px_minmax(0,1fr)_auto] sm:gap-5 sm:p-6"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.includes(item.id)}
                                            disabled={unavailable}
                                            onChange={() =>
                                                setSelectedIds((ids) =>
                                                    ids.includes(item.id)
                                                        ? ids.filter((id) => id !== item.id)
                                                        : [...ids, item.id]
                                                )
                                            }
                                            className="mt-2 h-5 w-5 rounded border-slate-300 text-blue-600 disabled:opacity-40"
                                        />
                                        <Link
                                            to={`/products/${item.slug}`}
                                            className="aspect-square overflow-hidden rounded-2xl bg-slate-100"
                                        >
                                            {productImageUrl(item.image) ? (
                                                <img
                                                    src={productImageUrl(item.image)}
                                                    alt=""
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <div className="grid h-full place-items-center text-xs text-slate-400">
                                                    No image
                                                </div>
                                            )}
                                        </Link>
                                        <div className="min-w-0">
                                            <Link
                                                to={`/products/${item.slug}`}
                                                className="line-clamp-2 font-bold hover:text-blue-600"
                                            >
                                                {item.title}
                                            </Link>
                                            <BundleItemSummary bundle={item.bundle} />
                                            {formatVariant(item.variant, { includeLabels: true }) && (
                                                <p className="mt-1 text-sm text-slate-500">
                                                    {formatVariant(item.variant, { includeLabels: true })}
                                                </p>
                                            )}
                                            <p className="mt-2 font-black text-slate-900">
                                                {formatCurrency(item.unit_price, cart.currency)}
                                            </p>
                                            {unavailable && (
                                                <p className="mt-2 text-sm font-semibold text-red-600">
                                                    {!item.in_stock
                                                        ? "Not enough stock"
                                                        : !item.quantity_valid
                                                          ? "Quantity is outside the allowed range"
                                                          : "Not available for your account"}
                                                </p>
                                            )}
                                            <div className="mt-4 flex items-center gap-3 sm:hidden">
                                                <Quantity
                                                    value={item.quantity}
                                                    disabled={busyId === item.id}
                                                    onChange={(value) =>
                                                        changeQuantity(item, value)
                                                    }
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(item.id)}
                                                    className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                                                    aria-label="Remove item"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="hidden min-w-40 flex-col items-end justify-between sm:flex">
                                            <p className="text-lg font-black">
                                                {formatCurrency(item.line_total, cart.currency)}
                                            </p>
                                            <div className="flex items-center gap-2">
                                                <Quantity
                                                    value={item.quantity}
                                                    disabled={busyId === item.id}
                                                    onChange={(value) =>
                                                        changeQuantity(item, value)
                                                    }
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(item.id)}
                                                    className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                                                    aria-label="Remove item"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </section>

                        <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-28">
                            <h2 className="text-xl font-black">Order summary</h2>
                            <div className="mt-5 flex justify-between text-sm text-slate-600">
                                <span>Selected items</span>
                                <span>
                                    {selectedItems.reduce((sum, item) => sum + item.quantity, 0)}
                                </span>
                            </div>
                            <div className="mt-3 flex justify-between border-b border-slate-100 pb-5 text-sm text-slate-600">
                                <span>Shipping</span>
                                <span>Calculated at checkout</span>
                            </div>
                            <div className="flex justify-between py-5 text-lg font-black">
                                <span>Subtotal</span>
                                <span>{formatCurrency(selectedSubtotal, cart.currency)}</span>
                            </div>
                            <button
                                type="button"
                                disabled={!selectedIds.length || checkingOut}
                                onClick={checkout}
                                className="w-full rounded-xl bg-blue-600 px-5 py-3.5 font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {checkingOut
                                    ? "Preparing checkout..."
                                    : `Checkout selected (${selectedIds.length})`}
                            </button>
                            <p className="mt-3 text-center text-xs leading-5 text-slate-500">
                                Prices and availability are verified again before the order is
                                placed.
                            </p>
                        </aside>
                    </div>
                )}
            </div>
        </main>
    );
}

function Quantity({ value, disabled, onChange }) {
    return (
        <div className="flex items-center rounded-xl border border-slate-200">
            <button
                type="button"
                disabled={disabled || value <= 1}
                onClick={() => onChange(value - 1)}
                className="p-2 disabled:opacity-30"
                aria-label="Decrease quantity"
            >
                <Minus size={15} />
            </button>
            <span className="min-w-9 text-center text-sm font-bold">{value}</span>
            <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(value + 1)}
                className="p-2 disabled:opacity-30"
                aria-label="Increase quantity"
            >
                <Plus size={15} />
            </button>
        </div>
    );
}
