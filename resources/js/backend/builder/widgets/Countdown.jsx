import { useEffect, useMemo, useState } from 'react';

import { resolveActiveDevice, resolveResponsiveNumber, resolveResponsiveValue } from './helpers/useInlineStyle';

const pad = (value) => String(Math.max(0, Number(value) || 0)).padStart(2, '0');

const getRemaining = (targetDate) => {
    const target = new Date(targetDate).getTime();
    if (!Number.isFinite(target)) return null;

    const diff = Math.max(0, target - Date.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);

    return {
        diff,
        days,
        hours,
        minutes,
        seconds,
    };
};

const getValue = (settings, key, fallback) => settings?.countdown?.[key] ?? fallback;

function TimeBlock({ value, label, showLabels, styles }) {
    return (
        <div
            className="border px-3 py-2 text-center"
            style={styles.block}
        >
            <div className="font-bold leading-none" style={styles.number}>{value}</div>
            {showLabels ? <div className="mt-1 uppercase tracking-wider" style={styles.label}>{label}</div> : null}
        </div>
    );
}

export default function Countdown({ data = {}, settings = {}, deviceType }) {
    const targetDate = data?.targetDate;
    const showLabels = data?.showLabels !== false;
    const title = String(data?.title || '').trim();
    const completionText = data?.completionText || 'Completed';
    const activeDevice = resolveActiveDevice(deviceType);
    const alignment = resolveResponsiveValue(settings?.countdownAlignment, activeDevice, 'left');
    const countdown = settings?.countdown || {};
    const gap = resolveResponsiveNumber(countdown.gapByDevice, activeDevice, countdown.gap ?? 8, 0, 48);
    const minWidth = resolveResponsiveNumber(countdown.minWidthByDevice, activeDevice, countdown.minWidth ?? 72, 48, 180);
    const numberSize = resolveResponsiveNumber(countdown.numberSizeByDevice, activeDevice, countdown.numberSize ?? 28, 14, 72);
    const labelSize = resolveResponsiveNumber(countdown.labelSizeByDevice, activeDevice, countdown.labelSize ?? 11, 8, 24);

    const [remaining, setRemaining] = useState(() => getRemaining(targetDate));

    useEffect(() => {
        setRemaining(getRemaining(targetDate));

        const timer = setInterval(() => {
            setRemaining(getRemaining(targetDate));
        }, 1000);

        return () => clearInterval(timer);
    }, [targetDate]);

    const isComplete = useMemo(() => {
        if (!remaining) return true;
        return remaining.diff <= 0;
    }, [remaining]);

    if (!remaining) {
        return <p className="text-sm text-red-500">Invalid target date format.</p>;
    }

    const justifyContent = alignment === 'right' ? 'flex-end' : alignment === 'center' ? 'center' : 'flex-start';
    const styles = {
        root: {
            textAlign: alignment,
        },
        blocks: {
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent,
            gap: `${gap}px`,
        },
        block: {
            minWidth: `${minWidth}px`,
            borderRadius: `${Math.max(0, Number(getValue(settings, 'radius', 8)) || 0)}px`,
            backgroundColor: getValue(settings, 'blockBgColor', '#ffffff'),
            borderColor: getValue(settings, 'blockBorderColor', '#e5e7eb'),
        },
        number: {
            color: getValue(settings, 'numberColor', '#111827'),
            fontSize: `${numberSize}px`,
        },
        label: {
            color: getValue(settings, 'labelColor', '#6b7280'),
            fontSize: `${labelSize}px`,
        },
        title: {
            color: getValue(settings, 'titleColor', '#111827'),
        },
        finished: {
            display: 'inline-flex',
            alignItems: 'center',
            border: `1px solid ${getValue(settings, 'finishedBorderColor', '#fecaca')}`,
            borderRadius: `${Math.max(0, Number(countdown.radius ?? 8) || 8)}px`,
            backgroundColor: getValue(settings, 'finishedBgColor', '#fef2f2'),
            color: getValue(settings, 'finishedTextColor', '#991b1b'),
            padding: '10px 14px',
        },
    };

    return (
        <section style={styles.root}>
            {title ? <h3 className="mb-3 text-lg font-semibold" style={styles.title}>{title}</h3> : null}

            {isComplete ? (
                <p className="text-base font-medium" style={styles.finished}>{completionText}</p>
            ) : (
                <div style={styles.blocks}>
                    <TimeBlock value={pad(remaining.days)} label="Days" showLabels={showLabels} styles={styles} />
                    <TimeBlock value={pad(remaining.hours)} label="Hours" showLabels={showLabels} styles={styles} />
                    <TimeBlock value={pad(remaining.minutes)} label="Minutes" showLabels={showLabels} styles={styles} />
                    <TimeBlock value={pad(remaining.seconds)} label="Seconds" showLabels={showLabels} styles={styles} />
                </div>
            )}
        </section>
    );
}
