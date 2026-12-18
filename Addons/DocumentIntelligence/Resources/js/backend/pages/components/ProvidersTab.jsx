import { Clock, Loader2, PlugZap } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

import { documentIntelligenceService } from "../../services/documentIntelligenceService.js";

const cardClass = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm";

export default function ProvidersTab() {
    const [providers, setProviders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState(null);

    useEffect(() => {
        let mounted = true;

        documentIntelligenceService.providers()
            .then((response) => mounted && setProviders(response.data?.data?.providers || []))
            .catch(() => toastNotify.error("Failed to load OCR providers."))
            .finally(() => mounted && setLoading(false));

        return () => {
            mounted = false;
        };
    }, []);

    const testConnection = async () => {
        setTesting(true);
        setTestResult(null);
        try {
            const response = await documentIntelligenceService.testProvider();
            setTestResult(response.data?.data);
        } catch (error) {
            setTestResult({ available: false, message: error.response?.data?.message || "Test failed." });
        } finally {
            setTesting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-10 text-sm text-slate-500">
                <Loader2 size={16} className="animate-spin" />Loading providers...
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <p className="text-sm text-slate-500">Tesseract runs today. Cloud providers are on the roadmap - the settings shape is already future-ready for them.</p>

            {providers.map((provider) => (
                <div key={provider.key} className={`${cardClass} ${provider.available ? "" : "opacity-70"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-sm font-semibold text-slate-900">{provider.name}</h2>
                                {!provider.available ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                                        <Clock size={11} />Coming Soon
                                    </span>
                                ) : (
                                    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${provider.enabled ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-500"}`}>
                                        {provider.enabled ? "Enabled" : "Disabled"}
                                    </span>
                                )}
                                {provider.active ? <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">Active</span> : null}
                            </div>
                            {provider.available ? (
                                <p className="mt-1 text-xs text-slate-500">Binary: <code>{provider.binary_path}</code> - Language: <code>{provider.language}</code></p>
                            ) : (
                                <p className="mt-1 text-xs text-slate-500">Not implemented yet. Select it from the Provider tab once it ships.</p>
                            )}
                        </div>
                        {provider.available ? (
                            <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={testConnection} disabled={testing}>
                                <PlugZap size={15} />{testing ? "Testing..." : "Test Connection"}
                            </Button>
                        ) : null}
                    </div>

                    {provider.active && testResult ? (
                        <div className={`mt-3 rounded-md border p-3 text-sm ${testResult.available ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>
                            {testResult.available ? "Available - " : "Not available - "}{testResult.message}
                        </div>
                    ) : null}
                </div>
            ))}
        </div>
    );
}
