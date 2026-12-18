import { AlertTriangle, CheckCircle2, Clock, Loader2, ScanLine } from "lucide-react";
import { useEffect, useState } from "react";

import { toastNotify } from "@backend/utils/toast";

import { documentIntelligenceService } from "../services/documentIntelligenceService.js";
import StatusBadge from "./components/StatusBadge.jsx";

const cardClass = "rounded-lg border border-slate-200 bg-white p-5 shadow-sm";

export default function DocumentIntelligenceDashboard() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;

        documentIntelligenceService.dashboard()
            .then((response) => mounted && setData(response.data?.data))
            .catch(() => toastNotify.error("Failed to load OCR dashboard."))
            .finally(() => mounted && setLoading(false));

        return () => {
            mounted = false;
        };
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white p-10 text-sm text-slate-500">
                <Loader2 size={16} className="animate-spin" />Loading dashboard...
            </div>
        );
    }

    const totals = data?.totals || {};
    const recentScans = data?.recent_scans || [];

    return (
        <div className="space-y-4">
            <div className={cardClass}>
                <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <ScanLine size={19} />
                    </span>
                    <div>
                        <h1 className="text-base font-semibold text-slate-900">Document Intelligence Dashboard</h1>
                        <p className="mt-0.5 text-sm text-slate-500">OCR usage across CRM and Ecommerce.</p>
                    </div>
                </div>
            </div>

            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
                <StatTile icon={ScanLine} label="Total Scans" value={totals.total_scans ?? 0} tone="slate" />
                <StatTile icon={CheckCircle2} label="Completed" value={totals.completed ?? 0} tone="emerald" />
                <StatTile icon={Clock} label="Reviewed" value={totals.reviewed ?? 0} tone="blue" />
                <StatTile icon={AlertTriangle} label="Failed" value={totals.failed ?? 0} tone="red" />
            </div>

            <div className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-800">By Module</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {Object.entries(data?.by_module || {}).length ? (
                        Object.entries(data.by_module).map(([module, count]) => (
                            <div key={module} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                                <p className="text-xs font-medium uppercase text-slate-500">{module}</p>
                                <p className="mt-1 text-lg font-semibold text-slate-900">{count}</p>
                            </div>
                        ))
                    ) : (
                        <p className="text-sm text-slate-500">No scans recorded yet.</p>
                    )}
                </div>
            </div>

            <div className={cardClass}>
                <h2 className="text-sm font-semibold text-slate-800">Recent Scans</h2>
                <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="border-b bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                            <tr>
                                <th className="px-3 py-2.5">Module</th>
                                <th className="px-3 py-2.5">Document Type</th>
                                <th className="px-3 py-2.5">Status</th>
                                <th className="px-3 py-2.5">Confidence</th>
                                <th className="px-3 py-2.5">Scanned At</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {recentScans.map((scan) => (
                                <tr key={scan.id}>
                                    <td className="px-3 py-2.5 capitalize text-slate-700">{scan.module_name}</td>
                                    <td className="px-3 py-2.5 capitalize text-slate-700">{scan.document_type?.replace(/_/g, " ")}</td>
                                    <td className="px-3 py-2.5"><StatusBadge status={scan.status} /></td>
                                    <td className="px-3 py-2.5 text-slate-600">{scan.confidence ? `${scan.confidence}%` : "-"}</td>
                                    <td className="px-3 py-2.5 text-slate-500">{new Date(scan.created_at).toLocaleString()}</td>
                                </tr>
                            ))}
                            {!recentScans.length ? (
                                <tr><td className="px-3 py-8 text-center text-slate-500" colSpan={5}>No scans yet. Try "Scan Document" from a customer form.</td></tr>
                            ) : null}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

function StatTile({ icon: Icon, label, value, tone }) {
    const toneClass = {
        emerald: "bg-emerald-50 text-emerald-700",
        blue: "bg-blue-50 text-blue-700",
        red: "bg-red-50 text-red-700",
        slate: "bg-slate-50 text-slate-700",
    }[tone] || "bg-slate-50 text-slate-700";

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-1 text-xl font-semibold text-slate-900">{value}</p>
                </div>
                <span className={`flex size-10 items-center justify-center rounded-md ${toneClass}`}><Icon size={18} /></span>
            </div>
        </div>
    );
}
