import PageSkeleton from './PageSkeleton';

/** The header while the app starts; same markup as the server-rendered one in resources/views/frontend.blade.php. */
export function HeaderSkeleton() {
    return (
        <div className="fsk-header" aria-hidden="true">
            <div className="fsk-header__inner">
                <div className="fsk-b fsk-header__logo" />
                <div className="fsk-header__menu">
                    {Array.from({ length: 5 }, (_, index) => <div key={index} className="fsk-b fsk-header__link" />)}
                </div>
                <div className="fsk-b fsk-header__tool" />
            </div>
        </div>
    );
}

export function CardSkeleton() {
    return (
        <div aria-hidden="true" className="h-[400px] overflow-hidden rounded-2xl border border-slate-100 bg-white motion-safe:animate-pulse">
            <div className="h-56 bg-slate-100" />
            <div className="space-y-4 p-5">
                <div className="h-5 w-3/4 rounded bg-slate-100" />
                <div className="h-4 w-1/2 rounded bg-slate-100" />
                <div className="h-8 w-1/3 rounded bg-slate-100" />
            </div>
        </div>
    );
}

export function CardGridSkeleton({ columns = {}, count = 3, deviceType, carousel = false }) {
    const sizes = { desktop: 3, tablet: 2, mobile: 1, ...columns };
    const style = Object.fromEntries(Object.entries(sizes).map(([device, value]) => [
        `--loading-columns-${device}`, Math.min(6, Math.max(1, Number(value) || 1)),
    ]));
    if (['desktop', 'tablet', 'mobile'].includes(deviceType)) {
        style.gridTemplateColumns = `repeat(${style[`--loading-columns-${deviceType}`]}, minmax(0, 1fr))`;
    }
    return (
        <div role="status" aria-label="Loading cards" className={carousel ? 'h-[400px] overflow-hidden' : ''}>
            <div className="grid grid-cols-[repeat(var(--loading-columns-mobile),minmax(0,1fr))] gap-6 md:grid-cols-[repeat(var(--loading-columns-tablet),minmax(0,1fr))] lg:grid-cols-[repeat(var(--loading-columns-desktop),minmax(0,1fr))]" style={style}>
                {Array.from({ length: Math.min(12, Math.max(1, Number(count) || 3)) }, (_, index) => <CardSkeleton key={index} />)}
            </div>
        </div>
    );
}

/**
 * `page`: the whole page is loading, so it takes the page's shape (home, listing, details, sign-in or content; see
 * PageSkeleton). Otherwise a section is loading and a short placeholder is enough.
 */
export default function LoadingSkeleton({ page = false }) {
    if (page) return <PageSkeleton />;

    return (
        <div role="status" aria-label="Loading section" className="mx-auto w-full max-w-7xl px-4 py-8">
            <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
                <div className="h-40 rounded-2xl bg-slate-100" />
                <div className="h-6 w-1/3 rounded bg-slate-100" />
                <div className="h-4 w-3/4 rounded bg-slate-100" />
                <div className="h-4 w-1/2 rounded bg-slate-100" />
            </div>
        </div>
    );
}
