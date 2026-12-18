import { Star } from 'lucide-react';

import { resolveBuilderLink } from '@/shared/builderLink';

import { clampNumber } from './useInlineStyle';

export default function TestimonialRatingSummary({ data = {}, settings = {}, variant = 'stars', colors = {} }) {
    const logo = String(data.ratingLogo || '').trim();
    const text = String(data.reviewText || '').trim();
    const rating = String(data.rating ?? '').trim();
    const value = Number(data.ratingStars ?? rating);
    const hasRating = (data.ratingStars != null || rating !== '') && Number.isFinite(value);
    const count = Math.round(clampNumber(value, 0, 5, 0));
    const isDots = variant === 'dots';
    // Stars without the pill around them.
    const isPlain = isDots || variant === 'plain';
    const href = String(data.reviewLink || '').trim();
    const Tag = href ? 'a' : 'div';

    if (!logo && !text && !rating && !hasRating) return null;

    return <Tag {...(href ? { href: resolveBuilderLink({ value: href }) } : {})}
        className={`testimonial-rating-summary inline-flex min-w-0 max-w-full flex-wrap items-center ${isPlain ? '' : 'rounded-full border px-4 py-2 font-semibold'}`}
        style={{
            gap: clampNumber(settings.summaryGap ?? 10, 0, 40, 10),
            color: settings.summaryTextColor || colors.role || '#000000',
            fontSize: clampNumber(settings.summaryTextSize ?? 16, 10, 32, 16),
            ...(isPlain ? {} : { borderColor: colors.border, background: colors.card }),
        }}>
        {logo ? <img src={logo} alt={data.ratingLogoAlt || 'Review platform'} loading="lazy" decoding="async"
            width={clampNumber(settings.summaryLogoWidth ?? 110, 24, 300, 110)}
            height={clampNumber(settings.summaryLogoHeight ?? 26, 16, 100, 26)}
            style={{ width: clampNumber(settings.summaryLogoWidth ?? 110, 24, 300, 110), height: clampNumber(settings.summaryLogoHeight ?? 26, 16, 100, 26), maxWidth: '100%', objectFit: 'contain', flexShrink: 0 }} /> : null}
        {(!isPlain || !text) && rating ? <strong>{rating}</strong> : null}
        {hasRating ? <span className="inline-flex shrink-0 items-center" aria-label={`${Math.min(5, Math.max(0, value))} out of 5`} style={{ gap: 2, color: settings.summaryRatingColor || (isDots ? '#00aa6c' : colors.rating || '#E4C200') }}>
            {Array.from({ length: isDots ? count : 5 }, (_, index) => isDots
                ? <span key={index} aria-hidden="true" style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: 'currentColor' }} />
                : <Star key={index} size={14} fill={index < count ? 'currentColor' : 'none'} aria-hidden="true" />)}
        </span> : null}
        {text ? <span className="min-w-0" style={{ color: 'inherit', fontSize: 'inherit', overflowWrap: 'anywhere' }}>{text}</span> : null}
    </Tag>;
}
