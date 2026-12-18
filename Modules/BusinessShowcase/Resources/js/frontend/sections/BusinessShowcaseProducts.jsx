import { PackageSearch } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import ProductCard from '../components/ProductCard';
import ShowcaseCollectionWidget from '../components/ShowcaseCollectionWidget';
import { getCatalogProducts } from '../services/businessShowcaseCatalogService';

export default function BusinessShowcaseProducts({ data = {}, settings = {}, deviceType }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const limit = Math.max(1, Math.min(Number(data.limit) || 8, 24));
    const params = useMemo(() => ({
        per_page: limit,
        featured: data.featuredOnly === true ? 1 : undefined,
        category: data.category || undefined,
        brand: data.brand || undefined,
    }), [data.brand, data.category, data.featuredOnly, limit]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        getCatalogProducts(params, { signal: controller.signal })
            .then((response) => setItems(response?.data?.items || []))
            .catch((error) => { if (error?.code !== 'ERR_CANCELED') setItems([]); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [params]);

    return <ShowcaseCollectionWidget data={data} settings={settings} deviceType={deviceType} items={items} loading={loading} icon={PackageSearch} gridClassName="bs-product-grid" variantClassName="bs-showcase-widget--products" defaultColumns={{ desktop: 4, tablet: 2, mobile: 1 }} carousel={settings.displayMode !== 'grid'} defaultSliderArrowPosition="sides" renderItem={(product) => <ProductCard product={product} compact showDescription={settings.showDescription !== false} showRating={settings.showRating !== false} showPrice={settings.showPrice !== false} showDetails={settings.showDetails !== false} key={product.id} />} />;
}
