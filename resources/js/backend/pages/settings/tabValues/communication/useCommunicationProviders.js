import { useEffect, useState } from "react";

import { communicationAccountService } from "./communicationAccountService";

// The catalog only changes with a code release, so one request per page load is enough.
let catalogRequest = null;

function loadCatalog() {
    catalogRequest ??= communicationAccountService
        .providers()
        .then((response) => response.data?.data || {})
        .catch((error) => {
            catalogRequest = null;
            throw error;
        });

    return catalogRequest;
}

/** Email and SMS providers for a channel, with the fields each one needs. */
export function useCommunicationProviders(channel) {
    const [catalog, setCatalog] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        let active = true;
        loadCatalog()
            .then((data) => active && setCatalog(data))
            .catch((reason) => active && setError(reason));

        return () => {
            active = false;
        };
    }, []);

    return {
        providers: catalog?.[channel] || [],
        loading: catalog === null && !error,
        error,
    };
}

export function providerLabel(providers, key) {
    return providers.find((provider) => provider.key === key)?.label || key.replaceAll("_", " ");
}

/** Default setting values the provider's (non-secret) fields declare. */
export function providerDefaults(provider) {
    return Object.fromEntries(
        (provider?.fields || [])
            .filter(
                (field) => !field.secret && field.default !== null && field.default !== undefined
            )
            .map((field) => [field.key, field.default])
    );
}
