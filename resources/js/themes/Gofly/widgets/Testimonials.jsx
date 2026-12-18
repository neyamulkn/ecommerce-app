import {
    resolveActiveDevice,
    resolveResponsiveNumber,
} from '@backend/builder/widgets/helpers/useInlineStyle';

import { Stars } from '../components/Icon';

function initials(name = '') {
    return String(name)
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('') || '?';
}

export default function Testimonials({ data = {}, settings = {}, deviceType }) {
    const style = settings?.themeTestimonials || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const items = Array.isArray(data?.items) ? data.items : [];
    const columns = resolveResponsiveNumber(style?.columns, activeDevice, 3, 1, 3);

    return (
        <section data-reveal>
            <div className="mx-auto" style={{ maxWidth: `${Number(style?.contentWidth) || 1152}px` }}>
                {data?.eyebrow || data?.title ? (
                    <div className="mx-auto mb-12 max-w-2xl text-center">
                        {data?.eyebrow ? (
                            <span
                                className="mb-3 inline-block text-xs font-bold uppercase tracking-[0.18em]"
                                style={{ color: style?.eyebrowColor || '#4F46E5' }}
                            >
                                {data.eyebrow}
                            </span>
                        ) : null}
                        {data?.title ? (
                            <h2
                                className="m-0 text-3xl font-extrabold leading-tight sm:text-4xl"
                                style={{ color: style?.titleColor || '#0B1220', fontFamily: "'Manrope', system-ui, sans-serif" }}
                            >
                                {data.title}
                            </h2>
                        ) : null}
                    </div>
                ) : null}

                <div
                    className="grid"
                    style={{
                        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                        gap: `${Number(style?.gap) || 24}px`,
                    }}
                >
                    {items.map((item, index) => (
                        <article
                            key={`${item?.name || 'testimonial'}-${index}`}
                            className="flex flex-col border p-7"
                            style={{
                                backgroundColor: style?.cardBackground || '#FFFFFF',
                                borderColor: style?.cardBorder || '#EEF0F6',
                                borderRadius: `${Number(style?.cardRadius) || 20}px`,
                                boxShadow: '0 18px 45px -28px rgba(11,18,32,.3)',
                            }}
                        >
                            {Number(item?.rating) > 0 ? <Stars count={Number(item.rating)} /> : null}

                            {item?.quote ? (
                                <p className="mb-0 mt-4 flex-1 text-[15px] leading-7" style={{ color: style?.quoteColor || '#333B4D' }}>
                                    &ldquo;{item.quote}&rdquo;
                                </p>
                            ) : null}

                            <div className="mt-6 flex items-center gap-3">
                                <span
                                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold"
                                    style={{
                                        backgroundColor: style?.avatarBackground || '#EEF2FF',
                                        color: style?.avatarColor || '#4F46E5',
                                    }}
                                >
                                    {initials(item?.name)}
                                </span>
                                <span>
                                    <span className="block text-sm font-bold" style={{ color: style?.nameColor || '#0B1220' }}>
                                        {item?.name}
                                    </span>
                                    {item?.role ? (
                                        <span className="block text-xs" style={{ color: style?.roleColor || '#5B6478' }}>
                                            {item.role}
                                        </span>
                                    ) : null}
                                </span>
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
