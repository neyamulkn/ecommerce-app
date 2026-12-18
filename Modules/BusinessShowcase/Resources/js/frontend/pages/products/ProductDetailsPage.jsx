import DOMPurify from 'dompurify';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ImageOff, Maximize2, MessageCircle, PackageSearch, Play, ShieldCheck, Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import VideoPlayer from '@backend/components/media/video/VideoPlayer';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import { getSocialPlatform } from '@backend/lib/socialPlatforms';
import { formatCurrency } from '@/shared/utils/currencyFormat';
import ProductCard from '../../components/ProductCard';
import ProductMediaLightbox from '../../components/ProductMediaLightbox';
import { getCatalogProduct, getProductReviews, submitProductReview } from '../../services/businessShowcaseCatalogService';

const formatPrice = (product) => {
    if (!product?.show_price || product?.price === null) return 'Price on Request';

    return formatCurrency(product.price, product.currency || null, { decimal_places: 2 });
};


function WhatsAppIcon({ size = 20 }) {
    return <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.02 3.2a12.72 12.72 0 0 0-10.9 19.3L3.2 28.8l6.48-1.88A12.72 12.72 0 1 0 16.02 3.2Zm0 23.1a10.4 10.4 0 0 1-5.3-1.45l-.38-.22-3.84 1.12 1.13-3.74-.25-.39a10.4 10.4 0 1 1 8.64 4.68Zm5.7-7.8c-.31-.16-1.82-.9-2.1-1-.28-.1-.48-.16-.68.16-.2.3-.78.99-.96 1.19-.18.2-.35.22-.66.07a8.53 8.53 0 0 1-2.52-1.55 9.45 9.45 0 0 1-1.75-2.18c-.18-.3 0-.46.14-.6.14-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.16-.68-1.64-.93-2.24-.24-.58-.49-.5-.68-.5h-.58c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.87 1.22 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.27.49 1.7.63.72.23 1.38.2 1.9.12.58-.09 1.82-.74 2.08-1.46.26-.72.26-1.34.18-1.46-.08-.13-.28-.2-.58-.36Z" /></svg>;
}

function DetailsSkeleton() {
    return <div className="bs-shell bs-details-skeleton"><div /><div><span /><span /><span /><span /></div></div>;
}

const absoluteUrl = (value) => {
    if (!value) return '';

    try {
        return new URL(value, window.location.origin).href;
    } catch {
        return value;
    }
};

const safeSocialUrl = (value) => {
    try {
        const url = new URL(String(value || '').trim());
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
        return '';
    }
};

const normalizeSocialLinks = (socialSettings = {}) => {
    const savedLinks = Array.isArray(socialSettings.social_links)
        ? socialSettings.social_links
        : Object.entries(socialSettings.social_profiles || {}).map(([platform, url]) => ({ platform, url }));

    return savedLinks.map((link) => {
        const platform = getSocialPlatform(link?.platform, 'other');
        const url = safeSocialUrl(link?.url);

        return url ? { ...platform, url } : null;
    }).filter(Boolean);
};

const applyHeadMeta = (selector, attribute, key, content, changes) => {
    if (!content) return;

    let element = document.head.querySelector(selector);
    const created = !element;
    if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
    }

    changes.push({ element, created, previous: element.getAttribute('content') });
    element.setAttribute('content', content);
};

