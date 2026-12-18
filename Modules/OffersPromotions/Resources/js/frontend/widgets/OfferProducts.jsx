import { ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import CatalogProductCard from '@module/Ecommerce/Resources/js/frontend/components/ProductCard';
import { resolveStorefrontCurrency } from '@module/Ecommerce/Resources/js/frontend/utils/storefrontProduct';
import CollectionSection from '@frontend/components/collection/CollectionSection';
import { useOptionalFrontendSettings } from '@frontend/context/FrontendSettingsContext';

import { offerStorefrontService } from '../services/offerStorefrontService';

export default function OfferProducts({ data = {}, settings = {} }) {
    const frontendSettings = useOptionalFrontendSettings();
    const currency = resolveStorefrontCurrency(frontendSettings);
    const [items, setItems] = useState([]);
    const [loginRequired, setLoginRequired] = useState(false);
    const [loading, setLoading] = useState(Boolean(data.offerSlug));
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const limit = Math.max(1, Math.min(Number(data.limit) || 8, 24));
    const selectedIds = useMemo(() => (Array.isArray(data.productIds) ? data.productIds.slice(0, 24).map(Number) : []), [data.productIds]);
    const params = useMemo(() => ({
        mode: data.sourceMode || 'eligible',
        limit,
        product_ids: data.sourceMode === 'selected' ? selectedIds : undefined,
    }), [data.sourceMode, limit, selectedIds]);

    useEffect(() => {
        if (!data.offerSlug) {
            setItems([]);
            setLoginRequired(false);
            setLoading(false);
            setError('Select an offer in the section settings.');
            return undefined;
        }
        const controller = new AbortController();
        setLoading(true);
        setError('');
        offerStorefrontService.items(data.offerSlug, params, { signal: controller.signal })
            .then((payload) => {
                setItems(payload.data?.items || []);
                setLoginRequired(Boolean(payload.data?.offer?.login_required));
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setItems([]);
                    setLoginRequired(false);
                    setError(requestError.response?.data?.message || 'Offer products could not be loaded.');
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [data.offerSlug, params, retry]);

    const sectionData = {
        ...data,
        buttonLink: data.buttonLink || (data.offerSlug ? `/offers/${data.offerSlug}` : ''),
    };

    return <>
        {loginRequired && !loading && !error ? (
            <p className="mx-auto max-w-7xl px-4 pt-5 text-sm font-medium text-blue-800 sm:px-6 lg:px-8">
                Sign in to check your offer price.{' '}
                <Link to={`/login?from=${encodeURIComponent(`/offers/${data.offerSlug}`)}`} className="font-bold underline hover:text-blue-600">Sign in</Link>
            </p>
        ) : null}
        <CollectionSection data={sectionData} settings={settings} items={items} loading={loading} error={error} onRetry={() => setRetry((value) => value + 1)} icon={ShoppingBag} renderItem={(product) => <CatalogProductCard product={product} currency={currency} key={product.id} />} />
    </>;
}
