import { Loader2, Minus, PackageSearch, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@backend/components/ui/button';
import { formatCurrency } from '@backend/utils/currencyFormat';

import { ecommerceOrderService } from '../../../services/ecommerceOrderService';
import { formatVariant } from '../../../../formatVariant';
import CreateOrderSection, { inputClass } from './CreateOrderSection';

const imageUrl = (image) => typeof image === 'string'
    ? image
    : image?.thumb_url || image?.url || image?.path || '';

export default function ProductsSection({ customerId, enabled, currency, items, quoteItems, error, onAdd, onQuantity, onRemove }) {
    const [search, setSearch] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const requestId = useRef(0);
    const quotedByKey = useMemo(
        () => new Map((quoteItems || []).map((item) => [item.line_key, item])),
        [quoteItems],
    );

    useEffect(() => {
        const term = search.trim();
        if (!enabled || term.length < 2) {
            setResults([]);
            return undefined;
        }

        const currentRequest = ++requestId.current;
        const timer = setTimeout(async () => {
            setLoading(true);
            try {
                const response = await ecommerceOrderService.productOptions({
                    search: term,
                    ...(customerId ? { customer_id: customerId } : {}),
                });
                if (currentRequest === requestId.current) setResults(response.data?.data || []);
            } catch {
                if (currentRequest === requestId.current) setResults([]);
            } finally {
                if (currentRequest === requestId.current) setLoading(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [customerId, enabled, search]);

    const addProduct = (product) => {
        onAdd(product);
        setSearch('');
        setResults([]);
    };

    return (
        <CreateOrderSection
            icon={PackageSearch}
            title={'Products'}
            description={'Search a product, SKU, barcode or specific variant.'}
        >
            <div className={'relative'}>
                <Search size={17} className={'pointer-events-none absolute left-3 top-3 text-slate-400'} />
                <input
                    className={inputClass + ' pl-10'}
                    value={search}
                    disabled={!enabled}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={enabled ? 'Search product, SKU or barcode...' : 'Select or enter a customer first'}
                />
                {loading ? <Loader2 size={17} className={'absolute right-3 top-3 animate-spin text-blue-600'} /> : null}

                {results.length ? (
                    <div className={'absolute left-0 right-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xl'}>
                        {results.map((product) => (
                            <button
                                key={product.line_key}
                                type={'button'}
                                className={'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-slate-50'}
                                onClick={() => addProduct(product)}
                            >
                                <div className={'grid size-11 shrink-0 place-items-center overflow-hidden rounded-md border bg-slate-50'}>
                                    {imageUrl(product.image) ? <img src={imageUrl(product.image)} alt={''} className={'size-full object-cover'} /> : <PackageSearch size={18} className={'text-slate-400'} />}
                                </div>
                                <div className={'min-w-0 flex-1'}>
                                    <div className={'truncate text-sm font-semibold text-slate-900'}>{product.title}</div>
                                    <div className={'truncate text-xs text-slate-500'}>{formatVariant(product.variant, { includeLabels: true }) || 'Standard product'}{product.sku ? ' · SKU: ' + product.sku : ''}</div>
                                </div>
                                <div className={'shrink-0 text-right'}>
                                    <div className={'text-sm font-semibold'}>{formatCurrency(product.unit_price, currency)}</div>
                                    <div className={'text-xs text-slate-500'}>{product.manage_stock ? 'Stock: ' + product.stock : 'In stock'}</div>
                                </div>
                            </button>
                        ))}
                    </div>
                ) : null}
            </div>

            {error ? <p className={'mt-2 text-xs text-rose-600'}>{error}</p> : null}

            <div className={'mt-4 space-y-3'}>
                {items.length ? items.map((item) => {
                    const quoted = quotedByKey.get(item.line_key);
                    const unitPrice = quoted?.unit_price ?? item.unit_price;
                    const lineTotal = quoted?.line_total ?? Number(unitPrice || 0) * item.quantity;
                    return (
                        <div key={item.line_key} className={'flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3'}>
                            <div className={'grid size-14 shrink-0 place-items-center overflow-hidden rounded-md border bg-slate-50'}>
                                {imageUrl(item.image) ? <img src={imageUrl(item.image)} alt={''} className={'size-full object-cover'} /> : <PackageSearch size={20} className={'text-slate-400'} />}
                            </div>
                            <div className={'min-w-40 flex-1'}>
                                <p className={'font-semibold text-slate-900'}>{item.title}</p>
                                <p className={'text-xs text-slate-500'}>{formatVariant(item.variant, { includeLabels: true }) || 'Standard product'}{item.sku ? ' · ' + item.sku : ''}</p>
                                <p className={'mt-1 text-sm text-slate-600'}>{formatCurrency(unitPrice, currency)} each</p>
                            </div>
                            <div className={'flex items-center rounded-lg border border-slate-200'}>
                                <Button type={'button'} variant={'ghost'} size={'icon'} onClick={() => onQuantity(item.line_key, item.quantity - 1)}><Minus size={15} /></Button>
                                <span className={'w-10 text-center text-sm font-semibold'}>{item.quantity}</span>
                                <Button type={'button'} variant={'ghost'} size={'icon'} onClick={() => onQuantity(item.line_key, item.quantity + 1)}><Plus size={15} /></Button>
                            </div>
                            <div className={'w-28 text-right font-semibold'}>{formatCurrency(lineTotal, currency)}</div>
                            <Button type={'button'} variant={'ghost'} size={'icon'} className={'text-rose-600'} onClick={() => onRemove(item.line_key)}><Trash2 size={17} /></Button>
                        </div>
                    );
                }) : (
                    <div className={'rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500'}>
                        Search and add products to this order.
                    </div>
                )}
            </div>
        </CreateOrderSection>
    );
}