export default function ProductDetailsPage() {
    const { slug } = useParams();
    const bootstrappedSettings = globalThis.__FRONTEND_SETTINGS__ || {};
    const settings = bootstrappedSettings?.data || bootstrappedSettings;
    const [product, setProduct] = useState(null);
    const [related, setRelated] = useState([]);
    const [reviews, setReviews] = useState([]);
    const [reviewMeta, setReviewMeta] = useState({ current_page: 1, last_page: 1 });
    const [reviewsLoadingMore, setReviewsLoadingMore] = useState(false);
    const [selectedImage, setSelectedImage] = useState('');
    const [videoSelected, setVideoSelected] = useState(false);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [reviewForm, setReviewForm] = useState({ reviewer_name: '', reviewer_email: '', rating: 5, review: '', website: '' });
    const [reviewErrors, setReviewErrors] = useState({});
    const [reviewSubmitting, setReviewSubmitting] = useState(false);
    const [reviewNotice, setReviewNotice] = useState('');
    const [hoveredRating, setHoveredRating] = useState(0);
    const [hasThumbnailOverflow, setHasThumbnailOverflow] = useState(false);
    const thumbnailShellRef = useRef(null);
    const thumbnailTrackRef = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        setLightboxOpen(false);

        getCatalogProduct(slug, { signal: controller.signal })
            .then((response) => {
                const data = response?.data || {};
                const item = data.product || null;
                setProduct(item);
                setReviews(data.reviews || []);
                setReviewMeta(data.reviews_meta || { current_page: 1, last_page: 1 });
                setRelated(data.related_products || []);
                const initialImage = item?.thumbnail || item?.gallery?.[0]?.url || '';
                setSelectedImage(initialImage);
                setVideoSelected(!initialImage && Boolean(item?.video_url));
            })
            .catch((requestError) => {
                if (requestError?.code !== 'ERR_CANCELED') {
                    setError(requestError?.response?.status === 404
                        ? 'This product is not available.'
                        : requestError?.response?.data?.message || 'Product details are temporarily unavailable.');
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [slug]);

    useEffect(() => {
        if (!product) return undefined;

        const previousTitle = document.title;
        const changes = [];
        const seo = product.seo || {};
        const canonicalUrl = absoluteUrl(seo.canonical_url || window.location.href);
        const title = seo.title || product.meta_title || product.name;
        const description = seo.description || product.meta_description || product.short_description || '';
        const socialTitle = seo.og_title || title;
        const socialDescription = seo.og_description || description;
        const socialImage = absoluteUrl(seo.og_image || product.thumbnail);

        document.title = title;
        applyHeadMeta('meta[name="description"]', 'name', 'description', description, changes);
        applyHeadMeta('meta[name="robots"]', 'name', 'robots', seo.robots || 'index, follow', changes);
        applyHeadMeta('meta[property="og:type"]', 'property', 'og:type', 'product', changes);
        applyHeadMeta('meta[property="og:title"]', 'property', 'og:title', socialTitle, changes);
        applyHeadMeta('meta[property="og:description"]', 'property', 'og:description', socialDescription, changes);
        applyHeadMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl, changes);
        applyHeadMeta('meta[property="og:image"]', 'property', 'og:image', socialImage, changes);
        applyHeadMeta('meta[name="twitter:card"]', 'name', 'twitter:card', socialImage ? 'summary_large_image' : 'summary', changes);
        applyHeadMeta('meta[name="twitter:title"]', 'name', 'twitter:title', socialTitle, changes);
        applyHeadMeta('meta[name="twitter:description"]', 'name', 'twitter:description', socialDescription, changes);
        applyHeadMeta('meta[name="twitter:image"]', 'name', 'twitter:image', socialImage, changes);

        let canonical = document.head.querySelector('link[rel="canonical"]');
        const canonicalCreated = !canonical;
        if (!canonical) {
            canonical = document.createElement('link');
            canonical.rel = 'canonical';
            document.head.appendChild(canonical);
        }
        const previousCanonical = canonical.getAttribute('href');
        canonical.href = canonicalUrl;

        const productImages = [product.thumbnail, ...(product.gallery || []).map((item) => item.url)]
            .filter(Boolean)
            .map(absoluteUrl)
            .filter((image, index, images) => images.indexOf(image) === index);
        const schema = document.createElement('script');
        schema.type = 'application/ld+json';
        schema.dataset.businessShowcaseSeo = 'true';
        schema.textContent = JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            description,
            image: productImages.length ? productImages : undefined,
            sku: product.sku || undefined,
            model: product.model || undefined,
            category: product.category?.name || undefined,
            brand: product.brand?.name ? { '@type': 'Brand', name: product.brand.name } : undefined,
            aggregateRating: product.review_summary?.count ? { '@type': 'AggregateRating', ratingValue: product.review_summary.average, reviewCount: product.review_summary.count } : undefined,
            url: canonicalUrl,
        });
        document.head.appendChild(schema);

        return () => {
            document.title = previousTitle;
            changes.reverse().forEach(({ element, created, previous }) => {
                if (created) element.remove();
                else if (previous === null) element.removeAttribute('content');
                else element.setAttribute('content', previous);
            });
            if (canonicalCreated) canonical.remove();
            else if (previousCanonical === null) canonical.removeAttribute('href');
            else canonical.setAttribute('href', previousCanonical);
            schema.remove();
        };
    }, [product]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [slug]);

    const gallery = useMemo(() => {
        const images = [
            product?.thumbnail ? { id: 'thumbnail', url: product.thumbnail, alt_text: product.name } : null,
            ...(product?.gallery || []),
        ].filter(Boolean);

        return images.filter((image, index) => images.findIndex((item) => item.url === image.url) === index);
    }, [product]);

    const mediaItems = useMemo(() => [
        product?.video_url ? { id: 'product-video', type: 'video', source: product.video_type, url: product.video_url, title: product.name } : null,
        ...gallery.map((image) => ({ id: `image-${image.id}-${image.url}`, type: 'image', url: image.url, thumbUrl: image.thumb_url, alt: image.alt_text, title: product?.name || 'Product image' })),
    ].filter(Boolean), [gallery, product]);

    useEffect(() => {
        const shell = thumbnailShellRef.current;
        const track = thumbnailTrackRef.current;
        if (!shell || !track) {
            setHasThumbnailOverflow(false);
            return undefined;
        }

        const updateOverflow = () => {
            const shellStyle = window.getComputedStyle(shell);
            const availableWidth = shell.clientWidth - parseFloat(shellStyle.paddingLeft || 0) - parseFloat(shellStyle.paddingRight || 0);
            const nextValue = track.scrollWidth > availableWidth + 1;
            setHasThumbnailOverflow((currentValue) => currentValue === nextValue ? currentValue : nextValue);
        };
        const frame = window.requestAnimationFrame(updateOverflow);
        const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateOverflow) : null;
        resizeObserver?.observe(shell);
        resizeObserver?.observe(track);
        window.addEventListener('resize', updateOverflow);

        return () => {
            window.cancelAnimationFrame(frame);
            resizeObserver?.disconnect();
            window.removeEventListener('resize', updateOverflow);
        };
    }, [mediaItems.length]);

    const selectMedia = (index) => {
        const item = mediaItems[index];
        if (!item) return;

        setLightboxIndex(index);
        if (item.type === 'video') setVideoSelected(true);
        else {
            setSelectedImage(item.url);
            setVideoSelected(false);
        }
    };

    const openMediaPreview = () => {
        const index = mediaItems.findIndex((item) => videoSelected ? item.type === 'video' : item.type === 'image' && item.url === selectedImage);
        setLightboxIndex(index >= 0 ? index : 0);
        setLightboxOpen(true);
    };

    const moveThumbnailTrack = (direction) => {
        const track = thumbnailTrackRef.current;
        if (!track) return;

        track.scrollBy({
            left: direction * Math.max(track.clientWidth * 0.72, 140),
            behavior: 'smooth',
        });
    };

    const specificationGroups = useMemo(() => (product?.specifications || []).reduce((groups, item) => {
        const name = item.group_name || 'Specifications';
        groups[name] = [...(groups[name] || []), item];
        return groups;
    }, {}), [product]);
    const hasSpecifications = Object.keys(specificationGroups).length > 0;
    const productDetailsBanner = settings?.branding_settings?.product_details_banner || '';
    const socialSettings = settings?.social_settings || {};
    const socialLinks = useMemo(() => normalizeSocialLinks(socialSettings), [socialSettings]);
    const openSocialLinksInNewTab = socialSettings.social_preferences?.open_external_in_new_tab !== false;

    const submitReview = async (event) => {
        event.preventDefault();
        setReviewSubmitting(true);
        setReviewErrors({});
        setReviewNotice('');
        try {
            const response = await submitProductReview(slug, reviewForm);
            setReviewNotice(response?.message || 'Thank you. Your review will appear after approval.');
            setReviewForm({ reviewer_name: '', reviewer_email: '', rating: 5, review: '', website: '' });
        } catch (requestError) {
            setReviewErrors(requestError.response?.data?.errors || {});
            setReviewNotice(requestError.response?.data?.message || 'Review could not be submitted.');
        } finally {
            setReviewSubmitting(false);
        }
    };

    const loadMoreReviews = async () => {
        if (reviewsLoadingMore || reviewMeta.current_page >= reviewMeta.last_page) return;

        setReviewsLoadingMore(true);
        try {
            const response = await getProductReviews(slug, reviewMeta.current_page + 1);
            const data = response?.data || {};
            setReviews((current) => {
                const existingIds = new Set(current.map((review) => review.id));
                return [...current, ...(data.items || []).filter((review) => !existingIds.has(review.id))];
            });
            setReviewMeta(data.meta || reviewMeta);
        } catch (requestError) {
            setReviewNotice(requestError.response?.data?.message || 'More reviews could not be loaded.');
        } finally {
            setReviewsLoadingMore(false);
        }
    };

    if (loading) return <DetailsSkeleton />;

    if (error || !product) {
        return <main className="bs-shell bs-details-error"><PackageSearch size={44} /><h1>Product not found</h1><p>{error || 'This product is not available.'}</p><Link to="/products"><ArrowLeft size={17} /> Back to products</Link></main>;
    }

    return (
        <div className="bs-details-page">
            <div className="bs-details-topline">
                <nav className="bs-shell bs-breadcrumb" aria-label="Breadcrumb">
                    <Link to="/">Home</Link><ChevronRight size={14} /><Link to="/products">Products</Link><ChevronRight size={14} /><span>{product.name}</span>
                </nav>
            </div>

            <main className="bs-shell">
                <section className="bs-product-intro">
                    <div className="bs-product-gallery">
                        <div className="bs-product-gallery__main">
                            {videoSelected && product.video_url ? <VideoPlayer source={product.video_type} url={product.video_url} title={`${product.name} video`} /> : selectedImage ? <button type="button" className="bs-product-gallery__image-preview" onClick={openMediaPreview} aria-label={`Open large preview of ${product.name}`}><img src={selectedImage} alt={product.name} /></button> : <div><ImageOff size={38} /><span>Product image unavailable</span></div>}
                            {!videoSelected && product.video_url ? <button type="button" className="bs-product-gallery__video-launch" onClick={() => setVideoSelected(true)} aria-label={`Play ${product.name} video`} title="Play product video"><Play size={20} fill="currentColor" /></button> : null}
                            {videoSelected && product.video_url ? <button type="button" className="bs-product-gallery__video-expand" onClick={openMediaPreview} aria-label="Open video in large preview" title="Open large video preview"><Maximize2 size={18} /></button> : null}
                            {product.is_featured ? <span className="bs-detail-featured">Featured</span> : null}
                        </div>
                        {gallery.length + (product.video_url ? 1 : 0) > 1 ? <div className="bs-product-gallery__thumbs-shell" ref={thumbnailShellRef} style={!hasThumbnailOverflow ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}>{hasThumbnailOverflow ? <button type="button" className="bs-product-gallery__thumb-arrow is-previous" onClick={() => moveThumbnailTrack(-1)} aria-label="Previous product images"><ChevronLeft size={20} /></button> : null}<div className="bs-product-gallery__thumbs" ref={thumbnailTrackRef} style={!hasThumbnailOverflow ? { justifyContent: 'center' } : undefined}>{gallery.map((image) => <button key={`${image.id}-${image.url}`} type="button" className={!videoSelected && selectedImage === image.url ? 'is-active' : ''} onClick={() => { setSelectedImage(image.url); setVideoSelected(false); }}><img src={image.thumb_url || image.url} alt={image.alt_text || product.name} /></button>)}{product.video_url ? <button type="button" className={`bs-product-gallery__video-thumb${videoSelected ? ' is-active' : ''}`} onClick={() => setVideoSelected(true)} aria-label={`Play ${product.name} video`}><Play size={20} fill="currentColor" /><small>Video</small></button> : null}</div>{hasThumbnailOverflow ? <button type="button" className="bs-product-gallery__thumb-arrow is-next" onClick={() => moveThumbnailTrack(1)} aria-label="Next product images"><ChevronRight size={20} /></button> : null}</div> : null}
                    </div>

                    <div className="bs-product-summary">
                        <p className="bs-kicker">{product.category?.name || 'Product catalogue'}</p>
                        <h2>{product.name}</h2>
                        {product.review_summary?.count ? <div className="bs-rating-summary"><span>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < Math.round(product.review_summary.average) ? 'currentColor' : 'none'} />)}</span><strong>{product.review_summary.average}</strong><a href="#product-reviews">{product.review_summary.count} {product.review_summary.count === 1 ? 'review' : 'reviews'}</a></div> : null}
                        {product.brand ? <div className="bs-product-brand">{product.brand.logo ? <img src={product.brand.logo} alt="" /> : null}<span>Brand: <strong>{product.brand.name}</strong></span></div> : null}
                        {(product.model || product.sku) ? <dl className="bs-product-codes">{product.model ? <div><dt>Model</dt><dd>{product.model}</dd></div> : null}{product.sku ? <div><dt>SKU</dt><dd>{product.sku}</dd></div> : null}</dl> : null}
                        {productDetailsBanner ? <div className="bs-product-details-banner"><img src={productDetailsBanner} alt={`${product.name} highlights`} /></div> : null}
                        <p className="bs-product-price">{formatPrice(product)}</p>
                        {product.short_description ? <p className="bs-product-lead">{product.short_description}</p> : null}
                        {product.whatsapp_url ? <a className="bs-whatsapp-button" href={product.whatsapp_url} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={25} /> Contact Now</a> : <p className="bs-contact-unavailable">WhatsApp contact is not configured for this product.</p>}
                        <div className="bs-product-assurances"><span><Check size={16} /> Direct company contact</span><span><ShieldCheck size={16} /> No online payment required</span></div>
                        {socialLinks.length ? <nav className="bs-product-socials" aria-label="Company social media profiles"><span>Connect with us</span><div>{socialLinks.map((link) => <a key={link.value} href={link.url} target={openSocialLinksInNewTab ? '_blank' : undefined} rel={openSocialLinksInNewTab ? 'noopener noreferrer' : undefined} title={link.label} aria-label={`Visit our ${link.label}`} style={{ color: link.color }}><DynamicIcon name={link.iconName} size={17} /></a>)}</div></nav> : null}
                    </div>
                </section>

                {product.description || hasSpecifications ? <section className="bs-product-information is-stacked">
                    {hasSpecifications ? <aside className="bs-specification-panel" aria-label="Product specifications"><h2>Specifications</h2>{Object.entries(specificationGroups).map(([group, items]) => <div className="bs-specification-group" key={group}>{group !== 'Specifications' ? <h3>{group}</h3> : null}<dl>{items.map((item, index) => <div key={`${item.label}-${index}`}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl></div>)}</aside> : null}
                    {product.description ? <article className="bs-product-description"><h2>Product Information</h2><div className="bs-rich-content" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(product.description) }} /></article> : null}
                </section> : null}

                <section className="bs-reviews" id="product-reviews">
                    <div className="bs-reviews__heading"><h2>Customer Reviews</h2>{product.review_summary?.count ? <div className="bs-reviews__summary">
                    <div className="bs-review-stars">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < Math.round(product.review_summary.average) ? 'currentColor' : 'none'} />)}</div>
                    <strong>{product.review_summary.average}</strong>
                    <span>from {product.review_summary.count} {product.review_summary.count === 1 ? 'review' : 'reviews'}</span></div> : <p>Be the first to share your experience with this product.</p>}</div>
                    <div className="bs-reviews-layout">
                        {reviews.length ? <div className="bs-review-list">{reviews.map((review) => <article key={review.id} className="bs-review-card"><div className="bs-review-card__top"><div className="bs-review-card__identity"><h3>{review.reviewer_name}</h3><div className="bs-review-stars" aria-label={`${review.rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={16} fill={index < review.rating ? 'currentColor' : 'none'} />)}</div></div><time>{review.created_at}</time></div><p>{review.review}</p></article>)}{reviewMeta.current_page < reviewMeta.last_page ? <button className="bs-reviews__more" type="button" onClick={loadMoreReviews} disabled={reviewsLoadingMore}>{reviewsLoadingMore ? 'Loading…' : 'View More Reviews'}</button> : null}</div> : null}
                        <div className="bs-review-form-section"><h3>Submit Your Review</h3><form className="bs-review-form" onSubmit={submitReview}><p>Your email address will not be published. All reviews are moderated.</p><div className="bs-review-honeypot" aria-hidden="true"><label><span>Website</span><input tabIndex="-1" autoComplete="off" value={reviewForm.website} onChange={(event) => setReviewForm((current) => ({ ...current, website: event.target.value }))} /></label></div><label><span>Add Your Rating <b>*</b></span><div className="bs-rating-input" onMouseLeave={() => setHoveredRating(0)}>{[1, 2, 3, 4, 5].map((rating) => <button key={rating} type="button" aria-label={`${rating} star rating`} aria-pressed={rating === reviewForm.rating} onMouseEnter={() => setHoveredRating(rating)} onFocus={() => setHoveredRating(rating)} onBlur={() => setHoveredRating(0)} onClick={() => setReviewForm((current) => ({ ...current, rating }))}><Star size={24} fill={rating <= (hoveredRating || reviewForm.rating) ? 'currentColor' : 'none'} /></button>)}</div>{reviewErrors.rating ? <small>{reviewErrors.rating[0]}</small> : null}</label><div className="bs-review-form__row"><label><span>Name <b>*</b></span><input required minLength="2" maxLength="120" autoComplete="name" placeholder="Your name" value={reviewForm.reviewer_name} onChange={(event) => setReviewForm((current) => ({ ...current, reviewer_name: event.target.value }))} />{reviewErrors.reviewer_name ? <small>{reviewErrors.reviewer_name[0]}</small> : null}</label><label><span>Email <b>*</b></span><input required type="email" maxLength="180" autoComplete="email" inputMode="email" placeholder="you@example.com" value={reviewForm.reviewer_email} onChange={(event) => setReviewForm((current) => ({ ...current, reviewer_email: event.target.value }))} />{reviewErrors.reviewer_email ? <small>{reviewErrors.reviewer_email[0]}</small> : null}</label></div><label><span>Write Your Review <b>*</b></span><textarea required rows="5" minLength="10" maxLength="3000" placeholder="Share your experience with this product..." value={reviewForm.review} onChange={(event) => setReviewForm((current) => ({ ...current, review: event.target.value }))} /><span className="bs-review-form__counter">{reviewForm.review.length}/3000</span>{reviewErrors.review ? <small>{reviewErrors.review[0]}</small> : null}</label>{reviewNotice ? <div className="bs-review-notice">{reviewNotice}</div> : null}<button type="submit" disabled={reviewSubmitting}>{reviewSubmitting ? 'Submitting…' : 'Submit Review'}</button></form></div>
                    </div>
                </section>

                {related.length ? <section className="bs-related-products"><div className="bs-section-heading"><div><p className="bs-kicker">More to explore</p><h2>Related products</h2><p>More products from the same category.</p></div><Link to={`/products?category=${encodeURIComponent(product.category?.slug || '')}`}>View category <ChevronRight size={16} /></Link></div><div className="bs-related-grid">{related.map((item) => <ProductCard key={item.id} product={item} compact />)}</div></section> : null}
            </main>
            {lightboxOpen ? <ProductMediaLightbox items={mediaItems} activeIndex={lightboxIndex} onSelect={selectMedia} onClose={() => setLightboxOpen(false)} /> : null}
        </div>
    );
}
