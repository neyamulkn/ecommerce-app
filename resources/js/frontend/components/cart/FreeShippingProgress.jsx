import { Truck } from 'lucide-react';

import useStoreText from '@frontend/hooks/useStoreText';
import { formatCurrency } from '@/shared/utils/currencyFormat';

/** "Add $12.00 more for free shipping" with a progress bar. `freeShipping` is the cart's { minimum, remaining }. */
export default function FreeShippingProgress({ freeShipping, currency, className = '' }) {
    const t = useStoreText();
    if (!freeShipping) return null;

    const minimum = Number(freeShipping.minimum || 0);
    const remaining = Number(freeShipping.remaining || 0);
    const unlocked = remaining <= 0;
    const percent = minimum > 0 ? Math.min(100, Math.round(((minimum - remaining) / minimum) * 100)) : 100;

    return (
        <div className={`rounded-2xl border p-3 ${unlocked ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white'} ${className}`}>
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Truck size={18} className={unlocked ? 'text-emerald-600' : 'text-blue-600'} />
                {unlocked ? (
                    <span className="text-emerald-700">{t('You unlocked free shipping!')}</span>
                ) : (
                    <span>{t('Add {amount} more for free shipping', { amount: formatCurrency(remaining, currency) })}</span>
                )}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <div className={`h-full rounded-full transition-[width] duration-500 ${unlocked ? 'bg-emerald-500' : 'bg-blue-600'}`} style={{ width: `${percent}%` }} />
            </div>
        </div>
    );
}
