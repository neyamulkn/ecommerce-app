import { Minus, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import useStoreText from '@frontend/hooks/useStoreText';
import { formatCurrency } from '@/shared/utils/currencyFormat';
import { responsiveImageProps } from '@/shared/responsiveImage';

const imageUrl = (image) =>
    typeof image === 'string' ? image : image?.thumb_url || image?.url || image?.full_url || '';

function Quantity({ value, disabled, onChange }) {
    const t = useStoreText();

    return (
        <div className="flex items-center rounded-full border border-slate-200 bg-white">
            <button type="button" disabled={disabled || value <= 1} onClick={() => onChange(value - 1)} aria-label={t('Decrease quantity')}
                className="grid size-8 place-items-center rounded-full disabled:opacity-30 active:bg-slate-100">
                <Minus size={14} />
            </button>
            <span className="min-w-7 text-center text-sm font-bold" aria-live="polite">{value}</span>
            <button type="button" disabled={disabled} onClick={() => onChange(value + 1)} aria-label={t('Increase quantity')}
                className="grid size-8 place-items-center rounded-full disabled:opacity-30 active:bg-slate-100">
                <Plus size={14} />
            </button>
        </div>
    );
}

/**
 * One cart item, used by the cart page and the cart drawer. The same markup fits a phone and a desktop:
 * image, title, prices, then quantity and remove on one row.
 *
 * `selection` ({ checked, disabled, onToggle }) adds a checkbox; `details` is extra content under the title.
 */
export default function CartLine({ item, currency, busy = false, onQuantity, onRemove, selection = null, variantText = '', details = null, size = 'md' }) {
    const t = useStoreText();
    const image = imageUrl(item.image);
    const unitPrice = Number(item.unit_price || 0);
    const regularPrice = Number(item.regular_unit_price || 0);
    const onSale = regularPrice > unitPrice;
    const unavailable = !item.can_purchase || !item.in_stock || item.quantity_valid === false;
    const productUrl = `/products/${item.slug || item.product_id}`;
    const thumb = size === 'sm' ? 'size-16' : 'size-20 sm:size-24';

    return (
        <article className={`flex gap-3 ${busy ? 'opacity-60' : ''}`} aria-busy={busy || undefined}>
            {selection ? (
                <input type="checkbox" checked={selection.checked} disabled={selection.disabled} onChange={selection.onToggle}
                    aria-label={t('Select {name}', { name: item.title })}
                    className="mt-7 h-5 w-5 shrink-0 rounded border-slate-300 text-blue-600 disabled:opacity-40" />
            ) : null}
            <Link to={productUrl} className={`${thumb} shrink-0 overflow-hidden rounded-2xl bg-slate-100`}>
                {image ? <img alt="" loading="lazy" decoding="async" {...responsiveImageProps(image, { sizes: "96px", widths: [320] })} className="h-full w-full object-cover" /> : null}
            </Link>
            <div className="flex min-w-0 flex-1 flex-col">
                <Link to={productUrl} className="line-clamp-2 text-sm font-bold leading-5 text-slate-900 hover:text-blue-600">{item.title}</Link>
                {variantText ? <p className="mt-0.5 truncate text-xs text-slate-500">{variantText}</p> : null}
                {details}
                <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-sm">
                    <strong className="font-black text-slate-900">{formatCurrency(unitPrice, currency)}</strong>
                    {onSale ? <span className="text-xs text-slate-400 line-through">{formatCurrency(regularPrice, currency)}</span> : null}
                    {onSale ? <span className="text-[11px] font-bold text-rose-600">-{Math.round((1 - unitPrice / regularPrice) * 100)}%</span> : null}
                </p>
                {unavailable ? (
                    <p className="mt-1 text-xs font-semibold text-red-600">
                        {!item.in_stock ? t('Not enough stock') : item.quantity_valid === false ? t('Quantity is outside the allowed range') : t('Not available for your account')}
                    </p>
                ) : null}
                <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                    <Quantity value={item.quantity} disabled={busy} onChange={(quantity) => onQuantity(item, quantity)} />
                    <div className="flex items-center gap-1">
                        <span className="text-sm font-black text-slate-900">{formatCurrency(item.line_total, currency)}</span>
                        <button type="button" onClick={() => onRemove(item)} disabled={busy} aria-label={t('Remove item')}
                            className="grid size-8 place-items-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600 active:scale-90">
                            <Trash2 size={16} />
                        </button>
                    </div>
                </div>
            </div>
        </article>
    );
}
