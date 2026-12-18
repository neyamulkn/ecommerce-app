import { ArrowUpRight, LayoutGrid } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import ShowcaseCollectionWidget from '../components/ShowcaseCollectionWidget';
import { getCatalogCategories } from '../services/businessShowcaseCatalogService';

const categoryLink = (slug) => `/products?category=${encodeURIComponent(slug)}`;

export default function BusinessShowcaseCategories({ data = {}, settings = {}, deviceType }) {
    const [availableCategories, setAvailableCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const limit = Math.max(1, Math.min(Number(data.limit) || 6, 12));
    const sourceMode = data.sourceMode === 'selected' ? 'selected' : 'dynamic';
    const selectedCategories = useMemo(
        () => Array.isArray(data.selectedCategories) ? data.selectedCategories.map(String) : [],
        [data.selectedCategories],
    );

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        getCatalogCategories({ signal: controller.signal })
            .then((response) => setAvailableCategories(response?.data?.items || []))
            .catch((error) => { if (error?.code !== 'ERR_CANCELED') setAvailableCategories([]); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, []);

    const items = useMemo(() => {
        if (sourceMode === 'selected') {
            const bySlug = new Map(availableCategories.map((category) => [String(category.slug), category]));
            return selectedCategories.map((slug) => bySlug.get(slug)).filter(Boolean).slice(0, limit);
        }

        const categories = [...availableCategories];
        if (data.orderBy === 'name') {
            categories.sort((left, right) => String(left.name).localeCompare(String(right.name)));
        } else if (data.orderBy === 'product_count') {
            categories.sort((left, right) => Number(right.products_count) - Number(left.products_count));
        }
        return categories.slice(0, limit);
    }, [availableCategories, data.orderBy, limit, selectedCategories, sourceMode]);

    return (
        <ShowcaseCollectionWidget
            data={data}
            settings={settings}
            deviceType={deviceType}
            items={items}
            loading={loading}
            icon={LayoutGrid}
            gridClassName="bs-category-grid"
            variantClassName="bs-showcase-widget--categories"
            defaultColumns={{ desktop: 3, tablet: 2, mobile: 2 }}
            carousel={settings.displayMode !== 'grid'}
            defaultSliderArrowPosition="sides"
            renderItem={(category) => (
                <Link className="bs-category-card" to={categoryLink(category.slug)} key={category.id}>
                    {category.image ? (
                        <span className="bs-category-card__media">
                            <img src={category.image} alt="" loading="lazy" decoding="async" />
                        </span>
                    ) : null}
                    <span className="bs-category-card__content">
                        <span className="bs-category-card__title-row">
                            <strong>{category.name}</strong>
                            <ArrowUpRight size={18} aria-hidden="true" />
                        </span>
                        {settings.showDescription !== false && category.description ? <span className="bs-category-card__description">{category.description}</span> : null}
                        {settings.showProductCount === true ? <small>{category.products_count} {Number(category.products_count) === 1 ? 'product' : 'products'}</small> : null}
                    </span>
                </Link>
            )}
        />
    );
}
