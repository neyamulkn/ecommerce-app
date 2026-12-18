import {
    resolveActiveDevice,
    resolveResponsiveValue,
} from '@backend/builder/widgets/helpers/useInlineStyle';

import Icon from '../components/Icon';

export default function Hero({ data = {}, settings = {}, deviceType }) {
    const style = settings?.themeHero || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const alignment = resolveResponsiveValue(style?.alignment, activeDevice, 'center');
    const isCentered = alignment === 'center';

    return (
        <section className="relative isolate overflow-hidden" data-reveal>
            <div
                className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-[#4F46E5]/20 blur-3xl"
                aria-hidden="true"
            />
            <div
                className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-[#14B8A6]/20 blur-3xl"
                aria-hidden="true"
            />

            <div
                className="relative mx-auto"
                style={{
                    maxWidth: `${Number(style?.contentWidth) || 880}px`,
                    textAlign: alignment,
                }}
            >
                {data?.badgeText ? (
                    <span
                        className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em]"
                        style={{ color: style?.accentColor || '#5EEAD4' }}
                    >
                        <Icon name="Sparkles" size={13} />
                        {data.badgeText}
                    </span>
                ) : null}

                {data?.title ? (
                    <h1
                        className="m-0 text-4xl font-extrabold leading-tight sm:text-5xl lg:text-6xl"
                        style={{ color: style?.titleColor || '#FFFFFF', fontFamily: "'Manrope', system-ui, sans-serif" }}
                    >
                        {data.title}
                    </h1>
                ) : null}

                {data?.subtitle ? (
                    <p
                        className={`mb-0 mt-6 max-w-2xl text-lg leading-8 ${isCentered ? 'mx-auto' : ''}`}
                        style={{ color: style?.subtitleColor || '#C9CEDB' }}
                    >
                        {data.subtitle}
                    </p>
                ) : null}

                {data?.buttonText || data?.secondaryButtonText ? (
                    <div className={`mt-9 flex flex-wrap gap-3.5 ${isCentered ? 'justify-center' : ''}`}>
                        {data?.buttonText ? (
                            <a
                                href={data?.buttonLink || '#'}
                                className="inline-flex min-h-12 items-center justify-center gap-2 px-7 py-3 font-bold shadow-[0_16px_35px_-16px_rgba(79,70,229,0.85)] transition hover:-translate-y-0.5"
                                style={{
                                    backgroundColor: style?.buttonBackground || '#4F46E5',
                                    color: style?.buttonTextColor || '#FFFFFF',
                                    borderRadius: `${Number(style?.buttonRadius ?? 12)}px`,
                                }}
                            >
                                {data.buttonText}
                                <Icon name="ArrowRight" size={16} />
                            </a>
                        ) : null}

                        {data?.secondaryButtonText ? (
                            <a
                                href={data?.secondaryButtonLink || '#'}
                                className="inline-flex min-h-12 items-center justify-center gap-2 border px-7 py-3 font-bold transition hover:-translate-y-0.5"
                                style={{
                                    borderColor: style?.secondaryButtonBorder || 'rgba(255,255,255,0.35)',
                                    color: style?.secondaryButtonText || '#FFFFFF',
                                    borderRadius: `${Number(style?.buttonRadius ?? 12)}px`,
                                }}
                            >
                                {data.secondaryButtonText}
                            </a>
                        ) : null}
                    </div>
                ) : null}
            </div>
        </section>
    );
}
