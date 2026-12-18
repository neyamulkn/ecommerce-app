/**
 * Page-shaped loading skeleton. The same markup is rendered by the server before the app starts
 * (resources/views/partials/frontend-skeleton.blade.php) and by React while a page loads, and both use the styles in
 * resources/views/partials/frontend-skeleton-styles.blade.php, so the page does not jump from one to the other.
 * Keep the shapes and class names here in step with the Blade partial.
 */

const LISTING_PAGES = ['shop', 'products', 'categories', 'brands', 'blog'];
const AUTH_PAGES = ['login', 'register', 'forgot-password', 'reset-password', 'account'];

/** home | listing | details | article | auth | content, from the path (`/products` is a listing, `/products/x` its details, `/blog/x` an article). */
export function pageShape(pathname = '/') {
    const parts = String(pathname).split('?')[0].split('/').filter(Boolean);

    if (!parts.length) return 'home';
    if (AUTH_PAGES.includes(parts[0])) return 'auth';
    if (parts[0] === 'blog' && parts.length > 1) return 'article';
    if (LISTING_PAGES.includes(parts[0])) return parts.length > 1 ? 'details' : 'listing';

    return 'content';
}

const B = ({ className = '' }) => <div className={`fsk-b ${className}`.trim()} />;

function Card() {
    return (
        <div className="fsk-card">
            <B className="fsk-card__img" />
            <div className="fsk-card__body">
                <B className="fsk-line w80" />
                <B className="fsk-line w50" />
                <B className="fsk-line w30 tall" />
            </div>
        </div>
    );
}

const Cards = ({ count, columns }) => (
    <div className={`fsk-grid fsk-grid--${columns}`}>
        {Array.from({ length: count }, (_, index) => <Card key={index} />)}
    </div>
);

function SearchCard({ fields, tabs = false }) {
    return (
        <div className="fsk-search">
            {tabs ? <div className="fsk-tabs">{Array.from({ length: 5 }, (_, index) => <B key={index} className="fsk-tab" />)}</div> : null}
            <div className="fsk-fields">
                {Array.from({ length: fields }, (_, index) => <B key={index} className="fsk-field" />)}
                <B className="fsk-btn" />
            </div>
        </div>
    );
}

const Banner = () => (
    <div className="fsk-banner">
        <B className="fsk-line w30 big center" />
        <B className="fsk-line w15 center" />
    </div>
);

const Paragraph = () => (
    <div className="fsk-para">
        <B className="fsk-line w40 big" />
        <B className="fsk-line w100" />
        <B className="fsk-line w90" />
        <B className="fsk-line w60" />
    </div>
);

const SHAPES = {
    home: () => (
        <>
            <B className="fsk-hero" />
            <div className="fsk-wrap">
                <SearchCard fields={4} tabs />
                <B className="fsk-title" />
                <Cards count={4} columns={4} />
            </div>
        </>
    ),
    listing: () => (
        <>
            <Banner />
            <div className="fsk-wrap">
                <SearchCard fields={3} />
                <div className="fsk-cols fsk-cols--left">
                    <aside className="fsk-side">
                        {Array.from({ length: 3 }, (_, index) => (
                            <div key={index} className="fsk-side__group">
                                <B className="fsk-line w50" />
                                <B className="fsk-line w80" />
                                <B className="fsk-line w70" />
                                <B className="fsk-line w60" />
                            </div>
                        ))}
                    </aside>
                    <div>
                        <B className="fsk-line w20" />
                        <Cards count={6} columns={3} />
                    </div>
                </div>
            </div>
        </>
    ),
    details: () => (
        <div className="fsk-wrap fsk-top">
            <B className="fsk-line w20" />
            <B className="fsk-line w50 big" />
            <B className="fsk-line w30" />
            <div className="fsk-gallery">
                <B />
                <B />
                <B />
            </div>
            <div className="fsk-cols fsk-cols--right">
                <div>
                    <Paragraph />
                    <Paragraph />
                </div>
                <aside className="fsk-side fsk-side--card">
                    <B className="fsk-line w40" />
                    <B className="fsk-line w60 big" />
                    <B className="fsk-btn wide" />
                    <B className="fsk-line w90" />
                    <B className="fsk-line w80" />
                </aside>
            </div>
        </div>
    ),
    article: () => (
        <>
            <div className="fsk-banner tall">
                <B className="fsk-line w50 big center" />
                <B className="fsk-line w40 big center" />
                <B className="fsk-line w20 center" />
            </div>
            <div className="fsk-article">
                <aside className="fsk-side">
                    <B className="fsk-line w50" />
                    <B className="fsk-line w90" />
                    <B className="fsk-line w70" />
                    <B className="fsk-line w80" />
                    <B className="fsk-line w60" />
                    <B className="fsk-line w70" />
                </aside>
                <div>
                    <div className="fsk-meta">
                        <B className="fsk-pill" />
                        <B className="fsk-pill" />
                        <B className="fsk-pill" />
                        <B className="fsk-pill" />
                    </div>
                    <B className="fsk-line w100 tall" />
                    <B className="fsk-line w90 tall" />
                    <B className="fsk-line w60 tall" />
                    <div className="fsk-keypoints">
                        <B className="fsk-line w30" />
                        <B className="fsk-line w80" />
                        <B className="fsk-line w70" />
                        <B className="fsk-line w90" />
                    </div>
                    <Paragraph />
                    <Paragraph />
                </div>
            </div>
        </>
    ),
    auth: () => (
        <div className="fsk-wrap fsk-top">
            <div className="fsk-auth">
                <B className="fsk-line w50 big center" />
                <B className="fsk-line w70 center" />
                <B className="fsk-field" />
                <B className="fsk-field" />
                <B className="fsk-btn wide" />
            </div>
        </div>
    ),
    content: () => (
        <>
            <Banner />
            <div className="fsk-wrap fsk-top">
                <Paragraph />
                <Cards count={3} columns={3} />
            </div>
        </>
    ),
};

export default function PageSkeleton({ pathname }) {
    const shape = pageShape(pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/'));
    const Shape = SHAPES[shape];

    return (
        <div className={`fsk fsk--${shape}`} role="status" aria-label="Loading page">
            <div aria-hidden="true"><Shape /></div>
        </div>
    );
}
