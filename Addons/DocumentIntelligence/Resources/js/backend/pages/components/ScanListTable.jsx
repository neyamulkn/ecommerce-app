import { Eye, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { AppModal } from "@backend/modal/AppModal";
import { toastNotify } from "@backend/utils/toast";

import { documentIntelligenceService } from "../../services/documentIntelligenceService.js";
import StatusBadge from "./StatusBadge.jsx";

const selectClass = "h-9 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-cPrimary400 focus:ring-2 focus:ring-cPrimary100";

const MODULES = ["crm", "ecommerce"];
const DOCUMENT_TYPES = ["passport", "nid", "driving_license", "generic"];
const STATUSES = ["pending", "processing", "completed", "reviewed", "failed"];

export default function ScanListTable({ mode = "history", defaultFilters = {} }) {
    const [filters, setFilters] = useState({ module_name: "", document_type: "", status: "", ...defaultFilters });
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({});
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [detail, setDetail] = useState({ open: false, scan: null });

    useEffect(() => {
        let mounted = true;
        setLoading(true);

        documentIntelligenceService.scans({ ...filters, page })
            .then((response) => {
                if (!mounted) return;
                setItems(response.data?.data?.items || []);
                setMeta(response.data?.data?.meta || {});
            })
            .catch(() => toastNotify.error("Failed to load scans."))
            .finally(() => mounted && setLoading(false));

        return () => {
            mounted = false;
        };
    }, [filters, page]);

    const setFilter = (field, value) => {
        setPage(1);
        setFilters((current) => ({ ...current, [field]: value }));
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <select className={selectClass} value={filters.module_name} onChange={(event) => setFilter("module_name", event.target.value)}>
                    <option value="">All Modules</option>
                    {MODULES.map((module) => <option key={module} value={module} className="capitalize">{module}</option>)}
                </select>
                <select className={selectClass} value={filters.document_type} onChange={(event) => setFilter("document_type", event.target.value)}>
                    <option value="">All Document Types</option>
                    {DOCUMENT_TYPES.map((type) => <option key={type} value={type}>{type.replace(/_/g, " ")}</option>)}
                </select>
                <select className={selectClass} value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
                    <option value="">All Statuses</option>
                    {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-sm">
                        <thead className="border-b bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                            <tr>
                                <th className="px-4 py-3">Module</th>
                                <th className="px-4 py-3">Document Type</th>
                                <th className="px-4 py-3">Reference</th>
                                <th className="px-4 py-3">Status</th>
                                {mode === "history" ? <th className="px-4 py-3">Confidence</th> : <th className="px-4 py-3">Error</th>}
                                <th className="px-4 py-3">Scanned At</th>
                                <th className="px-4 py-3 text-right">Details</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr><td className="px-4 py-8 text-center text-slate-500" colSpan={7}><Loader2 size={16} className="mx-auto animate-spin" /></td></tr>
                            ) : items.length ? (
                                items.map((scan) => (
                                    <tr key={scan.id} className="hover:bg-slate-50/70">
                                        <td className="px-4 py-3 capitalize text-slate-700">{scan.module_name}</td>
                                        <td className="px-4 py-3 capitalize text-slate-700">{scan.document_type?.replace(/_/g, " ")}</td>
                                        <td className="px-4 py-3 text-slate-500">{scan.reference_type ? `${scan.reference_type} #${scan.reference_id}` : "-"}</td>
                                        <td className="px-4 py-3"><StatusBadge status={scan.status} /></td>
                                        {mode === "history" ? (
                                            <td className="px-4 py-3 text-slate-600">{scan.confidence ? `${scan.confidence}%` : "-"}</td>
                                        ) : (
                                            <td className="max-w-64 truncate px-4 py-3 text-red-600" title={scan.error_message || ""}>{scan.error_message || "-"}</td>
                                        )}
                                        <td className="px-4 py-3 text-slate-500">{new Date(scan.created_at).toLocaleString()}</td>
                                        <td className="px-4 py-3 text-right">
                                            <button type="button" className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800" onClick={() => setDetail({ open: true, scan })}>
                                                <Eye size={15} />
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td className="px-4 py-10 text-center text-slate-500" colSpan={7}>No scans found.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {meta.last_page > 1 ? (
                    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                        <span>Page {meta.current_page} of {meta.last_page} - {meta.total} total</span>
                        <div className="flex gap-2">
                            <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-md border border-slate-200 px-2 py-1 disabled:opacity-40">Prev</button>
                            <button type="button" disabled={page >= meta.last_page} onClick={() => setPage((current) => current + 1)} className="rounded-md border border-slate-200 px-2 py-1 disabled:opacity-40">Next</button>
                        </div>
                    </div>
                ) : null}
            </div>

            <AppModal openModal={detail.open} onClose={() => setDetail({ open: false, scan: null })} title="Scan Details" subTitle={detail.scan ? `${detail.scan.module_name} / ${detail.scan.document_type}` : ""} maxWidth="sm:max-w-[760px]">
                {detail.scan ? (
                    <div className="space-y-4 text-sm">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Detail label="Status" value={<StatusBadge status={detail.scan.status} />} />
                            <Detail label="Provider" value={`${detail.scan.provider} (${detail.scan.language})`} />
                            <Detail label="Confidence" value={detail.scan.confidence ? `${detail.scan.confidence}%` : "-"} />
                            <Detail label="Scanned At" value={new Date(detail.scan.created_at).toLocaleString()} />
                        </div>
                        {detail.scan.error_message ? (
                            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-red-700">{detail.scan.error_message}</div>
                        ) : null}
                        {detail.scan.parsed_data ? (
                            <div>
                                <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Parsed Data (raw OCR result)</p>
                                <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">{JSON.stringify(detail.scan.parsed_data, null, 2)}</pre>
                            </div>
                        ) : null}
                        {detail.scan.reviewed_data ? (
                            <div>
                                <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Reviewed Data (applied to form)</p>
                                <pre className="overflow-x-auto rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs">{JSON.stringify(detail.scan.reviewed_data, null, 2)}</pre>
                            </div>
                        ) : null}
                        {detail.scan.raw_text ? (
                            <div>
                                <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Raw OCR Text</p>
                                <pre className="max-h-48 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-3 text-xs whitespace-pre-wrap">{detail.scan.raw_text}</pre>
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </AppModal>
        </div>
    );
}

function Detail({ label, value }) {
    return (
        <div>
            <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
            <div className="mt-0.5 text-slate-800">{value}</div>
        </div>
    );
}
