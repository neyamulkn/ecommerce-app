import { FileText, RefreshCcw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import InfoAlert from "@/backend/components/alert/InfoAlert";
import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";
import CommonInput from "@/backend/components/input/CommonInput";
import InputSelect from "@/backend/components/input/InputSelect";
import { ToggleButton } from "@/backend/components/input/toggle";

import api from "@backend/api/axios";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard, SettingsTabs, SettingsTabsContent } from "../components";

const defaultSeoSettings = {
    default_meta_title: "",
    default_meta_description: "",
    default_keywords: "",
    default_og_title: "",
    default_og_description: "",
    default_og_image: "",
    twitter_card: "summary_large_image",
    robots: "index,follow",
    canonical_base_url: "",
    enable_sitemap: true,
    robots_txt: "User-agent: *\nAllow: /",
    structured_data: "",
};

const twitterCardOptions = [
    { value: "summary_large_image", label: "Summary Large Image" },
    { value: "summary", label: "Summary" },
];

const robotsOptions = [
    { value: "index,follow", label: "Index, Follow" },
    { value: "index,nofollow", label: "Index, No Follow" },
    { value: "noindex,follow", label: "No Index, Follow" },
    { value: "noindex,nofollow", label: "No Index, No Follow" },
];

const seoTabItems = [
    { value: "seo", label: "SEO Setting", icon: Search, description: "Meta & schema" },
    { value: "sitemap", label: "Sitemap Setting", icon: FileText, description: "XML & robots" },
];

