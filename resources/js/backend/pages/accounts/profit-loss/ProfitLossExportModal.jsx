import { Download, FileSpreadsheet } from "lucide-react";
import { useEffect, useState } from "react";

import { downloadFileResponse } from "@backend/components/import-export/downloadResponse";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { profitLossReportService } from "@backend/services/profitLossReportService";
import { toastNotify } from "@backend/utils/toast";

const contentOptions = [
    { value: "summary", title: "Summary report", description: "Financial summary, balances, income sources, expense categories, and payment methods." },
    { value: "detailed", title: "Full detailed report", description: "Everything in the summary plus every source record in the selected period." },
];

export default function ProfitLossExportModal({ open, onClose, filters }) {
    const [content, setContent] = useState("summary");
    const [format, setFormat] = useState("xlsx");
    const [exportFilters, setExportFilters] = useState(filters);
    const [exporting, setExporting] = useState(false);

    useEffect(() => {
        if (!open) return;
        setContent("summary");
        setFormat("xlsx");
        setExportFilters({ ...filters });
    }, [filters, open]);

    const exportReport = async () => {
        if (exportFilters.date_to < exportFilters.date_from) {
            toastNotify.error("The end date must be on or after the start date.");
            return;
        }

        setExporting(true);
        try {
            const response = await profitLossReportService.exportFile({
                basis: exportFilters.basis,
                date_from: exportFilters.date_from,
                date_to: exportFilters.date_to,
                content,
                format,
            });
            downloadFileResponse(response, `profit-loss.${format}`);
            toastNotify.success("Profit & Loss report downloaded.");
            onClose();
        } catch (error) {
            const message = Object.values(error.response?.data?.errors || {}).flat()?.[0];
            toastNotify.error(message || error.response?.data?.message || "Unable to export the report.");
        } finally {
            setExporting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && !exporting && onClose()}>
            <DialogContent className="max-h-[92vh] w-[min(680px,calc(100vw-2rem))] overflow-y-auto p-0">
                <DialogHeader className="border-b border-slate-100 px-6 py-5">
                    <DialogTitle className="flex items-center gap-2"><FileSpreadsheet size={20} className="text-blue-600" /> Export Profit & Loss</DialogTitle>
                    <DialogDescription>Choose the reporting period and download an accounting-ready spreadsheet.</DialogDescription>
                </DialogHeader>

                <div className="space-y-5 bg-slate-50/60 px-6 py-5">
                    <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-3">
                        <label className="font-medium text-slate-700">From
                            <input type="date" required value={exportFilters.date_from} onChange={(event) => setExportFilters({ ...exportFilters, date_from: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
                        </label>
                        <label className="font-medium text-slate-700">To
                            <input type="date" required min={exportFilters.date_from} value={exportFilters.date_to} onChange={(event) => setExportFilters({ ...exportFilters, date_to: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
                        </label>
                        <label className="font-medium text-slate-700">Calculation Basis
                            <select value={exportFilters.basis} onChange={(event) => setExportFilters({ ...exportFilters, basis: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
                                <option value="cash">Cash (Paid Only)</option>
                                <option value="accrual">Accrual (Paid + Due)</option>
                            </select>
                        </label>
                    </div>

                    <section>
                        <h3 className="text-sm font-semibold text-slate-900">What do you want to export?</h3>
                        <div className="mt-2 grid gap-2">
                            {contentOptions.map((option) => (
                                <label key={option.value} className={`cursor-pointer rounded-xl border bg-white p-4 ${content === option.value ? "border-blue-500 ring-1 ring-blue-500" : "border-slate-200"}`}>
                                    <span className="flex items-start gap-3">
                                        <input type="radio" name="report-content" value={option.value} checked={content === option.value} onChange={() => setContent(option.value)} className="mt-1" />
                                        <span><span className="block text-sm font-semibold text-slate-800">{option.title}</span><span className="mt-1 block text-xs text-slate-500">{option.description}</span></span>
                                    </span>
                                </label>
                            ))}
                        </div>
                    </section>

                    <section>
                        <h3 className="text-sm font-semibold text-slate-900">File format</h3>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            <FormatOption value="xlsx" selected={format} onSelect={setFormat} title="Excel spreadsheet" description=".xlsx - Recommended for accounting" />
                            <FormatOption value="csv" selected={format} onSelect={setFormat} title="CSV file" description=".csv - Best for other systems" />
                        </div>
                    </section>
                </div>

                <DialogFooter className="border-t border-slate-100 px-6 py-4">
                    <Button type="button" variant="outline" disabled={exporting} onClick={onClose}>Cancel</Button>
                    <Button type="button" disabled={exporting} onClick={exportReport}><Download size={16} /> {exporting ? "Preparing..." : "Export Report"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function FormatOption({ value, selected, onSelect, title, description }) {
    return (
        <label className={`cursor-pointer rounded-xl border bg-white p-4 ${selected === value ? "border-blue-500 ring-1 ring-blue-500" : "border-slate-200"}`}>
            <span className="flex items-start gap-3">
                <input type="radio" name="report-format" value={value} checked={selected === value} onChange={() => onSelect(value)} className="mt-1" />
                <span><span className="block text-sm font-semibold text-slate-800">{title}</span><span className="mt-1 block text-xs text-slate-500">{description}</span></span>
            </span>
        </label>
    );
}
