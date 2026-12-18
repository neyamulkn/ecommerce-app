import { Suspense, useEffect, useState } from "react";

import { getRuntimeAddonPackages } from "@/package-loader/packageRegistry";

const availabilityCache = new Map();

/**
 * The OCR add-on, looked up when needed: runtime packages register asynchronously, so a lookup when this file loads
 * can run before the add-on is there and would hide the scanner for good.
 */
function runtimeAddon() {
    return getRuntimeAddonPackages().find((definition) => definition.key === "document-intelligence") || null;
}

async function resolveScannerAvailability(documentType) {
    const service = runtimeAddon()?.backendServices?.documentIntelligenceService?.documentIntelligenceService;

    if (!service) return false;

    const cacheKey = documentType || "passport";
    if (availabilityCache.has(cacheKey)) {
        return availabilityCache.get(cacheKey);
    }

    const request = service.documentTypes()
        .then((response) => {
            const data = response.data?.data || {};
            const documentTypes = Array.isArray(data.document_types) ? data.document_types : [];

            if (data.ocr_enabled === false) return false;

            return documentTypes.some((item) => item.key === cacheKey && item.enabled !== false);
        })
        .catch(() => false);

    availabilityCache.set(cacheKey, request);
    const available = await request;
    // Only a positive answer is kept: a failed or early check is asked again next time.
    if (available) availabilityCache.set(cacheKey, available);
    else availabilityCache.delete(cacheKey);

    return available;
}

export default function DocumentScanner({ documentType = "passport", ...props }) {
    const [available, setAvailable] = useState(false);
    const ScannerButton = runtimeAddon()?.backendComponents?.DocumentScannerButton || null;

    useEffect(() => {
        let active = true;
        setAvailable(false);

        resolveScannerAvailability(documentType).then((enabled) => {
            if (active) setAvailable(enabled);
        });

        return () => {
            active = false;
        };
    }, [documentType]);

    if (!ScannerButton || !available) return null;

    return (
        <Suspense fallback={null}>
            <ScannerButton documentType={documentType} {...props} />
        </Suspense>
    );
}
