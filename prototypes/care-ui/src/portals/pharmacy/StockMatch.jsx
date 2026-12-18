// স্টক মেলানো — one door for "the shelf and the book don't match" (owner 2026-11-23, স্টক menu 7 → 4):
//   গণনা (count the shelf → post the gaps) · ঠিক করা (one-off fix with a reason: broken, lost, found).
// Both are the old pages shown inside (embedded); /pharmacy/adjustments redirects here with ?view=adjust.

import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChipTabs, PageHeader } from '../../ui/kit';
import useCan from '../../lib/useCan';
import { useStore } from '../../mock/store';

const StockCount = lazy(() => import('./StockCount'));
const Adjustments = lazy(() => import('./Adjustments'));

export default function StockMatch() {
    const { L } = useStore();
    const [params, setParams] = useSearchParams();
    const canKey = useCan();
    const canAdjust = canKey('pharmacy-stock-adjust');
    const view = params.get('view') === 'adjust' && canAdjust ? 'adjust' : 'count';
    return (
        <div>
            <PageHeader title="স্টক মেলানো" en="Stock check" subtitle={L('তাকে যা আছে আর খাতায় যা লেখা — মিলিয়ে ঠিক করুন।', 'What is on the rack and what is in the book — match and fix them.')} />
            <ChipTabs
                className="mb-3"
                value={view}
                onChange={(v) => setParams(v === 'count' ? {} : { view: v })}
                aria-label={L('স্টক মেলানোর ভাগ', 'Stock check sections')}
                items={[{ value: 'count', label: L('গণনা', 'Count') }, ...(canAdjust ? [{ value: 'adjust', label: L('ঠিক করা', 'Adjust') }] : [])]}
            />
            <Suspense fallback={null}>{view === 'adjust' ? <Adjustments embedded /> : <StockCount embedded />}</Suspense>
        </div>
    );
}
