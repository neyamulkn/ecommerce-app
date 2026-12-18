import { Check } from 'lucide-react';
import { useMemo } from 'react';

import { resolveActiveDevice, resolveCountByDevice } from './helpers/useInlineStyle';

const toFeatures = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.filter(Boolean);

    return String(raw)
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean);
};

const normalizePlans = (items) => {
    if (!Array.isArray(items)) return [];

    return items.filter((item) => {
        return String(item?.name || '').trim() || Number.isFinite(Number(item?.price));
    });
};

const clampNumber = (value, min, max, fallback) => {
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue)) return fallback;

    return Math.min(max, Math.max(min, numberValue));
};

const getOption = (settings, data, key, fallback) => settings?.[key] ?? data?.[key] ?? fallback;

const getCardColors = (settings, isFeatured) => {
    if (isFeatured) {
        return {
            background: settings?.featuredBgColor || '#eff6ff',
            border: settings?.featuredBorderColor || '#3b82f6',
            buttonBg: settings?.featuredButtonBgColor || '#2563eb',
        };
    }

    return {
        background: settings?.cardBgColor || '#ffffff',
        border: settings?.cardBorderColor || '#e5e7eb',
        buttonBg: settings?.buttonBgColor || '#111827',
    };
};

export default function Pricing({ data = {}, settings = {}, deviceType }) {
    const plans = useMemo(() => normalizePlans(data?.plans), [data?.plans]);

    if (plans.length === 0) {
        return <p className="text-sm text-gray-500">No pricing plans added yet.</p>;
    }

    const title = String(data?.title || '').trim();
    const subtitle = String(data?.subtitle || '').trim();
    const currency = String(getOption(settings, data, 'currency', '$')).trim() || '$';
    const showPeriod = getOption(settings, data, 'showPeriod', true) !== false;
    const activeDevice = resolveActiveDevice(deviceType);
    const defaultColumns = clampNumber(getOption(settings, data, 'columns', 3), 1, 4, 3);
    const columns = resolveCountByDevice(settings?.columnsByDevice ?? data?.columnsByDevice, activeDevice, defaultColumns, 1, 4);
    const featuredBadge = String(getOption(settings, data, 'featuredBadge', 'Most Popular')).trim() || 'Most Popular';
    const cardGap = clampNumber(getOption(settings, data, 'cardGap', 16), 0, 64, 16);
    const cardRadius = clampNumber(getOption(settings, data, 'cardRadius', 12), 0, 40, 12);
    const cardPadding = clampNumber(getOption(settings, data, 'cardPadding', 20), 8, 48, 20);
    const planNameSize = clampNumber(getOption(settings, data, 'planNameSize', 18), 14, 32, 18);
    const priceSize = clampNumber(getOption(settings, data, 'priceSize', 32), 20, 56, 32);
    const featureSize = clampNumber(getOption(settings, data, 'featureSize', 14), 11, 20, 14);
    const cardStyle = getOption(settings, data, 'cardStyle', 'solid');
    const priceColor = settings?.priceColor || '#111827';
    const checkColor = settings?.checkColor || '#16a34a';
    const buttonTextColor = settings?.buttonTextColor || '#ffffff';

    return (
        <section className="space-y-4">
            {title ? <h3 className="text-2xl font-semibold">{title}</h3> : null}
            {subtitle ? <p className="text-sm opacity-80">{subtitle}</p> : null}

            <div
                className="grid"
                style={{
                    gap: `${cardGap}px`,
                    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                }}
            >
                {plans.map((plan, index) => {
                    const isFeatured = Boolean(plan?.isFeatured);
                    const features = toFeatures(plan?.featuresRaw);
                    const buttonText = String(plan?.buttonText || '').trim() || 'Get Started';
                    const buttonLink = String(plan?.buttonLink || '#').trim() || '#';
                    const period = String(plan?.period || 'month').trim();
                    const colors = getCardColors(settings, isFeatured);
                    const useMinimal = cardStyle === 'minimal';

                    return (
                        <article
                            key={`${plan?.name || 'plan'}-${index}`}
                            className="relative border"
                            style={{
                                backgroundColor: useMinimal ? 'transparent' : colors.background,
                                borderColor: cardStyle === 'solid' || cardStyle === 'soft' ? colors.border : (useMinimal ? 'transparent' : colors.border),
                                borderRadius: `${cardRadius}px`,
                                padding: `${cardPadding}px`,
                                boxShadow: cardStyle === 'soft' ? '0 12px 30px rgba(15, 23, 42, 0.08)' : 'none',
                            }}
                        >
                            {isFeatured ? (
                                <span
                                    className="absolute -top-2 right-3 rounded-full px-2 py-0.5 text-xs font-semibold"
                                    style={{
                                        backgroundColor: settings?.badgeBgColor || '#2563eb',
                                        color: settings?.badgeTextColor || '#ffffff',
                                    }}
                                >
                                    {featuredBadge}
                                </span>
                            ) : null}

                            <h4 className="font-semibold" style={{ fontSize: `${planNameSize}px` }}>
                                {plan?.name || `Plan ${index + 1}`}
                            </h4>
                            {plan?.description ? <p className="mt-1 text-sm opacity-80">{plan.description}</p> : null}

                            <div className="mt-4 flex items-end gap-1">
                                <span className="font-bold" style={{ color: priceColor, fontSize: `${priceSize}px` }}>
                                    {currency}{Number(plan?.price || 0)}
                                </span>
                                {showPeriod ? <span className="pb-1 text-sm opacity-75">/{period}</span> : null}
                            </div>

                            {features.length > 0 ? (
                                <ul className="mt-4 space-y-2" style={{ fontSize: `${featureSize}px` }}>
                                    {features.map((feature, featureIndex) => (
                                        <li key={`${feature}-${featureIndex}`} className="flex items-start gap-2">
                                            <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: checkColor }} />
                                            <span>{feature}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : null}

                            <a
                                href={buttonLink}
                                className="mt-5 inline-flex w-full items-center justify-center rounded-md px-3 py-2 text-sm font-semibold no-underline"
                                style={{ backgroundColor: colors.buttonBg, color: buttonTextColor }}
                            >
                                {buttonText}
                            </a>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
