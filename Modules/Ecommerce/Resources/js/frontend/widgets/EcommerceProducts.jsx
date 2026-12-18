import { ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import CollectionSection from '@frontend/components/collection/CollectionSection';
import { useOptionalFrontendSettings } from '@frontend/context/FrontendSettingsContext';

import CatalogProductCard from '../components/ProductCard';
import { ecommerceStorefrontService } from '../services/ecommerceStorefrontService';
import { resolveStorefrontCurrency } from '../utils/storefrontProduct';

/** Page-builder section: a grid or carousel of published products (latest, by name or by price, optionally one category). */
export default function EcommerceProducts({ data = {}, settings = {} }) {
    const frontendSettings = useOptionalFrontendSettings();
    const currency = resolveStorefrontCurrency(frontendSettings);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const params = useMemo(() => ({
        sort: data.sort || 'latest',
        category: data.category || undefined,
        per_page: Math.max(1, Math.min(Number(data.limit) || 8, 24)),
    }), [data.sort, data.category, data.limit]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        ecommerceStorefrontService.list(params, { signal: controller.signal })
            .then((response) => setItems(response.data?.data || []))
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setItems([]);
                    setError(requestError.response?.data?.message || 'Products could not be loaded.');
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });

        return () => controller.abort();
    }, [params, retry]);

    return (
        <CollectionSection
            data={data}
            settings={settings}
            items={items}
            loading={loading}
            error={error}
            onRetry={() => setRetry((value) => value + 1)}
            icon={ShoppingBag}
            renderItem={(product) => <CatalogProductCard product={product} currency={currency} key={product.id} />}
        />
    );
}
