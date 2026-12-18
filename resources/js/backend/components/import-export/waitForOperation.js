const TERMINAL_STATUSES = new Set(["completed", "failed"]);

export async function waitForOperation(adapter, initialOperation, onChange) {
    let operation = initialOperation;

    for (let attempt = 0; attempt < 300; attempt += 1) {
        onChange?.(operation);
        if (TERMINAL_STATUSES.has(operation.status)) break;

        if (operation.processing_driver === "browser" && operation.type === "import" && adapter.processImportBatch) {
            operation = await adapter.processImportBatch(operation.id);
            continue;
        }

        await new Promise((resolve) => globalThis.setTimeout(resolve, 1200));
        if (attempt > 0
            && attempt % 25 === 0
            && operation.type === "import"
            && operation.processing_driver === "queue"
            && adapter.continueImportInBrowser) {
            operation = await adapter.continueImportInBrowser(operation.id);
        } else if (attempt > 0
            && attempt % 25 === 0
            && operation.type === "export"
            && operation.status === "queued"
            && operation.processing_driver === "queue"
            && adapter.continueExportSynchronously) {
            operation = await adapter.continueExportSynchronously(operation.id);
        } else {
            operation = await adapter.operationStatus(operation.id);
        }
    }

    if (operation.status === "failed") {
        throw new Error(operation.error_message || "The operation could not be completed.");
    }
    if (operation.status !== "completed") {
        const operationName = operation.type === "export" ? "export" : "import";
        throw new Error(`The ${operationName} is taking longer than expected. Please try again shortly.`);
    }

    return operation;
}