export default function GlobalSeoSettings() {
    const [activeSection, setActiveSection] = useState("seo");
    const [seo, setSeo] = useState(defaultSeoSettings);
    const [sitemapInfo, setSitemapInfo] = useState({});
    const [originalSeoPayload, setOriginalSeoPayload] = useState(null);
    const [originalSitemapPayload, setOriginalSitemapPayload] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [clearingSitemapCache, setClearingSitemapCache] = useState(false);
    const { refresh } = useSettingsContext();

    const currentSeoPayload = useMemo(() => {
        return {
            default_meta_title: seo.default_meta_title.trim(),
            default_meta_description: seo.default_meta_description.trim(),
            default_keywords: seo.default_keywords.trim(),
            default_og_title: seo.default_og_title.trim(),
            default_og_description: seo.default_og_description.trim(),
            default_og_image: seo.default_og_image.trim(),
            twitter_card: seo.twitter_card,
            robots: seo.robots,
            canonical_base_url: seo.canonical_base_url.trim(),
            structured_data: null,
        };
    }, [seo]);

    const currentSitemapPayload = useMemo(() => {
        return {
            enable_sitemap: Boolean(seo.enable_sitemap),
            robots_txt: seo.robots_txt.trim(),
        };
    }, [seo.enable_sitemap, seo.robots_txt]);

    const structuredDataError = useMemo(() => {
        if (!seo.structured_data.trim()) {
            return "";
        }

        try {
            JSON.parse(seo.structured_data);
            return "";
        } catch {
            return "Structured data must be valid JSON.";
        }
    }, [seo.structured_data]);

    const buildPayload = useCallback(() => {
        return {
            ...currentSeoPayload,
            structured_data: seo.structured_data.trim() ? JSON.parse(seo.structured_data) : null,
        };
    }, [currentSeoPayload, seo.structured_data]);

    const applySeoSettings = useCallback((settings = {}) => {
        const normalized = normalizePayloadForCompare({
            ...defaultSeoSettings,
            ...(settings || {}),
        });

        setSeo((prev) => ({
            ...prev,
            ...seoPayloadForCompare(normalized),
            structured_data: settings.structured_data
                ? JSON.stringify(settings.structured_data, null, 2)
                : "",
        }));
        setOriginalSeoPayload(seoPayloadForCompare(normalized));
    }, []);

    const applySitemapSettings = useCallback((settings = {}) => {
        const normalized = normalizePayloadForCompare({
            ...defaultSeoSettings,
            ...(settings || {}),
        });

        setSeo((prev) => ({
            ...prev,
            enable_sitemap: normalized.enable_sitemap,
            robots_txt: normalized.robots_txt,
        }));
        setOriginalSitemapPayload(sitemapPayloadForCompare(normalized));
    }, []);

    const isDirty = useMemo(() => {
        if (activeSection === "sitemap") {
            return originalSitemapPayload
                ? serializePayload(currentSitemapPayload) !==
                      serializePayload(originalSitemapPayload)
                : false;
        }

        if (!originalSeoPayload) {
            return false;
        }

        if (structuredDataError) {
            return true;
        }

        return (
            serializePayload(
                seoPayloadForCompare({
                    ...currentSeoPayload,
                    structured_data: parseStructuredData(seo.structured_data),
                })
            ) !== serializePayload(originalSeoPayload)
        );
    }, [
        activeSection,
        currentSeoPayload,
        currentSitemapPayload,
        originalSeoPayload,
        originalSitemapPayload,
        seo.structured_data,
        structuredDataError,
    ]);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const [seoResponse, sitemapResponse] = await Promise.all([
                api.get("/settings/seo"),
                api.get("/settings/sitemap"),
            ]);
            const seoSettings = seoResponse.data?.data || {};
            const sitemapSettings = sitemapResponse.data?.data || {};
            setSitemapInfo(sitemapSettings._sitemap || {});
            applySeoSettings(seoSettings);
            applySitemapSettings(sitemapSettings);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load SEO settings.");
        } finally {
            setLoading(false);
        }
    }, [applySeoSettings, applySitemapSettings]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const setValue = useCallback((key, value) => {
        setSeo((prev) => ({ ...prev, [key]: value }));
    }, []);

    const handleSave = useCallback(async () => {
        if (activeSection === "seo" && structuredDataError) {
            toastNotify.error(structuredDataError);
            return;
        }

        if (!isDirty) {
            toastNotify.info("No setting changes to save.");
            return;
        }

        setSaving(true);
        try {
            const isSitemap = activeSection === "sitemap";
            const payload = isSitemap ? currentSitemapPayload : buildPayload();
            const response = await api.put(
                isSitemap ? "/settings/sitemap" : "/settings/seo",
                payload
            );
            const settings = response.data?.data || payload;

            if (isSitemap) {
                setSitemapInfo(settings._sitemap || sitemapInfo);
                applySitemapSettings(settings);
            } else {
                applySeoSettings(settings);
            }

            await refresh?.();
            toastNotify.success(response.data?.message || "Settings saved successfully.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save settings.");
        } finally {
            setSaving(false);
        }
    }, [
        activeSection,
        applySeoSettings,
        applySitemapSettings,
        buildPayload,
        currentSitemapPayload,
        isDirty,
        refresh,
        sitemapInfo,
        structuredDataError,
    ]);

    const handleReset = useCallback(() => {
        if (activeSection === "sitemap") {
            applySitemapSettings(originalSitemapPayload || {});
            return;
        }

        applySeoSettings(originalSeoPayload || {});
    }, [
        activeSection,
        applySeoSettings,
        applySitemapSettings,
        originalSeoPayload,
        originalSitemapPayload,
    ]);

    const handleClearSitemapCache = useCallback(async () => {
        setClearingSitemapCache(true);
        try {
            const response = await api.post("/settings/sitemap/clear-cache");
            const settings = response.data?.data || {};
            setSitemapInfo(settings._sitemap || sitemapInfo);
            toastNotify.success(response.data?.message || "Sitemap cache cleared successfully.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to clear sitemap cache.");
        } finally {
            setClearingSitemapCache(false);
        }
    }, [sitemapInfo]);

    return (
        <div className="space-y-6">
            <SettingsTabs
                items={seoTabItems}
                value={activeSection}
                onValueChange={setActiveSection}
            >
                <SettingsTabsContent value="seo">
                    <InfoAlert message="These values are global fallbacks. Page-level SEO still has priority when a page defines its own title or description." />

                    <SettingsCard title="Default Meta">
                        <div className="grid gap-6 lg:grid-cols-2">
                            <CommonInput
                                label="Default Meta Title"
                                name="default_meta_title"
                                tooltipText="Used when a page does not provide its own SEO title."
                                value={seo.default_meta_title}
                                onChange={(event) =>
                                    setValue("default_meta_title", event.target.value)
                                }
                            />
                            <CommonInput
                                label="Default Keywords"
                                name="default_keywords"
                                tooltipText="Comma-separated fallback keywords."
                                value={seo.default_keywords}
                                onChange={(event) =>
                                    setValue("default_keywords", event.target.value)
                                }
                            />
                            <div className="lg:col-span-2">
                                <CommonInput
                                    label="Default Meta Description"
                                    name="default_meta_description"
                                    tooltipText="Used when a page does not provide its own meta description."
                                    value={seo.default_meta_description}
                                    onChange={(event) =>
                                        setValue("default_meta_description", event.target.value)
                                    }
                                    textarea
                                    rows={3}
                                />
                            </div>
                        </div>
                    </SettingsCard>

                    <SettingsCard title="Social Preview Defaults">
                        <div className="grid gap-6 lg:grid-cols-2">
                            <CommonInput
                                label="Default OG Title"
                                name="default_og_title"
                                tooltipText="Fallback title for Facebook, LinkedIn, and social previews."
                                value={seo.default_og_title}
                                onChange={(event) =>
                                    setValue("default_og_title", event.target.value)
                                }
                            />
                            <InputSelect
                                label="Twitter Card"
                                value={seo.twitter_card}
                                onChange={(value) => setValue("twitter_card", value)}
                                options={twitterCardOptions}
                            />
                            <div className="lg:col-span-2">
                                <CommonInput
                                    label="Default OG Description"
                                    name="default_og_description"
                                    tooltipText="Fallback social sharing description."
                                    value={seo.default_og_description}
                                    onChange={(event) =>
                                        setValue("default_og_description", event.target.value)
                                    }
                                    textarea
                                    rows={3}
                                />
                            </div>
                            <div className="lg:col-span-2">
                                <CommonInput
                                    label="Default OG Image URL"
                                    name="default_og_image"
                                    tooltipText="Absolute or media URL used when a page does not provide an image."
                                    value={seo.default_og_image}
                                    onChange={(event) =>
                                        setValue("default_og_image", event.target.value)
                                    }
                                />
                            </div>
                        </div>
                    </SettingsCard>

                    <SettingsCard title="Indexing & Technical SEO">
                        <div className="grid gap-6 lg:grid-cols-2">
                            <InputSelect
                                label="Default Robots"
                                value={seo.robots}
                                onChange={(value) => setValue("robots", value)}
                                options={robotsOptions}
                            />
                            <CommonInput
                                label="Canonical Base URL"
                                name="canonical_base_url"
                                tooltipText="Used to build fallback canonical URLs."
                                value={seo.canonical_base_url}
                                onChange={(event) =>
                                    setValue("canonical_base_url", event.target.value)
                                }
                            />
                        </div>
                    </SettingsCard>

                    <SettingsCard title="Default Structured Data">
                        <textarea
                            value={seo.structured_data}
                            onChange={(event) => setValue("structured_data", event.target.value)}
                            rows={8}
                            className={`w-full rounded-lg border px-3 py-2 font-mono text-sm outline-none transition focus:ring-3 ${
                                structuredDataError
                                    ? "border-red-400 text-red-700 focus:ring-red-100"
                                    : "border-cGray200 text-cPageTitle focus:border-cPrimary500 focus:ring-cPrimary100"
                            }`}
                            placeholder='{"@context":"https://schema.org","@type":"Organization"}'
                        />
                        {structuredDataError ? (
                            <p className="text-xs text-red-600">{structuredDataError}</p>
                        ) : (
                            <p className="text-xs text-cGray500">
                                Optional JSON-LD fallback for organization or website schema.
                            </p>
                        )}
                    </SettingsCard>
                </SettingsTabsContent>

                <SettingsTabsContent value="sitemap">
                    <InfoAlert message="Sitemap settings control the public sitemap URLs and robots.txt file used by search engines." />

                    <SettingsCard title="Sitemap Visibility">
                        <div className="grid gap-4 lg:grid-cols-2">
                            <div className="border rounded-lg common-border-color flex items-center justify-between px-4 py-3">
                                <div className="space-y-0.5">
                                    <p className="text-sm font-semibold text-cGray600">
                                        Enable sitemap
                                    </p>
                                    <p className="text-xs text-cGray400">
                                        Allows search engines to access /sitemap.xml and child
                                        sitemap files.
                                    </p>
                                </div>
                                <ToggleButton
                                    isActive={seo.enable_sitemap}
                                    onClick={(value) => setValue("enable_sitemap", value)}
                                />
                            </div>
                            <SitemapUrlCard
                                label="Main Sitemap URL"
                                value={
                                    sitemapInfo.index_url || `${window.location.origin}/sitemap.xml`
                                }
                            />
                            <SitemapUrlCard
                                label="Child Sitemap Folder"
                                value={
                                    sitemapInfo.child_folder_url ||
                                    `${window.location.origin}/sitemaps`
                                }
                            />
                            <SitemapUrlCard
                                label="Chunk Size"
                                value={`${sitemapInfo.chunk_size || 1000} URLs per child sitemap`}
                            />
                            <SitemapUrlCard
                                label="Cache TTL"
                                value={`${sitemapInfo.cache_ttl || 3600} seconds`}
                            />
                        </div>
                    </SettingsCard>

                    <SettingsCard title="Robots.txt Rules">
                        <CommonInput
                            label="Robots.txt Rules"
                            name="robots_txt"
                            tooltipText="Saved to public/robots.txt. Sitemap URL is appended automatically if missing."
                            value={seo.robots_txt}
                            onChange={(event) => setValue("robots_txt", event.target.value)}
                            textarea
                            rows={8}
                        />
                        <p className="text-xs text-cGray500">
                            Keep robots rules short and direct. The system writes this to
                            public/robots.txt when you save.
                        </p>
                    </SettingsCard>
                </SettingsTabsContent>
            </SettingsTabs>

            <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-start gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                {activeSection === "sitemap" ? (
                    <SecondaryButton
                        label={clearingSitemapCache ? "Clearing..." : "Clear Sitemap Cache"}
                        onClick={handleClearSitemapCache}
                        isDisabled={clearingSitemapCache || saving || loading}
                    />
                ) : null}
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
                    isDisabled={
                        !isDirty ||
                        (activeSection === "seo" && Boolean(structuredDataError)) ||
                        loading
                    }
                    isLoading={saving}
                />
            </div>
        </div>
    );
}

