import { ImagePlus, RefreshCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";

import api from "@backend/api/axios";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard } from "../components";

const defaultBranding = {
    main_logo: "",
    admin_logo: "",
    admin_sidebar_logo: "",
    invoice_logo: "",
    email_logo: "",
    favicon: "",
    app_icon: "",
};

const logoFields = [
    {
        key: "main_logo",
        label: "Main Logo",
        description: "Used on the public website header and primary brand placements.",
    },
    {
        key: "admin_logo",
        label: "Admin Logo",
        description: "Used inside the admin panel and internal workspace.",
    },
    {
        key: "admin_sidebar_logo",
        label: "Admin Sidebar Logo",
        description: "A light (white) logo shown on the dark admin sidebar. Leave empty to show the Admin Logo instead.",
        dark: true,
    },
    {
        key: "invoice_logo",
        label: "Invoice Logo",
        description: "Used on invoices, vouchers, quotes, and printable documents.",
    },
    {
        key: "email_logo",
        label: "Email Logo",
        description: "Used in email headers and customer communication templates.",
    },
];

const iconFields = [
    {
        key: "favicon",
        label: "Favicon",
        description: "Small browser tab icon, usually square.",
    },
    {
        key: "app_icon",
        label: "App Icon",
        description: "Used for app/PWA style icon placements.",
    },
];

export default function BrandingSettings() {
    const [branding, setBranding] = useState(defaultBranding);
    const [originalPayload, setOriginalPayload] = useState(null);
    const [activePicker, setActivePicker] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const { refresh } = useSettingsContext();

    const buildPayload = useCallback(() => {
        return Object.fromEntries(
            Object.keys(defaultBranding).map((key) => [key, String(branding[key] || "").trim()])
        );
    }, [branding]);

    const applySettings = useCallback((settings = {}) => {
        const next = {
            ...defaultBranding,
            ...(settings || {}),
        };

        setBranding(next);
        setOriginalPayload(next);
    }, []);

    const isDirty = useMemo(() => {
        if (!originalPayload) {
            return false;
        }

        return serializePayload(buildPayload()) !== serializePayload(originalPayload);
    }, [buildPayload, originalPayload]);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get("/settings/branding");
            applySettings(response.data?.data || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load branding settings.");
        } finally {
            setLoading(false);
        }
    }, [applySettings]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const setValue = (key, value) => {
        setBranding((prev) => ({ ...prev, [key]: value }));
    };

    const handleSave = useCallback(async () => {
        if (!isDirty) {
            toastNotify.info("No branding changes to save.");
            return;
        }

        setSaving(true);
        try {
            const payload = buildPayload();
            const response = await api.put("/settings/branding", payload);
            applySettings(response.data?.data || payload);
            await refresh?.();
            toastNotify.success(response.data?.message || "Branding settings saved successfully.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save branding settings.");
        } finally {
            setSaving(false);
        }
    }, [applySettings, buildPayload, isDirty, refresh]);

    const handleReset = useCallback(() => {
        applySettings(originalPayload || {});
    }, [applySettings, originalPayload]);

    const handleSelect = (selected) => {
        const url = selectedImageUrl(selected);

        if (activePicker && url) {
            setValue(activePicker, url);
        }

        setActivePicker(null);
    };

    return (
        <div className="space-y-6">
            <SettingsCard title="Logos">
                <div className="grid gap-4 xl:grid-cols-2">
                    {logoFields.map((field) => (
                        <BrandAssetField
                            key={field.key}
                            field={field}
                            value={branding[field.key]}
                            onPick={() => setActivePicker(field.key)}
                            onRemove={() => setValue(field.key, "")}
                        />
                    ))}
                </div>
            </SettingsCard>

            <SettingsCard title="Icons">
                <div className="grid gap-4 xl:grid-cols-2">
                    {iconFields.map((field) => (
                        <BrandAssetField
                            key={field.key}
                            field={field}
                            value={branding[field.key]}
                            compact
                            onPick={() => setActivePicker(field.key)}
                            onRemove={() => setValue(field.key, "")}
                        />
                    ))}
                </div>
            </SettingsCard>

            <MediaManagerModal
                isOpen={Boolean(activePicker)}
                onClose={() => setActivePicker(null)}
                onSelect={handleSelect}
                fileType="image"
                multiUpload
                multiSelect={false}
                paginate="button"
            />

            <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-start gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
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
                    isDisabled={!isDirty || loading}
                    isLoading={saving}
                />
            </div>
        </div>
    );
}

function BrandAssetField({ field, value, onPick, onRemove, compact = false }) {
    return (
        <div className="rounded-xl border common-border-color bg-white p-4">
            <div>
                <div>
                    <p className="text-sm font-semibold text-cPageTitle">{field.label}</p>
                    <p className="mt-1 text-xs text-cGray500">{field.description}</p>
                </div>
            </div>

            <div className="relative mt-4">
                <button
                    type="button"
                    title={`${value ? "Change" : "Upload"} ${field.label}`}
                    onClick={onPick}
                    className={`flex w-full flex-col items-center justify-center rounded-lg border border-dashed text-center transition focus:outline-none focus:ring-2 focus:ring-cPrimary200 ${
                        field.dark
                            ? "border-white/20 bg-sidebar hover:border-cPrimary300"
                            : "border-cGray200 bg-cGray50 hover:border-cPrimary300 hover:bg-cPrimary50"
                    } ${compact ? "h-28" : "h-36"}`}
                >
                    {value ? (
                        <>
                            <img
                                src={value}
                                alt={field.label}
                                className="max-h-[calc(100%-2rem)] max-w-full object-contain px-3 pt-3"
                            />
                            <span className={`mt-2 text-xs font-semibold ${field.dark ? "text-white/70" : "text-cPrimary600"}`}>
                                Click to change
                            </span>
                        </>
                    ) : (
                        <span className={`flex flex-col items-center gap-2 text-xs font-medium ${field.dark ? "text-white/55" : "text-cGray400"}`}>
                            <ImagePlus size={20} className="text-cPrimary500" />
                            <span>No asset selected</span>
                            <span className="font-semibold text-cPrimary600">Click to upload</span>
                        </span>
                    )}
                </button>

                {value ? (
                    <button
                        type="button"
                        title={`Remove ${field.label}`}
                        onClick={(event) => {
                            event.stopPropagation();
                            onRemove();
                        }}
                        className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-100 bg-white text-red-600 shadow-sm transition hover:bg-red-50"
                    >
                        <X size={15} />
                    </button>
                ) : null}
            </div>
        </div>
    );
}

function selectedImageUrl(selected) {
    const item = Array.isArray(selected) ? selected[0] : selected;

    if (!item) return "";
    if (typeof item === "string") return item;

    return item.url || item.path || item.file_url || item.original_url || item.thumb_url || "";
}

function serializePayload(payload) {
    return JSON.stringify(payload || {});
}
