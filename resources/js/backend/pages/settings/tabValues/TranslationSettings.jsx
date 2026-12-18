import {
    CheckCircle2,
    ExternalLink,
    Eye,
    EyeOff,
    Globe2,
    KeyRound,
    Languages,
    ListChecks,
    Loader2,
    Radio,
    Save,
    Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { cn } from "@backend/lib/utils";
import { toastNotify } from "@backend/utils/toast";

import { FormField, InputField, SettingsCard, SettingsSection } from "../components";

const FALLBACK_PROVIDERS = [
    {
        key: "mymemory",
        name: "MyMemory",
        badge: "Free default",
        plan: "Free",
        configured: true,
        reference: "https://mymemory.translated.net/doc/spec.php",
        env: "TRANSLATION_PROVIDER=mymemory\nMYMEMORY_EMAIL=admin@example.com\nMYMEMORY_KEY=optional_key",
    },
    {
        key: "libretranslate",
        name: "LibreTranslate",
        badge: "Free self-host",
        plan: "Free",
        configured: true,
        reference: "https://docs.libretranslate.com/",
        env: "TRANSLATION_PROVIDER=libretranslate\nLIBRETRANSLATE_URL=https://libretranslate.com\nLIBRETRANSLATE_KEY=optional_key",
    },
    {
        key: "google",
        name: "Google Cloud Translation",
        badge: "Paid scale",
        plan: "Paid",
        configured: false,
        reference: "https://cloud.google.com/translate/docs",
        env: "TRANSLATION_PROVIDER=google\nGOOGLE_TRANSLATE_KEY=your_google_api_key",
    },
    {
        key: "microsoft",
        name: "Microsoft Translator",
        badge: "Paid enterprise",
        plan: "Paid",
        configured: false,
        reference: "https://learn.microsoft.com/azure/ai-services/translator/",
        env: "TRANSLATION_PROVIDER=microsoft\nMICROSOFT_TRANSLATOR_KEY=your_microsoft_key\nMICROSOFT_TRANSLATOR_REGION=global\nMICROSOFT_TRANSLATOR_ENDPOINT=https://api.cognitive.microsofttranslator.com",
    },
    {
        key: "deepl",
        name: "DeepL",
        badge: "Paid quality",
        plan: "Paid",
        configured: false,
        reference: "https://developers.deepl.com/",
        env: "TRANSLATION_PROVIDER=deepl\nDEEPL_API_KEY=your_deepl_key\nDEEPL_API_ENDPOINT=https://api-free.deepl.com/v2",
    },
];

const providerAccent = {
    google: "from-sky-500 to-emerald-500",
    microsoft: "from-blue-600 to-cyan-500",
    deepl: "from-indigo-600 to-sky-500",
    libretranslate: "from-emerald-600 to-teal-500",
    mymemory: "from-amber-500 to-rose-500",
};

const providerSetupExamples = {
    mymemory: {
        bestFor: "Free starter translation and low-volume admin suggestions.",
        steps: [
            "Select MyMemory as provider.",
            "Contact Email: admin@example.com",
            "API Key: leave blank for normal free public translation.",
            "Save, then run Test Translation.",
        ],
        note: "Only use a MyMemory key if you created a private MyMemory account. Invalid private keys are ignored and retried as free public translation.",
    },
    libretranslate: {
        bestFor: "Free self-hosted translation or LibreTranslate hosted API usage.",
        steps: [
            "Select LibreTranslate as provider.",
            "Server URL: https://libretranslate.com or your own LibreTranslate server URL.",
            "API Key: add your LibreTranslate key if the selected server requires one.",
            "Save, then run Test Translation.",
        ],
        note: "The hosted libretranslate.com server can require an API key. For no-key free usage, use a self-hosted LibreTranslate server.",
    },
    google: {
        bestFor: "Paid high-scale translation with broad language support.",
        steps: [
            "Create a Google Cloud Translation API key.",
            "Select Google Cloud Translation as provider.",
            "Google API Key: paste the API key.",
            "Save, then run Test Translation.",
        ],
        note: "Keep API restrictions enabled in Google Cloud so the key cannot be reused from unknown services.",
    },
    microsoft: {
        bestFor: "Paid Azure-based translation and enterprise deployments.",
        steps: [
            "Create an Azure Translator resource.",
            "Microsoft Key: paste the Translator key.",
            "Region: use your Azure resource region, or global for global resources.",
            "Endpoint: https://api.cognitive.microsofttranslator.com",
        ],
        note: "If your Azure resource has a custom endpoint, paste that endpoint instead of the default URL.",
    },
    deepl: {
        bestFor: "Paid high-quality translation for supported languages.",
        steps: [
            "Create a DeepL API account.",
            "DeepL API Key: paste the API key.",
            "Endpoint: https://api-free.deepl.com/v2 for free API accounts.",
            "Use https://api.deepl.com/v2 for paid Pro API accounts.",
        ],
        note: "DeepL language codes can be stricter than other providers, so use the test modal after saving.",
    },
};

const emptySettings = {
    provider: "mymemory",
    auto_translate_enabled: true,
    google: { key: "", has_key: false },
    microsoft: {
        key: "",
        has_key: false,
        region: "",
        endpoint: "https://api.cognitive.microsofttranslator.com",
    },
    deepl: {
        key: "",
        has_key: false,
        endpoint: "https://api-free.deepl.com/v2",
    },
    libretranslate: { key: "", has_key: false, url: "https://libretranslate.com" },
    mymemory: { key: "", has_key: false, email: "" },
};

function mergeSettings(settings = {}) {
    return {
        ...emptySettings,
        ...settings,
        google: { ...emptySettings.google, ...(settings.google || {}) },
        microsoft: { ...emptySettings.microsoft, ...(settings.microsoft || {}) },
        deepl: { ...emptySettings.deepl, ...(settings.deepl || {}) },
        libretranslate: { ...emptySettings.libretranslate, ...(settings.libretranslate || {}) },
        mymemory: { ...emptySettings.mymemory, ...(settings.mymemory || {}) },
    };
}

function secretHint(hasKey) {
    return hasKey ? "Saved. Leave blank to keep current key." : "Paste key to save it securely.";
}

function keepTypedSecrets(nextSettings, currentSettings) {
    return {
        ...nextSettings,
        google: {
            ...nextSettings.google,
            key: currentSettings.google.key || nextSettings.google.key,
        },
        microsoft: {
            ...nextSettings.microsoft,
            key: currentSettings.microsoft.key || nextSettings.microsoft.key,
        },
        deepl: { ...nextSettings.deepl, key: currentSettings.deepl.key || nextSettings.deepl.key },
        libretranslate: {
            ...nextSettings.libretranslate,
            key: currentSettings.libretranslate.key || nextSettings.libretranslate.key,
        },
        mymemory: {
            ...nextSettings.mymemory,
            key: currentSettings.mymemory.key || nextSettings.mymemory.key,
        },
    };
}

export default function TranslationSettings() {
    const [providers, setProviders] = useState(FALLBACK_PROVIDERS);
    const [settings, setSettings] = useState(emptySettings);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [testOpen, setTestOpen] = useState(false);
    const [testForm, setTestForm] = useState({
        provider: "mymemory",
        source: "en",
        target: "bn",
        text: "Welcome to dashboard",
    });
    const [testResult, setTestResult] = useState("");

    const activeProvider = useMemo(
        () => providers.find((provider) => provider.key === settings.provider) || providers[0],
        [providers, settings.provider]
    );

    useEffect(() => {
        let alive = true;

        api.get("/translation/provider-settings")
            .then((response) => {
                if (!alive) return;
                setProviders(
                    response.data.providers?.length ? response.data.providers : FALLBACK_PROVIDERS
                );
                const nextSettings = mergeSettings(response.data.settings);
                setSettings(nextSettings);
                setTestForm((current) => ({ ...current, provider: nextSettings.provider }));
            })
            .catch((error) => {
                toastNotify.error(
                    error.response?.data?.message || "Failed to load translation settings"
                );
            })
            .finally(() => {
                if (alive) setLoading(false);
            });

        return () => {
            alive = false;
        };
    }, []);

    const updateProvider = (providerKey) => {
        setSettings((current) => ({ ...current, provider: providerKey }));
        setTestResult("");
    };

    const updateField = (path, value) => {
        const [provider, field] = path.split(".");
        setSettings((current) => ({
            ...current,
            [provider]: {
                ...current[provider],
                [field]: value,
            },
        }));
    };

    const updateSetting = (key, value) => {
        setSettings((current) => ({ ...current, [key]: value }));
    };

    const saveSettings = async () => {
        setSaving(true);

        try {
            const response = await api.put("/translation/provider-settings", settings);
            setProviders(response.data.providers?.length ? response.data.providers : providers);
            setSettings((current) =>
                keepTypedSecrets(mergeSettings(response.data.settings), current)
            );
            toastNotify.success(response.data.message || "Translation settings saved");
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || "Failed to save translation settings"
            );
        } finally {
            setSaving(false);
        }
    };

    const testTranslation = async () => {
        setTesting(true);
        setTestResult("");

        try {
            const response = await api.post("/translation/provider-test", {
                provider: testForm.provider,
                text: testForm.text,
                source: testForm.source,
                target: testForm.target,
                [testForm.provider]: settings[testForm.provider],
            });
            setTestResult(response.data.translatedText || "");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Auto translation failed");
        } finally {
            setTesting(false);
        }
    };

    if (loading) {
        return (
            <div className="grid gap-5 lg:grid-cols-2">
                {[1, 2, 3, 4].map((item) => (
                    <div
                        key={item}
                        className="h-42 animate-pulse rounded-2xl border border-border/70 bg-settings-surface-muted/75"
                    />
                ))}
            </div>
        );
    }

    return (
        <SettingsSection
            title="Translation Provider"
            description="Choose the machine translation engine used by suggestions, auto language creation, and admin test translation."
            badge=""
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setTestOpen(true)}
                        className="rounded-xl border-settings-brand/25 text-settings-brand-deep hover:bg-settings-brand-soft/45"
                    >
                        <Sparkles className="h-4 w-4" />
                        Test Translation
                    </Button>
                    <Button
                        type="button"
                        onClick={saveSettings}
                        disabled={saving}
                        className="rounded-xl bg-settings-brand-deep px-4 text-white hover:bg-settings-brand"
                    >
                        {saving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Save className="h-4 w-4" />
                        )}
                        Save
                    </Button>
                </div>
            }
        >
            <div className="grid gap-4 xl:grid-cols-5">
                {providers.map((provider) => {
                    const isActive = settings.provider === provider.key;

                    return (
                        <button
                            type="button"
                            key={provider.key}
                            onClick={() => updateProvider(provider.key)}
                            className={cn(
                                "group relative min-h-38 rounded-2xl border bg-settings-surface p-4 text-left transition-all duration-200",
                                "hover:-translate-y-0.5 hover:border-settings-brand/40 hover:shadow-[0_18px_38px_-30px_rgba(15,23,42,0.55)]",
                                isActive
                                    ? "border-settings-brand/45 ring-2 ring-settings-focus"
                                    : "border-border/70"
                            )}
                        >
                            <span
                                className={cn(
                                    "mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br text-white shadow-sm",
                                    providerAccent[provider.key] ||
                                        "from-settings-brand to-settings-teal"
                                )}
                            >
                                <Languages className="h-5 w-5" />
                            </span>
                            <span className="block min-h-10 text-sm font-semibold leading-snug text-settings-ink">
                                {provider.name}
                            </span>
                            <span className="mt-3 flex flex-wrap items-center gap-2">
                                <Badge
                                    variant="outline"
                                    className="border-settings-brand/20 bg-settings-brand-soft/40 text-[10px] text-settings-brand-deep"
                                >
                                    {provider.badge}
                                </Badge>
                                <Badge
                                    variant="outline"
                                    className={cn(
                                        "text-[10px]",
                                        provider.plan === "Paid"
                                            ? "border-violet-300 bg-violet-50 text-violet-700"
                                            : "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    )}
                                >
                                    {provider.plan || "Free"}
                                </Badge>
                                {provider.configured ? (
                                    <Badge className="bg-emerald-600 text-[10px] text-white">
                                        Ready
                                    </Badge>
                                ) : (
                                    <Badge
                                        variant="outline"
                                        className="border-amber-300 bg-amber-50 text-[10px] text-amber-700"
                                    >
                                        Needs setup
                                    </Badge>
                                )}
                            </span>
                            {isActive ? (
                                <CheckCircle2 className="absolute right-3 top-3 h-5 w-5 text-settings-brand" />
                            ) : null}
                        </button>
                    );
                })}
            </div>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.12fr)_minmax(360px,0.88fr)]">
                <SettingsCard
                    title={`${activeProvider.name} Credentials`}
                    description="Saved keys are encrypted in the database. Empty secret fields keep the current saved key."
                    icon={<KeyRound className="h-4.5 w-4.5" />}
                    contentClassName="space-y-5"
                >
                    <ProviderFields settings={settings} updateField={updateField} />
                </SettingsCard>

                <SettingsCard
                    title="Provider Setup Example"
                    description="Use this checklist to configure the selected provider correctly."
                    icon={<ListChecks className="h-4.5 w-4.5" />}
                    action={
                        <a
                            href={activeProvider.reference}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-border/70 px-3 text-xs font-semibold text-settings-brand-deep transition hover:border-settings-brand/35 hover:bg-settings-brand-soft/40"
                        >
                            Docs <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    }
                >
                    <ProviderSetupGuide providerKey={activeProvider.key} />
                </SettingsCard>
            </div>
            <SettingsCard
                title="Auto Translate Buttons"
                description="Control whether admins can run automatic translation from language and translation screens."
                icon={<Sparkles className="h-4.5 w-4.5" />}
            >
                <label className="flex cursor-pointer flex-col gap-4 rounded-2xl border border-border/70 bg-settings-surface-muted/70 p-4 transition hover:border-settings-brand/30 hover:bg-settings-brand-soft/25 sm:flex-row sm:items-center sm:justify-between">
                    <span className="space-y-1">
                        <span className="block text-sm font-semibold text-settings-ink">
                            {settings.auto_translate_enabled
                                ? "Auto translation is active"
                                : "Auto translation is inactive"}
                        </span>
                        <span className="block text-xs leading-relaxed text-settings-muted">
                            {settings.auto_translate_enabled
                                ? "Bulk and single-key auto translate buttons are visible to admins."
                                : "Auto translate buttons are hidden, and backend auto translate requests are blocked."}
                        </span>
                    </span>
                    <span
                        className={cn(
                            "relative flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition",
                            settings.auto_translate_enabled
                                ? "bg-settings-brand-deep"
                                : "bg-gray-300"
                        )}
                    >
                        <input
                            type="checkbox"
                            checked={!!settings.auto_translate_enabled}
                            onChange={(event) =>
                                updateSetting("auto_translate_enabled", event.target.checked)
                            }
                            className="sr-only"
                        />
                        <span
                            className={cn(
                                "h-5 w-5 rounded-full bg-white shadow-sm transition",
                                settings.auto_translate_enabled ? "translate-x-5" : "translate-x-0"
                            )}
                        />
                    </span>
                </label>
            </SettingsCard>

            <TranslationTestDialog
                open={testOpen}
                onOpenChange={setTestOpen}
                providers={providers}
                testForm={testForm}
                setTestForm={setTestForm}
                testResult={testResult}
                testing={testing}
                onTest={testTranslation}
            />
        </SettingsSection>
    );
}