function SitemapUrlCard({ label, value }) {
    return (
        <div className="rounded-lg border border-cGray200 bg-cGray50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-cGray400">{label}</p>
            <p className="mt-1 break-all font-mono text-sm text-cPageTitle">{value}</p>
        </div>
    );
}

function serializePayload(payload) {
    return JSON.stringify(payload || {});
}

function normalizePayloadForCompare(settings = {}) {
    return {
        default_meta_title: settings.default_meta_title || "",
        default_meta_description: settings.default_meta_description || "",
        default_keywords: settings.default_keywords || "",
        default_og_title: settings.default_og_title || "",
        default_og_description: settings.default_og_description || "",
        default_og_image: settings.default_og_image || "",
        twitter_card: settings.twitter_card || defaultSeoSettings.twitter_card,
        robots: settings.robots || defaultSeoSettings.robots,
        canonical_base_url: settings.canonical_base_url || "",
        enable_sitemap: settings.enable_sitemap ?? defaultSeoSettings.enable_sitemap,
        robots_txt: settings.robots_txt || "",
        structured_data: settings.structured_data || null,
    };
}

function seoPayloadForCompare(settings = {}) {
    return {
        default_meta_title: settings.default_meta_title || "",
        default_meta_description: settings.default_meta_description || "",
        default_keywords: settings.default_keywords || "",
        default_og_title: settings.default_og_title || "",
        default_og_description: settings.default_og_description || "",
        default_og_image: settings.default_og_image || "",
        twitter_card: settings.twitter_card || defaultSeoSettings.twitter_card,
        robots: settings.robots || defaultSeoSettings.robots,
        canonical_base_url: settings.canonical_base_url || "",
        structured_data: settings.structured_data || null,
    };
}

function sitemapPayloadForCompare(settings = {}) {
    return {
        enable_sitemap: settings.enable_sitemap ?? defaultSeoSettings.enable_sitemap,
        robots_txt: settings.robots_txt || "",
    };
}

function parseStructuredData(value) {
    if (!value.trim()) {
        return null;
    }

    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
}
