import { LockKeyhole, ShoppingBag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';

import CartLine from '@frontend/components/cart/CartLine';
import FreeShippingProgress from '@frontend/components/cart/FreeShippingProgress';
import useStoreText from '@frontend/hooks/useStoreText';
import { cartErrorMessage, removeCartItem, startCartCheckout, updateCartItem, useCart } from '@frontend/hooks/useStorefrontCart';
import { formatCurrency } from '@/shared/utils/currencyFormat';

const isSelectable = (item) => item.can_purchase && item.in_stock && item.quantity_valid !== false;

// "Color: Black · Size: M" from a variant combination (array or keyed object).
const variantText = (variant) =>
    Object.values(variant || {})
        .map((option) => (option && typeof option === 'object' ? option.value?.name ?? option.value ?? option.name : option))
        .filter((value) => value !== null && value !== undefined && value !== '' && typeof value !== 'object')
        .join(' · ');

/** Mini cart that slides in from the right on wide screens (opened from the header or after "Add to cart"). */
export default function CartDrawer({ onClose }) {
    const t = useStoreText();
    const navigate = useNavigate();
    const { cart, loaded } = useCart();
    const [busyId, setBusyId] = useState(null);
    const [checkingOut, setCheckingOut] = useState(false);
    const [error, setError] = useState('');
    const items = cart?.items || [];
    const currency = cart?.currency;
    const savings = items.reduce((sum, item) => sum + Math.max(0, (Number(item.regular_unit_price) - Number(item.unit_price)) * item.quantity), 0);
    const checkoutIds = items.filter(isSelectable).map((item) => item.id);

    useEffect(() => {
        const close = (event) => event.key === 'Escape' && onClose();
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', close);

        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', close);
        };
    }, [onClose]);

    const run = async (itemId, action) => {
        setBusyId(itemId);
        setError('');
        try {
            await action();
        } catch (requestError) {
            setError(cartErrorMessage(requestError));
        } finally {
            setBusyId(null);
        }
    };

    const checkout = async () => {
        setCheckingOut(true);
        setError('');
        try {
            await startCartCheckout(checkoutIds);
            onClose();
            navigate('/checkout');
        } catch (requestError) {
            setError(cartErrorMessage(requestError));
            setCheckingOut(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label={t('Your cart')}>
            <button type="button" aria-label={t('Close')} onClick={onClose} className="absolute inset-0 bg-slate-950/50 animate-in fade-in duration-200" />
            <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl animate-in slide-in-from-right duration-300">
                <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <h2 className="text-lg font-black text-slate-900">
                        {t('Your cart')} {cart?.items_count ? <span className="text-sm font-semibold text-slate-400">({cart.items_count})</span> : null}
                    </h2>
                    <button type="button" onClick={onClose} aria-label={t('Close')} className="grid size-9 place-items-center rounded-full bg-slate-100 text-slate-600 active:scale-95">
                        <X size={18} />
                    </button>
                </header>

                {!loaded ? (
                    <div className="flex-1 animate-pulse space-y-4 p-5">
                        {[0, 1, 2].map((key) => <div key={key} className="h-20 rounded-2xl bg-slate-100" />)}
                    </div>
                ) : !items.length ? (
                    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                        <span className="grid size-20 place-items-center rounded-full bg-blue-50 text-blue-600"><ShoppingBag size={34} /></span>
                        <p className="mt-4 text-lg font-black text-slate-900">{t('Your cart is empty')}</p>
                        <Link to="/products" onClick={onClose} className="mt-5 inline-flex h-11 items-center rounded-xl bg-blue-600 px-6 text-sm font-bold text-white hover:bg-blue-700">
                            {t('Start shopping')}
                        </Link>
                    </div>
                ) : (
                    <>
                        <div className="flex-1 overflow-y-auto overscroll-contain">
                            <FreeShippingProgress freeShipping={cart.free_shipping} currency={currency} className="mx-5 mt-4" />
                            <div className="divide-y divide-slate-100 px-5">
                                {items.map((item) => (
                                    <div key={item.id} className="py-4">
                                        <CartLine
                                            item={item}
                                            size="sm"
                                            currency={currency}
                                            busy={busyId === item.id}
                                            variantText={variantText(item.variant)}
                                            onQuantity={(line, quantity) => run(line.id, () => updateCartItem(line.id, quantity))}
                                            onRemove={(line) => run(line.id, () => removeCartItem(line.id))}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                        <footer className="space-y-3 border-t border-slate-100 px-5 py-4">
                            {error ? <p role="alert" className="text-sm font-medium text-red-600">{error}</p> : null}
                            {savings > 0 ? (
                                <p className="flex justify-between text-sm font-semibold text-emerald-600">
                                    <span>{t('You save')}</span><span>-{formatCurrency(savings, currency)}</span>
                                </p>
                            ) : null}
                            <p className="flex items-baseline justify-between">
                                <span className="text-sm font-semibold text-slate-600">{t('Subtotal')}</span>
                                <span className="text-xl font-black text-slate-900">{formatCurrency(cart.subtotal, currency)}</span>
                            </p>
                            <p className="text-xs text-slate-500">{t('Shipping and coupons are applied at checkout.')}</p>
                            <div className="grid grid-cols-2 gap-2">
                                <Link to="/cart" onClick={onClose} className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-200 text-sm font-bold text-slate-800 hover:bg-slate-50">
                                    {t('View cart')}
                                </Link>
                                <button type="button" onClick={checkout} disabled={!checkoutIds.length || checkingOut}
                                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                                    <LockKeyhole size={15} /> {checkingOut ? t('Please wait…') : t('Checkout')}
                                </button>
                            </div>
                        </footer>
                    </>
                )}
            </aside>
        </div>,
        document.body,
    );
}