function ProviderSetupGuide({ providerKey }) {
    const example = providerSetupExamples[providerKey] || providerSetupExamples.mymemory;

    return (
        <div className="space-y-4">
            <div className="rounded-2xl border border-settings-brand/15 bg-settings-brand-soft/30 p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-settings-brand-deep">
                    Best For
                </div>
                <p className="text-sm leading-relaxed text-settings-ink">{example.bestFor}</p>
            </div>

            <div className="space-y-2">
                {example.steps.map((step, index) => (
                    <div
                        key={step}
                        className="flex gap-3 rounded-2xl border border-border/70 bg-settings-surface-muted/70 p-3"
                    >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-settings-brand-deep text-xs font-bold text-white">
                            {index + 1}
                        </span>
                        <p className="text-sm leading-relaxed text-settings-ink">{step}</p>
                    </div>
                ))}
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                {example.note}
            </div>
        </div>
    );
}

function TranslationTestDialog({
    open,
    onOpenChange,
    providers,
    testForm,
    setTestForm,
    testResult,
    testing,
    onTest,
}) {
    const selectedProvider = providers.find((provider) => provider.key === testForm.provider);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92vh] w-[min(920px,calc(100vw-2rem))] overflow-y-auto rounded-2xl p-0">
                <div className="border-b border-border/70 bg-settings-surface px-6 py-5">
                    <DialogHeader>
                        <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
                            <div className="space-y-2">
                                <DialogTitle className="flex items-center gap-2 text-xl text-settings-ink">
                                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-settings-brand-soft text-settings-brand-deep">
                                        <Sparkles className="h-4.5 w-4.5" />
                                    </span>
                                    Live Translation Test
                                </DialogTitle>
                                <DialogDescription>
                                    Test any free or paid provider using the configuration currently
                                    visible on this page.
                                </DialogDescription>
                            </div>
                            {selectedProvider ? (
                                <Badge
                                    variant="outline"
                                    className={cn(
                                        "mt-1 shrink-0",
                                        selectedProvider.plan === "Paid"
                                            ? "border-violet-300 bg-violet-50 text-violet-700"
                                            : "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    )}
                                >
                                    {selectedProvider.plan || "Free"}
                                </Badge>
                            ) : null}
                        </div>
                    </DialogHeader>
                </div>

                <div className="grid gap-5 px-6 py-5">
                    <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_120px_120px]">
                        <FormField label="Provider" htmlFor="modal-translation-test-provider">
                            <select
                                id="modal-translation-test-provider"
                                value={testForm.provider}
                                onChange={(event) =>
                                    setTestForm((current) => ({
                                        ...current,
                                        provider: event.target.value,
                                    }))
                                }
                                className="h-11 w-full rounded-xl border border-border/80 bg-settings-surface-muted/85 px-4 text-sm font-semibold text-settings-ink shadow-none outline-none focus:border-settings-brand focus:ring-3 focus:ring-settings-focus"
                            >
                                {providers.map((provider) => (
                                    <option key={provider.key} value={provider.key}>
                                        {provider.name} ({provider.plan || "Free"})
                                    </option>
                                ))}
                            </select>
                        </FormField>
                        <InputField
                            label="Source"
                            htmlFor="modal-translation-source"
                            value={testForm.source}
                            onChange={(event) =>
                                setTestForm((current) => ({
                                    ...current,
                                    source: event.target.value,
                                }))
                            }
                            placeholder="en"
                        />
                        <InputField
                            label="Target"
                            htmlFor="modal-translation-target"
                            value={testForm.target}
                            onChange={(event) =>
                                setTestForm((current) => ({
                                    ...current,
                                    target: event.target.value,
                                }))
                            }
                            placeholder="bn"
                        />
                    </div>

                    <FormField label="Text" htmlFor="modal-translation-test-text">
                        <textarea
                            id="modal-translation-test-text"
                            value={testForm.text}
                            onChange={(event) =>
                                setTestForm((current) => ({ ...current, text: event.target.value }))
                            }
                            rows={5}
                            className="min-h-32 w-full resize-y rounded-xl border border-border/80 bg-settings-surface-muted/85 px-4 py-3 text-sm leading-relaxed text-settings-ink shadow-none outline-none placeholder:text-settings-subtle/75 focus:border-settings-brand focus:ring-3 focus:ring-settings-focus"
                        />
                    </FormField>

                    <div className="rounded-2xl border border-settings-brand/15 bg-settings-brand-soft/30 p-4">
                        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-settings-brand-deep">
                            <Globe2 className="h-4 w-4" />
                            Result
                        </div>
                        <p className="min-h-14 whitespace-pre-wrap text-sm leading-relaxed text-settings-ink">
                            {testResult || "Run a test to see translated output here."}
                        </p>
                    </div>
                </div>

                <DialogFooter className="border-t border-border/70 bg-settings-surface-muted/45 px-6 py-4">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        className="rounded-xl"
                    >
                        Close
                    </Button>
                    <Button
                        type="button"
                        onClick={onTest}
                        disabled={testing || !testForm.text.trim()}
                        className="rounded-xl bg-settings-brand-deep px-5 text-white hover:bg-settings-brand"
                    >
                        {testing ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Radio className="h-4 w-4" />
                        )}
                        Run Test
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ProviderFields({ settings, updateField }) {
    switch (settings.provider) {
        case "google":
            return (
                <SecretInputField
                    label="Google API Key"
                    htmlFor="google-key"
                    value={settings.google.key}
                    hasKey={settings.google.has_key}
                    onChange={(event) => updateField("google.key", event.target.value)}
                    description={secretHint(settings.google.has_key)}
                    placeholder={settings.google.has_key ? "Current key is saved" : "AIza..."}
                />
            );
        case "microsoft":
            return (
                <div className="grid gap-5 lg:grid-cols-2">
                    <SecretInputField
                        label="Microsoft Key"
                        htmlFor="microsoft-key"
                        value={settings.microsoft.key}
                        hasKey={settings.microsoft.has_key}
                        onChange={(event) => updateField("microsoft.key", event.target.value)}
                        description={secretHint(settings.microsoft.has_key)}
                        placeholder={
                            settings.microsoft.has_key ? "Current key is saved" : "Translator key"
                        }
                    />
                    <InputField
                        label="Region"
                        htmlFor="microsoft-region"
                        value={settings.microsoft.region || ""}
                        onChange={(event) => updateField("microsoft.region", event.target.value)}
                        description="Use your Azure resource region, or global for global resources."
                        placeholder="global"
                    />
                    <InputField
                        label="Endpoint"
                        htmlFor="microsoft-endpoint"
                        value={settings.microsoft.endpoint || ""}
                        onChange={(event) => updateField("microsoft.endpoint", event.target.value)}
                        description="Default endpoint is correct for most Azure Translator resources."
                        placeholder="https://api.cognitive.microsofttranslator.com"
                        className="lg:col-span-2"
                    />
                </div>
            );
        case "deepl":
            return (
                <div className="grid gap-5 lg:grid-cols-2">
                    <SecretInputField
                        label="DeepL API Key"
                        htmlFor="deepl-key"
                        value={settings.deepl.key}
                        hasKey={settings.deepl.has_key}
                        onChange={(event) => updateField("deepl.key", event.target.value)}
                        description={secretHint(settings.deepl.has_key)}
                        placeholder={settings.deepl.has_key ? "Current key is saved" : "DeepL key"}
                    />
                    <InputField
                        label="Endpoint"
                        htmlFor="deepl-endpoint"
                        value={settings.deepl.endpoint || ""}
                        onChange={(event) => updateField("deepl.endpoint", event.target.value)}
                        description="Use api-free for free accounts, api for paid Pro accounts."
                        placeholder="https://api-free.deepl.com/v2"
                    />
                </div>
            );
        case "libretranslate":
            return (
                <div className="grid gap-5 lg:grid-cols-2">
                    <InputField
                        label="Server URL"
                        htmlFor="libretranslate-url"
                        value={settings.libretranslate.url || ""}
                        onChange={(event) => updateField("libretranslate.url", event.target.value)}
                        description="Use your hosted API endpoint or your own LibreTranslate server URL."
                        placeholder="https://libretranslate.com"
                    />
                    <SecretInputField
                        label="API Key"
                        htmlFor="libretranslate-key"
                        value={settings.libretranslate.key}
                        hasKey={settings.libretranslate.has_key}
                        onChange={(event) => updateField("libretranslate.key", event.target.value)}
                        description={
                            settings.libretranslate.has_key
                                ? secretHint(true)
                                : "Required by hosted LibreTranslate servers; optional for some self-hosted servers."
                        }
                        placeholder={
                            settings.libretranslate.has_key
                                ? "Current key is saved"
                                : "Optional key"
                        }
                    />
                </div>
            );
        case "mymemory":
            return (
                <div className="grid gap-5 lg:grid-cols-2">
                    <InputField
                        label="Contact Email"
                        htmlFor="mymemory-email"
                        type="email"
                        value={settings.mymemory.email || ""}
                        onChange={(event) => updateField("mymemory.email", event.target.value)}
                        description="Recommended by MyMemory for better request attribution."
                        placeholder="admin@example.com"
                    />
                    <SecretInputField
                        label="API Key"
                        htmlFor="mymemory-key"
                        value={settings.mymemory.key}
                        hasKey={settings.mymemory.has_key}
                        onChange={(event) => updateField("mymemory.key", event.target.value)}
                        description={
                            settings.mymemory.has_key
                                ? "Saved. For normal free translation, clear this key or leave it unused."
                                : "Optional. Leave blank for normal free MyMemory translation."
                        }
                        placeholder={
                            settings.mymemory.has_key
                                ? "Current key is saved"
                                : "Optional private memory key"
                        }
                    />
                </div>
            );
        default:
            return null;
    }
}

