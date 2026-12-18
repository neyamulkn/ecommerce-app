import { TicketPercent, X } from 'lucide-react';
import { useState } from 'react';

import { applyCartCoupon, cartErrorMessage } from '@frontend/hooks/useStorefrontCart';
import useStoreText from '@frontend/hooks/useStoreText';
import { formatCurrency } from '@/shared/utils/currencyFormat';

/** Coupon box for the cart: a code field, or the applied code as a chip with its saving and a remove button. */
export default function CartCouponField({ cart }) {
    const t = useStoreText();
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const apply = async (value) => {
        setBusy(true);
        setError('');
        try {
            await applyCartCoupon(value);
            setCode('');
        } catch (requestError) {
            setError(cartErrorMessage(requestError, t('This coupon could not be applied.')));
        } finally {
            setBusy(false);
        }
    };

    if (cart?.coupon_code) {
        const discount = Number(cart.coupon_discount || 0);

        return (
            <div>
                <div className={`flex items-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-sm ${cart.coupon_error ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}>
                    <TicketPercent size={18} className={cart.coupon_error ? 'text-amber-700' : 'text-emerald-600'} />
                    <span className="min-w-0 flex-1">
                        <strong className="font-black tracking-wide text-slate-900">{cart.coupon_code}</strong>
                        {!cart.coupon_error && discount > 0 ? (
                            <span className="ml-1.5 font-semibold text-emerald-700">{t('-{amount} applied', { amount: formatCurrency(discount, cart.currency) })}</span>
                        ) : null}
                    </span>
                    <button type="button" onClick={() => apply(null)} disabled={busy} aria-label={t('Remove coupon')}
                        className="grid size-7 place-items-center rounded-full text-slate-500 hover:bg-white active:scale-90">
                        <X size={16} />
                    </button>
                </div>
                {cart.coupon_error ? <p role="alert" className="mt-1.5 text-xs font-medium text-amber-700">{cart.coupon_error}</p> : null}
            </div>
        );
    }

    return (
        <form onSubmit={(event) => { event.preventDefault(); if (code.trim()) apply(code.trim()); }}>
            <div className="flex gap-2">
                <label className="relative min-w-0 flex-1">
                    <TicketPercent size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} disabled={busy}
                        placeholder={t('Coupon code')} aria-label={t('Coupon code')} autoCapitalize="characters" autoComplete="off" enterKeyHint="done"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-base uppercase tracking-wide outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm" />
                </label>
                <button type="submit" disabled={busy || !code.trim()}
                    className="h-11 shrink-0 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 active:scale-95 disabled:opacity-40">
                    {busy ? t('Applying…') : t('Apply')}
                </button>
            </div>
            {error ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">{error}</p> : null}
        </form>
    );
}
