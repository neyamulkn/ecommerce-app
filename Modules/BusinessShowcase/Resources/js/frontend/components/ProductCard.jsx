import { ArrowUpRight, Play, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatCurrency } from '@/shared/utils/currencyFormat';

const formatPrice = (product) => {
    if (!product?.show_price || product?.price === null) return 'Price on Request';

    return formatCurrency(product.price, product.currency || null, { decimal_places: 2 });
};

export default function ProductCard({ product, compact = false, showDescription = true, showRating = true, showPrice = true, showDetails = true }) {
    const reviewCount = Number(product?.review_summary?.count || 0);
    const averageRating = Number(product?.review_summary?.average || 0);

    return (
        <article className="bs-product-card group">
            <Link to={product.href} className="bs-product-card__media aspect-[4/3]">
                {product.thumbnail ? (
                    <img src={product.thumbnail} alt={product.name} loading="lazy" decoding="async" />
                ) : (
                    <span className="bs-product-card__placeholder">Product image</span>
                )}
                {product.is_featured ? <span className="bs-product-card__featured">Featured</span> : null}
                {product.has_video ? <span className="bs-product-card__video" role="img" aria-label="Video available" title="Video available"><Play size={9} fill="currentColor" /> Video</span> : null}
            </Link>
            <div className="bs-product-card__body">
                <div className="bs-product-card__summary">
                    <h2><Link to={product.href}>{product.name}</Link></h2>
                    {showRating ? <div
                        className="bs-product-card__rating"
                        aria-label={reviewCount > 0
                            ? `${averageRating.toFixed(1)} out of 5 from ${reviewCount} reviews`
                            : 'No reviews yet'}
                    >
                        <span className="bs-product-card__stars" aria-hidden="true">
                            {Array.from({ length: 5 }, (_, index) => (
                                <Star
                                    key={index}
                                    size={13}
                                    fill={index < Math.round(averageRating) ? 'currentColor' : 'none'}
                                />
                            ))}
                        </span>
                        {reviewCount > 0 ? <strong>{averageRating.toFixed(1)}</strong> : null}
                        <span>({reviewCount})</span>
                    </div> : null}
                    {showDescription && product.short_description ? <p className="bs-product-card__description">{product.short_description}</p> : null}
                </div>
                {showPrice || showDetails ? <div className="bs-product-card__footer">
                    {showPrice ? <span className="bs-product-card__price">{formatPrice(product)}</span> : <span />}
                    {showDetails ? <Link to={product.href} className="bs-product-card__link" aria-label={`View ${product.name}`}>
                        <span>View Details</span>
                        <ArrowUpRight size={16} />
                    </Link> : null}
                </div> : null}
            </div>
        </article>
    );
}
