import {
    resolveActiveDevice,
    resolveResponsiveNumber,
} from '@backend/builder/widgets/helpers/useInlineStyle';

import Icon from '../components/Icon';

export default function Features({ data = {}, settings = {}, deviceType }) {
    const style = settings?.themeFeatures || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const features = Array.isArray(data?.features) ? data.features : [];
    const columns = resolveResponsiveNumber(style?.columns, activeDevice, 3, 1, 4);

    return (
        <section data-reveal>
            <div
                className="mx-auto"
                style={{ maxWidth: `${Number(style?.contentWidth) || 1152}px` }}
            >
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
                        {data?.description ? (
                            <p className="mx-auto mt-4 text-base leading-7" style={{ color: style?.descriptionColor || '#5B6478' }}>
                                {data.description}
                            </p>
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
                    {features.map((feature, index) => (
                        <article
                            key={`${feature?.title || 'feature'}-${index}`}
                            className="border p-7 transition hover:-translate-y-1"
                            style={{
                                backgroundColor: style?.cardBackground || '#FFFFFF',
                                borderColor: style?.cardBorder || '#EEF0F6',
                                borderRadius: `${Number(style?.cardRadius) || 20}px`,
                                boxShadow: '0 18px 45px -28px rgba(11,18,32,.35)',
                            }}
                        >
                            {feature?.icon ? (
                                <span
                                    className="mb-5 grid h-12 w-12 place-items-center rounded-xl"
                                    style={{
                                        backgroundColor: style?.iconBackground || '#EEF2FF',
                                        color: style?.iconColor || '#4F46E5',
                                    }}
                                >
                                    <Icon name={feature.icon} size={22} />
                                </span>
                            ) : null}

                            <h3 className="m-0 text-xl font-bold" style={{ color: style?.cardTitle || '#0B1220' }}>
                                {feature?.title}
                            </h3>
                            <p className="mb-0 mt-3 text-sm leading-7" style={{ color: style?.cardText || '#5B6478' }}>
                                {feature?.description}
                            </p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}
