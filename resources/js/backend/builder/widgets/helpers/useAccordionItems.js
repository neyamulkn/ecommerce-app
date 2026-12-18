import { useEffect, useMemo, useState } from 'react';

import api from '@frontend/api/axios';

const normalizeItems = (items) => (Array.isArray(items) ? items : [])
    .filter((item) => String(item?.title || '').trim() || String(item?.content || '').trim());

/**
 * The questions of an Accordion / FAQ widget: the manual `items`, or the saved FAQs the widget points at
 * (`sourceMode: 'saved'`). Themes restyle the widget but read its data through this hook, so both stay in sync.
 *
 * @returns {{ items: Array<{title: string, content: string}>, loading: boolean, error: boolean }}
 */
export default function useAccordionItems(data = {}) {
    const manualItems = useMemo(() => normalizeItems(data?.items), [data?.items]);
    const [savedItems, setSavedItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const sourceMode = data?.sourceMode === 'saved' ? 'saved' : 'manual';
    const savedFilter = ['all', 'featured', 'selected'].includes(data?.savedFaqFilter) ? data.savedFaqFilter : 'all';
    const savedLimit = Math.min(50, Math.max(1, Number(data?.savedFaqLimit) || 12));
    const savedIds = Array.isArray(data?.savedFaqIds) ? data.savedFaqIds.map(Number).filter(Number.isInteger) : [];
    const savedIdsKey = savedIds.join(',');

    useEffect(() => {
        if (sourceMode !== 'saved' || (savedFilter === 'selected' && savedIdsKey === '')) {
            setSavedItems([]);
            setLoading(false);
            setError(false);

            return undefined;
        }

        const controller = new AbortController();

        setLoading(true);
        setError(false);

        api.get('/faqs', {
            params: {
                featured_only: savedFilter === 'featured' ? 1 : undefined,
                ids: savedFilter === 'selected' ? savedIdsKey.split(',').map(Number) : undefined,
                limit: savedLimit,
            },
            signal: controller.signal,
        })
            .then((response) => {
                const faqs = response.data?.data?.items || [];

                setSavedItems(faqs.map((faq) => ({ title: faq.question, content: faq.answer })));
            })
            .catch((requestError) => {
                if (requestError?.code === 'ERR_CANCELED') return;

                setSavedItems([]);
                setError(true);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [savedFilter, savedIdsKey, savedLimit, sourceMode]);

    return { items: sourceMode === 'saved' ? savedItems : manualItems, loading, error };
}
