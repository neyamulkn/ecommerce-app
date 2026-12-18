import { ArrowUpDown, ChevronDown, Download, Loader2, Upload } from "lucide-react";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import { Button } from "@backend/components/ui/button";

export default function ImportExportButtons({
    onImport,
    onExport,
    canImport = true,
    canExport = true,
    importLoading = false,
    exportLoading = false,
    disabled = false,
    importLabel = "Import",
    exportLabel = "Export",
    importLoadingLabel = "Loading...",
    exportLoadingLabel = "Loading...",
    importTitle,
    exportTitle,
}) {
    if (!canImport && !canExport) return null;

    const loading = importLoading || exportLoading;
    const triggerLabel = canImport && canExport
        ? "Import / Export"
        : canImport ? importLabel : exportLabel;
    const items = [
        canImport ? {
            key: "import",
            label: importLoading ? importLoadingLabel : importLabel,
            description: "Upload data from a file",
            iconComponent: importLoading
                ? <Loader2 size={16} className="animate-spin text-slate-500" />
                : <Upload size={16} className="text-blue-600" />,
            disabled: disabled || loading,
            onClick: onImport,
        } : null,
        canExport ? {
            key: "export",
            label: exportLoading ? exportLoadingLabel : exportLabel,
            description: "Download data to a file",
            iconComponent: exportLoading
                ? <Loader2 size={16} className="animate-spin text-slate-500" />
                : <Download size={16} className="text-blue-600" />,
            disabled: disabled || loading,
            onClick: onExport,
        } : null,
    ];

    return (
        <CommonListDropdown
            button={(
                <Button
                    type="button"
                    variant="outline"
                    className="gap-2 border-slate-200 bg-white shadow-sm hover:border-primary/30 hover:bg-slate-50"
                    disabled={disabled || loading}
                    title={canImport && canExport ? "Import or export records" : (importTitle || exportTitle)}
                >
                    {loading
                        ? <Loader2 size={16} className="animate-spin text-slate-500" />
                        : <ArrowUpDown size={16} className="text-primary" />}
                    <span className="font-medium">{triggerLabel}</span>
                    <ChevronDown size={14} className="ml-0.5 text-slate-400" />
                </Button>
            )}
            items={items}
            width="w-64"
        />
    );
}
