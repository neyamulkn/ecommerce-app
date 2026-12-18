import { BadgePercent } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import CollectionSection from '@frontend/components/collection/CollectionSection';

import OfferCard from '../components/OfferCard';
import { offerStorefrontService } from '../services/offerStorefrontService';

export default function OffersShowcase({ data = {}, settings = {} }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const limit = Math.max(1, Math.min(Number(data.limit) || 8, 12));
    const params = useMemo(() => ({
        per_page: limit,
        benefit_type: data.benefit_type || undefined,
        sort: data.sort || 'priority',
    }), [data.sort, data.benefit_type, limit]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        offerStorefrontService.list(params, { signal: controller.signal })
            .then((payload) => setItems(payload.data?.items || []))
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setItems([]);
                    setError('Offers could not be loaded.');
                }
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [params, retry]);

    return <CollectionSection data={data} settings={{ displayMode: 'grid', ...settings }} items={items} loading={loading} error={error} onRetry={() => setRetry((value) => value + 1)} icon={BadgePercent} renderItem={(offer) => <OfferCard offer={offer} showDescription={settings.showDescription !== false} showCountdown={settings.showCountdown !== false} key={offer.id} />} />;
}
