import { ExternalLink, RefreshCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";
import CommonInput from "@/backend/components/input/CommonInput";
import { ToggleButton } from "@/backend/components/input/toggle";

import api from "@backend/api/axios";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard } from "../components";

const defaultAnalyticsSettings = {
    enabled: false,
    google_analytics_measurement_id: "",
};

const measurementIdPattern = /^G-[A-Z0-9]+$/i;

export default function AnalyticsSettings() {
    const [settings, setSettings] = useState(defaultAnalyticsSettings);
    const [originalSettings, setOriginalSettings] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const { refresh } = useSettingsContext();

    const payload = useMemo(
        () => ({
            enabled: Boolean(settings.enabled),
            google_analytics_measurement_id:
                settings.google_analytics_measurement_id.trim().toUpperCase(),
        }),
        [settings]
    );

    const measurementIdError = useMemo(() => {
        if (!payload.google_analytics_measurement_id) {
            return payload.enabled ? "A GA4 Measurement ID is required." : "";
        }

        return measurementIdPattern.test(payload.google_analytics_measurement_id)
            ? ""
            : "Use a valid GA4 Measurement ID, for example G-XXXXXXXXXX.";
    }, [payload]);

    const isDirty = useMemo(
        () =>
            originalSettings !== null &&
            JSON.stringify(payload) !== JSON.stringify(originalSettings),
        [originalSettings, payload]
    );

    const applySettings = useCallback((value = {}) => {
        const normalized = {
            enabled: Boolean(value.enabled),
            google_analytics_measurement_id: String(
                value.google_analytics_measurement_id || ""
            )
                .trim()
                .toUpperCase(),
        };

        setSettings(normalized);
        setOriginalSettings(normalized);
    }, []);

    const loadSettings = useCallback(async () => {
        setLoading(true);

        try {
            const response = await api.get("/settings/analytics");
            applySettings(response.data?.data || {});
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Failed to load analytics settings."
            );
        } finally {
            setLoading(false);
        }
    }, [applySettings]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const handleSave = useCallback(async () => {
        if (measurementIdError) {
            toastNotify.error(measurementIdError);
            return;
        }

        if (!isDirty) {
            toastNotify.info("No analytics changes to save.");
            return;
        }

        setSaving(true);

        try {
            const response = await api.put("/settings/analytics", payload);
            applySettings(response.data?.data || payload);
            await refresh?.();
            toastNotify.success(
                response.data?.message || "Analytics settings saved successfully."
            );
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Failed to save analytics settings."
            );
        } finally {
            setSaving(false);
        }
    }, [applySettings, isDirty, measurementIdError, payload, refresh]);

    const handleReset = useCallback(() => {
        if (originalSettings) {
            setSettings(originalSettings);
        }
    }, [originalSettings]);

    return (
        <div className="space-y-6">
            <SettingsCard>
                <div className="max-w-3xl space-y-6">
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-cGray200 bg-cGray50 px-4 py-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-cGray700 dark:text-gray-200">
                                Get your Measurement ID
                            </p>
                            <p className="mt-0.5 text-xs leading-5 text-cGray500 dark:text-gray-400">
                                Google Analytics → Admin → Data streams → Web → copy the ID, for
                                example <span className="font-mono text-cGray700 dark:text-gray-200">G-XXXXXXXXXX</span>.
                            </p>
                        </div>
                        <a
                            href="https://analytics.google.com/"
                            target="_blank"
                            rel="noreferrer"
                            title="Open Google Analytics"
                            aria-label="Open Google Analytics"
                            className="inline-flex shrink-0 text-cPrimary600 transition hover:text-cPrimary700 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                            <ExternalLink size={18} aria-hidden="true" />
                        </a>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border common-border-color px-4 py-3">
                        <div className="space-y-0.5">
                            <p className="text-sm font-semibold text-cGray600">
                                Enable Google Analytics
                            </p>
                            <p className="text-xs text-cGray400">
                                Loads the Google tag on the public website.
                            </p>
                        </div>
                        <ToggleButton
                            isActive={settings.enabled}
                            onClick={(enabled) =>
                                setSettings((current) => ({ ...current, enabled }))
                            }
                        />
                    </div>

                    <CommonInput
                        label="GA4 Measurement ID"
                        name="google_analytics_measurement_id"
                        tooltipText="Find this in Google Analytics under Admin, Data streams, then your Web stream."
                        placeholder="G-XXXXXXXXXX"
                        value={settings.google_analytics_measurement_id}
                        onChange={(event) =>
                            setSettings((current) => ({
                                ...current,
                                google_analytics_measurement_id: event.target.value.toUpperCase(),
                            }))
                        }
                        error={Boolean(measurementIdError)}
                        errorMessage={measurementIdError}
                    />

                </div>
            </SettingsCard>

            <div className="sticky bottom-0 z-20 flex items-center gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                <SecondaryButton
                    label="Reset"
                    leftSvgIcon={<RefreshCcw size={16} />}
                    onClick={handleReset}
                    isDisabled={!isDirty || saving || loading}
                />
                <CommonButton
                    label="Save Changes"
                    loadingText="Saving..."
                    onClick={handleSave}
                    isDisabled={!isDirty || Boolean(measurementIdError) || loading}
                    isLoading={saving}
                />
            </div>
        </div>
    );
}
