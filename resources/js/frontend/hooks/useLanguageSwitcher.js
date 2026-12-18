import { useCallback, useMemo } from 'react';

import { useLocale } from '@frontend/context/LocaleContext';

export default function useLanguageSwitcher() {
    const { languages, locale, setLocale } = useLocale();
    const activeLanguage = useMemo(
        () => languages.find((language) => language.code === locale) || null,
        [languages, locale],
    );
    const selectLanguage = useCallback((code) => {
        setLocale(code);
    }, [setLocale]);

    return {
        languages,
        locale,
        activeLanguage,
        selectLanguage,
        hasLanguages: languages.length > 0,
        hasMultipleLanguages: languages.length > 1,
    };
}
