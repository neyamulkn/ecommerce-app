import { useEffect, useState } from "react";

import { toastNotify } from "@backend/utils/toast";

import ImportExportButtons from "./ImportExportButtons";
import ResourceExportModal from "./ResourceExportModal";
import ResourceImportModal from "./ResourceImportModal";

export default function ImportExportActions({
    adapter,
    exportContext,
    onImported,
    canImport = true,
    canExport = true,
}) {
    const [importOpen, setImportOpen] = useState(false);
    const [exportOpen, setExportOpen] = useState(false);
    const [meta, setMeta] = useState(null);
    const [loadingMeta, setLoadingMeta] = useState(false);

    useEffect(() => {
        if ((!importOpen && !exportOpen) || meta || loadingMeta) return;

        setLoadingMeta(true);
        adapter.meta()
            .then(setMeta)
            .catch((error) => {
                toastNotify.error(error.response?.data?.message || "Could not load import/export options");
                setImportOpen(false);
                setExportOpen(false);
            })
            .finally(() => setLoadingMeta(false));
    }, [adapter, exportOpen, importOpen, loadingMeta, meta]);

    return (
        <>
            <ImportExportButtons
                canImport={canImport}
                canExport={canExport}
                disabled={loadingMeta}
                importLoading={loadingMeta && importOpen}
                exportLoading={loadingMeta && exportOpen}
                importTitle={`Import ${adapter.pluralLabel}`}
                exportTitle={`Export ${adapter.pluralLabel}`}
                onImport={() => {
                    setExportOpen(false);
                    setImportOpen(true);
                }}
                onExport={() => {
                    setImportOpen(false);
                    setExportOpen(true);
                }}
            />

            {meta ? (
                <>
                    {canImport ? <ResourceImportModal
                        open={importOpen}
                        onClose={() => setImportOpen(false)}
                        onImported={onImported}
                        adapter={adapter}
                        meta={meta}
                    /> : null}
                    {canExport ? <ResourceExportModal
                        open={exportOpen}
                        onClose={() => setExportOpen(false)}
                        adapter={adapter}
                        meta={meta}
                        {...exportContext}
                    /> : null}
                </>
            ) : null}
        </>
    );
}
