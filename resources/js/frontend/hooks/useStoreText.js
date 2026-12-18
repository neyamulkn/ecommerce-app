import { useCallback } from 'react';

import { useLocale } from '@frontend/context/LocaleContext';

/**
 * t("Add to cart"): the phrase in the visitor's language (Settings → Languages → frontend group), or the phrase
 * itself when it has no translation yet. "{name}" placeholders are filled from `values`.
 */
export default function useStoreText() {
    const { translate } = useLocale();

    return useCallback((text, values = null) => {
        const phrase = translate(text, text);

        return values
            ? Object.entries(values).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), phrase)
            : phrase;
    }, [translate]);
}
