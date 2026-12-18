import { Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import ServiceCard from '../components/ServiceCard';
import ShowcaseCollectionWidget from '../components/ShowcaseCollectionWidget';
import { getServices } from '../services/businessShowcaseServiceCatalogService';

export default function BusinessShowcaseServices({ data = {}, settings = {}, deviceType }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const selectedIds = useMemo(() => (Array.isArray(data.selectedServiceIds) ? data.selectedServiceIds : []).map(Number).filter(Boolean).slice(0, 18), [data.selectedServiceIds]);
    const selectedIdsKey = selectedIds.join(',');
    const selectedMode = data.sourceMode === 'selected';
    const featuredMode = data.sourceMode ? data.sourceMode === 'featured' : data.featuredOnly === true;
    const limit = selectedMode ? Math.max(selectedIds.length, 1) : Math.max(1, Math.min(Number(data.limit) || 6, 18));
    const params = useMemo(() => ({ per_page: limit, featured: !selectedMode && featuredMode ? 1 : undefined, ids: selectedMode ? selectedIdsKey.split(',').filter(Boolean).map(Number) : undefined }), [featuredMode, limit, selectedIdsKey, selectedMode]);

    useEffect(() => {
        if (selectedMode && selectedIdsKey === '') {
            setItems([]);
            setLoading(false);
            return undefined;
        }
        const controller = new AbortController();
        setLoading(true);
        getServices(params, { signal: controller.signal })
            .then((response) => setItems(response?.data?.items || []))
            .catch((error) => { if (error?.code !== 'ERR_CANCELED') setItems([]); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [params, selectedIdsKey, selectedMode]);

    const cardDesign = ['classic', 'industry'].includes(settings.cardDesign) ? settings.cardDesign : 'solution';
    const variantClassName = cardDesign === 'industry' ? 'bs-showcase-widget--industry-services' : (cardDesign === 'solution' ? 'bs-showcase-widget--solution-services' : '');

    return <ShowcaseCollectionWidget data={data} settings={settings} deviceType={deviceType} items={items} loading={loading} icon={Settings2} gridClassName="bs-service-grid" variantClassName={variantClassName} defaultColumns={{ desktop: 3, tablet: 2, mobile: 2 }} maxColumnsByDevice={{ desktop: 8, tablet: 4, mobile: 2 }} carousel={settings.displayMode !== 'grid'} defaultSliderArrowPosition="sides" renderItem={(service, index) => <ServiceCard service={service} index={index} compact showDescription={settings.showDescription !== false} showNumber={settings.showNumber !== false} variant={cardDesign} key={service.id} />} />;
}
