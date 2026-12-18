import { Clock, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

import { documentIntelligenceService } from "../../services/documentIntelligenceService.js";

const cardClass = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm";
const controlClass = "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-cPrimary400 focus:ring-2 focus:ring-cPrimary100";

const DEFAULT_SETTINGS = {
    enabled: true,
    provider: "tesseract",
    tesseract_path: "tesseract",
    language: "eng+ben",
    enabled_document_types: ["passport", "nid", "driving_license", "generic"],
    confidence_threshold: 80,
    manual_review_required: true,
    auto_fill_enabled: true,
    store_raw_text: true,
    store_ocr_logs: true,
};

export default function EngineSettingsTab({ canManage }) {
    const [settings, setSettings] = useState(DEFAULT_SETTINGS);
    const [providers, setProviders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let mounted = true;

        documentIntelligenceService.settings()
            .then((response) => {
                if (!mounted) return;
                const data = response.data?.data || {};
                setSettings({ ...DEFAULT_SETTINGS, ...(data.settings || {}) });
                setProviders(data.providers || []);
            })
            .catch(() => toastNotify.error("Failed to load OCR settings."))
            .finally(() => mounted && setLoading(false));

        return () => {
            mounted = false;
        };
    }, []);

    const setField = (field, value) => setSettings((current) => ({ ...current, [field]: value }));

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const response = await documentIntelligenceService.updateSettings(settings);
            const data = response.data?.data || {};
            setSettings({ ...DEFAULT_SETTINGS, ...(data.settings || {}) });
            setProviders(data.providers || providers);
            toastNotify.success(response.data?.message || "OCR settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save OCR settings.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-10 text-sm text-slate-500">
                <Loader2 size={16} className="animate-spin" />Loading OCR settings...
            </div>
        );
    }

    return (
        <form className="space-y-4" onSubmit={save}>
            <div className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-800">General</h2>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                    <CheckOption label="Enable OCR" hint="Turn off to hide Scan buttons and block new scans everywhere." checked={settings.enabled} disabled={!canManage} onChange={(value) => setField("enabled", value)} />
                </div>
            </div>

            <div className={cardClass}>
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-800">Provider</h2>
                    <span className="text-xs text-slate-400">Future-ready - more engines can be added without changing this settings shape</span>
                </div>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                    <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">Active Provider</span>
                        <select className={controlClass} disabled={!canManage} value={settings.provider} onChange={(event) => setField("provider", event.target.value)}>
                            {providers.map((provider) => (
                                <option key={provider.key} value={provider.key} disabled={!provider.available}>
                                    {provider.label}{!provider.available ? " (Coming Soon)" : ""}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">Language</span>
                        <input className={controlClass} disabled={!canManage} value={settings.language} onChange={(event) => setField("language", event.target.value)} placeholder="eng+ben" />
                        <span className="mt-1 block text-[11px] text-slate-400">Tesseract language codes, e.g. eng, ben, eng+ben</span>
                    </label>
                    <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">Tesseract Path</span>
                        <input className={controlClass} disabled={!canManage} value={settings.tesseract_path === "tesseract" ? "" : settings.tesseract_path} onChange={(event) => setField("tesseract_path", event.target.value)} placeholder="Auto-detect" />
                        <span className="mt-1 block text-[11px] text-slate-400">Full path to tesseract, or leave empty to find it automatically. If the path doesn't exist on this server, it is found automatically.</span>
                    </label>
                    <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">Confidence Threshold (%)</span>
                        <input type="number" min="0" max="100" className={controlClass} disabled={!canManage} value={settings.confidence_threshold} onChange={(event) => setField("confidence_threshold", Number(event.target.value))} />
                    </label>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                    {providers.filter((provider) => !provider.available).map((provider) => (
                        <span key={provider.key} className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                            <Clock size={11} />{provider.label}
                        </span>
                    ))}
                </div>
            </div>

            <div className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-800">Behavior</h2>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                    <CheckOption label="Manual Review Required" hint="Staff must review/edit extracted fields before they apply to a form." checked={settings.manual_review_required} disabled={!canManage} onChange={(value) => setField("manual_review_required", value)} />
                    <CheckOption label="Auto Fill Enabled" hint="Populate form fields automatically once a scan is reviewed and applied." checked={settings.auto_fill_enabled} disabled={!canManage} onChange={(value) => setField("auto_fill_enabled", value)} />
                    <CheckOption label="Store Raw OCR Text" checked={settings.store_raw_text} disabled={!canManage} onChange={(value) => setField("store_raw_text", value)} />
                    <CheckOption label="Store OCR Logs" checked={settings.store_ocr_logs} disabled={!canManage} onChange={(value) => setField("store_ocr_logs", value)} />
                </div>
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={saving || !canManage}>{saving ? "Saving..." : "Save Settings"}</Button>
            </div>
        </form>
    );
}

function CheckOption({ label, hint, checked, disabled, onChange }) {
    return (
        <label className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
            <input type="checkbox" className="mt-0.5 size-4 accent-cPrimary600" checked={Boolean(checked)} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
            <span>
                <span className="block text-sm font-medium text-slate-700">{label}</span>
                {hint ? <span className="mt-0.5 block text-xs text-slate-500">{hint}</span> : null}
            </span>
        </label>
    );
}