function SecretInputField({ label, htmlFor, value, hasKey, onChange, description, placeholder }) {
    const [visible, setVisible] = useState(false);
    const hasTypedValue = Boolean(value);

    return (
        <FormField
            label={label}
            htmlFor={htmlFor}
            description={description}
            rightSlot={
                hasKey ? (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-700">
                        Saved
                    </span>
                ) : null
            }
        >
            <div className="relative">
                <input
                    id={htmlFor}
                    type={visible ? "text" : "password"}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    className={cn(
                        "h-11 w-full rounded-xl border border-border/80 bg-settings-surface-muted/85 px-4 pr-12 text-sm text-settings-ink",
                        "shadow-none outline-none placeholder:text-settings-subtle/75",
                        "focus:border-settings-brand focus:ring-3 focus:ring-settings-focus"
                    )}
                    autoComplete="new-password"
                />
                <button
                    type="button"
                    onClick={() => setVisible((current) => !current)}
                    disabled={!hasTypedValue}
                    title={visible ? "Hide key" : "Show key"}
                    className={cn(
                        "absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-settings-subtle transition",
                        hasTypedValue
                            ? "hover:bg-settings-brand-soft/50 hover:text-settings-brand-deep"
                            : "cursor-not-allowed opacity-45"
                    )}
                >
                    {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
            </div>
            {hasKey && !hasTypedValue ? (
                <p className="text-[11px] leading-relaxed text-settings-subtle">
                    A key is saved in the database. Type a new key only when you want to replace it.
                </p>
            ) : null}
        </FormField>
    );
}
