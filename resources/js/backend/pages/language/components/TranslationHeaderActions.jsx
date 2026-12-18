import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import ImportExportButtons from "@backend/components/import-export/ImportExportButtons";
import { ROUTES } from "@backend/lib/routes";

import { Button } from "../../../components/ui/button";

export default function TranslationHeaderActions({
    selectedLanguage,
    loading,
    importLoading,
    downloadLoading,
    showAutoTranslate,
    isBulkAutoTranslating,
    onImport,
    onExport,
    onAutoTranslate,
}) {
    return (
        <div className="mb-2 flex items-center justify-between">
            <h2 className="mb-4 flex items-center gap-1 text-2xl font-bold">
                <Link to={ROUTES.language.list}>
                    <ArrowLeft />
                </Link>
                {selectedLanguage && !loading
                    ? `Translate for: ${selectedLanguage?.label}`
                    : "Translations"}
            </h2>

            <div className="mb-4 flex gap-2">
                <ImportExportButtons
                    importLoading={importLoading}
                    exportLoading={downloadLoading}
                    importLabel="Import Translations"
                    exportLabel="Export Translations"
                    importLoadingLabel="Importing..."
                    exportLoadingLabel="Downloading..."
                    onImport={onImport}
                    onExport={onExport}
                />

                {showAutoTranslate ? (
                    <Button
                        className="bg-violet-600 text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-gray-400"
                        type="button"
                        onClick={onAutoTranslate}
                        disabled={isBulkAutoTranslating}
                        title="Translate only empty values"
                    >
                        {isBulkAutoTranslating ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <Sparkles size={16} />
                        )}
                        {isBulkAutoTranslating ? "Translating..." : "Auto Translate"}
                    </Button>
                ) : null}
            </div>
        </div>
    );
}
