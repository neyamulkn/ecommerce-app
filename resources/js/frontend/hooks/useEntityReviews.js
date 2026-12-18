import { useCallback, useEffect, useState } from 'react';

import api from '@frontend/api/axios';

const SUBMIT_IDLE = { status: 'idle', message: '', errors: {} };
const CACHE_TTL = 15000;
const cache = new Map();

/** GET with a short cache, so several widgets of one page (hero rating + reviews list) share one request. */
const fetchReviews = (module, reference, params) => {
    const key = `${module}/${reference}?${JSON.stringify(params)}`;
    const cached = cache.get(key);

    if (cached && cached.expiresAt > Date.now()) return cached.promise;

    const promise = api.get(`/reviews/${module}/${encodeURIComponent(reference)}`, { params })
        .then((response) => response.data)
        .catch((error) => {
            cache.delete(key);
            throw error;
        });

    cache.set(key, { expiresAt: Date.now() + CACHE_TTL, promise });

    return promise;
};

/**
 * Approved reviews of a reviewable record (e.g. a product: /reviews/{module}/{reference}) with a paginated
 * "load more" list, the rating summary and review submission. Themes and modules only render the result.
 * A submitted review may carry a `breakdown` of aspect ratings (transport, food, guide, accommodation...).
 */
export default function useEntityReviews(module, reference, { perPage = 5 } = {}) {
    const [state, setState] = useState({ status: 'loading', reviews: [], summary: null, lastPage: 1 });
    const [page, setPage] = useState(1);
    const [submitState, setSubmitState] = useState(SUBMIT_IDLE);

    useEffect(() => {
        if (!reference) return undefined;

        let active = true;

        fetchReviews(module, reference, { per_page: perPage, page })
            .then((payload) => active && setState((current) => ({
                status: 'ready',
                reviews: page === 1 ? payload?.data || [] : [...current.reviews, ...(payload?.data || [])],
                summary: payload?.summary || null,
                lastPage: payload?.meta?.last_page ?? 1,
            })))
            .catch(() => active && setState((current) => ({ ...current, status: 'error' })));

        return () => {
            active = false;
        };
    }, [module, reference, perPage, page]);

    const loadMore = useCallback(() => setPage((current) => current + 1), []);

    /** Resolves true when the review was accepted. */
    const submit = useCallback(async (values) => {
        setSubmitState({ ...SUBMIT_IDLE, status: 'sending' });

        try {
            let payload = values;
            if (values.images?.length) {
                payload = new FormData();
                Object.entries(values).forEach(([key, value]) => {
                    if (key === 'images') value.forEach((file) => payload.append('images[]', file));
                    else if (key === 'breakdown') Object.entries(value || {}).forEach(([aspect, rating]) => payload.append(`breakdown[${aspect}]`, rating));
                    else if (value != null) payload.append(key, value);
                });
            }
            const response = await api.post(`/reviews/${module}/${encodeURIComponent(reference)}`, payload);

            setSubmitState({ status: 'done', message: response.data?.message || 'Thanks for your review!', errors: {} });

            return true;
        } catch (error) {
            setSubmitState({
                status: 'error',
                message: error?.response?.data?.message || 'Your review could not be sent.',
                errors: error?.response?.data?.errors || {},
            });

            return false;
        }
    }, [module, reference]);

    return {
        status: state.status,
        reviews: state.reviews,
        summary: state.summary,
        hasMore: page < state.lastPage,
        loadMore,
        submit,
        submitState,
        resetSubmit: useCallback(() => setSubmitState(SUBMIT_IDLE), []),
    };
}
