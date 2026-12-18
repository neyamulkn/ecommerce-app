import { useEffect, useState } from 'react';

import { getBusinessAvailability } from '@/shared/businessHours';

import { useOptionalFrontendSettings } from '@frontend/context/FrontendSettingsContext';
import { formatDateTime, formatTime, getDateInputValue, getDateTimeSettings } from '@frontend/utils/frontendDateTimeFormat';


export default function BusinessAvailability({ compact = false }) {
    const { site } = useOptionalFrontendSettings() || {};
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        if (!site?.business_hours_enabled) return undefined;
        const update = () => setNow(new Date());
        const timer = window.setInterval(update, 60_000);
        document.addEventListener('visibilitychange', update);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', update);
        };
    }, [site?.business_hours_enabled]);
    const status = getBusinessAvailability(site, now);
    if (!status) return null;

    const display = getDateTimeSettings();
    const range = status.start && status.end ? (() => {
        const crossesDay = getDateInputValue(status.start) !== getDateInputValue(status.end);
        const time = date => {
            const value = crossesDay ? formatDateTime(date, `D ${display.timeFormat}`) : formatTime(date);
            return compact && display.timeFormat.includes('h')
                ? value.replace(/\b0(?=\d:)/g, '').replace(/:00(?=\s)/g, '') : value;
        };
        return `${time(status.start)}\u2013${time(status.end)}`;
    })() : '';
    const timezone = display.timezone;

    return (
        <span title={`Office hours in ${timezone}`} style={{ display: 'flex', alignItems: 'baseline', gap: compact ? 4 : 6, fontSize: 12, lineHeight: 1.5, color: '#6B7280', minWidth: 0 }}>
            <span aria-hidden="true" className={status.open ? 'motion-safe:animate-pulse' : ''}
                style={{ display: 'inline-block', flexShrink: 0, width: 7, height: 7, borderRadius: '50%', backgroundColor: status.open ? '#22C55E' : '#9CA3AF' }} />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {status.label}{range ? ` \u00b7 ${range}${compact ? '' : ` (${timezone})`}` : ''}
            </span>
        </span>
    );
}
