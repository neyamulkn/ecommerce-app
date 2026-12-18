import { clampNumber, resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

export default function ProgressBar({ data = {}, settings = {}, deviceType }) {
    const progress = settings?.progress || {};
    const min = Number(data?.min ?? 0);
    const max = Number(data?.max ?? 100);
    const safeMin = Number.isFinite(min) ? min : 0;
    const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
    const value = clampNumber(data?.value, safeMin, safeMax, safeMin);
    const percent = ((value - safeMin) / (safeMax - safeMin)) * 100;

    const activeDevice = resolveActiveDevice(deviceType);
    const width = resolveResponsiveNumber(progress?.widthByDevice ?? data?.widthByDevice, activeDevice, 100, 5, 100);
    const height = resolveResponsiveNumber(progress?.heightByDevice ?? data?.heightByDevice, activeDevice, 14, 2, 1000);
    const radius = clampNumber(progress?.radius ?? data?.radius, 0, 999, 999);

    const fillColor = String(progress?.fillColor ?? data?.fillColor ?? '#2563eb');
    const trackColor = String(progress?.trackColor ?? data?.trackColor ?? '#e5e7eb');
    const gradientFrom = String(progress?.gradientFrom ?? data?.gradientFrom ?? '#2563eb');
    const gradientTo = String(progress?.gradientTo ?? data?.gradientTo ?? '#06b6d4');
    const striped = Boolean(progress?.striped ?? data?.striped);
    const animated = Boolean(progress?.animated ?? data?.animated);
    const showLabel = data?.showLabel !== false;
    const showValue = data?.showValue !== false;
    const label = String(data?.label || 'Progress').trim();
    const suffix = String(data?.suffix || '%');
    const useGradient = Boolean(progress?.useGradient ?? data?.useGradient);

    const fillGradient = `linear-gradient(90deg, ${gradientFrom}, ${gradientTo})`;
    const stripePattern = 'repeating-linear-gradient(45deg, rgba(255,255,255,.24) 0 10px, rgba(255,255,255,0) 10px 20px)';

    return (
        <section className="space-y-2" style={{ width: `${Math.max(5, Math.min(100, width))}%` }}>
            {(showLabel || showValue) ? (
                <div className="flex items-center justify-between text-sm">
                    {showLabel ? <span>{label}</span> : <span />}
                    {showValue ? <span>{Math.round(percent)}{suffix}</span> : null}
                </div>
            ) : null}

            <div
                className="relative overflow-hidden"
                style={{
                    backgroundColor: trackColor,
                    height: `${Math.max(2, height)}px`,
                    borderRadius: `${radius}px`,
                }}
            >
                <style>
                    {`@keyframes progressStripeMove { from { background-position: 0 0; } to { background-position: 28px 0; } }`}
                </style>
                <div
                    className="h-full"
                    style={{
                        width: `${Math.max(0, Math.min(100, percent))}%`,
                        borderRadius: `${radius}px`,
                        backgroundColor: fillColor,
                        backgroundImage: striped
                            ? `${stripePattern}${useGradient ? `, ${fillGradient}` : ''}`
                            : (useGradient ? fillGradient : 'none'),
                        backgroundBlendMode: striped && useGradient ? 'overlay, normal' : undefined,
                        backgroundSize: striped
                            ? `28px 28px${useGradient ? ', 100% 100%' : ''}`
                            : (useGradient ? '100% 100%' : undefined),
                        backgroundPosition: striped ? `0 0${useGradient ? ', 0 0' : ''}` : undefined,
                        transition: `width ${clampNumber(progress?.animationDuration ?? data?.animationDuration, 100, 3000, 600)}ms ease`,
                        animation: striped && animated ? 'progressStripeMove 900ms linear infinite' : 'none',
                    }}
                />
            </div>
        </section>
    );
}
