import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { toastNotify } from "@backend/utils/toast";

import { documentIntelligenceService } from "../../services/documentIntelligenceService.js";

export default function DocumentTypesTab({ canManage }) {
    const [documentTypes, setDocumentTypes] = useState([]);
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [savingKey, setSavingKey] = useState(null);

    useEffect(() => {
        let mounted = true;

        Promise.all([
            documentIntelligenceService.documentTypes(),
            documentIntelligenceService.settings(),
        ])
            .then(([typesResponse, settingsResponse]) => {
                if (!mounted) return;
                setDocumentTypes(typesResponse.data?.data?.document_types || []);
                setSettings(settingsResponse.data?.data?.settings || null);
            })
            .catch(() => toastNotify.error("Failed to load document types."))
            .finally(() => mounted && setLoading(false));

        return () => {
            mounted = false;
        };
    }, []);

    const toggleType = async (key, checked) => {
        if (!settings) return;

        const existing = settings.enabled_document_types || [];
        const nextEnabled = checked ? [...new Set([...existing, key])] : existing.filter((item) => item !== key);

        if (!nextEnabled.length) {
            toastNotify.error("At least one document type must stay enabled.");
            return;
        }

        setSavingKey(key);
        try {
            const response = await documentIntelligenceService.updateSettings({ ...settings, enabled_document_types: nextEnabled });
            const savedSettings = response.data?.data?.settings || { ...settings, enabled_document_types: nextEnabled };
            setSettings(savedSettings);
            setDocumentTypes((current) => current.map((type) => (type.key === key ? { ...type, enabled: checked } : type)));
            toastNotify.success(checked ? `${key.replace(/_/g, " ")} scanning enabled.` : `${key.replace(/_/g, " ")} scanning disabled.`);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update document type.");
        } finally {
            setSavingKey(null);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-10 text-sm text-slate-500">
                <Loader2 size={16} className="animate-spin" />Loading document types...
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <p className="text-sm text-slate-500">Turn document parsers on or off, and see how much each has been used.</p>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {documentTypes.map((type) => (
                    <div key={type.key} className={`rounded-lg border bg-white p-4 ${type.enabled ? "border-slate-200" : "border-slate-200 opacity-60"}`}>
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">{type.label}</p>
                            <label className="inline-flex cursor-pointer items-center gap-1.5">
                                <input
                                    type="checkbox"
                                    className="size-4 accent-cPrimary600"
                                    checked={Boolean(type.enabled)}
                                    disabled={!canManage || savingKey === type.key}
                                    onChange={(event) => toggleType(type.key, event.target.checked)}
                                />
                                {savingKey === type.key ? <Loader2 size={13} className="animate-spin text-slate-400" /> : null}
                            </label>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">Key: <code>{type.key}</code></p>
                        <p className="mt-3 text-2xl font-semibold text-slate-900">{type.scan_count}</p>
                        <p className="text-xs text-slate-500">scans processed</p>
                    </div>
                ))}
            </div>

            {!canManage ? (
                <p className="text-xs text-slate-400">You have view-only access - ask an admin to grant "Edit OCR Settings" to change these.</p>
            ) : null}
        </div>
    );
}
