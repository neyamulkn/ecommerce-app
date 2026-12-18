// const { data, meta, loading, error, reload } = useApi('/public/medicines', { q, page })
// Fast by default (stale-while-revalidate):
//   - a request seen before shows its saved answer at once, then refreshes quietly in the background;
//   - the same request asked by several components at the same moment goes out once;
//   - `ttl` (ms) skips the background refresh while fresh — reference data (areas, specialties) can use 10 min.
// `deps` refetches when demo data changes (e.g. pass st.batches so stock on a public page follows a sale).
// Reads through core/api/axios.js (the main app's client; demo = mock/api). Search boxes: debounce the query
// (useDebounced) before passing it here.

import { useCallback, useEffect, useState } from 'react';
import api from '../../core/api/axios';

const cache = new Map(); // key → { at, data, meta }
const inflight = new Map(); // key → Promise
const MAX = 200;

function fetchOnce(key, url, params) {
    if (inflight.has(key)) return inflight.get(key);
    const p = api
        .get(url, { params })
        .then((r) => {
            const hit = { at: Date.now(), data: r.data.data, meta: r.data.meta || null };
            cache.set(key, hit);
            if (cache.size > MAX) cache.delete(cache.keys().next().value); // oldest out
            return hit;
        })
        .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
}

export default function useApi(url, params, { deps = [], ttl = 0 } = {}) {
    const key = `${url}|${JSON.stringify(params || {})}`;
    const saved = url ? cache.get(key) : null;
    const [state, setState] = useState(() => ({ loading: !!url && !saved, data: saved?.data ?? null, meta: saved?.meta ?? null, error: null }));
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (!url) return undefined;
        let alive = true;
        const have = cache.get(key);
        if (have) setState({ loading: false, data: have.data, meta: have.meta, error: null }); // instant
        else setState((s) => ({ ...s, loading: true, error: null }));
        if (have && ttl && Date.now() - have.at < ttl && !tick) return undefined; // fresh enough
        fetchOnce(key, url, params)
            .then((hit) => alive && setState({ loading: false, data: hit.data, meta: hit.meta, error: null }))
            .catch((e) => alive && !have && setState({ loading: false, data: null, meta: null, error: e.response?.data?.message || 'লোড হয়নি — আবার চেষ্টা করুন' }));
        return () => {
            alive = false;
        };
    }, [key, tick, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps

    const reload = useCallback(() => setTick((t) => t + 1), []);
    return { ...state, reload };
}

/** The value after the user stops typing for `ms` — keeps search from asking the server on every key. */
export function useDebounced(value, ms = 250) {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
}
