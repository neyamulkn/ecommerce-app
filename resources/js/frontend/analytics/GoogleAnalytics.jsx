import { useEffect, useMemo } from 'react';

import { useFrontendSettings } from '../context/FrontendSettingsContext';

const GOOGLE_TAG_SCRIPT_ID = 'gofly-google-analytics';
const GA4_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]+$/i;
const configuredMeasurementIds = new Set();

function appendGoogleTagScript(measurementId) {
    if (document.getElementById(GOOGLE_TAG_SCRIPT_ID)) return;

    const script = document.createElement('script');
    script.id = GOOGLE_TAG_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
}

function initializeGoogleAnalytics(measurementId) {
    globalThis.dataLayer = globalThis.dataLayer || [];
    globalThis.gtag = globalThis.gtag || function gtag() {
        globalThis.dataLayer.push(arguments);
    };

    if (configuredMeasurementIds.has(measurementId)) return;

    appendGoogleTagScript(measurementId);
    globalThis.gtag('js', new Date());
    globalThis.gtag('config', measurementId);
    configuredMeasurementIds.add(measurementId);
}

export default function GoogleAnalytics() {
    const { analytics } = useFrontendSettings();
    const measurementId = useMemo(
        () => String(analytics?.google_analytics_measurement_id || '').trim().toUpperCase(),
        [analytics?.google_analytics_measurement_id]
    );
    const enabled = Boolean(analytics?.enabled) && GA4_MEASUREMENT_ID_PATTERN.test(measurementId);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        initializeGoogleAnalytics(measurementId);
    }, [enabled, measurementId]);

    return null;
}
